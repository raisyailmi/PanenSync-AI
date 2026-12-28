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
  Camera,
  ChevronRight,
  Pencil,
  Trash2,
  Check,
} from "lucide-react";
import {
  InventoryItem,
  AgentLog,
  Offer,
  PricePoint,
  VisionReport,
  DEFAULT_HISTORY,
  FALLBACK_INVENTORY,
} from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "https://vercel.app";

function CommodityImage({ name }: { name: string }) {
  const lower = name.toLowerCase();
  const emoji =
    lower.includes("rawit") || lower.includes("cabe")
      ? "🌶️"
      : lower.includes("buncis")
        ? "🫛"
        : lower.includes("tomat")
          ? "🍅"
          : lower.includes("bawang putih")
            ? "🧄"
            : lower.includes("bawang")
              ? "🧅"
              : lower.includes("kentang")
                ? "🥔"
                : "🥚";

  return (
    <div className="w-16 h-16 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-3xl shrink-0">
      {emoji}
    </div>
  );
}

export default function PanenSyncApp() {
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
    isDemo: boolean;
  } | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [marketHistory, setMarketHistory] =
    useState<Record<string, PricePoint[]>>(DEFAULT_HISTORY);
  const [selectedDates, setSelectedDates] = useState<Record<number, string>>(
    {},
  );
  const [loadingInit, setLoadingInit] = useState(true);
  const [apiConnected, setApiConnected] = useState(true);

  const [viewMode, setViewMode] = useState<"DASHBOARD" | "CRITICAL_DETAIL">(
    "DASHBOARD",
  );
  const [analyzingPhotoId, setAnalyzingPhotoId] = useState<number | null>(null);
  const [visionReports, setVisionReports] = useState<
    Record<number, VisionReport>
  >({});

  // Form Tambah Barang Baru
  const [showAddForm, setShowAddForm] = useState(false);
  const [newComm, setNewComm] = useState("Cabe Rawit Merah");
  const [newStock, setNewStock] = useState(25);
  const [newCost, setNewCost] = useState(45000);
  const [newPrice, setNewPrice] = useState(61600);
  const [newLife, setNewLife] = useState(2);

  // State Edit Barang Inline
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editStock, setEditStock] = useState(0);
  const [editCost, setEditCost] = useState(0);
  const [editPrice, setEditPrice] = useState(0);
  const [editLife, setEditLife] = useState(2);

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
      setServerOtpHint(String(Math.floor(100000 + Math.random() * 900000)));
      setAuthStep("OTP");
    } finally {
      setAuthLoading(false);
    }
  };

  const enterAsRealMerchant = (name: string, market: string, email: string) => {
    setMerchant({ name, market, email, isDemo: false });
    // Pedagang baru mulai dari lapak kosong & form input otomatis terbuka!
    setInventory([]);
    setShowAddForm(true);
    setLoadingInit(false);
    setAuthStep("AUTHENTICATED");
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
          enterAsRealMerchant(
            loginName || "Juragan Sayur Makmur",
            loginMarket,
            loginEmail,
          );
          return;
        }
        throw new Error(data.detail || "Kode OTP tidak cocok");
      }
      enterAsRealMerchant(data.merchant_name, data.market_location, data.email);
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error ? err.message : "Kode verifikasi salah.",
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const fetchInventoryAndHistory = async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      const [invRes, histRes] = await Promise.all([
        fetch(`${API_URL}/api/inventory`, { signal: controller.signal }),
        fetch(`${API_URL}/api/market-history`, {
          signal: controller.signal,
        }).catch(() => null),
      ]);
      clearTimeout(timeoutId);
      if (!invRes.ok) throw new Error();
      const invData = await invRes.json();
      setInventory(invData.length > 0 ? invData : FALLBACK_INVENTORY);
      if (histRes && histRes.ok) {
        const histData = await histRes.json();
        if (Object.keys(histData).length > 0) setMarketHistory(histData);
      }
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
    if (authStep === "AUTHENTICATED" && merchant?.isDemo) {
      fetchInventoryAndHistory();
    }
  }, [authStep, merchant?.isDemo]);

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
      const created = await res.json();
      setInventory((prev) => [...prev, created]);
      setApiConnected(true);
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
          freshness_score: 0.9,
        },
      ]);
    }
    setShowAddForm(false);
  };

  const startEditItem = (item: InventoryItem) => {
    setEditingId(item.id);
    setEditStock(item.stock_kg);
    setEditCost(item.cost_price_per_kg);
    setEditPrice(item.current_price_per_kg);
    setEditLife(item.shelf_life_days);
  };

  const handleSaveEdit = async (id: number) => {
    try {
      const res = await fetch(`${API_URL}/api/inventory/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stock_kg: Number(editStock),
          cost_price_per_kg: Number(editCost),
          current_price_per_kg: Number(editPrice),
          shelf_life_days: Number(editLife),
        }),
      });
      if (!res.ok) throw new Error();
    } catch {}
    setInventory((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              stock_kg: Number(editStock),
              cost_price_per_kg: Number(editCost),
              current_price_per_kg: Number(editPrice),
              shelf_life_days: Number(editLife),
            }
          : item,
      ),
    );
    setEditingId(null);
  };

  const handleDeleteItem = async (id: number) => {
    try {
      await fetch(`${API_URL}/api/inventory/${id}`, { method: "DELETE" });
    } catch {}
    setInventory((prev) => prev.filter((item) => item.id !== id));
  };

  const handlePhotoUpload = async (item: InventoryItem, file: File) => {
    setAnalyzingPhotoId(item.id);
    const reader = new FileReader();
    reader.onload = async () => {
      const base64Str = reader.result as string;
      try {
        const res = await fetch(
          `${API_URL}/api/inventory/${item.id}/analyze-photo`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image_base64: base64Str }),
          },
        );
        if (!res.ok) throw new Error();
        const data = await res.json();
        setVisionReports((prev) => ({
          ...prev,
          [item.id]: {
            commodity_name: item.commodity_name,
            estimated_shelf_life_days: data.estimated_shelf_life_days,
            freshness_percent: data.freshness_percent,
            condition_summary: data.condition_summary,
            preview_url: base64Str,
          },
        }));
        setInventory((prev) =>
          prev.map((inv) =>
            inv.id === item.id
              ? {
                  ...inv,
                  shelf_life_days: data.estimated_shelf_life_days,
                  freshness_score: data.freshness_percent / 100,
                }
              : inv,
          ),
        );
      } catch {
        const estDays = item.shelf_life_days > 2 ? 2 : 1;
        setVisionReports((prev) => ({
          ...prev,
          [item.id]: {
            commodity_name: item.commodity_name,
            estimated_shelf_life_days: estDays,
            freshness_percent: estDays === 1 ? 65 : 76,
            condition_summary: `Terdeteksi penurunan kesegaran visual pada ${item.commodity_name}. Layak jual maksimal ${estDays} hari lagi.`,
            preview_url: base64Str,
          },
        }));
        setInventory((prev) =>
          prev.map((inv) =>
            inv.id === item.id
              ? {
                  ...inv,
                  shelf_life_days: estDays,
                  freshness_score: estDays === 1 ? 0.65 : 0.76,
                }
              : inv,
          ),
        );
      } finally {
        setAnalyzingPhotoId(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleTriggerAgent = async (item: InventoryItem, isShock = false) => {
    setViewMode("DASHBOARD");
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
      if (data.status === "APPROVED") {
        setInventory((prev) =>
          prev.map((inv) =>
            inv.id === item.id
              ? {
                  ...inv,
                  stock_kg: Math.max(
                    0,
                    inv.stock_kg - (data.offer?.bundle_quantity_kg || 0),
                  ),
                }
              : inv,
          ),
        );
      }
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
      if (auto) {
        setInventory((prev) =>
          prev.map((inv) =>
            inv.id === item.id
              ? { ...inv, stock_kg: Math.max(0, inv.stock_kg - qty) }
              : inv,
          ),
        );
      }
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
        if (action === "APPROVE" && offer) {
          setInventory((prev) =>
            prev.map((inv) =>
              inv.commodity_name === activeCommodity
                ? {
                    ...inv,
                    stock_kg: Math.max(
                      0,
                      inv.stock_kg - offer.bundle_quantity_kg,
                    ),
                  }
                : inv,
            ),
          );
        }
      } else {
        setSessionStatus(action === "APPROVE" ? "APPROVED" : "REJECTED");
        if (offer) {
          setOffer({
            ...offer,
            proposed_price_per_kg: editedPrice,
            total_revenue: editedPrice * offer.bundle_quantity_kg,
            approval_status: action === "APPROVE" ? "APPROVED" : "REJECTED",
          });
          if (action === "APPROVE") {
            setInventory((prev) =>
              prev.map((inv) =>
                inv.commodity_name === activeCommodity
                  ? {
                      ...inv,
                      stock_kg: Math.max(
                        0,
                        inv.stock_kg - offer.bundle_quantity_kg,
                      ),
                    }
                  : inv,
              ),
            );
          }
        }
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
    setSelectedDates({});
    setVisionReports({});
    setViewMode("DASHBOARD");
    if (merchant?.isDemo) {
      try {
        await fetch(`${API_URL}/api/demo/reset`, { method: "POST" });
      } catch {}
      await fetchInventoryAndHistory();
    } else {
      setInventory([]);
      setShowAddForm(true);
    }
  };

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
                Email Pedagang (Mulai dari Lapak Kosong Asli)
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
              Untuk pengujian cepat dengan data stok contoh:
            </p>
            <button
              type="button"
              onClick={() => {
                setMerchant({
                  name: "Lapak Demo Juri (Juragan Sayur)",
                  market: "Pasar Gadang Malang",
                  email: "demo@panensync.ai",
                  isDemo: true,
                });
                setAuthStep("AUTHENTICATED");
              }}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold py-2.5 rounded-xl transition cursor-pointer"
            >
              Masuk Instan (Akun Demo Juri Siap Uji)
            </button>
          </div>
        </div>
      </div>
    );
  }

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
              Kode 6 digit dikirim ke:
              <br />
              <strong className="text-slate-900">{loginEmail}</strong>
            </p>
          </div>
          {serverOtpHint && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center text-xs text-amber-900">
              <span className="block font-semibold">
                Mode Simulasi Email Aktif
              </span>
              Kode Anda:{" "}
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
            <input
              type="text"
              required
              maxLength={6}
              placeholder="000000"
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
              className="w-full bg-white text-slate-900 placeholder:text-slate-300 border-2 border-slate-300 focus:border-emerald-600 rounded-xl px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.5em] focus:outline-none"
            />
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

  const criticalItems = inventory.filter((i) => i.shelf_life_days <= 3);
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
                Akun: {merchant?.email} • Dataset Historis SISKAPERBAPO Jatim
                (21–27 Des 2026)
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
            {inventory.length > 0 && (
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
            )}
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

      {viewMode === "CRITICAL_DETAIL" ? (
        <main className="max-w-5xl mx-auto px-6 py-8 space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewMode("DASHBOARD")}
              className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-emerald-700 bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-xs cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Kembali ke Dashboard Lapak
            </button>
            <span className="text-xs font-semibold bg-amber-100 text-amber-800 px-3 py-1.5 rounded-full">
              Prioritas Penjualan Hari Ini: {criticalItems.length} Barang
            </span>
          </div>

          <div className="bg-white rounded-3xl border border-amber-200 p-6 shadow-xs space-y-2">
            <div className="flex items-center gap-2 text-amber-700">
              <AlertTriangle className="w-6 h-6" />
              <h2 className="text-xl font-bold text-slate-900">
                Detail Stok Segera Layu & Cek Kondisi Foto AI
              </h2>
            </div>
            <p className="text-xs text-slate-600">
              Barang di bawah ini memiliki sisa daya tahan{" "}
              <strong>3 hari atau kurang</strong>. Unggah atau potret foto stok
              nyata agar <strong>Asisten AI Vision</strong> menghitung ulang
              sisa hari layak jualnya.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {criticalItems.map((item) => {
              const report = visionReports[item.id];
              const freshPct = report
                ? report.freshness_percent
                : Math.round((item.freshness_score || 0.78) * 100);
              const potentialLoss = item.stock_kg * item.cost_price_per_kg;

              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {report?.preview_url ? (
                          <img
                            src={report.preview_url}
                            alt={item.commodity_name}
                            className="w-16 h-16 rounded-xl object-cover border-2 border-emerald-500"
                          />
                        ) : (
                          <CommodityImage name={item.commodity_name} />
                        )}
                        <div>
                          <h3 className="font-bold text-base text-slate-900">
                            {item.commodity_name}
                          </h3>
                          <span className="inline-block mt-1 text-xs font-bold bg-red-50 text-red-700 border border-red-200 px-2.5 py-0.5 rounded-full">
                            Layak Jual: {item.shelf_life_days} Hari Lagi
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-slate-400 block">
                          Kesegaran Visual
                        </span>
                        <strong className="text-lg text-emerald-700">
                          {freshPct}%
                        </strong>
                      </div>
                    </div>

                    <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Sisa Stok:</span>
                        <strong className="text-slate-900">
                          {item.stock_kg} kg
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">
                          Risiko Rugi Modal:
                        </span>
                        <strong className="text-red-600">
                          Rp{potentialLoss.toLocaleString("id-ID")}
                        </strong>
                      </div>
                      <div className="pt-2 border-t border-slate-200/70">
                        <span className="text-[11px] font-semibold text-slate-700 block mb-0.5">
                          Catatan Kondisi Fisik:
                        </span>
                        <p className="text-slate-600">
                          {report
                            ? report.condition_summary
                            : `Kulit/daun ${item.commodity_name} mulai menurun kesegarannya. Segera tawarkan paket grosir.`}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                    <label className="flex-1 inline-flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold py-2.5 px-3 rounded-xl cursor-pointer">
                      <Camera className="w-4 h-4" />
                      {analyzingPhotoId === item.id
                        ? "AI Menganalisis..."
                        : "Foto / Upload Cek AI"}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        disabled={analyzingPhotoId === item.id}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handlePhotoUpload(item, f);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleTriggerAgent(item, false)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-2.5 px-3 rounded-xl cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" /> Carikan Pembeli
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </main>
      ) : (
        <main className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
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
                    onChange={(e) =>
                      setAutoApproveLimit(Number(e.target.value))
                    }
                    className="w-full accent-emerald-600"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
                <span className="text-[11px] text-slate-500 flex justify-between">
                  Total Stok{" "}
                  <Package className="w-3.5 h-3.5 text-emerald-600" />
                </span>
                <p className="text-lg font-bold text-slate-900">
                  {totalStockKg} kg
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  criticalItems.length > 0 && setViewMode("CRITICAL_DETAIL")
                }
                className="text-left bg-amber-50/70 hover:bg-amber-100/80 p-3.5 rounded-2xl border-2 border-amber-300 transition cursor-pointer group"
              >
                <span className="text-[11px] text-amber-800 font-semibold flex justify-between items-center">
                  Segera Layu{" "}
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                </span>
                <div className="flex items-center justify-between mt-0.5">
                  <p className="text-lg font-bold text-amber-800">
                    {criticalItems.length} Barang
                  </p>
                  {criticalItems.length > 0 && (
                    <span className="inline-flex items-center text-[10px] font-bold text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded-full">
                      Detail <ChevronRight className="w-3 h-3" />
                    </span>
                  )}
                </div>
              </button>
              <div className="bg-emerald-600 text-white p-3.5 rounded-2xl">
                <span className="text-[11px] text-emerald-100 flex justify-between">
                  Keamanan <ShieldCheck className="w-3.5 h-3.5" />
                </span>
                <p className="text-sm font-bold mt-1">Wajib Izin Anda</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
                <h2 className="font-bold text-sm text-slate-900">
                  Stok Hasil Panen Lapak Anda
                </h2>
                <div className="flex items-center gap-2">
                  {inventory.length === 0 && (
                    <button
                      type="button"
                      onClick={fetchInventoryAndHistory}
                      className="text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg cursor-pointer"
                    >
                      Isi Contoh Data Pasar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAddForm(!showAddForm)}
                    className="inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Stok Barang
                  </button>
                </div>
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
                        const h = marketHistory[e.target.value];
                        if (h?.length) setNewPrice(h[h.length - 1].price);
                      }}
                      className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2 py-1.5"
                    >
                      {Object.keys(DEFAULT_HISTORY).map((k) => (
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
              ) : inventory.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <p className="text-sm font-bold text-slate-800">
                    Lapak Anda Masih Kosong (0 Barang)
                  </p>
                  <p className="text-xs text-slate-500">
                    Silakan isi form hijau di atas untuk menambahkan stok hasil
                    panen Anda yang sebenarnya, atau klik{" "}
                    <strong>&ldquo;Isi Contoh Data Pasar&rdquo;</strong> untuk
                    simulasi cepat.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                  {inventory.map((item) => {
                    const series = marketHistory[item.commodity_name] ||
                      DEFAULT_HISTORY[item.commodity_name] || [
                        {
                          date: "2026-12-27",
                          price: item.current_price_per_kg,
                        },
                      ];
                    const activeDate =
                      selectedDates[item.id] || series[series.length - 1].date;
                    const activePoint =
                      series.find((p) => p.date === activeDate) ||
                      series[series.length - 1];
                    const isCritical = item.shelf_life_days <= 3;
                    const report = visionReports[item.id];
                    const isEditing = editingId === item.id;

                    return (
                      <div
                        key={item.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-emerald-50/30 transition"
                      >
                        <div className="flex items-start gap-3.5 flex-1">
                          {report?.preview_url ? (
                            <img
                              src={report.preview_url}
                              alt={item.commodity_name}
                              className="w-16 h-16 rounded-xl object-cover border-2 border-emerald-500 shrink-0"
                            />
                          ) : (
                            <CommodityImage name={item.commodity_name} />
                          )}
                          <div className="space-y-1.5 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-bold text-slate-900 text-sm">
                                {item.commodity_name}
                              </h3>
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${isCritical ? "bg-red-50 text-red-700 border border-red-200" : "bg-emerald-50 text-emerald-700 border border-emerald-200"}`}
                              >
                                Tahan {item.shelf_life_days} Hari
                              </span>
                              {/* Tombol Edit & Hapus Stok */}
                              {!isEditing && (
                                <div className="inline-flex items-center gap-1 ml-1">
                                  <button
                                    type="button"
                                    onClick={() => startEditItem(item)}
                                    className="p-1 text-slate-400 hover:text-emerald-700 rounded cursor-pointer"
                                    title="Ubah Stok & Harga"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteItem(item.id)}
                                    className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                                    title="Hapus Barang"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {isEditing ? (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-[11px] text-slate-900">
                                <div>
                                  <span className="block text-slate-500">
                                    Stok (kg)
                                  </span>
                                  <input
                                    type="number"
                                    value={editStock}
                                    onChange={(e) =>
                                      setEditStock(Number(e.target.value))
                                    }
                                    className="w-full bg-white border border-slate-300 rounded px-1.5 py-1 font-bold"
                                  />
                                </div>
                                <div>
                                  <span className="block text-slate-500">
                                    Modal/kg
                                  </span>
                                  <input
                                    type="number"
                                    value={editCost}
                                    onChange={(e) =>
                                      setEditCost(Number(e.target.value))
                                    }
                                    className="w-full bg-white border border-slate-300 rounded px-1.5 py-1 font-bold"
                                  />
                                </div>
                                <div>
                                  <span className="block text-slate-500">
                                    Jual/kg
                                  </span>
                                  <input
                                    type="number"
                                    value={editPrice}
                                    onChange={(e) =>
                                      setEditPrice(Number(e.target.value))
                                    }
                                    className="w-full bg-white border border-slate-300 rounded px-1.5 py-1 font-bold"
                                  />
                                </div>
                                <div>
                                  <span className="block text-slate-500">
                                    Tahan (Hari)
                                  </span>
                                  <input
                                    type="number"
                                    value={editLife}
                                    onChange={(e) =>
                                      setEditLife(Number(e.target.value))
                                    }
                                    className="w-full bg-white border border-slate-300 rounded px-1.5 py-1 font-bold"
                                  />
                                </div>
                                <div className="col-span-2 sm:col-span-4 flex justify-end gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    className="px-2.5 py-1 text-slate-600 hover:bg-slate-200 rounded"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveEdit(item.id)}
                                    className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-600 text-white font-semibold rounded cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" /> Simpan
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="text-xs text-slate-600 flex flex-wrap gap-x-3">
                                <span>
                                  Stok: <strong>{item.stock_kg} kg</strong>
                                </span>
                                <span>
                                  Modal:{" "}
                                  <strong>
                                    Rp
                                    {item.cost_price_per_kg.toLocaleString(
                                      "id-ID",
                                    )}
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
                            )}

                            {report && (
                              <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                Foto AI ({report.freshness_percent}% segar):{" "}
                                {report.condition_summary}
                              </p>
                            )}

                            <div className="inline-flex items-center gap-2 text-[11px] bg-blue-50 text-blue-900 border border-blue-200 px-2.5 py-1 rounded-lg flex-wrap">
                              <Tag className="w-3 h-3 text-blue-600 shrink-0" />
                              <span>
                                Harga Pasar Jatim:{" "}
                                <strong>
                                  Rp{activePoint.price.toLocaleString("id-ID")}
                                  /kg
                                </strong>
                              </span>
                              <label className="inline-flex items-center gap-1 bg-white border border-blue-300 rounded px-1.5 py-0.5 text-blue-800 font-semibold cursor-pointer">
                                <Calendar className="w-3 h-3 text-blue-600" />
                                <select
                                  aria-label="Pilih tanggal"
                                  value={activeDate}
                                  onChange={(e) =>
                                    setSelectedDates((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  className="bg-transparent text-blue-900 font-semibold text-[11px] focus:outline-none cursor-pointer"
                                >
                                  {series.map((pt) => (
                                    <option key={pt.date} value={pt.date}>
                                      {pt.date}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>
                          </div>
                        </div>

                        <div className="flex sm:flex-col gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleTriggerAgent(item, false)}
                            disabled={sessionStatus === "RUNNING"}
                            className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3.5 py-2 rounded-xl shadow-xs cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" /> Carikan Pembeli
                          </button>
                          <label className="inline-flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-[11px] font-semibold px-3 py-1.5 rounded-xl cursor-pointer transition">
                            <Camera className="w-3.5 h-3.5" />
                            {analyzingPhotoId === item.id
                              ? "Menganalisis..."
                              : "Cek Foto Stok"}
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              className="hidden"
                              disabled={analyzingPhotoId === item.id}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handlePhotoUpload(item, f);
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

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
                  Tambahkan atau ubah stok barang Anda di kiri, lalu klik{" "}
                  <strong>&ldquo;Carikan Pembeli&rdquo;</strong> untuk melihat
                  AI menghitung harga promo & menyiapkan nota.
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
                      <span className="text-slate-500 block">
                        Harga Promo/kg
                      </span>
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
      )}
    </div>
  );
}
