"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Sprout,
  RefreshCw,
  Bot,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  Send,
  Package,
  ShieldCheck,
  Sliders,
  Zap,
  FileText,
  Wifi,
  WifiOff,
  Flame,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "https://vercel.app";

interface InventoryItem {
  id: number;
  commodity_name: string;
  stock_kg: number;
  cost_price_per_kg: number;
  current_price_per_kg: number;
  shelf_life_days: number;
  freshness_score: number;
}

interface AgentLog {
  id?: number;
  agent_name: string;
  step_title: string;
  reasoning: string;
  tool_used?: string;
}

interface Offer {
  buyer_name: string;
  proposed_price_per_kg: number;
  bundle_quantity_kg: number;
  total_revenue: number;
  draft_message: string;
  approval_status: string;
}

const FALLBACK_INVENTORY: InventoryItem[] = [
  {
    id: 1,
    commodity_name: "Cabe Rawit Merah",
    stock_kg: 40,
    cost_price_per_kg: 45000,
    current_price_per_kg: 61600,
    shelf_life_days: 2,
    freshness_score: 0.75,
  },
  {
    id: 2,
    commodity_name: "Cabe Merah Besar",
    stock_kg: 55,
    cost_price_per_kg: 46000,
    current_price_per_kg: 62000,
    shelf_life_days: 2,
    freshness_score: 0.78,
  },
  {
    id: 3,
    commodity_name: "Buncis",
    stock_kg: 35,
    cost_price_per_kg: 9500,
    current_price_per_kg: 13600,
    shelf_life_days: 3,
    freshness_score: 0.8,
  },
  {
    id: 4,
    commodity_name: "Tomat",
    stock_kg: 60,
    cost_price_per_kg: 11500,
    current_price_per_kg: 17200,
    shelf_life_days: 3,
    freshness_score: 0.82,
  },
  {
    id: 5,
    commodity_name: "Bawang Merah",
    stock_kg: 100,
    cost_price_per_kg: 23000,
    current_price_per_kg: 31500,
    shelf_life_days: 14,
    freshness_score: 0.95,
  },
];

export default function PanenSyncDashboard() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [apiConnected, setApiConnected] = useState<boolean>(true);

  // Aturan Main Penjual
  const [minMarginPct, setMinMarginPct] = useState<number>(10);
  const [autoApproveLimit, setAutoApproveLimit] = useState<number>(500000);

  // Status Asisten AI & Simulasi Pasar Anjlok
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeCommodity, setActiveCommodity] = useState<string>("");
  const [sessionStatus, setSessionStatus] = useState<string>("IDLE");
  const [shockAlert, setShockAlert] = useState<string | null>(null);
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [editedPrice, setEditedPrice] = useState<number>(0);
  const [submittingApproval, setSubmittingApproval] = useState(false);

  const agentPanelRef = useRef<HTMLDivElement>(null);

  const fetchInventory = async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);

    try {
      const res = await fetch(`${API_URL}/api/inventory`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (!res.ok) throw new Error("API Error");
      const data = await res.json();
      setInventory(data.length > 0 ? data : FALLBACK_INVENTORY);
      setApiConnected(true);
    } catch {
      clearTimeout(timeoutId);
      setInventory(FALLBACK_INVENTORY);
      setApiConnected(false);
    } finally {
      setLoadingInit(false);
    }
  };

  useEffect(() => {
    fetchInventory();
  }, []);

  const handleTriggerAgent = async (
    item: InventoryItem,
    isMarketShock: boolean = false,
  ) => {
    setSessionStatus("RUNNING");
    setActiveCommodity(item.commodity_name);
    setLogs([]);
    setOffer(null);

    if (isMarketShock) {
      setShockAlert(
        `PERINGATAN PASAR ANJLOK (-14.5%): Asisten AI otomatis memilih ${item.commodity_name} (sisa ${item.shelf_life_days} hari) untuk segera dijual grosir sebelum rugi!`,
      );
    } else {
      setShockAlert(null);
    }

    // Gulir otomatis ke panel Catatan Langkah Kerja AI agar langsung terlihat
    setTimeout(() => {
      agentPanelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 100);

    try {
      const res = await fetch(`${API_URL}/api/agent/trigger/${item.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          min_margin_pct: minMarginPct,
          auto_approve_limit: autoApproveLimit,
          market_shock: isMarketShock,
        }),
      });
      if (!res.ok) throw new Error("Trigger failed");
      const data = await res.json();
      setActiveSessionId(data.session_id);
      setLogs(data.logs || []);
      setSessionStatus(data.status);
      if (data.offer) {
        setOffer(data.offer);
        setEditedPrice(data.offer.proposed_price_per_kg);
      }
      if (data.status === "APPROVED") {
        await fetchInventory();
      }
    } catch {
      const floorPrice = Math.round(
        item.cost_price_per_kg * (1 + minMarginPct / 100),
      );
      const discountFactor = isMarketShock ? 0.75 : 0.8;
      const promoPrice = Math.max(
        Math.round(item.current_price_per_kg * discountFactor),
        floorPrice,
      );
      const bundleKg = Math.max(5, Math.round(item.stock_kg * 0.5));
      const totalRev = promoPrice * bundleKg;
      const isAuto = totalRev <= autoApproveLimit;

      setLogs([
        {
          agent_name: "MataPasar (Pemantau Harga)",
          step_title: isMarketShock
            ? "Deteksi Darurat: Harga Pasar Anjlok -14.5%"
            : "Cek Stok & Harga Pasar Jatim",
          reasoning: `Stok ${item.commodity_name} (${item.stock_kg} kg) tinggal tahan ${item.shelf_life_days} hari lagi. Perlu segera ditawarkan grosir agar tidak busuk.`,
          tool_used: "cek_harga_pasar",
        },
        {
          agent_name: "JuruHitung (Penghitung Diskon)",
          step_title: "Hitung Harga Promo Aman",
          reasoning: `Harga promo ditetapkan Rp${promoPrice.toLocaleString("id-ID")}/kg. Tetap aman di atas batas untung minimal Anda (+${minMarginPct}%).`,
          tool_used: "hitung_harga_promo",
        },
        {
          agent_name: "JuruTawar (Asisten Penawaran)",
          step_title: "Cek Aturan Izin Penjual",
          reasoning: isAuto
            ? `LANGSUNG DEAL: Total transaksi Rp${totalRev.toLocaleString("id-ID")} masih di bawah batas otomatis Anda (Rp${autoApproveLimit.toLocaleString("id-ID")}).`
            : `PERLU IZIN ANDA: Total transaksi Rp${totalRev.toLocaleString("id-ID")} melebihi batas otomatis Anda. Menunggu persetujuan sebelum dikirim.`,
          tool_used: "cek_batas_izin",
        },
      ]);
      setOffer({
        buyer_name: "Katering Bu Sari Malang",
        proposed_price_per_kg: promoPrice,
        bundle_quantity_kg: bundleKg,
        total_revenue: totalRev,
        draft_message: `Halo Bu Sari, ada paket grosir ${bundleKg} kg ${item.commodity_name} segar dengan harga khusus Rp${promoPrice.toLocaleString("id-ID")}/kg (Total Rp${totalRev.toLocaleString("id-ID")}) khusus hari ini.`,
        approval_status: isAuto ? "AUTO_APPROVED" : "PENDING",
      });
      setEditedPrice(promoPrice);
      setSessionStatus(isAuto ? "APPROVED" : "WAITING_APPROVAL");
    }
  };

  const handleMarketShockSimulation = () => {
    const activeList = inventory.length > 0 ? inventory : FALLBACK_INVENTORY;
    // Pilih komoditas yang stoknya masih ada dan umurnya paling kritis
    const available = activeList.filter((i) => i.stock_kg > 0);
    const targetList = available.length > 0 ? available : activeList;
    const sorted = [...targetList].sort(
      (a, b) => a.shelf_life_days - b.shelf_life_days,
    );

    if (sorted.length > 0) {
      handleTriggerAgent(sorted[0], true);
    }
  };

  const handleApproval = async (action: "APPROVE" | "REJECT") => {
    setSubmittingApproval(true);
    try {
      if (activeSessionId && apiConnected) {
        const res = await fetch(
          `${API_URL}/api/agent/session/${activeSessionId}/approve`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action,
              adjusted_price_per_kg: action === "APPROVE" ? editedPrice : null,
            }),
          },
        );
        const data = await res.json();
        setLogs(data.logs || logs);
        setSessionStatus(data.status);
        if (data.offer) setOffer(data.offer);
        await fetchInventory();
      } else {
        setSessionStatus(action === "APPROVE" ? "APPROVED" : "REJECTED");
        if (offer) {
          setOffer({
            ...offer,
            proposed_price_per_kg: editedPrice,
            total_revenue: editedPrice * offer.bundle_quantity_kg,
            approval_status: action === "APPROVE" ? "APPROVED" : "REJECTED",
          });
        }
      }
    } finally {
      setSubmittingApproval(false);
    }
  };

  const handleResetDemo = async () => {
    setActiveSessionId(null);
    setSessionStatus("IDLE");
    setShockAlert(null);
    setLogs([]);
    setOffer(null);
    try {
      await fetch(`${API_URL}/api/demo/reset`, { method: "POST" });
    } catch {}
    await fetchInventory();
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "RUNNING":
        return "Sedang Menghitung...";
      case "WAITING_APPROVAL":
        return "Menunggu Izin Anda";
      case "APPROVED":
        return "Sudah Deal & Terkirim";
      case "REJECTED":
        return "Dibatalkan Penjual";
      default:
        return "Siap Membantu";
    }
  };

  const criticalCount = inventory.filter((i) => i.shelf_life_days <= 3).length;
  const totalStockKg = inventory.reduce((acc, i) => acc + i.stock_kg, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans">
      {/* Top Navbar */}
      <header className="bg-white border-b border-emerald-100 sticky top-0 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 text-white p-2.5 rounded-xl shadow-sm">
              <Sprout className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  PanenSync <span className="text-emerald-600">AI</span>
                </h1>
                <span className="text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  Data Pasar Jatim Terhubung
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Asisten Cerdas Penentu Harga Promo & Penawaran Grosir Otomatis
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border ${
                apiConnected
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }`}
            >
              {apiConnected ? (
                <Wifi className="w-3.5 h-3.5" />
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              {apiConnected ? "Server Aktif" : "Mode Simulasi"}
            </span>

            <button
              type="button"
              onClick={handleMarketShockSimulation}
              className="flex items-center gap-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 active:scale-95 px-3.5 py-2 rounded-lg shadow-xs transition cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              Simulasi Harga Pasar Anjlok
            </button>

            <button
              type="button"
              onClick={handleResetDemo}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-emerald-700 active:scale-95 bg-slate-100 hover:bg-emerald-50 px-3.5 py-2 rounded-lg transition border border-slate-200 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Ulangi Simulasi
            </button>
          </div>
        </div>

        {/* Banner Peringatan Simulasi Harga Pasar Anjlok */}
        {shockAlert && (
          <div className="bg-amber-600 text-white px-6 py-2.5 text-xs font-medium flex items-center justify-center gap-2">
            <Flame className="w-4 h-4 shrink-0 animate-bounce" />
            <span>{shockAlert}</span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* KOLOM KIRI: Aturan Main Penjual & Stok Barang (7 Kolom) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Panel Aturan Main Penjual */}
          <div className="bg-white p-5 rounded-2xl border border-emerald-200/80 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Aturan Main & Batas Aman Penjual
                </h2>
              </div>
              <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full font-medium">
                Kendali Penuh Anda
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
                <div className="flex justify-between mb-1.5">
                  <span className="text-slate-700 font-medium">
                    Keuntungan Minimal Dijaga:
                  </span>
                  <strong className="text-emerald-700">
                    +{minMarginPct}% dari Modal
                  </strong>
                </div>
                <input
                  type="range"
                  min={5}
                  max={25}
                  step={1}
                  value={minMarginPct}
                  onChange={(e) => setMinMarginPct(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Asisten AI dilarang menurunkan harga promo di bawah batas
                  untung ini.
                </p>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
                <div className="flex justify-between mb-1.5">
                  <span className="text-slate-700 font-medium">
                    Batas Transaksi Langsung Deal:
                  </span>
                  <strong className="text-emerald-700">
                    Rp{autoApproveLimit.toLocaleString("id-ID")}
                  </strong>
                </div>
                <input
                  type="range"
                  min={200000}
                  max={2500000}
                  step={100000}
                  value={autoApproveLimit}
                  onChange={(e) => setAutoApproveLimit(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Jika nilai tawaran di atas angka ini, AI wajib minta izin Anda
                  dulu.
                </p>
              </div>
            </div>
          </div>

          {/* Kartu Ringkasan Stok */}
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-medium">Total Stok Dagangan</span>
                <Package className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-xl font-bold text-slate-900">
                {totalStockKg} kg
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-xs">
              <div className="flex items-center justify-between text-amber-700 mb-1">
                <span className="text-xs font-medium">
                  Segera Layu (≤ 3 Hari)
                </span>
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-xl font-bold text-amber-700">
                {criticalCount} Barang
              </p>
            </div>

            <div className="bg-emerald-600 text-white p-4 rounded-2xl shadow-xs">
              <div className="flex items-center justify-between text-emerald-100 mb-1">
                <span className="text-xs font-medium">Keamanan Transaksi</span>
                <ShieldCheck className="w-4 h-4 text-emerald-200" />
              </div>
              <p className="text-base font-bold">Wajib Izin Penjual</p>
            </div>
          </div>

          {/* Daftar Stok Barang */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">
                Daftar Stok Hasil Panen
              </h2>
              <span className="text-xs text-slate-400">
                Klik tombol hijau untuk cari pembeli
              </span>
            </div>

            {loadingInit ? (
              <div className="p-8 text-center text-slate-400 text-sm animate-pulse">
                Menyiapkan daftar stok dagangan...
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                {inventory.map((item) => {
                  const isCritical = item.shelf_life_days <= 3;
                  return (
                    <div
                      key={item.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-emerald-50/30 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-slate-900 text-sm">
                            {item.commodity_name}
                          </h3>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              isCritical
                                ? "bg-red-50 text-red-700 border border-red-200"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            Tahan {item.shelf_life_days} Hari Lagi
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                          <span>
                            Sisa Stok:{" "}
                            <strong className="text-slate-700">
                              {item.stock_kg} kg
                            </strong>
                          </span>
                          <span>
                            Harga Modal:{" "}
                            <strong>
                              Rp{item.cost_price_per_kg.toLocaleString("id-ID")}
                            </strong>
                          </span>
                          <span>
                            Harga Pasar:{" "}
                            <strong className="text-emerald-700">
                              Rp
                              {item.current_price_per_kg.toLocaleString(
                                "id-ID",
                              )}
                              /kg
                            </strong>
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleTriggerAgent(item, false)}
                        disabled={sessionStatus === "RUNNING"}
                        className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-semibold px-3.5 py-2 rounded-xl shadow-xs transition cursor-pointer shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Carikan Pembeli Grosir
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* KOLOM KANAN: Catatan Langkah AI & Nota Penawaran (5 Kolom) */}
        <div ref={agentPanelRef} className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-emerald-600" />
                <div>
                  <h2 className="font-semibold text-slate-900 text-sm">
                    Catatan Langkah Kerja Asisten AI
                  </h2>
                  {activeCommodity && (
                    <span className="text-[11px] text-slate-400">
                      Barang dipilih: {activeCommodity}
                    </span>
                  )}
                </div>
              </div>
              <span
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                  sessionStatus === "RUNNING"
                    ? "bg-blue-50 text-blue-700 animate-pulse"
                    : sessionStatus === "WAITING_APPROVAL"
                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                      : sessionStatus === "APPROVED"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-slate-100 text-slate-500"
                }`}
              >
                {getStatusLabel(sessionStatus)}
              </span>
            </div>

            {logs.length === 0 ? (
              <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center text-slate-400 text-xs leading-relaxed">
                Klik tombol{" "}
                <strong>&ldquo;Carikan Pembeli Grosir&rdquo;</strong> pada salah
                satu barang di kiri, atau tekan{" "}
                <strong>&ldquo;Simulasi Harga Pasar Anjlok&rdquo;</strong> di
                atas untuk melihat cara AI menghitung diskon aman dan menyiapkan
                penawaran.
              </div>
            ) : (
              <div className="space-y-4">
                {logs.map((log, idx) => (
                  <div
                    key={log.id || idx}
                    className="relative pl-5 border-l-2 border-emerald-500 pb-1"
                  >
                    <span className="absolute -left-[7px] top-1 w-3 h-3 rounded-full bg-emerald-600 ring-4 ring-emerald-50" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-emerald-700">
                        {log.agent_name}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800 mt-0.5">
                      {log.step_title}
                    </p>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {log.reasoning}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Kartu Persetujuan & Nota Penawaran Grosir */}
          {offer && (
            <div
              className={`rounded-2xl border-2 p-5 shadow-sm transition ${
                sessionStatus === "WAITING_APPROVAL"
                  ? "bg-amber-50/40 border-amber-400"
                  : "bg-white border-emerald-500"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  {sessionStatus === "APPROVED"
                    ? "Nota Kesepakatan Grosir"
                    : "Draf Penawaran (Menunggu Izin Anda)"}
                </span>
                <span className="text-[11px] font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-600">
                  NOTA-{new Date().getFullYear()}-
                  {Math.floor(1000 + (offer.total_revenue % 9000))}
                </span>
              </div>

              <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-3 mb-4 text-xs">
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">Calon Pembeli Grosir:</span>
                  <strong className="text-slate-900">{offer.buyer_name}</strong>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-500 block">Jumlah Paket</span>
                    <strong className="text-sm text-slate-900">
                      {offer.bundle_quantity_kg} kg
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">
                      Harga Promo/kg (Bisa Diubah)
                    </span>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-slate-500">Rp</span>
                      <input
                        type="number"
                        value={editedPrice}
                        disabled={sessionStatus !== "WAITING_APPROVAL"}
                        onChange={(e) => setEditedPrice(Number(e.target.value))}
                        className="w-24 font-bold text-emerald-700 border border-slate-300 rounded px-2 py-0.5 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex justify-between items-center">
                  <span className="text-slate-500 font-medium">
                    Total Uang Diterima:
                  </span>
                  <strong className="text-sm text-emerald-700">
                    Rp
                    {(editedPrice * offer.bundle_quantity_kg).toLocaleString(
                      "id-ID",
                    )}
                  </strong>
                </div>

                <div className="bg-slate-50 p-3 rounded-lg border border-slate-200/70">
                  <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-1">
                    Pesan Penawaran Siap Kirim:
                  </span>
                  <p className="text-xs text-slate-700 italic">
                    &ldquo;{offer.draft_message}&rdquo;
                  </p>
                </div>
              </div>

              {sessionStatus === "WAITING_APPROVAL" ? (
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleApproval("APPROVE")}
                    disabled={submittingApproval}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-2.5 px-3 rounded-xl shadow-xs transition cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Setujui & Kirim Penawaran
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApproval("REJECT")}
                    disabled={submittingApproval}
                    className="inline-flex items-center justify-center gap-1 bg-white hover:bg-red-50 text-red-600 border border-red-200 text-xs font-medium py-2.5 px-3 rounded-xl transition cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Batalkan
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-100/80 px-3.5 py-2.5 rounded-xl">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {offer.approval_status === "AUTO_APPROVED"
                      ? "Langsung deal otomatis (sesuai batas aman Anda) & stok sudah dikurangi!"
                      : sessionStatus === "APPROVED"
                        ? "Penawaran disetujui, nota terkirim ke pembeli & stok sudah dikurangi!"
                        : "Penawaran dibatalkan oleh Anda."}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
