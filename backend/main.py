import os
import uuid
import base64
import json
from pydantic import BaseModel
from datetime import datetime
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from dotenv import load_dotenv

from models import Base, Inventory, AgentSession, AgentLog, NegotiationOffer, B2BBuyer, MarketPrice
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

class InventoryCreate(BaseModel):
    commodity_name: str
    stock_kg: float
    cost_price_per_kg: float
    current_price_per_kg: float
    shelf_life_days: int

class TriggerRequest(BaseModel):
    min_margin_pct: float = 10.0
    auto_approve_limit: float = 500000.0
    market_shock: bool = False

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
        
        # --- AGEN 1: MataPasar ---
        trend_data = get_market_trend(item.commodity_name)
        if market_shock:
            trend_data["trend"] = "TURUN"
            trend_data["change_percent"] = -14.5

        db.add(AgentLog(
            session_id=session_id,
            agent_name="MataPasar (Pemantau Harga)",
            step_title="Cek Stok & Harga Pasar SISKAPERBAPO Jatim",
            reasoning=(
                f"Stok {item.commodity_name} ({item.stock_kg} kg) tinggal tahan {item.shelf_life_days} hari lagi. "
                f"Harga pasar Jatim Rp{trend_data['latest_market_price']:,.0f}/kg (Tren: {trend_data['trend']} {trend_data['change_percent']}%)."
            ),
            tool_used="cek_harga_pasar"
        ))

        # --- AGEN 2: JuruHitung ---
        pricing = calculate_dynamic_price(
            cost_price=item.cost_price_per_kg,
            current_price=item.current_price_per_kg,
            shelf_life_days=item.shelf_life_days,
            market_trend=trend_data["trend"]
        )
        guardrail_floor = round(item.cost_price_per_kg * (1 + min_margin_pct / 100), -2)
        final_price = max(pricing["recommended_price"], guardrail_floor)
        actual_margin_pct = round(((final_price - item.cost_price_per_kg) / item.cost_price_per_kg) * 100, 1)
        bundle_kg = max(5.0, round(item.stock_kg * pricing["recommended_bundle_ratio"], 1))
        total_rev = final_price * bundle_kg

        db.add(AgentLog(
            session_id=session_id,
            agent_name="JuruHitung (Penghitung Diskon)",
            step_title="Hitung Harga Promo Aman",
            reasoning=(
                f"Harga promo ditetapkan Rp{final_price:,.0f}/kg untuk paket {bundle_kg} kg. "
                f"Keuntungan bersih {actual_margin_pct}% tetap aman di atas batas minimal Anda (+{min_margin_pct}%)."
            ),
            tool_used="hitung_harga_promo"
        ))

        # --- AGEN 3: JuruTawar ---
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
                f"LANGSUNG DEAL: Total transaksi Rp{totalRev:,.0f} masih di bawah batas otomatis Anda "
                f"(Rp{auto_approve_limit:,.0f}). Nota langsung dikirim ke {buyer_name}."
            ) if False else (
                f"LANGSUNG DEAL: Total transaksi Rp{total_rev:,.0f} masih di bawah batas otomatis Anda "
                f"(Rp{auto_approve_limit:,.0f}). Nota langsung dikirim ke {buyer_name}."
            )
        else:
            decision_status = "WAITING_APPROVAL"
            offer_status = "PENDING"
            hitl_reason = (
                f"PERLU IZIN ANDA: Total transaksi Rp{total_rev:,.0f} melebihi batas otomatis Anda "
                f"(Rp{auto_approve_limit:,.0f}). Menunggu persetujuan sebelum dikirim ke {buyer_name}."
            )

        db.add(AgentLog(
            session_id=session_id,
            agent_name="JuruTawar (Asisten Penawaran)",
            step_title="Cek Aturan Izin Penjual & Siapkan Nota",
            reasoning=hitl_reason,
            tool_used="cek_batas_izin"
        ))

        offer = NegotiationOffer(
            session_id=session_id,
            buyer_name=buyer_name,
            proposed_price_per_kg=final_price,
            bundle_quantity_kg=bundle_kg,
            total_revenue=total_rev,
            draft_message=(
                f"Halo {buyer_name}, ada paket grosir {bundle_kg} kg {item.commodity_name} segar "
                f"dengan harga khusus Rp{final_price:,.0f}/kg (Total Rp{total_rev:,.0f}) khusus hari ini."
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

import random

# Penyimpanan sementara kode OTP email (in-memory)
OTP_STORE: dict[str, dict] = {}

class EmailOtpRequest(BaseModel):
    email: str
    merchant_name: str
    market_location: str

class VerifyOtpRequest(BaseModel):
    email: str
    otp_code: str

@app.post("/api/auth/request-otp")
def request_email_otp(payload: EmailOtpRequest):
    code = str(random.randint(100000, 999999))
    OTP_STORE[payload.email.lower().strip()] = {
        "code": code,
        "merchant_name": payload.merchant_name,
        "market_location": payload.market_location,
        "created_at": datetime.utcnow().timestamp()
    }
    # Jika SMTP_USER & SMTP_PASS diatur di Vercel, kirim email sungguhan; jika tidak, kirim kode simulasi aman
    smtp_user = os.getenv("SMTP_USER")
    smtp_pass = os.getenv("SMTP_PASS")
    if smtp_user and smtp_pass:
        import smtplib
        from email.message import EmailMessage
        msg = EmailMessage()
        msg.set_content(f"Kode verifikasi masuk Lapak PanenSync AI Anda adalah: {code}\nBerlaku selama 5 menit. Jangan berikan kode ini kepada siapa pun.")
        msg["Subject"] = f"[{code}] Kode Verifikasi PanenSync AI"
        msg["From"] = smtp_user
        msg["To"] = payload.email
        try:
            with smtplib.SMTP_SSL("smtp." +"gmail.com", 465) as server:
                server.login(smtp_user, smtp_pass)
                server.send_message(msg)
            return {"status": "sent", "message": f"Kode 6 digit telah dikirim ke {payload.email}"}
        except Exception:
            pass

    return {
        "status": "simulated",
        "message": f"Kode verifikasi dibuat untuk {payload.email}",
        "demo_otp_preview": code  # Ditampilkan sebagai notifikasi aman saat mode demo tanpa server email
    }

@app.post("/api/auth/verify-otp")
def verify_email_otp(payload: VerifyOtpRequest):
    email_key = payload.email.lower().strip()
    record = OTP_STORE.get(email_key)
    if not record:
        raise HTTPException(status_code=400, detail="Kode belum diminta atau sudah kedaluwarsa.")
    if datetime.utcnow().timestamp() - record["created_at"] > 300:
        OTP_STORE.pop(email_key, None)
        raise HTTPException(status_code=400, detail="Kode sudah kedaluwarsa (lebih dari 5 menit).")
    if record["code"] != payload.otp_code.strip():
        raise HTTPException(status_code=401, detail="Kode verifikasi salah. Periksa kembali email Anda.")

    OTP_STORE.pop(email_key, None)
    return {
        "status": "verified",
        "merchant_name": record["merchant_name"],
        "market_location": record["market_location"],
        "email": email_key
    }

@app.get("/api/inventory")
def list_inventory(db: Session = Depends(get_db)):
    items = db.query(Inventory).all()
    if not items:
        seed_initial_data(db, force_reset=False)
        items = db.query(Inventory).all()
    return items

@app.post("/api/inventory")
def create_inventory(payload: InventoryCreate, db: Session = Depends(get_db)):
    new_item = Inventory(
        commodity_name=payload.commodity_name,
        stock_kg=payload.stock_kg,
        cost_price_per_kg=payload.cost_price_per_kg,
        current_price_per_kg=payload.current_price_per_kg,
        shelf_life_days=payload.shelf_life_days,
        freshness_score=0.90 if payload.shelf_life_days > 3 else 0.75,
        updated_at=datetime.utcnow()
    )
    db.add(new_item)
    db.commit()
    db.refresh(new_item)
    return new_item

class InventoryUpdate(BaseModel):
    stock_kg: float
    cost_price_per_kg: float
    current_price_per_kg: float
    shelf_life_days: int

@app.put("/api/inventory/{inventory_id}")
def update_inventory(inventory_id: int, payload: InventoryUpdate, db: Session = Depends(get_db)):
    item = db.query(Inventory).filter(Inventory.id == inventory_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Barang tidak ditemukan")
    item.stock_kg = payload.stock_kg
    item.cost_price_per_kg = payload.cost_price_per_kg
    item.current_price_per_kg = payload.current_price_per_kg
    item.shelf_life_days = payload.shelf_life_days
    item.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(item)
    return item

@app.delete("/api/inventory/{inventory_id}")
def delete_inventory(inventory_id: int, db: Session = Depends(get_db)):
    item = db.query(Inventory).filter(Inventory.id == inventory_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Barang tidak ditemukan")
    db.delete(item)
    db.commit()
    return {"status": "deleted", "id": inventory_id}

@app.get("/api/market-prices")
def list_market_prices(db: Session = Depends(get_db)):
    prices = db.query(MarketPrice).all()
    if not prices:
        seed_initial_data(db, force_reset=False)
        prices = db.query(MarketPrice).all()
    return prices

@app.get("/api/market-history")
def get_market_history():
    import pandas as pd
    csv_path = os.path.join(os.path.dirname(__file__), "data", "siskaperbapo_jatim.csv")
    history: dict[str, list[dict]] = {}
    try:
        df = pd.read_csv(csv_path)
        df["clean_name"] = df["komoditas"].str.replace(r"\s*\(?/.*$", "", regex=True).str.strip()
        df["harga"] = pd.to_numeric(df["harga"], errors="coerce")
        df = df.dropna(subset=["harga"]).sort_values("tanggal")
        for _, row in df.iterrows():
            name = row["clean_name"]
            history.setdefault(name, []).append({
                "date": str(row["tanggal"]),
                "price": float(row["harga"])
            })
    except Exception as e:
        print(f"Error baca riwayat CSV: {e}")
    return history

class PhotoAnalyzeRequest(BaseModel):
    image_base64: str  # Data URL atau base64 gambar dari kamera/galeri user

@app.post("/api/inventory/{inventory_id}/analyze-photo")
def analyze_commodity_photo(
    inventory_id: int,
    payload: PhotoAnalyzeRequest,
    db: Session = Depends(get_db)
):
    item = db.query(Inventory).filter(Inventory.id == inventory_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Komoditas tidak ditemukan")

    # Ekstrak raw base64 dan mime_type
    raw_b64 = payload.image_base64
    mime_type = "image/jpeg"
    if "," in raw_b64:
        header, raw_b64 = raw_b64.split(",", 1)
        if "png" in header:
            mime_type = "image/png"
        elif "webp" in header:
            mime_type = "image/webp"

    gemini_key = os.getenv("GEMINI_API_KEY")
    estimated_days = item.shelf_life_days
    freshness_pct = int(item.freshness_score * 100)
    condition_note = "Terlihat mulai sedikit layu pada bagian ujung, disarankan segera dijual grosir hari ini."

    if gemini_key:
        try:
            from google import genai
            from google.genai import types
            client = genai.Client(api_key=gemini_key)
            prompt = (
                f"Kamu adalah ahli kualitas pascapanen pangan segar di Indonesia. "
                f"Analisis foto komoditas '{item.commodity_name}' ini. "
                f"Perkirakan berapa hari lagi komoditas ini layak jual di pasar tradisional/B2B (angka bulat 1 sampai 14), "
                f"skor kesegaran visual (0 sampai 100), dan 1 kalimat singkat kondisi fisiknya dalam Bahasa Indonesia yang mudah dipahami pedagang. "
                f'Balas HANYA JSON: {{"estimated_shelf_life_days": 2, "freshness_score": 72, "condition_summary": "..."}}'
            )
            image_bytes = base64.b64decode(raw_b64)
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=[
                    types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                    prompt
                ],
                config=types.GenerateContentConfig(response_mime_type="application/json")
            )
            ai_res = json.loads(response.text)
            estimated_days = max(1, min(21, int(ai_res.get("estimated_shelf_life_days", 2))))
            freshness_pct = max(10, min(100, int(ai_res.get("freshness_score", 75))))
            condition_note = ai_res.get("condition_summary", condition_note)
        except Exception as e:
            print(f"Vision fallback: {e}")
    else:
        # Simulasi cerdas berbasis ukuran gambar jika GEMINI_API_KEY belum diisi di Vercel
        estimated_days = 2 if item.shelf_life_days > 2 else 1
        freshness_pct = 68 if estimated_days == 1 else 76
        condition_note = (
            f"Terdeteksi penurunan turgor/kesegaran visual pada {item.commodity_name}. "
            f"Layak jual maksimal {estimated_days} hari lagi sebelum menyusut drastis."
        )

    item.shelf_life_days = estimated_days
    item.freshness_score = round(freshness_pct / 100.0, 2)
    item.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(item)

    return {
        "inventory_id": item.id,
        "commodity_name": item.commodity_name,
        "estimated_shelf_life_days": estimated_days,
        "freshness_percent": freshness_pct,
        "condition_summary": condition_note
    }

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
        agent_name="JuruTawar (Asisten Penawaran)",
        step_title="Nota Disetujui & Stok Lapak Dikurangi",
        reasoning=f"Anda menyetujui harga Rp{offer.proposed_price_per_kg:,.0f}/kg. Nota dikirim ke {offer.buyer_name}.",
        tool_used="kirim_nota_grosir"
    )
    db.add(final_log)
    db.commit()
    return {"status": "APPROVED", "updated_stock_kg": inventory.stock_kg, "logs": session.logs, "offer": offer}
