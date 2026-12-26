"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Sprout,
  Bot,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Send,
  Sparkles,
  Clock,
  Store,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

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
  id: number;
  agent_name: string;
  step_title: string;
  reasoning: string;
  tool_used?: string;
}

interface NegotiationOffer {
  buyer_name: string;
  proposed_price_per_kg: number;
  bundle_quantity_kg: number;
  total_revenue: number;
  draft_message: string;
  approval_status: string;
}

interface AgentSession {
  session_id: string;
  status: "RUNNING" | "WAITING_APPROVAL" | "APPROVED" | "REJECTED";
  logs: AgentLog[];
  offer: NegotiationOffer | null;
}

const FALLBACK_INVENTORY: InventoryItem[] = [
  {
    id: 1,
    commodity_name: "Cabai Rawit Merah",
    stock_kg: 50,
    cost_price_per_kg: 32000,
    current_price_per_kg: 45000,
    shelf_life_days: 2,
    freshness_score: 40,
  },
  {
    id: 2,
    commodity_name: "Bawang Merah Brebes",
    stock_kg: 120,
    cost_price_per_kg: 24000,
    current_price_per_kg: 34000,
    shelf_life_days: 6,
    freshness_score: 85,
  },
  {
    id: 3,
    commodity_name: "Tomat Merah Segar",
    stock_kg: 80,
    cost_price_per_kg: 8000,
    current_price_per_kg: 13000,
    shelf_life_days: 3,
    freshness_score: 55,
  },
];

export default function PanenSyncDashboard() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loadingInv, setLoadingInv] = useState<boolean>(true);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionData, setSessionData] = useState<AgentSession | null>(null);
  const [editedPrice, setEditedPrice] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const fetchInventory = async () => {
    try {
      setLoadingInv(true);
      const res = await fetch(`${API_URL}/api/inventory`);
      if (!res.ok) throw new Error("Gagal mengambil data inventori");
      const data = await res.json();
      setInventory(data);
    } catch {
      setInventory(FALLBACK_INVENTORY);
      showToast("Mode Preview: Backend Ray belum aktif, menampilkan data simulasi lokal.");
    } finally {
      setLoadingInv(false);
    }
  };

  useEffect(() => {
    fetchInventory();
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, []);

  const handleTriggerAgent = async (item: InventoryItem) => {
    if (pollingRef.current) clearInterval(pollingRef.current);
    setSessionData(null);
    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_URL}/api/agent/trigger/${item.id}`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Gagal memicu agen");
      const data = await res.json();
      setActiveSessionId(data.session_id);

      pollingRef.current = setInterval(async () => {
        const pollRes = await fetch(`${API_URL}/api/agent/session/${data.session_id}`);
        if (pollRes.ok) {
          const sData: AgentSession = await pollRes.json();
          setSessionData(sData);

          if (sData.status !== "RUNNING") {
            if (pollingRef.current) clearInterval(pollingRef.current);
            setIsSubmitting(false);
            if (sData.offer) {
              setEditedPrice(sData.offer.proposed_price_per_kg);
            }
          }
        }
      }, 1500);
    } catch {
      setIsSubmitting(false);
      showToast("Backend Ray belum aktif. Nyalakan server FastAPI untuk menjalankan agen AI.");
    }
  };

  const handleDecision = async (action: "APPROVE" | "REJECT") => {
    if (!activeSessionId) return;
    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_URL}/api/agent/session/${activeSessionId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          adjusted_price_per_kg: action === "APPROVE" ? Number(editedPrice) : null,
        }),
      });
      if (!res.ok) throw new Error("Gagal mengirim keputusan");

      const updatedSessionRes = await fetch(`${API_URL}/api/agent/session/${activeSessionId}`);
      if (updatedSessionRes.ok) {
        setSessionData(await updatedSessionRes.json());
      }
      await fetchInventory();
      showToast(
        action === "APPROVE"
          ? "Penawaran disetujui, terkirim ke pembeli B2B, dan stok otomatis terpotong!"
          : "Penawaran dibatalkan oleh penjual."
      );
    } catch {
      showToast("Gagal memproses keputusan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetDemo = async () => {
    if (pollingRef.current) clearInterval(pollingRef.current);
    setActiveSessionId(null);
    setSessionData(null);
    try {
      const res = await fetch(`${API_URL}/api/demo/reset`, { method: "POST" });
      if (res.ok) {
        await fetchInventory();
        showToast("Data simulasi berhasil dikembalikan ke kondisi awal.");
      }
    } catch {
      setInventory(FALLBACK_INVENTORY);
      showToast("Data preview lokal di-reset.");
    }
  };

  const formatRupiah = (val: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(val);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 p-2 rounded-lg text-white">
              <Sprout className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                PanenSync <span className="text-xs font-medium bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full ml-1">Agentic AI</span>
              </h1>
              <p className="text-xs text-slate-500">Autonomous Dynamic Pricing & B2B Negotiation Agent</p>
            </div>
          </div>

          <button
            onClick={handleResetDemo}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
          >
            <RefreshCw className="w-4 h-4" />
            Reset Data Demo
          </button>
        </div>
      </header>

      {toastMsg && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-4">
          <div className="bg-slate-900 text-white px-4 py-3 rounded-lg text-sm flex items-center justify-between shadow-md">
            <span>{toastMsg}</span>
            <button onClick={() => setToastMsg(null)} className="text-slate-400 hover:text-white ml-4">✕</button>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">Inventori Pangan Segar</h2>
                <p className="text-sm text-slate-500">Pilih komoditas agar agen memantau harga Bapanas & menyusun penawaran B2B.</p>
              </div>
              <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md">
                Merchant Demo
              </span>
            </div>

            {loadingInv ? (
              <div className="p-8 text-center text-slate-500 text-sm">Memuat data stok...</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {inventory.map((item) => {
                  const isCritical = item.shelf_life_days <= 3;
                  return (
                    <div key={item.id} className="p-5 hover:bg-slate-50/70 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-slate-900 text-base">{item.commodity_name}</h3>
                          {isCritical ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                              <AlertTriangle className="w-3 h-3" /> Sisa {item.shelf_life_days} hari (Kritis)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full">
                              <Clock className="w-3 h-3" /> Sisa {item.shelf_life_days} hari
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
                          <span>Stok: <strong className="text-slate-900">{item.stock_kg} kg</strong></span>
                          <span>Modal: <strong className="text-slate-700">{formatRupiah(item.cost_price_per_kg)}/kg</strong></span>
                          <span>Harga Normal: <strong className="text-slate-900">{formatRupiah(item.current_price_per_kg)}/kg</strong></span>
                        </div>
                      </div>

                      <button
                        onClick={() => handleTriggerAgent(item)}
                        disabled={isSubmitting || item.stock_kg <= 0}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-sm font-medium rounded-lg shadow-sm transition shrink-0"
                      >
                        <Sparkles className="w-4 h-4" />
                        Jalankan Agen AI
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-emerald-600" />
                <h2 className="font-semibold text-slate-800">Glass-Box Agent Reasoning</h2>
              </div>
              {sessionData && (
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                    sessionData.status === "RUNNING"
                      ? "bg-blue-100 text-blue-800 animate-pulse"
                      : sessionData.status === "WAITING_APPROVAL"
                      ? "bg-amber-100 text-amber-800"
                      : sessionData.status === "APPROVED"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  {sessionData.status.replace("_", " ")}
                </span>
              )}
            </div>

            {!sessionData && !isSubmitting ? (
              <div className="py-12 text-center space-y-2">
                <Bot className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm text-slate-500">
                  Klik <strong>"Jalankan Agen AI"</strong> pada salah satu komoditas di kiri untuk melihat langkah otonom <em>MataPasar</em>, <em>JuruHitung</em>, dan <em>JuruTawar</em>.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="space-y-3">
                  {sessionData?.logs.map((log, idx) => (
                    <div key={log.id || idx} className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-700">{log.agent_name}</span>
                        {log.tool_used && (
                          <code className="text-[11px] bg-slate-200/70 text-slate-700 px-1.5 py-0.5 rounded">
                            fn: {log.tool_used}()
                          </code>
                        )}
                      </div>
                      <p className="text-sm font-medium text-slate-900">{log.step_title}</p>
                      <p className="text-xs text-slate-600 leading-relaxed">{log.reasoning}</p>
                    </div>
                  ))}

                  {sessionData?.status === "RUNNING" && (
                    <div className="text-xs text-slate-500 italic animate-pulse">
                      Agen sedang memanggil fungsi optimasi & menyusun strategi negosiasi...
                    </div>
                  )}
                </div>

                {sessionData?.offer && (
                  <div className="mt-5 pt-4 border-t-2 border-dashed border-amber-300 space-y-4">
                    <div className="flex items-center gap-2 text-amber-800">
                      <Store className="w-4 h-4" />
                      <h3 className="text-sm font-bold uppercase tracking-wider">
                        Persetujuan Penjual (Human-in-the-Loop)
                      </h3>
                    </div>

                    <div className="bg-amber-50/60 border border-amber-200 rounded-lg p-4 space-y-3 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Target Mitra B2B:</span>
                        <span className="font-semibold text-slate-900">{sessionData.offer.buyer_name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Paket Grosir:</span>
                        <span className="font-semibold text-slate-900">{sessionData.offer.bundle_quantity_kg} kg</span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <label className="text-slate-600">Harga Promo/kg (Rp):</label>
                        <input
                          type="number"
                          value={editedPrice}
                          disabled={sessionData.status !== "WAITING_APPROVAL"}
                          onChange={(e) => setEditedPrice(Number(e.target.value))}
                          className="w-32 px-2.5 py-1 text-right font-semibold bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
                        />
                      </div>

                      <div className="flex justify-between pt-1 border-t border-amber-200/80">
                        <span className="text-slate-700 font-medium">Estimasi Pendapatan:</span>
                        <span className="font-bold text-emerald-700">
                          {formatRupiah(editedPrice * sessionData.offer.bundle_quantity_kg)}
                        </span>
                      </div>

                      <div className="space-y-1 pt-1">
                        <span className="text-xs font-medium text-slate-500">Draf Pesan Penawaran B2B:</span>
                        <p className="text-xs bg-white p-2.5 rounded border border-amber-200 text-slate-700 italic">
                          "{sessionData.offer.draft_message}"
                        </p>
                      </div>
                    </div>

                    {sessionData.status === "WAITING_APPROVAL" && (
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          onClick={() => handleDecision("REJECT")}
                          disabled={isSubmitting}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-sm font-medium rounded-lg transition"
                        >
                          <XCircle className="w-4 h-4 text-red-500" />
                          Tolak
                        </button>
                        <button
                          onClick={() => handleDecision("APPROVE")}
                          disabled={isSubmitting}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg shadow-sm transition"
                        >
                          <Send className="w-4 h-4" />
                          Approve & Kirim
                        </button>
                      </div>
                    )}

                    {sessionData.status === "APPROVED" && (
                      <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 p-3 rounded-lg border border-emerald-200">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Penawaran telah disetujui dan terkirim ke {sessionData.offer.buyer_name}. Stok inventori otomatis diperbarui.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
