"use client";

import React, { useRef, useState } from "react";
import { ArrowLeft, Camera, ChevronRight, Sprout } from "lucide-react";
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

type SessionStatus = "RUNNING" | "WAITING_APPROVAL" | "APPROVED" | "REJECTED";

// Satu pencarian pembeli untuk satu barang.
interface Session {
  id: string | null; // null = hitungan lokal karena server tidak terjangkau
  status: SessionStatus;
  isShock: boolean;
  logs: AgentLog[];
  offer: Offer | null;
  price: number;
  error: string | null;
}

interface StockValues {
  stock_kg: number;
  cost_price_per_kg: number;
  current_price_per_kg: number;
  shelf_life_days: number;
}

const STOCK_FIELDS: {
  key: keyof StockValues;
  label: string;
  min: number;
  max?: number;
  format: (n: number) => string;
}[] = [
  { key: "stock_kg", label: "Stok (kg)", min: 0, format: (n) => `${num(n)} kg` },
  {
    key: "cost_price_per_kg",
    label: "Modal per kg",
    min: 1000,
    format: (n) => rp(n),
  },
  {
    key: "current_price_per_kg",
    label: "Harga jual per kg",
    min: 1000,
    format: (n) => rp(n),
  },
  {
    key: "shelf_life_days",
    label: "Tahan (hari)",
    min: 1,
    max: 30,
    format: (n) => `${n} hari`,
  },
];

const NEW_STOCK: StockValues = {
  stock_kg: 25,
  cost_price_per_kg: 45000,
  current_price_per_kg: 61600,
  shelf_life_days: 2,
};

const INPUT =
  "h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none disabled:bg-neutral-100";
const BUTTON =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50";
const PRIMARY = `${BUTTON} bg-emerald-700 text-white hover:bg-emerald-800`;
const SECONDARY = `${BUTTON} bg-neutral-100 text-neutral-900 hover:bg-neutral-200`;
const DANGER = `${BUTTON} bg-red-700 text-white hover:bg-red-800`;
const CARD = "rounded-xl bg-white";

function num(n: number) {
  return n.toLocaleString("id-ID");
}

function rp(n: number) {
  return `Rp${num(Math.round(n))}`;
}

function shortDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

function commodityEmoji(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes("cabe")) return "🌶️";
  if (lower.includes("buncis")) return "🫛";
  if (lower.includes("tomat")) return "🍅";
  if (lower.includes("bawang putih")) return "🧄";
  if (lower.includes("bawang")) return "🧅";
  if (lower.includes("kentang")) return "🥔";
  if (lower.includes("telur")) return "🥚";
  return "🥬";
}

function CommodityImage({
  name,
  photo,
  size,
}: {
  name: string;
  photo?: string;
  size: "sm" | "lg";
}) {
  const box = size === "sm" ? "size-10 text-xl" : "size-18 text-4xl";
  if (photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- foto lokal (data URL)
      <img
        src={photo}
        alt={`Foto ${name}`}
        className={`${box} shrink-0 rounded-lg object-cover`}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`${box} flex shrink-0 items-center justify-center rounded-lg bg-neutral-100`}
    >
      {commodityEmoji(name)}
    </span>
  );
}

// Satu-satunya bentuk "sedang memuat" di aplikasi, dipakai di daftar stok dan langkah AI.
function SkeletonRows({ count }: { count: number }) {
  return (
    <div role="status" aria-label="Memuat" className="animate-pulse">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex h-18 flex-col justify-center gap-2">
          <div className="h-4 w-2/5 rounded bg-neutral-200" />
          <div className="h-3 w-4/5 rounded bg-neutral-200" />
        </div>
      ))}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-neutral-600">{label}</span>
      {children}
    </label>
  );
}

function StockInputs({
  values,
  onChange,
}: {
  values: StockValues;
  onChange: (values: StockValues) => void;
}) {
  return STOCK_FIELDS.map((f) => (
    <Field key={f.key} label={f.label}>
      <input
        type="number"
        required
        min={f.min}
        max={f.max}
        step={f.key === "shelf_life_days" ? 1 : "any"}
        value={values[f.key]}
        onChange={(e) =>
          onChange({ ...values, [f.key]: Number(e.target.value) })
        }
        className={INPUT}
      />
    </Field>
  ));
}

function AuthCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4 text-neutral-900">
      <div className={`${CARD} w-full max-w-sm space-y-5 p-6`}>
        <p className="flex items-center gap-2 font-semibold">
          <Sprout className="size-5 text-emerald-700" /> PanenSync AI
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {children}
      </div>
    </main>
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
  const [loadingInit, setLoadingInit] = useState(false);
  const [apiConnected, setApiConnected] = useState(true);

  // Isi panel kanan. Di HP, null berarti daftar stok yang tampil.
  const [panel, setPanel] = useState<number | "NEW" | null>(null);
  const [newComm, setNewComm] = useState("Cabe Rawit Merah");
  const [newValues, setNewValues] = useState<StockValues>(NEW_STOCK);
  const [editValues, setEditValues] = useState<StockValues | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  const [analyzingPhotoId, setAnalyzingPhotoId] = useState<number | null>(null);
  const [visionReports, setVisionReports] = useState<
    Record<number, VisionReport>
  >({});

  const [minMarginPct, setMinMarginPct] = useState(10);
  const [autoApproveLimit, setAutoApproveLimit] = useState(500000);

  const [sessions, setSessions] = useState<Record<number, Session>>({});
  const [submitting, setSubmitting] = useState(false);
  // Naik setiap reset/keluar, supaya jawaban yang telat tidak masuk ke data baru.
  const epoch = useRef(0);

  const openPanel = (next: number | "NEW" | null) => {
    setPanel(next);
    setEditValues(null);
    setConfirmingDelete(false);
  };

  const patchItem = (id: number, patch: Partial<InventoryItem>) =>
    setInventory((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );

  const reduceStock = (id: number, qty: number) =>
    setInventory((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, stock_kg: Math.max(0, item.stock_kg - qty) }
          : item,
      ),
    );

  const patchSession = (id: number, patch: Partial<Session>) =>
    setSessions((prev) =>
      prev[id] ? { ...prev, [id]: { ...prev[id], ...patch } } : prev,
    );

  const clearWork = () => {
    epoch.current += 1;
    setSessions({});
    setSelectedDates({});
    setVisionReports({});
    setInventory([]);
    openPanel(null);
  };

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
    clearWork();
    setMerchant({ name, market, email, isDemo: false });
    // Pedagang baru mulai dari lapak kosong, langsung ke form tambah stok.
    openPanel("NEW");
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
    setLoadingInit(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      const [invRes, histRes] = await Promise.all([
        fetch(`${API_URL}/api/inventory`, { signal: controller.signal }),
        fetch(`${API_URL}/api/market-history`, {
          signal: controller.signal,
        }).catch(() => null),
      ]);
      if (!invRes.ok) throw new Error();
      const invData = await invRes.json();
      setInventory(invData.length > 0 ? invData : FALLBACK_INVENTORY);
      if (histRes && histRes.ok) {
        const histData = await histRes.json();
        if (Object.keys(histData).length > 0) setMarketHistory(histData);
      }
      setApiConnected(true);
    } catch {
      setInventory(FALLBACK_INVENTORY);
      setApiConnected(false);
    } finally {
      clearTimeout(timeoutId);
      setLoadingInit(false);
    }
  };

  const enterDemo = () => {
    clearWork();
    setMerchant({
      name: "Lapak Demo",
      market: "Pasar Gadang Malang",
      email: "demo@panensync.ai",
      isDemo: true,
    });
    setAuthStep("AUTHENTICATED");
    fetchInventoryAndHistory();
  };

  const handleLogout = () => {
    clearWork();
    setMerchant(null);
    setAuthStep("LOGIN");
    setOtpInput("");
  };

  const handleReset = async () => {
    clearWork();
    if (merchant?.isDemo) {
      setLoadingInit(true);
      try {
        await fetch(`${API_URL}/api/demo/reset`, { method: "POST" });
      } catch {}
      await fetchInventoryAndHistory();
    } else {
      openPanel("NEW");
    }
  };

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    let created: InventoryItem;
    try {
      const res = await fetch(`${API_URL}/api/inventory`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commodity_name: newComm, ...newValues }),
      });
      if (!res.ok) throw new Error();
      created = await res.json();
      setApiConnected(true);
    } catch {
      created = {
        id: Date.now(),
        commodity_name: newComm,
        ...newValues,
        freshness_score: 0.9,
      };
      setApiConnected(false);
    }
    setInventory((prev) => [...prev, created]);
    setSaving(false);
    openPanel(created.id);
  };

  const handleSaveEdit = async (e: React.FormEvent, id: number) => {
    e.preventDefault();
    if (!editValues) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/inventory/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editValues),
      });
      if (!res.ok) throw new Error();
    } catch {}
    patchItem(id, editValues);
    setSaving(false);
    setEditValues(null);
  };

  const handleDeleteItem = async (id: number) => {
    setSaving(true);
    try {
      await fetch(`${API_URL}/api/inventory/${id}`, { method: "DELETE" });
    } catch {}
    setInventory((prev) => prev.filter((item) => item.id !== id));
    setSaving(false);
    openPanel(null);
  };

  const handlePhotoUpload = (item: InventoryItem, file: File) => {
    setAnalyzingPhotoId(item.id);
    const reader = new FileReader();
    reader.onerror = () => setAnalyzingPhotoId(null);
    reader.onload = async () => {
      const base64Str = reader.result as string;
      let days: number;
      let freshness: number;
      let summary: string;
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
        days = data.estimated_shelf_life_days;
        freshness = data.freshness_percent;
        summary = data.condition_summary;
      } catch {
        days = item.shelf_life_days > 2 ? 2 : 1;
        freshness = days === 1 ? 65 : 76;
        summary = `Kesegaran menurun. Layak jual paling lama ${days} hari lagi.`;
        setApiConnected(false);
      }
      setVisionReports((prev) => ({
        ...prev,
        [item.id]: {
          commodity_name: item.commodity_name,
          estimated_shelf_life_days: days,
          freshness_percent: freshness,
          condition_summary: summary,
          preview_url: base64Str,
        },
      }));
      patchItem(item.id, {
        shelf_life_days: days,
        freshness_score: freshness / 100,
      });
      setAnalyzingPhotoId(null);
    };
    reader.readAsDataURL(file);
  };

  const handleTriggerAgent = async (item: InventoryItem, isShock = false) => {
    openPanel(item.id);
    const startedAt = epoch.current;
    const finish = (session: Omit<Session, "isShock" | "error">) => {
      if (epoch.current !== startedAt) return;
      setSessions((prev) => ({
        ...prev,
        [item.id]: { ...session, isShock, error: null },
      }));
      if (session.status === "APPROVED" && session.offer) {
        reduceStock(item.id, session.offer.bundle_quantity_kg);
      }
    };
    finish({ id: null, status: "RUNNING", logs: [], offer: null, price: 0 });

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
      setApiConnected(true);
      finish({
        id: data.session_id,
        status: data.status,
        logs: data.logs || [],
        offer: data.offer || null,
        price: data.offer?.proposed_price_per_kg || 0,
      });
    } catch {
      // Server tidak terjangkau: pakai hitungan lokal, tandanya muncul di header.
      setApiConnected(false);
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
      finish({
        id: null,
        status: auto ? "APPROVED" : "WAITING_APPROVAL",
        price: promo,
        logs: [
          {
            agent_name: "MataPasar",
            step_title: "Cek harga pasar",
            reasoning: `Stok ${num(item.stock_kg)} kg, tahan ${item.shelf_life_days} hari.`,
          },
          {
            agent_name: "JuruHitung",
            step_title: "Hitung harga promo",
            reasoning: `${rp(promo)}/kg, untung minimal ${minMarginPct}% terjaga.`,
          },
          {
            agent_name: "JuruTawar",
            step_title: "Siapkan penawaran",
            reasoning: auto
              ? `${rp(total)} masih di bawah batas setuju otomatis.`
              : `${rp(total)} melewati batas setuju otomatis, perlu izin Anda.`,
          },
        ],
        offer: {
          buyer_name: "Katering Bu Sari Malang",
          proposed_price_per_kg: promo,
          bundle_quantity_kg: qty,
          total_revenue: total,
          draft_message: `Halo Bu Sari, paket ${qty} kg ${item.commodity_name} segar ${rp(promo)}/kg hari ini.`,
          approval_status: auto ? "AUTO_APPROVED" : "PENDING",
        },
      });
    }
  };

  const handleApproval = async (
    itemId: number,
    session: Session,
    action: "APPROVE" | "REJECT",
  ) => {
    if (!session.offer) return;
    const { offer, price } = session;
    setSubmitting(true);
    patchSession(itemId, { error: null });
    try {
      if (session.id) {
        const res = await fetch(
          `${API_URL}/api/agent/session/${session.id}/approve`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action,
              adjusted_price_per_kg: action === "APPROVE" ? price : null,
            }),
          },
        );
        if (!res.ok) throw new Error();
        const data = await res.json();
        patchSession(itemId, {
          logs: data.logs || session.logs,
          status: data.status,
          // Server bisa membalas offer tanpa isi setelah disimpan, jadi gabungkan.
          offer: { ...offer, ...data.offer },
        });
      } else {
        const status = action === "APPROVE" ? "APPROVED" : "REJECTED";
        patchSession(itemId, {
          status,
          offer: {
            ...offer,
            proposed_price_per_kg: price,
            total_revenue: price * offer.bundle_quantity_kg,
            approval_status: status,
          },
        });
      }
      if (action === "APPROVE") reduceStock(itemId, offer.bundle_quantity_kg);
    } catch {
      patchSession(itemId, { error: "Gagal tersambung. Coba lagi." });
    } finally {
      setSubmitting(false);
    }
  };

  if (authStep === "LOGIN") {
    return (
      <AuthCard title="Masuk">
        <form onSubmit={handleRequestOtp} className="space-y-4">
          <Field label="Email">
            <input
              type="email"
              required
              autoComplete="email"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              className={INPUT}
            />
          </Field>
          <Field label="Nama lapak">
            <input
              type="text"
              required
              value={loginName}
              onChange={(e) => setLoginName(e.target.value)}
              className={INPUT}
            />
          </Field>
          <Field label="Pasar">
            <input
              type="text"
              required
              value={loginMarket}
              onChange={(e) => setLoginMarket(e.target.value)}
              className={INPUT}
            />
          </Field>
          <button
            type="submit"
            disabled={authLoading}
            className={`${PRIMARY} w-full`}
          >
            {authLoading ? "Mengirim..." : "Kirim kode ke email"}
          </button>
        </form>
        <button
          type="button"
          onClick={enterDemo}
          className={`${SECONDARY} w-full`}
        >
          Coba akun demo
        </button>
      </AuthCard>
    );
  }

  if (authStep === "OTP") {
    return (
      <AuthCard title="Masukkan kode">
        <p className="text-sm text-neutral-600">
          Dikirim ke <span className="text-neutral-900">{loginEmail}</span>
        </p>
        {serverOtpHint && (
          <p className="rounded-lg bg-neutral-100 px-3 py-2.5 text-sm">
            Email belum aktif. Kode Anda{" "}
            <strong className="font-mono">{serverOtpHint}</strong>
          </p>
        )}
        <form onSubmit={handleVerifyOtp}>
          <input
            type="text"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="Kode 6 angka"
            maxLength={6}
            value={otpInput}
            onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
            className={`${INPUT} font-mono tracking-widest`}
          />
          <p role="alert" className="min-h-7 py-1 text-sm text-red-700">
            {authError}
          </p>
          <button
            type="submit"
            disabled={authLoading || otpInput.length < 6}
            className={`${PRIMARY} w-full`}
          >
            {authLoading ? "Memeriksa..." : "Masuk"}
          </button>
        </form>
        <button
          type="button"
          onClick={() => {
            setAuthStep("LOGIN");
            setAuthError(null);
          }}
          className={`${SECONDARY} w-full`}
        >
          Ganti email
        </button>
      </AuthCard>
    );
  }

  const mostUrgent = inventory.reduce<InventoryItem | null>(
    (best, item) =>
      !best || item.shelf_life_days < best.shelf_life_days ? item : best,
    null,
  );
  // Di layar lebar panel kanan tidak pernah kosong: bawaannya barang paling mendesak.
  const selected =
    panel === "NEW"
      ? null
      : (inventory.find((item) => item.id === panel) ?? mostUrgent);
  const isRunning = Object.values(sessions).some((s) => s.status === "RUNNING");

  return (
    <div className="min-h-screen text-neutral-900">
      <header className="bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 lg:px-6">
          <div>
            <p className="flex items-center gap-2 font-semibold">
              <Sprout className="size-5 text-emerald-700" /> PanenSync AI
            </p>
            <p className="text-sm text-neutral-600">
              {merchant?.name}, {merchant?.market}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!apiConnected && (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-900">
                Server terputus, hasil hanya contoh
              </span>
            )}
            <button
              type="button"
              disabled={!mostUrgent || isRunning}
              onClick={() => mostUrgent && handleTriggerAgent(mostUrgent, true)}
              className={SECONDARY}
            >
              Simulasi harga anjlok
            </button>
            <button
              type="button"
              disabled={loadingInit}
              onClick={handleReset}
              className={SECONDARY}
            >
              Reset
            </button>
            <button type="button" onClick={handleLogout} className={SECONDARY}>
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl items-start gap-4 p-4 lg:grid-cols-12 lg:px-6">
        <div
          className={`space-y-4 lg:col-span-4 lg:block ${panel === null ? "" : "hidden"}`}
        >
          <section className={`${CARD} p-2`}>
            <div className="flex items-center justify-between p-2">
              <h1 className="text-xl font-semibold tracking-tight">Stok</h1>
              <button
                type="button"
                onClick={() => openPanel("NEW")}
                className={SECONDARY}
              >
                Tambah stok
              </button>
            </div>

            {loadingInit ? (
              <div className="px-2">
                <SkeletonRows count={8} />
              </div>
            ) : inventory.length === 0 ? (
              <div className="space-y-3 p-2">
                <p className="text-sm text-neutral-600">Belum ada stok.</p>
                <button
                  type="button"
                  onClick={() => {
                    openPanel(null);
                    fetchInventoryAndHistory();
                  }}
                  className={SECONDARY}
                >
                  Isi data contoh
                </button>
              </div>
            ) : (
              <ul>
                {inventory.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={selected?.id === item.id}
                      onClick={() => openPanel(item.id)}
                      className={`flex h-18 w-full cursor-pointer items-center gap-2 rounded-lg px-2 sm:gap-3 text-left hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-emerald-700 ${selected?.id === item.id ? "lg:bg-neutral-100" : ""}`}
                    >
                      <CommodityImage
                        name={item.commodity_name}
                        photo={visionReports[item.id]?.preview_url}
                        size="sm"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {item.commodity_name}
                        </span>
                        <span className="block text-sm text-neutral-600">
                          {num(item.stock_kg)} kg, tahan {item.shelf_life_days}{" "}
                          hari
                        </span>
                      </span>
                      {sessions[item.id]?.status === "WAITING_APPROVAL" ? (
                        <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs sm:text-sm font-medium text-amber-900">
                          Perlu izin
                        </span>
                      ) : item.shelf_life_days <= 3 && item.stock_kg > 0 ? (
                        <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-xs sm:text-sm font-medium text-red-800">
                          Segera layu
                        </span>
                      ) : null}
                      <ChevronRight
                        aria-hidden
                        className="size-4 shrink-0 text-neutral-400"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={`${CARD} space-y-4 p-4`}>
            <h2 className="font-semibold">Aturan jual</h2>
            <label className="block text-sm">
              <span className="flex justify-between">
                Untung minimal <strong>{minMarginPct}%</strong>
              </span>
              <input
                type="range"
                min={5}
                max={25}
                value={minMarginPct}
                onChange={(e) => setMinMarginPct(Number(e.target.value))}
                className="mt-2 w-full accent-emerald-700"
              />
            </label>
            <label className="block text-sm">
              <span className="flex justify-between">
                Setujui otomatis sampai <strong>{rp(autoApproveLimit)}</strong>
              </span>
              <input
                type="range"
                min={200000}
                max={2500000}
                step={100000}
                value={autoApproveLimit}
                onChange={(e) => setAutoApproveLimit(Number(e.target.value))}
                className="mt-2 w-full accent-emerald-700"
              />
            </label>
          </section>
        </div>

        <div
          className={`space-y-4 lg:col-span-8 lg:block ${panel === null ? "hidden" : ""}`}
        >
          <button
            type="button"
            onClick={() => openPanel(null)}
            className={`${BUTTON} bg-white lg:hidden`}
          >
            <ArrowLeft className="size-4" /> Stok
          </button>

          {panel === "NEW" ? (
            <form
              onSubmit={handleAddInventory}
              className={`${CARD} space-y-5 p-5`}
            >
              <h2 className="text-xl font-semibold tracking-tight">
                Tambah stok
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field label="Barang">
                    <select
                      value={newComm}
                      onChange={(e) => {
                        setNewComm(e.target.value);
                        const h = marketHistory[e.target.value];
                        if (h?.length) {
                          setNewValues((prev) => ({
                            ...prev,
                            current_price_per_kg: h[h.length - 1].price,
                          }));
                        }
                      }}
                      className={INPUT}
                    >
                      {Object.keys(DEFAULT_HISTORY).map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <StockInputs values={newValues} onChange={setNewValues} />
              </div>
              <div className="flex justify-end gap-2">
                {inventory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openPanel(null)}
                    className={SECONDARY}
                  >
                    Batal
                  </button>
                )}
                <button type="submit" disabled={saving} className={PRIMARY}>
                  Simpan stok
                </button>
              </div>
            </form>
          ) : loadingInit ? (
            <div className={`${CARD} p-5`}>
              <SkeletonRows count={3} />
            </div>
          ) : selected ? (
            <>
              {renderStock(selected)}
              {renderWork(selected)}
            </>
          ) : null}
        </div>
      </main>
    </div>
  );

  function renderStock(item: InventoryItem) {
    const report = visionReports[item.id];
    const series = marketHistory[item.commodity_name] ||
      DEFAULT_HISTORY[item.commodity_name] || [];
    const point =
      series.find((p) => p.date === selectedDates[item.id]) ||
      series[series.length - 1];
    const analyzing = analyzingPhotoId === item.id;
    const session = sessions[item.id];

    return (
      <form
        onSubmit={(e) => handleSaveEdit(e, item.id)}
        className={`${CARD} space-y-5 p-5`}
      >
        <div className="flex items-center gap-4">
          <CommodityImage
            name={item.commodity_name}
            photo={report?.preview_url}
            size="lg"
          />
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              {item.commodity_name}
            </h2>
            {report && (
              <p className="line-clamp-2 text-sm text-neutral-600">
                {report.condition_summary}
              </p>
            )}
          </div>
        </div>

        {/* Baris angka berubah jadi input di tempat yang sama saat diubah. */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          {editValues ? (
            <StockInputs values={editValues} onChange={setEditValues} />
          ) : (
            STOCK_FIELDS.map((f) => (
              <div key={f.key}>
                <p className="mb-1 text-sm text-neutral-600">
                  {f.label.replace(/ \(.*\)/, "")}
                </p>
                <p className="flex h-11 items-center text-lg font-medium">
                  {f.format(item[f.key])}
                </p>
              </div>
            ))
          )}
          <div className="col-span-2">
            <p className="mb-1 text-sm text-neutral-600">
              Harga pasar Jatim per kg
            </p>
            <div className="flex h-11 items-center gap-3 text-lg font-medium">
              {point ? (
                <>
                  {rp(point.price)}
                  <select
                    aria-label="Tanggal harga pasar"
                    value={point.date}
                    onChange={(e) =>
                      setSelectedDates((prev) => ({
                        ...prev,
                        [item.id]: e.target.value,
                      }))
                    }
                    className="h-11 cursor-pointer rounded-lg border border-neutral-300 bg-white px-2 text-base font-normal"
                  >
                    {series.map((pt) => (
                      <option key={pt.date} value={pt.date}>
                        {shortDate(pt.date)}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                "Belum ada data"
              )}
            </div>
          </div>
          <div>
            <p className="mb-1 text-sm text-neutral-600">Total modal</p>
            <p className="flex h-11 items-center text-lg font-medium">
              {rp(item.stock_kg * item.cost_price_per_kg)}
            </p>
          </div>
          <div>
            <p className="mb-1 text-sm text-neutral-600">Kesegaran</p>
            <p className="flex h-11 items-center text-lg font-medium">
              {item.freshness_score === undefined
                ? "Belum dicek"
                : `${Math.round(item.freshness_score * 100)}%`}
            </p>
          </div>
        </div>

        {editValues ? (
          <div className="flex min-h-11 flex-wrap justify-end gap-2">
            <button
              key="batal-ubah"
              type="button"
              onClick={() => setEditValues(null)}
              className={SECONDARY}
            >
              Batal
            </button>
            <button
              key="simpan"
              type="submit"
              disabled={saving}
              className={PRIMARY}
            >
              Simpan
            </button>
          </div>
        ) : confirmingDelete ? (
          <div className="flex min-h-11 flex-wrap items-center justify-end gap-2">
            <p className="mr-auto text-sm">Hapus {item.commodity_name}?</p>
            <button
              key="batal-hapus"
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className={SECONDARY}
            >
              Batal
            </button>
            <button
              key="hapus-stok"
              type="button"
              disabled={saving}
              onClick={() => handleDeleteItem(item.id)}
              className={DANGER}
            >
              Hapus stok
            </button>
          </div>
        ) : (
          <div className="flex min-h-11 flex-wrap gap-2">
            <button
              key="cari"
              type="button"
              disabled={isRunning || item.stock_kg <= 0}
              onClick={() => handleTriggerAgent(item)}
              className={`${session?.status === "WAITING_APPROVAL" ? SECONDARY : PRIMARY} w-full sm:mr-auto sm:w-44`}
            >
              {session?.status === "RUNNING"
                ? "Mencari..."
                : session
                  ? "Cari pembeli lagi"
                  : "Carikan pembeli"}
            </button>
            <label
              className={`${SECONDARY} has-focus-visible:outline-2 has-focus-visible:outline-emerald-700 ${analyzing ? "opacity-50" : ""}`}
            >
              <Camera className="size-4" />
              <span className="min-w-20 text-center">
                {analyzing ? "Mengecek..." : "Cek foto"}
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                disabled={analyzing}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handlePhotoUpload(item, f);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              key="ubah"
              type="button"
              onClick={() =>
                setEditValues({
                  stock_kg: item.stock_kg,
                  cost_price_per_kg: item.cost_price_per_kg,
                  current_price_per_kg: item.current_price_per_kg,
                  shelf_life_days: item.shelf_life_days,
                })
              }
              className={SECONDARY}
            >
              Ubah
            </button>
            <button
              key="hapus"
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className={SECONDARY}
            >
              Hapus
            </button>
          </div>
        )}
      </form>
    );
  }

  function renderWork(item: InventoryItem) {
    const session = sessions[item.id];
    if (!session) return null;
    const { offer } = session;
    const waiting = session.status === "WAITING_APPROVAL";

    return (
      <div className="grid items-start gap-4 md:grid-cols-2">
        <section className={`${CARD} p-5`} aria-live="polite">
          <h2 className="font-semibold">Langkah AI</h2>
          <p className="mb-1 min-h-5 text-sm text-neutral-600">
            {session.isShock && "Simulasi harga pasar turun 14,5%"}
          </p>
          {session.status === "RUNNING" ? (
            <SkeletonRows count={3} />
          ) : (
            <ol className="space-y-4">
              {session.logs.map((log, idx) => (
                <li key={idx} className="text-sm">
                  <p className="font-medium">{log.step_title}</p>
                  <p className="text-neutral-600">{log.agent_name}</p>
                  <p className="mt-1">{log.reasoning}</p>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className={`${CARD} p-5`}>
          <h2 className="mb-1 font-semibold">Penawaran</h2>
          {session.status === "RUNNING" ? (
            <SkeletonRows count={3} />
          ) : offer ? (
            <div className="space-y-4">
              <p className="text-sm text-neutral-600">{offer.buyer_name}</p>
              <p className="rounded-lg bg-neutral-100 p-3 text-sm">
                {offer.draft_message}
              </p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="mb-1 text-sm text-neutral-600">Jumlah</p>
                  <p className="flex h-11 items-center text-lg font-medium">
                    {num(offer.bundle_quantity_kg)} kg
                  </p>
                </div>
                <Field label="Harga per kg">
                  <input
                    type="number"
                    min={1}
                    value={session.price}
                    disabled={!waiting || submitting}
                    onChange={(e) =>
                      patchSession(item.id, { price: Number(e.target.value) })
                    }
                    className={INPUT}
                  />
                </Field>
              </div>
              <div>
                <p className="flex justify-between text-lg font-semibold">
                  <span>Total</span>
                  <span>{rp(session.price * offer.bundle_quantity_kg)}</span>
                </p>
                <p role="alert" className="min-h-6 text-sm text-red-700">
                  {session.error}
                </p>
                {waiting ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleApproval(item.id, session, "REJECT")}
                      disabled={submitting}
                      className={SECONDARY}
                    >
                      Batalkan
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleApproval(item.id, session, "APPROVE")
                      }
                      disabled={submitting || session.price <= 0}
                      className={`${PRIMARY} flex-1`}
                    >
                      Setujui dan kirim
                    </button>
                  </div>
                ) : (
                  <p
                    role="status"
                    className="flex h-11 items-center text-sm font-medium"
                  >
                    {session.status === "REJECTED"
                      ? "Dibatalkan. Stok tidak berubah."
                      : offer.approval_status === "AUTO_APPROVED"
                        ? "Disetujui otomatis. Stok sudah dikurangi."
                        : "Disetujui. Stok sudah dikurangi."}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="text-sm text-neutral-600">Tidak ada penawaran.</p>
          )}
        </section>
      </div>
    );
  }
}
