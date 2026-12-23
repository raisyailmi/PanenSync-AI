from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, Text, ForeignKey
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()

class Inventory(Base):
    __tablename__ = "inventory"
    id = Column(Integer, primary_key=True, index=True)
    commodity_name = Column(String, index=True)
    stock_kg = Column(Float, nullable=False)
    cost_price_per_kg = Column(Float, nullable=False)
    current_price_per_kg = Column(Float, nullable=False)
    shelf_life_days = Column(Integer, nullable=False)
    freshness_score = Column(Float, default=1.0)
    updated_at = Column(DateTime, default=datetime.utcnow)

class MarketPrice(Base):
    __tablename__ = "market_prices"
    id = Column(Integer, primary_key=True, index=True)
    commodity_name = Column(String, index=True)
    region = Column(String, default="Nasional")
    price_per_kg = Column(Float, nullable=False)
    recorded_date = Column(DateTime, index=True)

class B2BBuyer(Base):
    __tablename__ = "b2b_buyers"
    id = Column(Integer, primary_key=True, index=True)
    business_name = Column(String, nullable=False)
    category = Column(String)
    preferred_commodities = Column(String)
    min_order_kg = Column(Float, default=5.0)
    price_sensitivity = Column(String, default="HIGH")

class AgentSession(Base):
    __tablename__ = "agent_sessions"
    id = Column(String, primary_key=True, index=True)
    inventory_id = Column(Integer, ForeignKey("inventory.id"))
    status = Column(String, default="RUNNING")
    created_at = Column(DateTime, default=datetime.utcnow)
    logs = relationship("AgentLog", back_populates="session", cascade="all, delete-orphan")
    offer = relationship("NegotiationOffer", back_populates="session", uselist=False)

class AgentLog(Base):
    __tablename__ = "agent_logs"
    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String, ForeignKey("agent_sessions.id"))
    agent_name = Column(String)
    step_title = Column(String)
    reasoning = Column(Text)
    tool_used = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    session = relationship("AgentSession", back_populates="logs")

class NegotiationOffer(Base):
    __tablename__ = "negotiation_offers"
    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String, ForeignKey("agent_sessions.id"))
    buyer_name = Column(String, default="Katering Bu Sari")
    proposed_price_per_kg = Column(Float, nullable=False)
    bundle_quantity_kg = Column(Float, nullable=False)
    total_revenue = Column(Float, nullable=False)
    draft_message = Column(Text, nullable=False)
    approval_status = Column(String, default="PENDING")
    session = relationship("AgentSession", back_populates="offer")
