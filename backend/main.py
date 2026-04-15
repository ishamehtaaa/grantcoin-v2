from datetime import datetime, timedelta
from typing import List
import random
import auth
import models
import schemas
from database import SessionLocal, engine
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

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
    "count": 1,
    "pick_count": 1,
    "ordered": True,
    "allow_repeats": False,
    "payout_mode": "sum",
    "max_multiplier": 8.0,
    "flappy": {
        "score_thresholds": [10, 20, 40, 60, 90, 120],
        "base_multiplier": 0.2,
        "step": 0.06,
    },
    "templates": ((1.0, 1),),
}


def _coerce_board_value(value, default):
    try:
        parsed = int(value)
    except Exception:
        parsed = int(default)
    return max(1, parsed)


def _cell_position(index: int, cols: int):
    cols = max(1, int(cols))
    return int(index) // cols, int(index) % cols


def _is_adjacent_index(current_index: int, next_index: int, cols: int):
    current_row, current_col = _cell_position(current_index, cols)
    next_row, next_col = _cell_position(next_index, cols)
    return (next_row - current_row) == 1 and abs(next_col - current_col) <= 1


def _build_crossy_track(rows: int, cols: int):
    total_rows = max(1, int(rows))
    total_cols = max(1, int(cols))
    path = []
    current_col = random.randrange(total_cols)
    for row in range(total_rows):
        if row > 0:
            current_col += random.choice((-1, 0, 1))
            current_col = max(0, min(total_cols - 1, current_col))
        path.append(row * total_cols + current_col)
    return path


def _get_bonus_game_config(game_type: str):
    if game_type == BONUS_GAME_TYPE:
        return BONUS_GAME
    return BONUS_GAME


def _build_bonus_deck(game_type: str = BONUS_GAME_TYPE, forced_path=None):
    config = _get_bonus_game_config(game_type)
    templates = config["templates"]
    weights = [weight for _, weight in templates]
    values = [value for value, _ in templates]
    rows = _coerce_board_value(config.get("rows", 8), 8)
    cols = _coerce_board_value(config.get("cols", 7), 7)
    total_cards = _coerce_int(config.get("count"), rows * cols, 1, 500)
    obstacle_rate = _coerce_float(config.get("obstacle_rate"), 0.34)
    if obstacle_rate is None:
        obstacle_rate = 0.34
    safe_path = list(forced_path) if isinstance(forced_path, list) else _build_crossy_track(rows, cols)
    safe_path = safe_path[:rows]
    safe_set = set(safe_path)

    multipliers = []
    for index in range(total_cards):
        if index in safe_set:
            multipliers.append(random.choices(values, weights=weights, k=1)[0])
            continue
        if random.random() < obstacle_rate:
            multipliers.append(0.0)
        else:
            multipliers.append(random.choices(values, weights=weights, k=1)[0] * 0.28)

    if not any(value > 0.0 for value in multipliers):
        fallback_index = safe_path[0] if safe_path else 0
        multipliers[fallback_index] = max(0.12, random.choice([v for v in values if v > 0.0]))

    return multipliers[:total_cards]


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


def _coerce_bool(value, default=False):
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.lower() in ("true", "1", "yes", "on")
    return default


def _coerce_int_list(raw, default=None, limit=None):
    if default is None:
        default = []
    if not isinstance(raw, list):
        parsed = list(default) if isinstance(default, list) else []
    else:
        parsed = []
        for entry in raw:
            try:
                parsed.append(int(entry))
            except Exception:
                continue
    if limit is not None and len(parsed) > limit:
        parsed = parsed[:limit]
    return parsed


def _coerce_float_list(raw, default=None, limit=None):
    if default is None:
        default = []
    if not isinstance(raw, list):
        parsed = list(default) if isinstance(default, list) else []
    else:
        parsed = []
        for entry in raw:
            value = _coerce_float(entry)
            if value is None:
                continue
            parsed.append(value)
    if limit is not None and len(parsed) > limit:
        parsed = parsed[:limit]
    return parsed


def _build_bonus_game_payload(game_type: str = BONUS_GAME_TYPE):
    config = _get_bonus_game_config(game_type)
    payout_mode = config.get("payout_mode", "single")
    max_multiplier = _coerce_float(config.get("max_multiplier"))
    logic = config.get("logic", "flappy_bird")
    ordered = _coerce_bool(config.get("ordered"), False)
    allow_repeats = _coerce_bool(config.get("allow_repeats"), False)
    rows = _coerce_int(config.get("rows"), 1, 1, 20)
    cols = _coerce_int(config.get("cols"), 1, 1, 20)
    pick_count = _coerce_int(config.get("pick_count"), 1, 1, 10)
    card_count = max(1, rows * cols)
    target_columns = []
    options = [1.0]

    return {
        "game_type": game_type,
        "card_count": card_count,
        "logic": logic,
        "rows": rows,
        "cols": cols,
        "ordered": ordered,
        "allow_repeats": allow_repeats,
        "target_columns": target_columns,
        "bot_choice": None,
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
        "ordered": _coerce_bool(raw.get("ordered"), _coerce_bool(config.get("ordered"), False)),
        "allow_repeats": _coerce_bool(
            raw.get("allow_repeats"), _coerce_bool(config.get("allow_repeats"), False)
        ),
        "target_columns": [],
        "bot_choice": _coerce_int(raw.get("bot_choice"), None, 0, 2),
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
    fallback_pick_count = _coerce_int(
        _get_bonus_rules(BONUS_GAME_TYPE, "pick_count", 1),
        1,
        1,
        10,
    )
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
    game_state["target_columns"] = []
    game_state["ordered"] = _coerce_bool(config.get("ordered"), True)
    game_state["allow_repeats"] = _coerce_bool(config.get("allow_repeats"), False)
    return {BONUS_GAME_TYPE: game_state}


def _build_daily_bonus_payload():
    return {
        "version": 2,
        "games": {
            BONUS_GAME_TYPE: _build_bonus_game_payload(BONUS_GAME_TYPE),
        },
    }


def _normalize_play_choices(
    game_type: str,
    choice,
    pick_count: int,
    game_state: dict,
):
    config = _get_bonus_game_config(game_type)
    logic = game_state.get("logic", config.get("logic", "crossy_road"))
    allow_repeats = _coerce_bool(
        game_state.get("allow_repeats"), _coerce_bool(config.get("allow_repeats"), False)
    )
    rows = _coerce_int(game_state.get("rows"), config.get("rows", 1), 1, 20)
    cols = _coerce_int(game_state.get("cols"), config.get("cols", 1), 1, 20)
    board_count = max(1, rows * cols)

    if pick_count <= 1:
        if isinstance(choice, list):
            if len(choice) != 1:
                raise ValueError("Exactly one pick is required.")
            choice = choice[0]
        if not isinstance(choice, int):
            raise ValueError("Pick must be an integer.")
        value = int(choice)
        return [value]

    if isinstance(choice, list):
        raw_choices = choice
    else:
        raise ValueError("This game requires multiple picks.")
    if len(raw_choices) != pick_count:
        raise ValueError(f"Exactly {pick_count} picks are required.")

    normalized = []
    seen = set()
    row_seen = set()
    for entry in raw_choices:
        if not isinstance(entry, int):
            raise ValueError("Picks must be integers.")
        index = int(entry)
        if index < 0 or index >= board_count:
            raise ValueError("Picks must be valid indices.")

        row = index // cols
        if row != len(normalized):
            raise ValueError("Crossy path must progress one step per row in order.")
        if not allow_repeats and index in seen:
            raise ValueError("Picks must be unique.")

        if normalized:
            previous = normalized[-1]
            if not _is_adjacent_index(previous, index, cols):
                raise ValueError("Each step must move to an adjacent cell or stay in lane.")

        seen.add(index)
        row_seen.add(row)

        normalized.append(index)

    if len(row_seen) != pick_count:
        raise ValueError("Crossy path must include exactly one card per row.")

    return normalized


def _resolve_bonus_multiplier(
    game_type: str,
    options: List[float],
    selected_indices: List[int],
    game_state: dict,
):
    config = _get_bonus_game_config(game_type)
    logic = game_state.get("logic", config.get("logic", "crossy_road"))
    payout_mode = config.get("payout_mode", "single")
    max_multiplier = _coerce_float(config.get("max_multiplier"))
    rows = _coerce_int(game_state.get("rows"), config.get("rows", 1), 1, 20)
    cols = _coerce_int(game_state.get("cols"), config.get("cols", 1), 1, 20)
    pick_count = _coerce_int(game_state.get("pick_count"), 1, 1, 10)
    target_columns = _coerce_int_list(game_state.get("target_columns"), default=[])

    selected_values = []
    if logic == "crossy_road":
        perfect_steps = 0
        crash_step = len(selected_indices)
        for step, index in enumerate(selected_indices):
            if index < 0 or index >= len(options):
                selected_values.append(0.0)
                crash_step = min(crash_step, step)
                continue
            target = target_columns[step] if step < len(target_columns) else None
            base = options[index]
            if target is None:
                selected_values.append(base * 0.2)
                continue
            current_row = _cell_position(index, cols)[0]
            target_row = _cell_position(target, cols)[0]
            if current_row != target_row or base <= 0:
                selected_values.append(0.0)
                crash_step = min(crash_step, step)
                continue
            if index == target:
                selected_values.append(base)
                perfect_steps += 1
            else:
                selected_values.append(base * 0.45)

        survived_ratio = 0.0 if crash_step < len(selected_indices) else 1.0
        if crash_step < len(selected_indices):
            survived_ratio = max(0.0, crash_step / max(1, len(selected_indices)))

        if perfect_steps == len(selected_indices):
            selected_values = [value * 1.65 for value in selected_values]
        elif perfect_steps >= max(1, len(selected_indices) - 2):
            selected_values = [value * 1.25 for value in selected_values]

        selected_values = [value * (0.45 + (0.55 * survived_ratio)) for value in selected_values]
    else:
        selected_values = [options[index] for index in selected_indices if 0 <= index < len(options)]

    if payout_mode == "best":
        multiplier = max(selected_values)
    elif payout_mode == "sum":
        multiplier = sum(selected_values)
    elif payout_mode == "average":
        multiplier = sum(selected_values) / max(len(selected_values), 1)
    elif payout_mode == "product":
        multiplier = 1.0
        for value in selected_values:
            multiplier *= value
    else:
        multiplier = selected_values[0] if selected_values else 0.0

    if max_multiplier is not None and multiplier > max_multiplier:
        multiplier = max_multiplier
    return multiplier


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
    total_awarded = float(raw.get("amount_awarded", 0.0) or 0.0) if played else 0.0
    active_game = BONUS_GAME_TYPE if raw else None
    payload_game = {
        "game_type": BONUS_GAME_TYPE,
        "card_count": raw.get("card_count"),
        "logic": raw.get("logic"),
        "rows": raw.get("rows"),
        "cols": raw.get("cols"),
        "ordered": raw.get("ordered"),
        "allow_repeats": raw.get("allow_repeats"),
        "target_columns": raw.get("target_columns"),
        "bot_choice": raw.get("bot_choice"),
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

# ── Price ─────────────────────────────────────────────────────────────────────

@app.get("/price", response_model=schemas.PriceOut)
def get_price(db: Session = Depends(get_db)):
    price = db.query(models.Price).order_by(models.Price.id.desc()).first()
    if not price:
        raise HTTPException(status_code=404, detail="No price set")
    history = db.query(models.Price).order_by(models.Price.id.desc()).limit(60).all()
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
    history = db.query(models.Price).order_by(models.Price.id.desc()).limit(60).all()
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
    wallet.usd_balance -= cost
    wallet.grantcoin_balance += body.amount
    tx = models.Transaction(
        user_id=current_user.id,
        tx_type="buy",
        amount=body.amount,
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
        amount=body.amount,
        price=price_row.price,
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
    wallet.grantcoin_balance -= body.amount
    wallet.usd_balance += proceeds
    tx = models.Transaction(
        user_id=current_user.id,
        tx_type="sell",
        amount=body.amount,
        price=price_row.price,
        usd_total=proceeds,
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
        "can_start": False,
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
        raise HTTPException(status_code=409, detail="Today's bonus has already been claimed.")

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

# ── Seed first price on startup ───────────────────────────────────────────────

@app.on_event("startup")
def seed_price():
    db = SessionLocal()
    try:
        if not db.query(models.Price).first():
            db.add(models.Price(
                price=0.0042,
                change_24h=0.0,
                volume=420000.0,
                market_cap=88200.0,
                updated_at=datetime.utcnow(),
            ))
            db.commit()
    finally:
        db.close()

@app.on_event("startup")
def seed_admin():
    db = SessionLocal()
    try:
        if not db.query(models.User).filter(models.User.username == "admin").first():
            hashed = auth.hash_password("admin1234")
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
    finally:
        db.close()
