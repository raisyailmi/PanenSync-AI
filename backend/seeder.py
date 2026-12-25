from datetime import datetime
from sqlalchemy.orm import Session
from models import Inventory, B2BBuyer, MarketPrice, AgentSession, AgentLog, NegotiationOffer

def seed_initial_data(db: Session, force_reset: bool = False):
    if force_reset:
        db.query(NegotiationOffer).delete()
        db.query(AgentLog).delete()
        db.query(AgentSession).delete()
        db.query(Inventory).delete()
        db.query(B2BBuyer).delete()
        db.query(MarketPrice).delete()
        db.commit()

    if db.query(Inventory).count() == 0:
        items = [
            # Disesuaikan dengan harga pasar SISKAPERBAPO Jatim 25 Des 2026
            Inventory(commodity_name="Cabe Rawit Merah", stock_kg=40.0, cost_price_per_kg=45000, current_price_per_kg=60900, shelf_life_days=2, freshness_score=0.75),
            Inventory(commodity_name="Bawang Merah", stock_kg=100.0, cost_price_per_kg=23000, current_price_per_kg=31400, shelf_life_days=14, freshness_score=0.95),
            Inventory(commodity_name="Tomat", stock_kg=60.0, cost_price_per_kg=11000, current_price_per_kg=16700, shelf_life_days=3, freshness_score=0.80),
        ]
        db.add_all(items)

    if db.query(B2BBuyer).count() == 0:
        buyers = [
            B2BBuyer(business_name="Katering Bu Sari Malang", category="Katering", preferred_commodities="Cabe Rawit Merah,Bawang Merah", min_order_kg=10.0, price_sensitivity="HIGH"),
            B2BBuyer(business_name="Warung Padang Sederhana", category="Warung Makan", preferred_commodities="Cabe Rawit Merah,Tomat", min_order_kg=5.0, price_sensitivity="HIGH"),
            B2BBuyer(business_name="Swalayan Segar Jaya", category="Minimarket", preferred_commodities="Bawang Merah,Tomat", min_order_kg=20.0, price_sensitivity="MEDIUM"),
        ]
        db.add_all(buyers)

    if db.query(MarketPrice).count() == 0:
        prices = [
            MarketPrice(commodity_name="Cabe Rawit Merah", region="Jawa Timur", price_per_kg=60904, recorded_date=datetime.utcnow()),
            MarketPrice(commodity_name="Bawang Merah", region="Jawa Timur", price_per_kg=31387, recorded_date=datetime.utcnow()),
            MarketPrice(commodity_name="Tomat", region="Jawa Timur", price_per_kg=16672, recorded_date=datetime.utcnow()),
        ]
        db.add_all(prices)

    db.commit()
