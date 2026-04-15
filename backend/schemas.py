from pydantic import BaseModel
from typing import Optional, List, Dict, Union
from datetime import datetime

class UserCreate(BaseModel):
    username: str
    email: str
    password: str

class UserOut(BaseModel):
    id: int
    username: str
    email: str
    is_admin: bool
    is_frozen: bool = False
    freeze_reason: Optional[str] = None
    model_config = {"from_attributes": True}

class Token(BaseModel):
    access_token: str
    token_type: str

class WalletOut(BaseModel):
    usd_balance: float
    grantcoin_balance: float
    model_config = {"from_attributes": True}

class PricePoint(BaseModel):
    price: float
    updated_at: datetime

class PriceOut(BaseModel):
    price: float
    change_24h: float
    volume: float
    market_cap: float
    updated_at: datetime
    history: List[PricePoint] = []

class SetPrice(BaseModel):
    price: float
    volume: Optional[float] = None

class MakeAdmin(BaseModel):
    username: str

class AdjustWallet(BaseModel):
    username: str
    usd_balance: Optional[float] = None
    grantcoin_balance: Optional[float] = None

class TradeOrder(BaseModel):
    amount: float

class TradeResult(BaseModel):
    usd_balance: float
    grantcoin_balance: float
    tx_type: str
    amount: float
    price: float

class WithdrawalRequest(BaseModel):
    amount_usd: float
    destination: str  # bank name or wire info

class WithdrawalOut(BaseModel):
    id: int
    amount_usd: float
    destination: str
    status: str
    fee_required: float
    created_at: datetime
    model_config = {"from_attributes": True}

class FreezeUser(BaseModel):
    username: str
    frozen: bool
    reason: str = ""


class BonusGame(BaseModel):
    game_type: str
    card_count: int
    logic: str = "flappy_bird"
    rows: Optional[int] = None
    cols: Optional[int] = None
    ordered: Optional[bool] = False
    allow_repeats: Optional[bool] = False
    target_columns: Optional[List[int]] = None
    bot_choice: Optional[int] = None
    status: str = "open"
    selected_card: Optional[int] = None
    selected_cards: Optional[List[int]] = None
    selected_multiplier: Optional[float] = None
    pick_count: int = 1
    payout_mode: str = "single"
    max_multiplier: Optional[float] = None
    amount_awarded: Optional[float] = None
    played_at: Optional[datetime] = None
    reveal_multipliers: Optional[List[float]] = None


class BonusSession(BaseModel):
    id: int
    status: str
    streak: int
    base_reward: float
    card_count: int
    game_type: str = "flappy"
    selected_card: Optional[int] = None
    selected_multiplier: Optional[float] = None
    amount_awarded: Optional[float] = None
    created_at: datetime
    played_at: Optional[datetime] = None
    reveal_multipliers: Optional[List[float]] = None
    games_count: int = 0
    played_games: int = 0
    remaining_games: int = 0
    games: Optional[Dict[str, BonusGame]] = None


class DailyBonusStatus(BaseModel):
    can_start: bool
    can_play: bool
    current_streak: int
    next_reset_in_seconds: int
    base_reward: float
    card_count: int
    games_count: int = 0
    played_games: int = 0
    remaining_games: int = 0
    active_session: Optional[BonusSession] = None


class BonusStartIn(BaseModel):
    game_type: str = "flappy"


class BonusPlayIn(BaseModel):
    session_id: int
    choice: Union[int, List[int]]
    game_type: str = "flappy"


class BonusPlayOut(BaseModel):
    status: DailyBonusStatus
    message: str
