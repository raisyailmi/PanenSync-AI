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
            # Harga disesuaikan dengan data SISKAPERBAPO Jatim 27 Des 2026
            Inventory(commodity_name="Cabe Rawit Merah", stock_kg=40.0, cost_price_per_kg=45000, current_price_per_kg=61600, shelf_life_days=2, freshness_score=0.75),
            Inventory(commodity_name="Cabe Merah Besar", stock_kg=55.0, cost_price_per_kg=46000, current_price_per_kg=62000, shelf_life_days=2, freshness_score=0.78),
            Inventory(commodity_name="Buncis", stock_kg=35.0, cost_price_per_kg=9500, current_price_per_kg=13600, shelf_life_days=3, freshness_score=0.80),
            Inventory(commodity_name="Tomat", stock_kg=60.0, cost_price_per_kg=11500, current_price_per_kg=17200, shelf_life_days=3, freshness_score=0.82),
            Inventory(commodity_name="Bawang Merah", stock_kg=100.0, cost_price_per_kg=23000, current_price_per_kg=31500, shelf_life_days=14, freshness_score=0.95),
            Inventory(commodity_name="Bawang Putih", stock_kg=80.0, cost_price_per_kg=21000, current_price_per_kg=27900, shelf_life_days=21, freshness_score=0.96),
            Inventory(commodity_name="Kentang", stock_kg=120.0, cost_price_per_kg=12000, current_price_per_kg=17000, shelf_life_days=10, freshness_score=0.92),
            Inventory(commodity_name="Telur Ayam Ras", stock_kg=90.0, cost_price_per_kg=22000, current_price_per_kg=26500, shelf_life_days=7, freshness_score=0.90),
        ]
        db.add_all(items)

    if db.query(B2BBuyer).count() == 0:
        buyers = [
            B2BBuyer(business_name="Katering Bu Sari Malang", category="Katering", preferred_commodities="Cabe Rawit Merah,Cabe Merah Besar,Bawang Merah", min_order_kg=10.0, price_sensitivity="HIGH"),
            B2BBuyer(business_name="Warung Padang Sederhana", category="Warung Makan", preferred_commodities="Cabe Rawit Merah,Tomat,Daging Ayam Ras", min_order_kg=5.0, price_sensitivity="HIGH"),
            B2BBuyer(business_name="Depot Rawon & Soto Jatim", category="Rumah Makan", preferred_commodities="Bawang Merah,Bawang Putih,Buncis", min_order_kg=8.0, price_sensitivity="HIGH"),
            B2BBuyer(business_name="Swalayan Segar Jaya", category="Minimarket", preferred_commodities="Kentang,Wortel,Telur Ayam Ras", min_order_kg=20.0, price_sensitivity="MEDIUM"),
            B2BBuyer(business_name="Dapur Umum & Bakery Nusantara", category="Pabrik Roti/Katering", preferred_commodities="Telur Ayam Ras,Tomat,Kentang", min_order_kg=15.0, price_sensitivity="MEDIUM"),
        ]
        db.add_all(buyers)

    if db.query(MarketPrice).count() == 0:
        prices = [
            MarketPrice(commodity_name="Cabe Rawit Merah", region="Jawa Timur", price_per_kg=61648, recorded_date=datetime.utcnow()),
            MarketPrice(commodity_name="Cabe Merah Besar", region="Jawa Timur", price_per_kg=61953, recorded_date=datetime.utcnow()),
            MarketPrice(commodity_name="Buncis", region="Jawa Timur", price_per_kg=13631, recorded_date=datetime.utcnow()),
            MarketPrice(commodity_name="Tomat", region="Jawa Timur", price_per_kg=17244, recorded_date=datetime.utcnow()),
            MarketPrice(commodity_name="Bawang Merah", region="Jawa Timur", price_per_kg=31489, recorded_date=datetime.utcnow()),
            MarketPrice(commodity_name="Bawang Putih", region="Jawa Timur", price_per_kg=27927, recorded_date=datetime.utcnow()),
            MarketPrice(commodity_name="Kentang", region="Jawa Timur", price_per_kg=16982, recorded_date=datetime.utcnow()),
            MarketPrice(commodity_name="Telur Ayam Ras", region="Jawa Timur", price_per_kg=26477, recorded_date=datetime.utcnow()),
        ]
        db.add_all(prices)

    db.commit()
