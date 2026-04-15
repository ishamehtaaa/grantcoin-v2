from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Date, JSON, UniqueConstraint
from sqlalchemy.orm import relationship
from database import Base
from datetime import datetime

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    is_admin = Column(Boolean, default=False)
    is_frozen = Column(Boolean, default=False)
    freeze_reason = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    wallet = relationship("Wallet", back_populates="user", uselist=False)
    transactions = relationship("Transaction", back_populates="user")
    withdrawals = relationship("Withdrawal", back_populates="user")

class Wallet(Base):
    __tablename__ = "wallets"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    usd_balance = Column(Float, default=10000.0)
    grantcoin_balance = Column(Float, default=0.0)
    user = relationship("User", back_populates="wallet")

class Price(Base):
    __tablename__ = "prices"
    id = Column(Integer, primary_key=True, index=True)
    price = Column(Float, nullable=False)
    change_24h = Column(Float, default=0.0)
    volume = Column(Float, default=0.0)
    market_cap = Column(Float, default=0.0)
    updated_at = Column(DateTime, default=datetime.utcnow)

class Transaction(Base):
    __tablename__ = "transactions"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    tx_type = Column(String)  # buy / sell
    amount = Column(Float)
    price = Column(Float)
    usd_total = Column(Float)
    created_at = Column(DateTime, default=datetime.utcnow)
    user = relationship("User", back_populates="transactions")

class Withdrawal(Base):
    __tablename__ = "withdrawals"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    amount_usd = Column(Float)
    destination = Column(String)
    # pending | fee_required | released | blocked
    status = Column(String, default="pending")
    fee_required = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)
    user = relationship("User", back_populates="withdrawals")


class DailyBonusSession(Base):
    __tablename__ = "daily_bonus_sessions"
    __table_args__ = (
        UniqueConstraint("user_id", "session_date", name="uq_daily_bonus_user_day"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    session_date = Column(Date, default=lambda: datetime.utcnow().date(), index=True)
    streak = Column(Integer, default=1)
    base_reward = Column(Float, default=250.0)
    status = Column(String, default="open")
    card_count = Column(Integer, default=6)
    deck = Column(JSON, nullable=True)
    selected_card = Column(Integer, nullable=True)
    selected_multiplier = Column(Float, nullable=True)
    amount_awarded = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)
    played_at = Column(DateTime, nullable=True)
