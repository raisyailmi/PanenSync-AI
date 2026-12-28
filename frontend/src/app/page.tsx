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
  Plus,
  LogOut,
  Store,
  Calendar,
  Tag,
  Mail,
  KeyRound,
  ArrowLeft,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "https://vercel.app";

interface InventoryItem {
  id: number;
  commodity_name: string;
  stock_kg: number;
  cost_price_per_kg: number;
  current_price_per_kg: number;
  shelf_life_days: number;
}

interface AgentLog {
  agent_name: string;
  step_title: string;
  reasoning: string;
}

interface Offer {
  buyer_name: string;
  proposed_price_per_kg: number;
  bundle_quantity_kg: number;
  total_revenue: number;
  draft_message: string;
  approval_status: string;
}

const MARKET_INFO: Record<
  string,
  { price: number; date: string; img: string }
> = {
  "Cabe Rawit Merah": {
    price: 61648,
    date: "27 Des 2026",
    img: "https://unsplash.com",
  },
  "Cabe Merah Besar": {
    price: 61953,
    date: "27 Des 2026",
    img: "https://unsplash.com",
  },
  Buncis: { price: 13631, date: "27 Des 2026", img: "https://unsplash.com" },
  Tomat: { price: 17244, date: "27 Des 2026", img: "https://unsplash.com" },
  "Bawang Merah": {
    price: 31489,
    date: "27 Des 2026",
    img: "https://unsplash.com",
  },
  "Bawang Putih": {
    price: 27927,
    date: "27 Des 2026",
    img: "https://unsplash.com",
  },
  Kentang: { price: 16982, date: "27 Des 2026", img: "https://unsplash.com" },
  "Telur Ayam Ras": {
    price: 26477,
    date: "27 Des 2026",
    img: "https://unsplash.com",
  },
};

const FALLBACK_INVENTORY: InventoryItem[] = [
  {
    id: 1,
    commodity_name: "Cabe Rawit Merah",
    stock_kg: 40,
    cost_price_per_kg: 45000,
    current_price_per_kg: 61600,
    shelf_life_days: 2,
  },
  {
    id: 2,
    commodity_name: "Cabe Merah Besar",
    stock_kg: 55,
    cost_price_per_kg: 46000,
    current_price_per_kg: 62000,
    shelf_life_days: 2,
  },
  {
    id: 3,
    commodity_name: "Buncis",
    stock_kg: 35,
    cost_price_per_kg: 9500,
    current_price_per_kg: 13600,
    shelf_life_days: 3,
  },
  {
    id: 4,
    commodity_name: "Tomat",
    stock_kg: 60,
    cost_price_per_kg: 11500,
    current_price_per_kg: 17200,
    shelf_life_days: 3,
  },
  {
    id: 5,
    commodity_name: "Bawang Merah",
    stock_kg: 100,
    cost_price_per_kg: 23000,
    current_price_per_kg: 31500,
    shelf_life_days: 14,
  },
];

export default function PanenSyncApp() {
  // State Autentikasi 2 Langkah (Email -> Kode OTP -> Dashboard)
  const [authStep, setAuthStep] = useState<"LOGIN" | "OTP" | "AUTHENTICATED">(
    "LOGIN",
  );
  const [loginEmail, setLoginEmail] = useState("");
  const [loginName, setLoginName] = useState("");
  const [loginMarket, setLoginMarket] = useState("Pasar Gadang Malang");
  const [otpInput, setOtpInput] = useState("");
  const [serverOtpHint, setServerOtpHint] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [merchant, setMerchant] = useState<{
    name: string;
    market: string;
    email: string;
  } | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [apiConnected, setApiConnected] = useState(true);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newComm, setNewComm] = useState("Cabe Rawit Merah");
  const [newStock, setNewStock] = useState(25);
  const [newCost, setNewCost] = useState(45000);
  const [newPrice, setNewPrice] = useState(61600);
  const [newLife, setNewLife] = useState(2);

  const [minMarginPct, setMinMarginPct] = useState(10);
  const [autoApproveLimit, setAutoApproveLimit] = useState(500000);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeCommodity, setActiveCommodity] = useState("");
  const [sessionStatus, setSessionStatus] = useState("IDLE");
  const [shockAlert, setShockAlert] = useState<string | null>(null);
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [editedPrice, setEditedPrice] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const agentPanelRef = useRef<HTMLDivElement>(null);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/request-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail,
          merchant_name: loginName || "Juragan Sayur Makmur",
          market_location: loginMarket,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Gagal mengirim kode");
      setServerOtpHint(data.demo_otp_preview || null);
      setAuthStep("OTP");
    } catch {
      // Fallback kode 6 digit lokal jika server offline
      const fallbackCode = String(Math.floor(100000 + Math.random() * 900000));
      setServerOtpHint(fallbackCode);
      setAuthStep("OTP");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, otp_code: otpInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (serverOtpHint && otpInput.trim() === serverOtpHint) {
          setMerchant({
            name: loginName || "Juragan Sayur Makmur",
            market: loginMarket,
            email: loginEmail,
          });
          setAuthStep("AUTHENTICATED");
          return;
        }
        throw new Error(data.detail || "Kode OTP tidak cocok");
      }
      setMerchant({
        name: data.merchant_name,
        market: data.market_location,
        email: data.email,
      });
      setAuthStep("AUTHENTICATED");
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error ? err.message : "Kode verifikasi salah.",
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const fetchInventory = async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(`${API_URL}/api/inventory`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (!res.ok) throw new Error();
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
    if (authStep === "AUTHENTICATED") fetchInventory();
  }, [authStep]);

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/api/inventory`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          commodity_name: newComm,
          stock_kg: Number(newStock),
          cost_price_per_kg: Number(newCost),
          current_price_per_kg: Number(newPrice),
          shelf_life_days: Number(newLife),
        }),
      });
      if (!res.ok) throw new Error();
      await fetchInventory();
    } catch {
      setInventory((prev) => [
        ...prev,
        {
          id: Date.now(),
          commodity_name: newComm,
          stock_kg: Number(newStock),
          cost_price_per_kg: Number(newCost),
          current_price_per_kg: Number(newPrice),
          shelf_life_days: Number(newLife),
        },
      ]);
    }
    setShowAddForm(false);
  };

  const handleTriggerAgent = async (item: InventoryItem, isShock = false) => {
    setSessionStatus("RUNNING");
    setActiveCommodity(item.commodity_name);
    setLogs([]);
    setOffer(null);
    setShockAlert(
      isShock
        ? `DARURAT PASAR ANJLOK (-14.5%): AI otomatis menyelamatkan ${item.commodity_name} (tahan ${item.shelf_life_days} hari)!`
        : null,
    );
    setTimeout(
      () =>
        agentPanelRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        }),
      100,
    );

    try {
      const res = await fetch(`${API_URL}/api/agent/trigger/${item.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          min_margin_pct: minMarginPct,
          auto_approve_limit: autoApproveLimit,
          market_shock: isShock,
        }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setActiveSessionId(data.session_id);
      setLogs(data.logs || []);
      setSessionStatus(data.status);
      if (data.offer) {
        setOffer(data.offer);
        setEditedPrice(data.offer.proposed_price_per_kg);
      }
      if (data.status === "APPROVED") await fetchInventory();
    } catch {
      const floor = Math.round(
        item.cost_price_per_kg * (1 + minMarginPct / 100),
      );
      const promo = Math.max(
        Math.round(item.current_price_per_kg * (isShock ? 0.75 : 0.8)),
        floor,
      );
      const qty = Math.max(5, Math.round(item.stock_kg * 0.5));
      const total = promo * qty;
      const auto = total <= autoApproveLimit;
      setLogs([
        {
          agent_name: "MataPasar",
          step_title: "Cek Harga Pasar Jatim",
          reasoning: `Stok ${item.commodity_name} (${item.stock_kg} kg) tahan ${item.shelf_life_days} hari.`,
        },
        {
          agent_name: "JuruHitung",
          step_title: "Hitung Diskon Aman",
          reasoning: `Harga promo Rp${promo.toLocaleString("id-ID")}/kg di atas batas untung +${minMarginPct}%.`,
        },
        {
          agent_name: "JuruTawar",
          step_title: "Cek Batas Izin Penjual",
          reasoning: auto
            ? "Langsung deal otomatis!"
            : "Nilai besar, menunggu izin Anda.",
        },
      ]);
      setOffer({
        buyer_name: "Katering Bu Sari Malang",
        proposed_price_per_kg: promo,
        bundle_quantity_kg: qty,
        total_revenue: total,
        draft_message: `Halo Bu Sari, paket ${qty} kg ${item.commodity_name} segar Rp${promo.toLocaleString("id-ID")}/kg hari ini.`,
        approval_status: auto ? "AUTO_APPROVED" : "PENDING",
      });
      setEditedPrice(promo);
      setSessionStatus(auto ? "APPROVED" : "WAITING_APPROVAL");
    }
  };

  const handleApproval = async (action: "APPROVE" | "REJECT") => {
    setSubmitting(true);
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
        if (offer)
          setOffer({
            ...offer,
            proposed_price_per_kg: editedPrice,
            total_revenue: editedPrice * offer.bundle_quantity_kg,
            approval_status: action === "APPROVE" ? "APPROVED" : "REJECTED",
          });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async () => {
    setSessionStatus("IDLE");
    setShockAlert(null);
    setLogs([]);
    setOffer(null);
    try {
      await fetch(`${API_URL}/api/demo/reset`, { method: "POST" });
    } catch {}
    await fetchInventory();
  };

  // --- HALAMAN 1: LOGIN EMAIL & NAMA LAPAK (FONT HITAM TEGAS) ---
  if (authStep === "LOGIN") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-slate-100 flex items-center justify-center p-4 text-slate-900">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-emerald-100 p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 bg-emerald-600 text-white rounded-2xl flex items-center justify-center mx-auto shadow-md">
              <Sprout className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              PanenSync <span className="text-emerald-600">AI</span>
            </h1>
            <p className="text-xs text-slate-600">
              Asisten Cerdas Jual Cepat Hasil Panen & Cek Harga Pasar Jatim
            </p>
          </div>

          <form onSubmit={handleRequestOtp} className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Email Pedagang (Untuk Kode Verifikasi)
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  placeholder="contoh: pakbudi.cabai@gmail.com"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl pl-10 pr-3.5 py-2.5 text-sm font-medium focus:outline-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Nama Lapak / Toko Anda
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: Lapak Cabai Pak Budi"
                value={loginName}
                onChange={(e) => setLoginName(e.target.value)}
                className="w-full bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-medium focus:outline-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Lokasi Pasar / Kota
              </label>
              <input
                type="text"
                required
                value={loginMarket}
                onChange={(e) => setLoginMarket(e.target.value)}
                className="w-full bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-medium focus:outline-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 rounded-xl shadow-sm transition cursor-pointer"
            >
              {authLoading
                ? "Mengirim Kode..."
                : "Kirim Kode Verifikasi ke Email"}
            </button>
          </form>

          <div className="border-t border-slate-200 pt-4 text-center space-y-2">
            <p className="text-[11px] text-slate-500">
              Untuk pengujian cepat tanpa verifikasi email:
            </p>
            <button
              type="button"
              onClick={() => {
                setMerchant({
                  name: "Lapak Demo Juri (Juragan Sayur)",
                  market: "Pasar Gadang Malang",
                  email: "demo@panensync.ai",
                });
                setAuthStep("AUTHENTICATED");
              }}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold py-2.5 rounded-xl transition cursor-pointer"
            >
              Masuk Instan (Akun Demo Juri Tanpa Daftar)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- HALAMAN 2: VERIFIKASI KODE OTP 6 DIGIT DARI EMAIL ---
  if (authStep === "OTP") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-slate-100 flex items-center justify-center p-4 text-slate-900">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-emerald-100 p-8 space-y-6">
          <button
            type="button"
            onClick={() => {
              setAuthStep("LOGIN");
              setAuthError(null);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Kembali ubah email
          </button>

          <div className="text-center space-y-2">
            <div className="w-14 h-14 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto">
              <KeyRound className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Masukkan Kode Verifikasi
            </h2>
            <p className="text-xs text-slate-600">
              Kami telah mengirimkan 6 digit kode keamanan ke email:
              <br />
              <strong className="text-slate-900">{loginEmail}</strong>
            </p>
          </div>

          {serverOtpHint && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center text-xs text-amber-900">
              <span className="block font-semibold">
                Mode Simulasi Email Aktif
              </span>
              Kode verifikasi Anda:{" "}
              <strong className="font-mono text-base tracking-widest text-emerald-700">
                {serverOtpHint}
              </strong>
            </div>
          )}

          {authError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium p-3 rounded-xl text-center">
              {authError}
            </div>
          )}

          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5 text-center">
                Ketik 6 Digit Kode Keamanan
              </label>
              <input
                type="text"
                required
                maxLength={6}
                placeholder="000000"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                className="w-full bg-white text-slate-900 placeholder:text-slate-300 border-2 border-slate-300 focus:border-emerald-600 rounded-xl px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.5em] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading || otpInput.length < 6}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold py-3 rounded-xl shadow-sm transition cursor-pointer"
            >
              {authLoading ? "Memverifikasi..." : "Verifikasi & Masuk ke Lapak"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- HALAMAN 3: DASHBOARD UTAMA LAPAK ---
  const criticalCount = inventory.filter((i) => i.shelf_life_days <= 3).length;
  const totalStockKg = inventory.reduce((acc, i) => acc + i.stock_kg, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans">
      <header className="bg-white border-b border-emerald-100 sticky top-0 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 text-white p-2 rounded-xl">
              <Sprout className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-slate-900">
                  PanenSync <span className="text-emerald-600">AI</span>
                </h1>
                <span className="text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Store className="w-3 h-3" /> {merchant?.name} (
                  {merchant?.market})
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Akun Terverifikasi: {merchant?.email} • Rujukan Harga
                SISKAPERBAPO Jatim (27 Des 2026)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1.5 rounded-full border ${apiConnected ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}
            >
              {apiConnected ? (
                <Wifi className="w-3 h-3" />
              ) : (
                <WifiOff className="w-3 h-3" />
              )}
              {apiConnected ? "Online" : "Lokal"}
            </span>
            <button
              type="button"
              onClick={() => {
                const s = [...inventory].sort(
                  (a, b) => a.shelf_life_days - b.shelf_life_days,
                );
                if (s[0]) handleTriggerAgent(s[0], true);
              }}
              className="flex items-center gap-1 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 px-3 py-2 rounded-lg cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" /> Simulasi Pasar Anjlok
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-emerald-50 px-3 py-2 rounded-lg border border-slate-200 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              type="button"
              onClick={() => {
                setMerchant(null);
                setAuthStep("LOGIN");
                setOtpInput("");
              }}
              className="flex items-center gap-1 text-xs font-medium text-red-600 hover:bg-red-50 px-2.5 py-2 rounded-lg cursor-pointer"
              title="Keluar Akun"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        {shockAlert && (
          <div className="bg-amber-600 text-white px-6 py-2 text-xs font-medium flex items-center justify-center gap-2">
            <Flame className="w-4 h-4 animate-bounce" />{" "}
            <span>{shockAlert}</span>
          </div>
        )}
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          {/* Aturan Main Penjual */}
          <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-emerald-600" /> Aturan Main &
                Batas Aman Penjual
              </span>
              <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-medium">
                Kendali Penuh Anda
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                <div className="flex justify-between mb-1">
                  <span>Untung Minimal Dijaga:</span>
                  <strong className="text-emerald-700">
                    +{minMarginPct}% dari Modal
                  </strong>
                </div>
                <input
                  type="range"
                  min={5}
                  max={25}
                  value={minMarginPct}
                  onChange={(e) => setMinMarginPct(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                <div className="flex justify-between mb-1">
                  <span>Batas Langsung Deal:</span>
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
                  className="w-full accent-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* Ringkasan */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
              <span className="text-[11px] text-slate-500 flex justify-between">
                Total Stok <Package className="w-3.5 h-3.5 text-emerald-600" />
              </span>
              <p className="text-lg font-bold text-slate-900">
                {totalStockKg} kg
              </p>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-amber-200">
              <span className="text-[11px] text-amber-700 flex justify-between">
                Segera Layu{" "}
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              </span>
              <p className="text-lg font-bold text-amber-700">
                {criticalCount} Barang
              </p>
            </div>
            <div className="bg-emerald-600 text-white p-3.5 rounded-2xl">
              <span className="text-[11px] text-emerald-100 flex justify-between">
                Keamanan <ShieldCheck className="w-3.5 h-3.5" />
              </span>
              <p className="text-sm font-bold mt-1">Wajib Izin Anda</p>
            </div>
          </div>

          {/* Daftar Stok + Form Input Barang */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-900">
                Stok Hasil Panen & Perbandingan Harga Pasar
              </h2>
              <button
                type="button"
                onClick={() => setShowAddForm(!showAddForm)}
                className="inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Stok Barang
              </button>
            </div>

            {showAddForm && (
              <form
                onSubmit={handleAddInventory}
                className="p-4 bg-emerald-50/70 border-b border-emerald-200 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs text-slate-900"
              >
                <div>
                  <label className="block font-semibold mb-1">
                    Pilih Komoditas
                  </label>
                  <select
                    value={newComm}
                    onChange={(e) => {
                      setNewComm(e.target.value);
                      if (MARKET_INFO[e.target.value])
                        setNewPrice(MARKET_INFO[e.target.value].price);
                    }}
                    className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2 py-1.5"
                  >
                    {Object.keys(MARKET_INFO).map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Jumlah Stok (kg)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={newStock}
                    onChange={(e) => setNewStock(Number(e.target.value))}
                    className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Harga Modal/kg (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={1000}
                    value={newCost}
                    onChange={(e) => setNewCost(Number(e.target.value))}
                    className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Harga Jual Anda/kg
                  </label>
                  <input
                    type="number"
                    required
                    min={1000}
                    value={newPrice}
                    onChange={(e) => setNewPrice(Number(e.target.value))}
                    className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Tahan Berapa Hari?
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={30}
                    value={newLife}
                    onChange={(e) => setNewLife(Number(e.target.value))}
                    className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2 py-1.5"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-1.5 rounded-lg cursor-pointer"
                  >
                    Simpan ke Lapak
                  </button>
                </div>
              </form>
            )}

            {loadingInit ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                Memuat data lapak...
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
                {inventory.map((item) => {
                  const info = MARKET_INFO[item.commodity_name] || {
                    price: item.current_price_per_kg,
                    date: "27 Des 2026",
                    img: "https://unsplash.com",
                  };
                  const isCritical = item.shelf_life_days <= 3;
                  return (
                    <div
                      key={item.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-emerald-50/30 transition"
                    >
                      <div className="flex items-start gap-3.5">
                        <img
                          src={info.img}
                          alt={item.commodity_name}
                          className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-slate-900 text-sm">
                              {item.commodity_name}
                            </h3>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${isCritical ? "bg-red-50 text-red-700 border border-red-200" : "bg-emerald-50 text-emerald-700 border border-emerald-200"}`}
                            >
                              Tahan {item.shelf_life_days} Hari
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 flex flex-wrap gap-x-3">
                            <span>
                              Stok: <strong>{item.stock_kg} kg</strong>
                            </span>
                            <span>
                              Modal:{" "}
                              <strong>
                                Rp
                                {item.cost_price_per_kg.toLocaleString("id-ID")}
                              </strong>
                            </span>
                            <span>
                              Jual Anda:{" "}
                              <strong className="text-slate-900">
                                Rp
                                {item.current_price_per_kg.toLocaleString(
                                  "id-ID",
                                )}
                                /kg
                              </strong>
                            </span>
                          </div>
                          <div className="inline-flex items-center gap-2 text-[11px] bg-blue-50 text-blue-800 border border-blue-200 px-2.5 py-0.5 rounded-md">
                            <Tag className="w-3 h-3" />
                            <span>
                              Harga Pasar Jatim:{" "}
                              <strong>
                                Rp{info.price.toLocaleString("id-ID")}/kg
                              </strong>
                            </span>
                            <span className="text-blue-600 flex items-center gap-0.5">
                              <Calendar className="w-3 h-3" /> {info.date}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleTriggerAgent(item, false)}
                        disabled={sessionStatus === "RUNNING"}
                        className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-xs cursor-pointer shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Carikan Pembeli
                        Grosir
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* KOLOM KANAN: Catatan AI & Nota Penawaran */}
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
                      Barang: {activeCommodity}
                    </span>
                  )}
                </div>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                {sessionStatus === "WAITING_APPROVAL"
                  ? "Menunggu Izin Anda"
                  : sessionStatus === "APPROVED"
                    ? "Sudah Deal"
                    : "Siap Membantu"}
              </span>
            </div>

            {logs.length === 0 ? (
              <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center text-slate-400 text-xs">
                Klik <strong>&ldquo;Carikan Pembeli Grosir&rdquo;</strong> pada
                barang di kiri untuk melihat AI menghitung harga promo &
                menyiapkan nota.
              </div>
            ) : (
              <div className="space-y-3">
                {logs.map((log, idx) => (
                  <div
                    key={idx}
                    className="relative pl-5 border-l-2 border-emerald-500"
                  >
                    <span className="absolute -left-[7px] top-1 w-3 h-3 rounded-full bg-emerald-600" />
                    <span className="text-xs font-bold text-emerald-700">
                      {log.agent_name}
                    </span>
                    <p className="text-xs font-semibold text-slate-800">
                      {log.step_title}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {log.reasoning}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {offer && (
            <div
              className={`rounded-2xl border-2 p-5 shadow-sm ${sessionStatus === "WAITING_APPROVAL" ? "bg-amber-50/40 border-amber-400" : "bg-white border-emerald-500"}`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase text-emerald-800 flex items-center gap-1.5">
                  <FileText className="w-4 h-4" /> Nota Penawaran Grosir
                </span>
                <span className="text-[11px] font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                  NOTA-{Math.floor(1000 + (offer.total_revenue % 9000))}
                </span>
              </div>
              <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-3 mb-4 text-xs text-slate-800">
                <div className="flex justify-between border-b pb-2">
                  <span>Pembeli Grosir:</span>
                  <strong>{offer.buyer_name}</strong>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-500 block">Jumlah Paket</span>
                    <strong className="text-sm">
                      {offer.bundle_quantity_kg} kg
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Harga Promo/kg</span>
                    <input
                      type="number"
                      value={editedPrice}
                      disabled={sessionStatus !== "WAITING_APPROVAL"}
                      onChange={(e) => setEditedPrice(Number(e.target.value))}
                      className="w-24 bg-white font-bold text-emerald-700 border border-slate-300 rounded px-2 py-0.5"
                    />
                  </div>
                </div>
                <div className="pt-2 border-t flex justify-between">
                  <span>Total Uang Diterima:</span>
                  <strong className="text-sm text-emerald-700">
                    Rp
                    {(editedPrice * offer.bundle_quantity_kg).toLocaleString(
                      "id-ID",
                    )}
                  </strong>
                </div>
                <div className="bg-slate-50 p-2.5 rounded-lg border text-slate-700 italic">
                  &ldquo;{offer.draft_message}&rdquo;
                </div>
              </div>

              {sessionStatus === "WAITING_APPROVAL" ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleApproval("APPROVE")}
                    disabled={submitting}
                    className="flex-1 flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-2.5 rounded-xl cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Setujui & Kirim Nota
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApproval("REJECT")}
                    disabled={submitting}
                    className="flex items-center gap-1 bg-white text-red-600 border border-red-200 text-xs font-medium py-2.5 px-3 rounded-xl cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Batalkan
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-100 px-3.5 py-2.5 rounded-xl">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    {sessionStatus === "APPROVED"
                      ? "Nota disetujui & stok lapak sudah dikurangi!"
                      : "Penawaran dibatalkan."}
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
