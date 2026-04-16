from datetime import datetime, timedelta
import random
import auth
import models
import schemas
from database import SessionLocal, engine
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from price_engine import engine as price_engine, seed_price_history

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="GrantCoin Exchange")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


BONUS_GAME_TYPE = "flappy"
BONUS_GAME = {
    "logic": "flappy_bird",
    "rows": 1,
    "cols": 1,
    "pick_count": 1,
    "payout_mode": "sum",
    "max_multiplier": 8.0,
    "flappy": {
        "score_thresholds": [10, 20, 40, 60, 90, 120],
        "base_multiplier": 0.2,
        "step": 0.06,
    },
}


def _get_bonus_game_config(game_type: str):
    if game_type == BONUS_GAME_TYPE:
        return BONUS_GAME
    return BONUS_GAME


def _get_bonus_rules(game_type: str, key: str, default):
    config = _get_bonus_game_config(game_type)
    return config.get(key, default)


def _coerce_int(value, default: int, min_value: int = 1, max_value: int = 99):
    try:
        parsed = int(value)
    except Exception:
        return default
    if parsed < min_value or parsed > max_value:
        return default
    return parsed


def _coerce_float(value, default=None):
    if value is None:
        return default
    try:
        parsed = float(value)
    except Exception:
        return default
    return parsed


def _build_bonus_game_payload(game_type: str = BONUS_GAME_TYPE):
    config = _get_bonus_game_config(game_type)
    payout_mode = config.get("payout_mode", "single")
    max_multiplier = _coerce_float(config.get("max_multiplier"))
    logic = config.get("logic", "flappy_bird")
    rows = _coerce_int(config.get("rows"), 1, 1, 20)
    cols = _coerce_int(config.get("cols"), 1, 1, 20)
    pick_count = _coerce_int(config.get("pick_count"), 1, 1, 10)
    card_count = max(1, rows * cols)
    options = [1.0]

    return {
        "game_type": game_type,
        "card_count": card_count,
        "logic": logic,
        "rows": rows,
        "cols": cols,
        "status": "open",
        "options": options,
        "selected_card": None,
        "selected_cards": [],
        "selected_multiplier": None,
        "pick_count": pick_count,
        "payout_mode": payout_mode,
        "max_multiplier": max_multiplier,
        "amount_awarded": 0.0,
        "played_at": None,
    }


def _coerce_game_session_payload(raw: dict):
    if not isinstance(raw, dict):
        return None

    game_type = raw.get("game_type", BONUS_GAME_TYPE)
    if game_type != BONUS_GAME_TYPE:
        return None

    options = raw.get("options", [])
    if not isinstance(options, list):
        options = []

    config = _get_bonus_game_config(game_type)
    rows = _coerce_int(raw.get("rows"), config.get("rows", 1), 1, 20)
    cols = _coerce_int(raw.get("cols"), config.get("cols", 1), 1, 20)
    max_cards = max(1, rows * cols)
    card_count = _coerce_int(raw.get("card_count"), max_cards, 1, max_cards)

    status = raw.get("status", "open")
    if status not in ("open", "claimed"):
        status = "open"
    config_logic = config.get("logic", "flappy_bird")
    pick_count = _coerce_int(raw.get("pick_count", _get_bonus_rules(game_type, "pick_count", 1)), 1, 1, 1)
    logic = raw.get("logic", config_logic)
    if logic != "flappy_bird":
        logic = config_logic

    return {
        "game_type": game_type,
        "card_count": card_count,
        "logic": logic,
        "rows": rows,
        "cols": cols,
        "status": status,
        "options": options[:1] if options else [1.0],
        "selected_card": raw.get("selected_card"),
        "selected_multiplier": raw.get("selected_multiplier"),
        "selected_cards": (
            [i for i in raw.get("selected_cards", []) if isinstance(i, int)]
            if isinstance(raw.get("selected_cards"), list)
            else []
        ),
        "pick_count": 1,
        "payout_mode": raw.get("payout_mode") or _get_bonus_rules(game_type, "payout_mode", "single"),
        "max_multiplier": _coerce_float(
            raw.get("max_multiplier"), _coerce_float(_get_bonus_rules(game_type, "max_multiplier", None))
        ),
        "amount_awarded": float(raw.get("amount_awarded", 0.0) or 0.0),
        "played_at": raw.get("played_at"),
    }


def _coerce_session_game_map(session: models.DailyBonusSession):
    deck = session.deck
    config = _get_bonus_game_config(BONUS_GAME_TYPE)
    fallback_rows = _coerce_int(config.get("rows"), 1, 1, 20)
    fallback_cols = _coerce_int(config.get("cols"), 1, 1, 20)
    fallback_card_count = max(1, fallback_rows * fallback_cols)
    fallback_options = []

    if isinstance(deck, dict) and deck.get("version") == 2 and isinstance(deck.get("games"), dict):
        raw_game = deck["games"].get(BONUS_GAME_TYPE)
        game_state = _coerce_game_session_payload(raw_game)
        if game_state is not None:
            return {BONUS_GAME_TYPE: game_state}

    if isinstance(deck, dict):
        raw_options = deck.get("options")
        if isinstance(raw_options, list):
            fallback_options = raw_options[:fallback_card_count]
    if len(fallback_options) != 1:
        fallback_options = [1.0]

    game_state = _build_bonus_game_payload(BONUS_GAME_TYPE)
    game_state.update(
        {
            "status": "open" if session.status != "claimed" else "claimed",
            "options": fallback_options,
            "selected_card": session.selected_card,
            "selected_multiplier": session.selected_multiplier,
            "selected_cards": [session.selected_card] if session.selected_card is not None else [],
            "pick_count": 1,
            "amount_awarded": float(session.amount_awarded or 0.0),
            "played_at": session.played_at.isoformat() if session.played_at else None,
        }
    )
    game_state["rows"] = fallback_rows
    game_state["cols"] = fallback_cols
    game_state["card_count"] = 1
    return {BONUS_GAME_TYPE: game_state}


def _build_daily_bonus_payload():
    return {
        "version": 2,
        "games": {
            BONUS_GAME_TYPE: _build_bonus_game_payload(BONUS_GAME_TYPE),
        },
    }


def _resolve_flappy_multiplier(score: int):
    config = _get_bonus_game_config(BONUS_GAME_TYPE)
    flappy = config.get("flappy", {})
    thresholds = flappy.get("score_thresholds", [])
    base = _coerce_float(flappy.get("base_multiplier"), 0.2) or 0.2
    step = _coerce_float(flappy.get("step"), 0.06) or 0.06
    score_value = max(0, int(score))
    cleared = sum(1 for threshold in thresholds if score_value >= int(threshold))
    multiplier = base + (cleared * step) + (min(score_value, 180) * 0.012)
    cap = _coerce_float(config.get("max_multiplier"), 8.0)
    if cap is not None:
        multiplier = min(multiplier, cap)
    return round(multiplier, 4)


def _utc_now():
    return datetime.utcnow()


def _utc_today():
    return _utc_now().date()


def _seconds_until_reset():
    now = _utc_now()
    tomorrow = datetime.combine(now.date() + timedelta(days=1), datetime.min.time())
    return int((tomorrow - now).total_seconds())


def _base_bonus_for_streak(streak: int) -> float:
    if streak <= 0:
        streak = 1
    return round(250.0 + (streak - 1) * 40.0, 2)


def _build_bonus_session_payload(session: models.DailyBonusSession, reveal: bool = False):
    games = _coerce_session_game_map(session)
    raw = games.get(BONUS_GAME_TYPE, {})
    remaining = 1 if raw.get("status") == "open" else 0
    played = 1 if raw.get("status") == "claimed" else 0
    total_awarded = float(session.amount_awarded or 0.0)
    active_game = BONUS_GAME_TYPE if raw else None
    payload_game = {
        "game_type": BONUS_GAME_TYPE,
        "card_count": raw.get("card_count"),
        "logic": raw.get("logic"),
        "rows": raw.get("rows"),
        "cols": raw.get("cols"),
        "status": raw.get("status"),
        "selected_card": raw.get("selected_card"),
        "selected_multiplier": raw.get("selected_multiplier"),
        "selected_cards": raw.get("selected_cards", []),
        "pick_count": raw.get("pick_count", 1),
        "payout_mode": raw.get("payout_mode", "single"),
        "max_multiplier": raw.get("max_multiplier"),
        "amount_awarded": raw.get("amount_awarded", 0.0),
        "played_at": raw.get("played_at"),
    }
    if raw.get("status") == "claimed" and reveal:
        payload_game["reveal_multipliers"] = raw.get("options")

    payload = {
        "id": session.id,
        "status": session.status,
        "streak": session.streak,
        "base_reward": session.base_reward,
        "card_count": session.card_count,
        "game_type": active_game,
        "amount_awarded": round(total_awarded, 6),
        "created_at": session.created_at,
        "played_at": session.played_at,
        "games_count": 1,
        "played_games": played,
        "remaining_games": remaining,
        "games": {BONUS_GAME_TYPE: payload_game},
    }
    return payload


def _apply_referral_bonus_if_eligible(db: Session, user: models.User):
    referral = (
        db.query(models.Referral)
        .filter(
            models.Referral.referred_user_id == user.id,
            models.Referral.bonus_awarded_at.is_(None),
        )
        .first()
    )
    if not referral:
        return None

    referrer_wallet = db.query(models.Wallet).filter(models.Wallet.user_id == referral.referrer_user_id).first()
    if not referrer_wallet:
        return None

    referrer_wallet.usd_balance += referral.bonus_amount
    referral.bonus_awarded_at = _utc_now()
    db.add(models.Transaction(
        user_id=referral.referrer_user_id,
        tx_type="referral_bonus",
        amount=referral.bonus_amount,
        price=0.0,
        usd_total=referral.bonus_amount,
        created_at=_utc_now(),
    ))
    db.add(referral)
    return {
        "referrer_user_id": referral.referrer_user_id,
        "bonus_amount": referral.bonus_amount,
    }


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    payload = auth.decode_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = db.query(models.User).filter(models.User.username == payload.get("sub")).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

# ── Auth ──────────────────────────────────────────────────────────────────────

@app.post("/auth/register", response_model=schemas.UserOut)
def register(user_in: schemas.UserCreate, db: Session = Depends(get_db)):
    if db.query(models.User).filter(models.User.username == user_in.username).first():
        raise HTTPException(status_code=400, detail="Username already taken")
    if db.query(models.User).filter(models.User.email == user_in.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    referrer = None
    referral_code = (user_in.referral_code or "").strip()
    if referral_code:
        referrer = db.query(models.User).filter(models.User.username == referral_code).first()
        if not referrer:
            raise HTTPException(status_code=400, detail="Referral code is invalid")
        if referrer.username == user_in.username:
            raise HTTPException(status_code=400, detail="You cannot refer yourself")
    hashed = auth.hash_password(user_in.password)
    user = models.User(
        username=user_in.username,
        email=user_in.email,
        hashed_password=hashed,
        is_admin=False,
        is_frozen=False,
    )
    db.add(user)
    db.flush()
    # Give new user a welcome balance
    wallet = models.Wallet(
        user_id=user.id,
        usd_balance=10000.00,
        grantcoin_balance=0.0,
    )
    db.add(wallet)
    if referrer:
        db.add(models.Referral(
            referrer_user_id=referrer.id,
            referred_user_id=user.id,
            bonus_amount=250.0,
        ))
    db.commit()
    db.refresh(user)
    return user

@app.post("/auth/login", response_model=schemas.Token)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.username == form.username).first()
    if not user or not auth.verify_password(form.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = auth.create_token({"sub": user.username})
    return {"access_token": token, "token_type": "bearer"}

# ── User / Wallet ─────────────────────────────────────────────────────────────

@app.get("/me", response_model=schemas.UserOut)
def me(current_user: models.User = Depends(get_current_user)):
    return current_user

@app.get("/wallet", response_model=schemas.WalletOut)
def get_wallet(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    wallet = db.query(models.Wallet).filter(models.Wallet.user_id == current_user.id).first()
    if not wallet:
        raise HTTPException(status_code=404, detail="Wallet not found")
    return wallet


@app.get("/referrals/me", response_model=schemas.ReferralStats)
def get_referral_stats(
    request: Request,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    referrals = db.query(models.Referral).filter(models.Referral.referrer_user_id == current_user.id).all()
    earned_usd = round(sum(ref.bonus_amount for ref in referrals if ref.bonus_awarded_at is not None), 2)
    pending_referrals = sum(1 for ref in referrals if ref.bonus_awarded_at is None)
    base_url = str(request.base_url).rstrip("/")
    return schemas.ReferralStats(
        referral_link=f"{base_url}/register?ref={current_user.username}",
        referred_users=len(referrals),
        earned_usd=earned_usd,
        pending_referrals=pending_referrals,
    )

# ── Price ─────────────────────────────────────────────────────────────────────

@app.get("/price", response_model=schemas.PriceOut)
def get_price(db: Session = Depends(get_db)):
    price = db.query(models.Price).order_by(models.Price.id.desc()).first()
    if not price:
        raise HTTPException(status_code=404, detail="No price set")
    history = db.query(models.Price).order_by(models.Price.id.desc()).limit(200).all()
    history.reverse()
    return schemas.PriceOut(
        price=price.price,
        change_24h=price.change_24h,
        volume=price.volume,
        market_cap=price.market_cap,
        updated_at=price.updated_at,
        history=[schemas.PricePoint(price=p.price, updated_at=p.updated_at) for p in history],
    )

@app.post("/admin/set-price", response_model=schemas.PriceOut)
def set_price(
    body: schemas.SetPrice,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Admins only")
    last = db.query(models.Price).order_by(models.Price.id.desc()).first()
    old_price = last.price if last else body.price
    change = ((body.price - old_price) / old_price * 100) if old_price else 0
    supply = 21_000_000
    new_price = models.Price(
        price=body.price,
        change_24h=round(change, 2),
        volume=body.volume or round(body.price * 1_500_000 * (0.8 + 0.4 * abs(change) / 100), 2),
        market_cap=round(body.price * supply, 2),
        updated_at=datetime.utcnow(),
    )
    db.add(new_price)
    db.commit()
    db.refresh(new_price)
    history = db.query(models.Price).order_by(models.Price.id.desc()).limit(200).all()
    history.reverse()
    return schemas.PriceOut(
        price=new_price.price,
        change_24h=new_price.change_24h,
        volume=new_price.volume,
        market_cap=new_price.market_cap,
        updated_at=new_price.updated_at,
        history=[schemas.PricePoint(price=p.price, updated_at=p.updated_at) for p in history],
    )

@app.post("/admin/make-admin")
def make_admin(
    body: schemas.MakeAdmin,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Admins only")
    target = db.query(models.User).filter(models.User.username == body.username).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    target.is_admin = True
    db.commit()
    return {"ok": True}

@app.post("/admin/adjust-wallet")
def adjust_wallet(
    body: schemas.AdjustWallet,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Admins only")
    target = db.query(models.User).filter(models.User.username == body.username).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    wallet = db.query(models.Wallet).filter(models.Wallet.user_id == target.id).first()
    if body.usd_balance is not None:
        wallet.usd_balance = body.usd_balance
    if body.grantcoin_balance is not None:
        wallet.grantcoin_balance = body.grantcoin_balance
    db.commit()
    return {"ok": True}


@app.post("/admin/disasters/tsunami")
def trigger_global_tsunami(
    body: schemas.GlobalDisaster,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Admins only")

    severity = max(0.1, min(1.0, float(body.severity or 1.0)))
    now = _utc_now()
    wallets = (
        db.query(models.Wallet, models.User)
        .join(models.User, models.User.id == models.Wallet.user_id)
        .filter(models.User.is_admin == False)
        .all()
    )

    impacted_users = 0
    total_usd_loss = 0.0
    total_gtc_loss = 0.0

    for wallet, user in wallets:
        usd_fraction = min(0.97, random.uniform(0.55, 0.9) * severity)
        gtc_fraction = min(0.97, random.uniform(0.4, 0.85) * severity)
        usd_loss = round(wallet.usd_balance * usd_fraction, 2) if wallet.usd_balance > 0 else 0.0
        gtc_loss = round(wallet.grantcoin_balance * gtc_fraction, 6) if wallet.grantcoin_balance > 0 else 0.0

        if usd_loss <= 0 and gtc_loss <= 0:
            continue

        wallet.usd_balance = max(0.0, round(wallet.usd_balance - usd_loss, 2))
        wallet.grantcoin_balance = max(0.0, round(wallet.grantcoin_balance - gtc_loss, 6))
        total_usd_loss += usd_loss
        total_gtc_loss += gtc_loss
        impacted_users += 1

        db.add(models.Transaction(
            user_id=user.id,
            tx_type="disaster_loss",
            amount=usd_loss if usd_loss > 0 else gtc_loss,
            price=0.0,
            usd_total=usd_loss,
            created_at=now,
        ))

    db.commit()
    return {
        "ok": True,
        "event_id": "global_tsunami",
        "title": "TSUNAMI HIT THE EXCHANGE",
        "body": "A massive tsunami wiped out custody systems and slammed every retail wallet on the platform.",
        "severity": severity,
        "impacted_users": impacted_users,
        "total_usd_loss": round(total_usd_loss, 2),
        "total_gtc_loss": round(total_gtc_loss, 6),
    }

@app.post("/admin/freeze-user")
def freeze_user(
    body: schemas.FreezeUser,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Admins only")
    target = db.query(models.User).filter(models.User.username == body.username).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    target.is_frozen = body.frozen
    target.freeze_reason = body.reason if body.frozen else None
    db.commit()
    return {"ok": True}

@app.get("/admin/users")
def list_users(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Admins only")
    users = db.query(models.User).all()
    result = []
    for u in users:
        wallet = db.query(models.Wallet).filter(models.Wallet.user_id == u.id).first()
        result.append({
            "id": u.id,
            "username": u.username,
            "email": u.email,
            "is_admin": u.is_admin,
            "is_frozen": u.is_frozen,
            "freeze_reason": u.freeze_reason,
            "usd_balance": wallet.usd_balance if wallet else 0,
            "grantcoin_balance": wallet.grantcoin_balance if wallet else 0,
        })
    return result

# ── Ad Rewards ────────────────────────────────────────────────────────────────

AD_REWARD_USD = 500.0        # USD per ad watched
AD_COOLDOWN_SECONDS = 30     # minimum seconds between rewards

_ad_cooldowns = {}  # user_id -> last_reward_time
_disaster_cooldowns = {}  # user_id -> last_disaster_check

DISASTER_CHECK_COOLDOWN_SECONDS = 45
DISASTER_EVENT_CHANCE = 0.14
DISASTER_EVENTS = [
    {
        "id": "earthquake_vault",
        "title": "EARTHQUAKE HIT THE VAULT",
        "body": "A structural failure tore through the custody bunker. Your cash reserve was crushed under the rubble.",
        "icon": "🌎",
        "kind": "usd",
        "loss_min": 0.22,
        "loss_max": 0.58,
    },
    {
        "id": "bridge_hack",
        "title": "BRIDGE HACK",
        "body": "A routing exploit drained hot-wallet liquidity. Part of your GTC stack vanished before confirmations settled.",
        "icon": "💥",
        "kind": "gtc",
        "loss_min": 0.12,
        "loss_max": 0.34,
    },
    {
        "id": "liquidation_cascade",
        "title": "LIQUIDATION CASCADE",
        "body": "Market makers ran the stops and your account got clipped across both sides of the book.",
        "icon": "📉",
        "kind": "mixed",
        "loss_min": 0.10,
        "loss_max": 0.28,
    },
    {
        "id": "tax_seizure",
        "title": "EMERGENCY TAX SEIZURE",
        "body": "Compliance froze part of your wallet pending review. The desk is calling it a temporary reserve extraction.",
        "icon": "🏦",
        "kind": "usd",
        "loss_min": 0.18,
        "loss_max": 0.42,
    },
]

DISASTER_REGIME_MULTIPLIERS = {
    "balanced": 0.55,
    "trend": 0.9,
    "squeeze": 1.45,
    "panic": 2.2,
}

@app.post("/rewards/ad")
def claim_ad_reward(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.is_frozen:
        raise HTTPException(status_code=403, detail="Account suspended.")

    now = datetime.utcnow()
    last = _ad_cooldowns.get(current_user.id)
    if last and (now - last).total_seconds() < AD_COOLDOWN_SECONDS:
        remaining = int(AD_COOLDOWN_SECONDS - (now - last).total_seconds())
        raise HTTPException(status_code=429, detail=f"Wait {remaining}s before watching another ad.")

    wallet = db.query(models.Wallet).filter(models.Wallet.user_id == current_user.id).first()
    if not wallet:
        raise HTTPException(status_code=404, detail="Wallet not found")

    wallet.usd_balance += AD_REWARD_USD
    _ad_cooldowns[current_user.id] = now

    tx = models.Transaction(
        user_id=current_user.id,
        tx_type="ad_reward",
        amount=AD_REWARD_USD,
        price=0.0,
        usd_total=AD_REWARD_USD,
        created_at=now,
    )
    db.add(tx)
    db.commit()
    db.refresh(wallet)

    return {
        "usd_balance": wallet.usd_balance,
        "grantcoin_balance": wallet.grantcoin_balance,
        "reward": AD_REWARD_USD,
        "message": f"${AD_REWARD_USD:.0f} USD added to your account!",
    }


# ── Random Events & Airdrop ──────────────────────────────────────────────────

AIRDROP_COOLDOWN_SECONDS = 60
_airdrop_cooldowns = {}  # user_id -> last_airdrop_time

MARKET_EVENTS = [
    {"id": "double_bonus", "title": "2X BONUS HOUR", "description": "All daily bonuses doubled for the next 60 minutes", "icon": "\U0001f525", "expires_in": 3420},
    {"id": "flash_sale", "title": "FLASH LIQUIDATION SALE", "description": "Discounted GTC available \u2014 limited time", "icon": "\u26a1", "expires_in": 1800},
    {"id": "whale_alert", "title": "WHALE ACCUMULATION", "description": "Large institutional buyer detected \u2014 price impact imminent", "icon": "\U0001f433", "expires_in": 2700},
    {"id": "airdrop_window", "title": "AIRDROP WINDOW OPEN", "description": "Claim your free GTC airdrop before it closes", "icon": "\U0001f381", "expires_in": 900},
]


@app.post("/rewards/airdrop")
def claim_airdrop(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.is_frozen:
        raise HTTPException(status_code=403, detail="Account suspended.")

    now = datetime.utcnow()
    last = _airdrop_cooldowns.get(current_user.id)
    if last and (now - last).total_seconds() < AIRDROP_COOLDOWN_SECONDS:
        remaining = int(AIRDROP_COOLDOWN_SECONDS - (now - last).total_seconds())
        raise HTTPException(status_code=429, detail=f"Airdrop cooldown — wait {remaining}s.")

    wallet = db.query(models.Wallet).filter(models.Wallet.user_id == current_user.id).first()
    if not wallet:
        raise HTTPException(status_code=404, detail="Wallet not found")

    airdrop_amount = round(random.uniform(100, 1000), 6)
    wallet.grantcoin_balance += airdrop_amount
    _airdrop_cooldowns[current_user.id] = now

    tx = models.Transaction(
        user_id=current_user.id,
        tx_type="airdrop",
        amount=airdrop_amount,
        price=0.0,
        usd_total=0.0,
        created_at=now,
    )
    db.add(tx)
    db.commit()
    db.refresh(wallet)

    return {
        "usd_balance": wallet.usd_balance,
        "grantcoin_balance": wallet.grantcoin_balance,
        "airdrop_amount": airdrop_amount,
        "message": f"Surprise airdrop! You received {airdrop_amount:.6f} GTC!",
    }


@app.get("/events/active")
def get_active_events():
    count = random.randint(1, 2)
    events = random.sample(MARKET_EVENTS, count)
    return {"events": events}


@app.post("/events/disaster-check")
def maybe_trigger_disaster(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.is_frozen:
        raise HTTPException(status_code=403, detail="Account suspended.")

    now = _utc_now()
    last_check = _disaster_cooldowns.get(current_user.id)
    if last_check and (now - last_check).total_seconds() < DISASTER_CHECK_COOLDOWN_SECONDS:
        return {"triggered": False}
    _disaster_cooldowns[current_user.id] = now

    engine_state = price_engine.get_state()
    regime = engine_state.get("regime", "balanced")
    mode = engine_state.get("mode", "organic")
    regime_multiplier = DISASTER_REGIME_MULTIPLIERS.get(regime, 1.0)

    latest_price = db.query(models.Price).order_by(models.Price.id.desc()).first()
    change_24h = float(latest_price.change_24h or 0.0) if latest_price else 0.0
    volatility_multiplier = 1.0
    if abs(change_24h) >= 30:
        volatility_multiplier = 2.4
    elif abs(change_24h) >= 18:
        volatility_multiplier = 1.8
    elif abs(change_24h) >= 10:
        volatility_multiplier = 1.35

    mode_multiplier = 1.0
    if mode == "crash":
        mode_multiplier = 2.6
    elif mode == "dump":
        mode_multiplier = 1.7
    elif mode == "pump":
        mode_multiplier = 1.15

    disaster_chance = min(0.65, DISASTER_EVENT_CHANCE * regime_multiplier * volatility_multiplier * mode_multiplier)

    if current_user.is_admin or random.random() >= disaster_chance:
        return {"triggered": False}

    wallet = db.query(models.Wallet).filter(models.Wallet.user_id == current_user.id).first()
    if not wallet:
        raise HTTPException(status_code=404, detail="Wallet not found")

    weighted_events = []
    for event in DISASTER_EVENTS:
        weight = 1.0
        if regime == "panic" and event["kind"] in ("usd", "mixed"):
            weight *= 1.45
        if mode in ("dump", "crash") and event["kind"] in ("gtc", "mixed"):
            weight *= 1.35
        if change_24h < -12 and event["id"] == "liquidation_cascade":
            weight *= 1.7
        if abs(change_24h) > 20 and event["id"] == "bridge_hack":
            weight *= 1.25
        weighted_events.append((event, weight))
    event = random.choices(
        [entry[0] for entry in weighted_events],
        weights=[entry[1] for entry in weighted_events],
        k=1,
    )[0]

    severity_multiplier = 1.0
    if regime == "squeeze":
        severity_multiplier *= 1.18
    elif regime == "panic":
        severity_multiplier *= 1.42
    if mode == "crash":
        severity_multiplier *= 1.45
    elif mode == "dump":
        severity_multiplier *= 1.18
    if change_24h <= -20:
        severity_multiplier *= 1.35
    elif abs(change_24h) >= 12:
        severity_multiplier *= 1.12

    loss_fraction = min(0.82, random.uniform(event["loss_min"], event["loss_max"]) * severity_multiplier)
    usd_loss = 0.0
    gtc_loss = 0.0

    if event["kind"] in ("usd", "mixed") and wallet.usd_balance > 0:
        usd_fraction = loss_fraction if event["kind"] == "usd" else loss_fraction * random.uniform(0.45, 0.8)
        usd_loss = round(wallet.usd_balance * usd_fraction, 2)
        wallet.usd_balance = max(0.0, round(wallet.usd_balance - usd_loss, 2))

    if event["kind"] in ("gtc", "mixed") and wallet.grantcoin_balance > 0:
        gtc_fraction = loss_fraction if event["kind"] == "gtc" else loss_fraction * random.uniform(0.45, 0.8)
        gtc_loss = round(wallet.grantcoin_balance * gtc_fraction, 6)
        wallet.grantcoin_balance = max(0.0, round(wallet.grantcoin_balance - gtc_loss, 6))

    if usd_loss <= 0 and gtc_loss <= 0:
        return {"triggered": False}

    tx_amount = usd_loss if usd_loss > 0 else gtc_loss
    db.add(models.Transaction(
        user_id=current_user.id,
        tx_type="disaster_loss",
        amount=tx_amount,
        price=0.0,
        usd_total=usd_loss,
        created_at=now,
    ))
    db.commit()
    db.refresh(wallet)

    return {
        "triggered": True,
        "event_id": event["id"],
        "title": event["title"],
        "body": event["body"],
        "icon": event["icon"],
        "market_regime": regime,
        "market_mode": mode,
        "market_change_24h": change_24h,
        "usd_loss": usd_loss,
        "gtc_loss": gtc_loss,
        "usd_balance": wallet.usd_balance,
        "grantcoin_balance": wallet.grantcoin_balance,
    }


# ── Price Simulation Control ──────────────────────────────────────────────────

@app.get("/admin/simulation")
def get_simulation_state(
    current_user: models.User = Depends(get_current_user),
):
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Admins only")
    return price_engine.get_state()


@app.post("/admin/simulation")
def set_simulation(
    body: schemas.SimulationControl,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Admins only")

    kwargs = {}
    if body.tick_interval is not None:
        kwargs["tick_interval"] = max(0.5, body.tick_interval)
    if body.volatility is not None:
        kwargs["volatility"] = body.volatility
    if body.drift is not None:
        kwargs["drift"] = body.drift

    if body.mode == "pump":
        if not body.target:
            raise HTTPException(status_code=400, detail="Pump mode requires a target price")
        kwargs["pump_target"] = body.target
        if body.speed:
            kwargs["pump_speed"] = body.speed
        price_engine.set_mode("pump", **kwargs)
    elif body.mode == "dump":
        if not body.target:
            raise HTTPException(status_code=400, detail="Dump mode requires a target price")
        kwargs["dump_target"] = body.target
        if body.speed:
            kwargs["dump_speed"] = body.speed
        price_engine.set_mode("dump", **kwargs)
    elif body.mode == "crash":
        kwargs["dump_target"] = body.target  # optional floor
        if body.speed:
            kwargs["dump_speed"] = body.speed
        price_engine.set_mode("crash", **kwargs)
    elif body.mode == "pause":
        price_engine.set_mode("pause", **kwargs)
    elif body.mode == "organic":
        price_engine.set_mode("organic", **kwargs)
    elif body.mode is None:
        # Just updating parameters without changing mode
        price_engine.configure(**kwargs)
    else:
        raise HTTPException(status_code=400, detail=f"Unknown mode: {body.mode}")

    return price_engine.get_state()


@app.post("/admin/simulation/reset-history")
def reset_price_history(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Wipe price history and re-seed. Useful for demos."""
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Admins only")
    price_engine.set_mode("pause")
    db.query(models.Price).delete()
    db.commit()
    seed_price_history(starting_price=0.0042, hours=24, ticks_per_hour=20)
    price_engine.set_mode("organic")
    return {"ok": True, "message": "Price history reset and simulation restarted"}


# ── Trading ───────────────────────────────────────────────────────────────────

@app.post("/trade/buy", response_model=schemas.TradeResult)
def buy(
    body: schemas.TradeOrder,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.is_frozen:
        raise HTTPException(status_code=403, detail="Account suspended. Contact support@grantcoin.io to resolve.")
    wallet = db.query(models.Wallet).filter(models.Wallet.user_id == current_user.id).first()
    price_row = db.query(models.Price).order_by(models.Price.id.desc()).first()
    if not price_row:
        raise HTTPException(status_code=400, detail="No price set")
    cost = body.amount * price_row.price
    if wallet.usd_balance < cost:
        raise HTTPException(status_code=400, detail="Insufficient USD balance")

    # Luck system: random slippage on fills
    luck = None
    actual_amount = body.amount
    roll = random.random()
    if roll < 0.06:
        penalty_pct = round(random.uniform(8.0, 14.0), 1)
        actual_amount = round(body.amount * (1 - penalty_pct / 100), 6)
        luck = {
            "type": "rugged",
            "penalty_pct": penalty_pct,
            "message": f"Whale sweep hit your order — {penalty_pct}% of the quoted fill vanished into slippage",
        }
    elif roll < 0.24:
        bonus_pct = round(random.uniform(1.0, 5.0), 1)
        actual_amount = round(body.amount * (1 + bonus_pct / 100), 6)
        luck = {"type": "lucky", "bonus_pct": bonus_pct, "message": f"Price improved! {bonus_pct}% bonus"}
    elif roll < 0.38:
        penalty_pct = round(random.uniform(2.0, 4.0), 1)
        actual_amount = round(body.amount * (1 - penalty_pct / 100), 6)
        luck = {"type": "unlucky", "penalty_pct": penalty_pct, "message": f"Slippage detected \u2014 {penalty_pct}% less than quoted"}

    wallet.usd_balance -= cost
    wallet.grantcoin_balance += actual_amount
    _apply_referral_bonus_if_eligible(db, current_user)
    tx = models.Transaction(
        user_id=current_user.id,
        tx_type="buy",
        amount=actual_amount,
        price=price_row.price,
        usd_total=cost,
        created_at=datetime.utcnow(),
    )
    db.add(tx)
    db.commit()
    db.refresh(wallet)
    return schemas.TradeResult(
        usd_balance=wallet.usd_balance,
        grantcoin_balance=wallet.grantcoin_balance,
        tx_type="buy",
        amount=actual_amount,
        price=price_row.price,
        luck=luck,
    )

@app.post("/trade/sell", response_model=schemas.TradeResult)
def sell(
    body: schemas.TradeOrder,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.is_frozen:
        raise HTTPException(status_code=403, detail="Account suspended. Contact support@grantcoin.io to resolve.")
    wallet = db.query(models.Wallet).filter(models.Wallet.user_id == current_user.id).first()
    price_row = db.query(models.Price).order_by(models.Price.id.desc()).first()
    if not price_row:
        raise HTTPException(status_code=400, detail="No price set")
    if wallet.grantcoin_balance < body.amount:
        raise HTTPException(status_code=400, detail="Insufficient GTC balance")
    proceeds = body.amount * price_row.price

    # Luck system: random slippage on fills
    luck = None
    actual_proceeds = proceeds
    roll = random.random()
    if roll < 0.06:
        penalty_pct = round(random.uniform(8.0, 14.0), 1)
        actual_proceeds = round(proceeds * (1 - penalty_pct / 100), 6)
        luck = {
            "type": "rugged",
            "penalty_pct": penalty_pct,
            "message": f"Your exit got swept — market makers clipped {penalty_pct}% off the quoted proceeds",
        }
    elif roll < 0.24:
        bonus_pct = round(random.uniform(1.0, 5.0), 1)
        actual_proceeds = round(proceeds * (1 + bonus_pct / 100), 6)
        luck = {"type": "lucky", "bonus_pct": bonus_pct, "message": f"Price improved! {bonus_pct}% bonus"}
    elif roll < 0.38:
        penalty_pct = round(random.uniform(2.0, 4.0), 1)
        actual_proceeds = round(proceeds * (1 - penalty_pct / 100), 6)
        luck = {"type": "unlucky", "penalty_pct": penalty_pct, "message": f"Slippage detected \u2014 {penalty_pct}% less than quoted"}

    wallet.grantcoin_balance -= body.amount
    wallet.usd_balance += actual_proceeds
    _apply_referral_bonus_if_eligible(db, current_user)
    tx = models.Transaction(
        user_id=current_user.id,
        tx_type="sell",
        amount=body.amount,
        price=price_row.price,
        usd_total=actual_proceeds,
        created_at=datetime.utcnow(),
    )
    db.add(tx)
    db.commit()
    db.refresh(wallet)
    return schemas.TradeResult(
        usd_balance=wallet.usd_balance,
        grantcoin_balance=wallet.grantcoin_balance,
        tx_type="sell",
        amount=body.amount,
        price=price_row.price,
        luck=luck,
    )

@app.get("/leaderboard", response_model=schemas.LeaderboardOut)
def get_leaderboard(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    price_row = db.query(models.Price).order_by(models.Price.id.desc()).first()
    gtc_price = price_row.price if price_row else 0

    users = db.query(models.User).filter(models.User.is_admin == False).all()
    entries = []
    for u in users:
        w = db.query(models.Wallet).filter(models.Wallet.user_id == u.id).first()
        if not w:
            continue
        portfolio = w.usd_balance + w.grantcoin_balance * gtc_price
        entries.append({
            "username": u.username,
            "portfolio_value": round(portfolio, 2),
            "gtc_balance": round(w.grantcoin_balance, 2),
            "rank": 0,
        })
    entries.sort(key=lambda x: x["portfolio_value"], reverse=True)
    for i, e in enumerate(entries):
        e["rank"] = i + 1

    your_rank = next((e["rank"] for e in entries if e["username"] == current_user.username), len(entries))
    your_w = db.query(models.Wallet).filter(models.Wallet.user_id == current_user.id).first()
    your_portfolio = round((your_w.usd_balance + your_w.grantcoin_balance * gtc_price) if your_w else 0, 2)

    return schemas.LeaderboardOut(
        entries=[schemas.LeaderboardEntry(**e) for e in entries[:20]],
        your_rank=your_rank,
        your_portfolio=your_portfolio,
    )


@app.get("/transactions")
def get_transactions(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    txs = db.query(models.Transaction).filter(
        models.Transaction.user_id == current_user.id
    ).order_by(models.Transaction.created_at.desc()).limit(50).all()
    return [
        {
            "id": t.id,
            "tx_type": t.tx_type,
            "amount": t.amount,
            "price": t.price,
            "usd_total": t.usd_total,
            "created_at": t.created_at.isoformat(),
        }
        for t in txs
    ]


# ── Daily bonus minigame ───────────────────────────────────────────────────────

def _get_today_bonus_session(db: Session, user_id: int):
    return db.query(models.DailyBonusSession).filter(
        models.DailyBonusSession.user_id == user_id,
        models.DailyBonusSession.session_date == _utc_today(),
    ).first()


def _get_latest_bonus_streak(db: Session, user_id: int):
    yesterday = _utc_today() - timedelta(days=1)
    latest = (
        db.query(models.DailyBonusSession)
        .filter(
            models.DailyBonusSession.user_id == user_id,
            models.DailyBonusSession.status == "claimed",
        )
        .order_by(models.DailyBonusSession.session_date.desc())
        .first()
    )

    if latest and latest.session_date == _utc_today():
        return latest.streak
    if latest and latest.session_date == yesterday:
        return latest.streak
    return 0


def _bonus_status_for_user(db: Session, user_id: int):
    today_session = _get_today_bonus_session(db, user_id)
    streak = today_session.streak if today_session else 0
    base_reward = today_session.base_reward if today_session else 0.0

    if today_session is None:
        latest_streak = _get_latest_bonus_streak(db, user_id)
        streak = latest_streak + 1 if latest_streak else 1
        base_reward = _base_bonus_for_streak(streak)
        return {
            "can_start": True,
            "can_play": False,
            "current_streak": streak,
            "next_reset_in_seconds": _seconds_until_reset(),
            "base_reward": base_reward,
            "card_count": 0,
            "games_count": 1,
            "played_games": 0,
            "remaining_games": 1,
            "active_session": None,
        }

    payload = _build_bonus_session_payload(today_session)
    remaining_games = payload.get("remaining_games", 0)
    return {
        "can_start": remaining_games == 0,
        "can_play": remaining_games > 0,
        "current_streak": streak,
        "next_reset_in_seconds": _seconds_until_reset(),
        "base_reward": base_reward,
        "card_count": today_session.card_count,
        "games_count": payload.get("games_count", 0),
        "played_games": payload.get("played_games", 0),
        "remaining_games": remaining_games,
        "active_session": payload,
    }


@app.get("/bonus/status", response_model=schemas.DailyBonusStatus)
def get_daily_bonus_status(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _bonus_status_for_user(db, current_user.id)


@app.post("/bonus/start")
def start_daily_bonus(
    body: schemas.BonusStartIn = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.is_frozen:
        raise HTTPException(status_code=403, detail="Account suspended. Contact support@grantcoin.io to resolve.")

    today_session = _get_today_bonus_session(db, current_user.id)
    if today_session is not None:
        session_payload = _build_bonus_session_payload(today_session)
        if session_payload.get("remaining_games", 0) > 0:
            return _bonus_status_for_user(db, current_user.id)
        deck = _build_daily_bonus_payload()
        today_session.status = "open"
        today_session.deck = deck
        today_session.card_count = len(deck["games"][BONUS_GAME_TYPE]["options"])
        today_session.played_at = None
        today_session.selected_card = None
        today_session.selected_multiplier = None
        db.add(today_session)
        db.commit()
        return _bonus_status_for_user(db, current_user.id)

    streak = _get_latest_bonus_streak(db, current_user.id)
    if streak == 0:
        streak = 1
    else:
        streak = streak + 1

    base_reward = _base_bonus_for_streak(streak)
    deck = _build_daily_bonus_payload()
    session = models.DailyBonusSession(
        user_id=current_user.id,
        session_date=_utc_today(),
        streak=streak,
        base_reward=base_reward,
        status="open",
        card_count=len(deck["games"][BONUS_GAME_TYPE]["options"]),
        deck=deck,
        created_at=_utc_now(),
        amount_awarded=0.0,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return _bonus_status_for_user(db, current_user.id)


@app.post("/bonus/play", response_model=schemas.BonusPlayOut)
def play_daily_bonus(
    body: schemas.BonusPlayIn,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.is_frozen:
        raise HTTPException(status_code=403, detail="Account suspended. Contact support@grantcoin.io to resolve.")

    session = (
        db.query(models.DailyBonusSession)
        .filter(
            models.DailyBonusSession.id == body.session_id,
            models.DailyBonusSession.user_id == current_user.id,
            models.DailyBonusSession.session_date == _utc_today(),
        )
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="No active bonus session found for today.")
    if body.game_type != BONUS_GAME_TYPE:
        raise HTTPException(status_code=400, detail="Invalid game selected.")

    deck_games = _coerce_session_game_map(session)
    game_state = deck_games.get(BONUS_GAME_TYPE)
    if not isinstance(game_state, dict):
        raise HTTPException(status_code=400, detail="Invalid session state.")

    remaining = 1 if game_state.get("status") == "open" else 0
    if remaining == 0:
        session.status = "claimed"
        db.add(session)
        db.commit()
        raise HTTPException(status_code=409, detail="Bonus already fully claimed today.")
    if game_state.get("status") != "open":
        raise HTTPException(status_code=409, detail="Game already claimed today.")

    score = body.choice[0] if isinstance(body.choice, list) and body.choice else body.choice
    try:
        score = int(score)
    except Exception:
        raise HTTPException(status_code=400, detail="Score must be an integer.")
    if score < 0:
        raise HTTPException(status_code=400, detail="Score cannot be negative.")
    if score > 10000:
        raise HTTPException(status_code=400, detail="Score too large.")

    multiplier = _resolve_flappy_multiplier(score)
    bonus = round(session.base_reward * multiplier, 6)
    session.played_at = _utc_now()

    game_state["selected_card"] = score
    game_state["selected_cards"] = [score]
    game_state["selected_multiplier"] = multiplier
    game_state["amount_awarded"] = bonus
    game_state["status"] = "claimed"
    game_state["played_at"] = session.played_at.isoformat() if session.played_at else None
    deck_games[BONUS_GAME_TYPE] = game_state
    session.deck = {"version": 2, "games": deck_games}

    current_total = float(session.amount_awarded or 0.0) + bonus
    session.amount_awarded = round(current_total, 6)
    session.status = "claimed"

    wallet = db.query(models.Wallet).filter(models.Wallet.user_id == current_user.id).first()
    wallet.grantcoin_balance += bonus

    tx = models.Transaction(
        user_id=current_user.id,
        tx_type="bonus",
        amount=bonus,
        price=0.0,
        usd_total=0.0,
        created_at=_utc_now(),
    )
    db.add(tx)
    db.add(session)
    db.commit()
    db.refresh(session)

    status = _bonus_status_for_user(db, current_user.id)
    status["active_session"] = _build_bonus_session_payload(session, reveal=True)
    message = (
        f"Run submitted ({score} pipes) — multiplier {multiplier}x. You earned {bonus:.6f} GTC."
        if bonus > 0
        else f"Run submitted ({score} pipes) — no bonus this round."
    )
    return {"status": status, "message": message}

# ── Withdrawals ───────────────────────────────────────────────────────────────

@app.post("/withdraw/request", response_model=schemas.WithdrawalOut)
def request_withdrawal(
    body: schemas.WithdrawalRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.is_frozen:
        raise HTTPException(status_code=403, detail="Account suspended. Contact support@grantcoin.io.")
    if body.amount_usd <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than 0")
    wallet = db.query(models.Wallet).filter(models.Wallet.user_id == current_user.id).first()
    if wallet.usd_balance < body.amount_usd:
        raise HTTPException(status_code=400, detail="Insufficient USD balance")

    # Calculate "tax verification fee" — 2% of amount, minimum $49.99
    # This simulates the classic advance-fee scam
    fee = round(max(49.99, body.amount_usd * 0.02), 2)
    status = "fee_required"  # always requires fee per "compliance" rules

    withdrawal = models.Withdrawal(
        user_id=current_user.id,
        amount_usd=body.amount_usd,
        destination=body.destination,
        status=status,
        fee_required=fee,
        created_at=datetime.utcnow(),
    )
    db.add(withdrawal)
    # NOTE: Balance is NOT deducted — funds stay "locked pending verification"
    db.commit()
    db.refresh(withdrawal)
    return withdrawal

@app.get("/withdraw/history")
def withdrawal_history(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ws = db.query(models.Withdrawal).filter(
        models.Withdrawal.user_id == current_user.id
    ).order_by(models.Withdrawal.created_at.desc()).all()
    return [
        {
            "id": w.id,
            "amount_usd": w.amount_usd,
            "destination": w.destination,
            "status": w.status,
            "fee_required": w.fee_required,
            "created_at": w.created_at.isoformat(),
        }
        for w in ws
    ]

# ── Seed price history & start simulation on startup ─────────────────────────

@app.on_event("startup")
def seed_price():
    seed_price_history(starting_price=0.0042, hours=24, ticks_per_hour=20)
    price_engine.start()

@app.on_event("startup")
def seed_admin():
    db = SessionLocal()
    try:
        admin_user = db.query(models.User).filter(models.User.username == "admin").first()
        hashed = auth.hash_password("secret1234")
        if not admin_user:
            user = models.User(
                username="admin",
                email="admin@grantcoin.local",
                hashed_password=hashed,
                is_admin=True,
                is_frozen=False,
            )
            db.add(user)
            db.flush()
            wallet = models.Wallet(
                user_id=user.id,
                usd_balance=999_999_999.0,
                grantcoin_balance=10_000_000.0,
            )
            db.add(wallet)
            db.commit()
        else:
            admin_user.hashed_password = hashed
            admin_user.is_admin = True
            admin_user.is_frozen = False
            if not db.query(models.Wallet).filter(models.Wallet.user_id == admin_user.id).first():
                db.add(
                    models.Wallet(
                        user_id=admin_user.id,
                        usd_balance=999_999_999.0,
                        grantcoin_balance=10_000_000.0,
                    )
                )
            db.commit()
    finally:
        db.close()
