import os
import uuid
from datetime import datetime
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from dotenv import load_dotenv

from models import Base, Inventory, AgentSession, AgentLog, NegotiationOffer, B2BBuyer
from seeder import seed_initial_data
from pricing_tools import get_market_trend, calculate_dynamic_price

load_dotenv()

default_db = "sqlite:////tmp/panensync.db" if os.getenv("VERCEL") else "sqlite:///./panensync.db"
DATABASE_URL = os.getenv("DATABASE_URL", default_db)
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)

@asynccontextmanager
async def lifespan(app: FastAPI):
    db = SessionLocal()
    try:
        seed_initial_data(db, force_reset=False)
    finally:
        db.close()
    yield

app = FastAPI(title="PanenSync AI Backend API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

class TriggerRequest(BaseModel):
    min_margin_pct: float = 10.0          # Guardrail 1: Batas profit minimal (%)
    auto_approve_limit: float = 500000.0  # Guardrail 2: Batas nilai transaksi otonom (Rp)
    market_shock: bool = False            # Mode simulasi guncangan harga pasar

class ApprovalRequest(BaseModel):
    action: str
    adjusted_price_per_kg: float | None = None

def execute_panensync_workflow(
    session_id: str,
    inventory_id: int,
    min_margin_pct: float,
    auto_approve_limit: float,
    market_shock: bool
):
    db = SessionLocal()
    try:
        item = db.query(Inventory).filter(Inventory.id == inventory_id).first()
        
        # --- AGEN 1: MataPasar (Audit Pasar SISKAPERBAPO Jatim) ---
        trend_data = get_market_trend(item.commodity_name)
        if market_shock:
            trend_data["trend"] = "TURUN"
            trend_data["change_percent"] = -14.5

        db.add(AgentLog(
            session_id=session_id,
            agent_name="MataPasar (Analyst Agent)",
            step_title="Audit Stok & Harga SISKAPERBAPO Jatim",
            reasoning=(
                f"Mendeteksi {item.commodity_name} ({item.stock_kg} kg) sisa umur simpan {item.shelf_life_days} hari. "
                f"Harga pasar Jatim Rp{trend_data['latest_market_price']:,.0f}/kg (Tren: {trend_data['trend']} {trend_data['change_percent']}%)."
            ),
            tool_used="get_market_trend"
        ))

        # --- AGEN 2: JuruHitung (Formula Optimasi & Cek Guardrail Pedagang) ---
        pricing = calculate_dynamic_price(
            cost_price=item.cost_price_per_kg,
            current_price=item.current_price_per_kg,
            shelf_life_days=item.shelf_life_days,
            market_trend=trend_data["trend"]
        )
        # Terapkan guardrail margin minimal dari slider pedagang
        guardrail_floor = round(item.cost_price_per_kg * (1 + min_margin_pct / 100), -2)
        final_price = max(pricing["recommended_price"], guardrail_floor)
        actual_margin_pct = round(((final_price - item.cost_price_per_kg) / item.cost_price_per_kg) * 100, 1)
        bundle_kg = max(5.0, round(item.stock_kg * pricing["recommended_bundle_ratio"], 1))
        total_rev = final_price * bundle_kg

        db.add(AgentLog(
            session_id=session_id,
            agent_name="JuruHitung (Pricing Agent)",
            step_title="Kalkulasi Formula Utilitas & Guardrail Margin",
            reasoning=(
                f"Formula diskon menetapkan harga Rp{final_price:,.0f}/kg untuk paket {bundle_kg} kg "
                f"(Margin bersih {actual_margin_pct}% vs batas minimal pedagang {min_margin_pct}%)."
            ),
            tool_used="calculate_dynamic_price"
        ))

        # --- AGEN 3: JuruTawar (Pencocokan Mitra & Keputusan Otonomi vs HITL) ---
        buyer = db.query(B2BBuyer).filter(
            B2BBuyer.preferred_commodities.contains(item.commodity_name)
        ).first()
        buyer_name = buyer.business_name if buyer else "Katering Bu Sari Malang"

        is_within_autonomy = (total_rev <= auto_approve_limit) and (actual_margin_pct >= min_margin_pct)

        if is_within_autonomy:
            decision_status = "APPROVED"
            offer_status = "AUTO_APPROVED"
            item.stock_kg = max(0, item.stock_kg - bundle_kg)
            hitl_reason = (
                f"AUTO-APPROVED: Nilai transaksi Rp{total_rev:,.0f} berada di bawah batas otonom "
                f"Rp{auto_approve_limit:,.0f} & margin aman. Kontrak B2B langsung dieksekusi ke {buyer_name}."
            )
        else:
            decision_status = "WAITING_APPROVAL"
            offer_status = "PENDING"
            hitl_reason = (
                f"INTERVENSI MANUSIA DIPERLUKAN: Nilai transaksi Rp{total_rev:,.0f} melebihi batas otonom "
                f"Rp{auto_approve_limit:,.0f}. Menunggu persetujuan pedagang sebelum mengirim ke {buyer_name}."
            )

        db.add(AgentLog(
            session_id=session_id,
            agent_name="JuruTawar (Negotiation Agent)",
            step_title="Evaluasi Kebijakan Otonomi & Draf B2B",
            reasoning=hitl_reason,
            tool_used="evaluate_hitl_policy"
        ))

        offer = NegotiationOffer(
            session_id=session_id,
            buyer_name=buyer_name,
            proposed_price_per_kg=final_price,
            bundle_quantity_kg=bundle_kg,
            total_revenue=total_rev,
            draft_message=(
                f"Yth. {buyer_name}, PanenSync AI menawarkan kontrak pasokan cepat {bundle_kg} kg "
                f"{item.commodity_name} segar dengan harga grosir Rp{final_price:,.0f}/kg "
                f"(Total: Rp{total_rev:,.0f}). Berlaku hari ini."
            ),
            approval_status=offer_status
        )
        db.add(offer)

        session = db.query(AgentSession).filter(AgentSession.id == session_id).first()
        session.status = decision_status
        db.commit()
    finally:
        db.close()

@app.get("/")
def health_check():
    return {"status": "ok", "service": "PanenSync AI Backend", "timestamp": datetime.utcnow().isoformat()}

@app.get("/api/inventory")
def list_inventory(db: Session = Depends(get_db)):
    items = db.query(Inventory).all()
    if not items:
        seed_initial_data(db, force_reset=False)
        items = db.query(Inventory).all()
    return items

@app.post("/api/demo/reset")
def reset_demo_data(db: Session = Depends(get_db)):
    seed_initial_data(db, force_reset=True)
    return {"status": "ok", "message": "Data simulasi berhasil dikembalikan ke kondisi awal."}

@app.post("/api/agent/trigger/{inventory_id}")
def trigger_agent(
    inventory_id: int,
    payload: TriggerRequest = TriggerRequest(),
    db: Session = Depends(get_db)
):
    item = db.query(Inventory).filter(Inventory.id == inventory_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Komoditas tidak ditemukan")
    
    session_id = str(uuid.uuid4())
    new_session = AgentSession(id=session_id, inventory_id=inventory_id, status="RUNNING")
    db.add(new_session)
    db.commit()
    
    # Jalankan langsung secara sinkron agar respons di Vercel serverless instan tanpa cold-start delay
    execute_panensync_workflow(
        session_id=session_id,
        inventory_id=inventory_id,
        min_margin_pct=payload.min_margin_pct,
        auto_approve_limit=payload.auto_approve_limit,
        market_shock=payload.market_shock
    )
    
    session = db.query(AgentSession).filter(AgentSession.id == session_id).first()
    return {
        "session_id": session.id,
        "status": session.status,
        "logs": session.logs,
        "offer": session.offer
    }

@app.get("/api/agent/session/{session_id}")
def get_session_status(session_id: str, db: Session = Depends(get_db)):
    session = db.query(AgentSession).filter(AgentSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Sesi tidak ditemukan")
    return {
        "session_id": session.id,
        "status": session.status,
        "logs": session.logs,
        "offer": session.offer
    }

@app.post("/api/agent/session/{session_id}/approve")
def approve_offer(session_id: str, payload: ApprovalRequest, db: Session = Depends(get_db)):
    session = db.query(AgentSession).filter(AgentSession.id == session_id).first()
    if not session or not session.offer:
        raise HTTPException(status_code=404, detail="Draf penawaran tidak ditemukan")
    
    if payload.action == "REJECT":
        session.status = "REJECTED"
        session.offer.approval_status = "REJECTED"
        db.commit()
        return {"status": "REJECTED", "logs": session.logs, "offer": session.offer}
    
    offer = session.offer
    if payload.adjusted_price_per_kg:
        offer.proposed_price_per_kg = payload.adjusted_price_per_kg
        offer.total_revenue = offer.proposed_price_per_kg * offer.bundle_quantity_kg
        
    offer.approval_status = "APPROVED"
    session.status = "APPROVED"
    
    inventory = db.query(Inventory).filter(Inventory.id == session.inventory_id).first()
    inventory.stock_kg = max(0, inventory.stock_kg - offer.bundle_quantity_kg)
    
    final_log = AgentLog(
        session_id=session_id,
        agent_name="JuruTawar (Negotiation Agent)",
        step_title="Kontrak B2B Disetujui & Invoice Diterbitkan",
        reasoning=f"Pedagang menyetujui harga Rp{offer.proposed_price_per_kg:,.0f}/kg. Invoice digital diterbitkan ke {offer.buyer_name}.",
        tool_used="issue_b2b_invoice"
    )
    db.add(final_log)
    db.commit()
    return {"status": "APPROVED", "updated_stock_kg": inventory.stock_kg, "logs": session.logs, "offer": offer}
