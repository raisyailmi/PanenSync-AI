import os
import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from dotenv import load_dotenv

from models import Base, Inventory, AgentSession, AgentLog, NegotiationOffer
from seeder import seed_initial_data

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

class ApprovalRequest(BaseModel):
    action: str
    adjusted_price_per_kg: float | None = None

def run_multi_agent_workflow(session_id: str, inventory_id: int):
    db = SessionLocal()
    try:
        item = db.query(Inventory).filter(Inventory.id == inventory_id).first()
        
        # Simulasi Sub-Agen 1: MataPasar (Nanti diganti kode AI Ribut)
        log1 = AgentLog(
            session_id=session_id,
            agent_name="MataPasar (Analyst Agent)",
            step_title="Audit Stok & Tren Harga Bapanas",
            reasoning=f"Stok {item.commodity_name} ({item.stock_kg} kg) sisa umur simpan {item.shelf_life_days} hari. Disarankan flash bundle B2B.",
            tool_used="get_market_trend"
        )
        db.add(log1)

        # Simulasi Draf Penawaran untuk Human-in-the-Loop
        harga_promo = round(item.cost_price_per_kg * 1.15, -2)
        jumlah_paket = min(15.0, item.stock_kg)
        offer = NegotiationOffer(
            session_id=session_id,
            buyer_name="Katering Bu Sari",
            proposed_price_per_kg=harga_promo,
            bundle_quantity_kg=jumlah_paket,
            total_revenue=harga_promo * jumlah_paket,
            draft_message=f"Halo Bu Sari, PanenSync AI merekomendasikan paket {jumlah_paket} kg {item.commodity_name} segar dengan harga khusus Rp{harga_promo:,.0f}/kg hari ini."
        )
        db.add(offer)

        session = db.query(AgentSession).filter(AgentSession.id == session_id).first()
        session.status = "WAITING_APPROVAL"
        db.commit()
    finally:
        db.close()

@app.get("/")
def health_check():
    return {"status": "ok", "service": "PanenSync AI Backend", "message": "Server berjalan normal!"}

@app.get("/api/inventory")
def list_inventory(db: Session = Depends(get_db)):
    return db.query(Inventory).all()

@app.post("/api/demo/reset")
def reset_demo_data(db: Session = Depends(get_db)):
    seed_initial_data(db, force_reset=True)
    return {"status": "ok", "message": "Data simulasi PanenSync AI berhasil dikembalikan ke kondisi awal."}

@app.post("/api/agent/trigger/{inventory_id}")
def trigger_agent(inventory_id: int, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    item = db.query(Inventory).filter(Inventory.id == inventory_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Komoditas tidak ditemukan")
    
    session_id = str(uuid.uuid4())
    new_session = AgentSession(id=session_id, inventory_id=inventory_id, status="RUNNING")
    db.add(new_session)
    db.commit()
    
    background_tasks.add_task(run_multi_agent_workflow, session_id, inventory_id)
    return {"session_id": session_id, "status": "RUNNING"}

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
        return {"message": "Penawaran dibatalkan penjual."}
    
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
        step_title="Penawaran Terkirim & Stok Terkunci",
        reasoning=f"Harga Rp{offer.proposed_price_per_kg:,.0f}/kg disetujui. Invoice otomatis dikirim ke {offer.buyer_name}.",
        tool_used="dispatch_b2b_invoice"
    )
    db.add(final_log)
    db.commit()
    return {"status": "APPROVED", "updated_stock_kg": inventory.stock_kg, "offer": offer}
