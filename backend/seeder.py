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
            Inventory(commodity_name="Cabai Rawit Merah", stock_kg=40.0, cost_price_per_kg=35000, current_price_per_kg=48000, shelf_life_days=2, freshness_score=0.75),
            Inventory(commodity_name="Bawang Merah", stock_kg=100.0, cost_price_per_kg=24000, current_price_per_kg=34000, shelf_life_days=14, freshness_score=0.95),
            Inventory(commodity_name="Tomat Merah", stock_kg=60.0, cost_price_per_kg=8000, current_price_per_kg=13000, shelf_life_days=3, freshness_score=0.80),
        ]
        db.add_all(items)

    if db.query(B2BBuyer).count() == 0:
        buyers = [
            B2BBuyer(business_name="Katering Bu Sari", category="Katering", preferred_commodities="Cabai Rawit Merah,Bawang Merah", min_order_kg=10.0, price_sensitivity="HIGH"),
            B2BBuyer(business_name="Warung Padang Sederhana", category="Warung Makan", preferred_commodities="Cabai Rawit Merah,Tomat Merah", min_order_kg=5.0, price_sensitivity="HIGH"),
            B2BBuyer(business_name="Swalayan Segar Jaya", category="Minimarket", preferred_commodities="Bawang Merah,Tomat Merah", min_order_kg=20.0, price_sensitivity="MEDIUM"),
        ]
        db.add_all(buyers)

    if db.query(MarketPrice).count() == 0:
        prices = [
            MarketPrice(commodity_name="Cabai Rawit Merah", price_per_kg=46000, recorded_date=datetime.utcnow()),
            MarketPrice(commodity_name="Bawang Merah", price_per_kg=33500, recorded_date=datetime.utcnow()),
            MarketPrice(commodity_name="Tomat Merah", price_per_kg=12000, recorded_date=datetime.utcnow()),
        ]
        db.add_all(prices)

    db.commit()
