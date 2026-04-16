"""
Price simulation engine for GrantCoin.

Runs a background thread that ticks the price every few seconds with
realistic market-like behavior:
  - Geometric Brownian Motion for organic volatility
  - Trend bias (bull/bear/neutral) controllable by admin
  - Pump/dump modes with configurable targets
  - Random micro-spikes and dips for excitement
  - Volume correlated with price movement
"""

import math
import random
import threading
import time
from datetime import datetime, timedelta

import models
from database import SessionLocal

SUPPLY = 21_000_000


class PriceEngine:
    def __init__(self):
        self._lock = threading.Lock()
        self._thread = None
        self._running = False

        # Simulation state
        self.mode = "organic"          # organic | pump | dump | crash | pause
        self.tick_interval = 3.0       # seconds between price ticks
        self.volatility = 0.018        # per-tick volatility (sigma) — visible candle movement
        self.drift = 0.0003            # per-tick drift (mu) — slight upward bias
        self.pump_target = None        # target price for pump mode
        self.pump_speed = 0.003        # how fast to approach pump target per tick
        self.dump_target = None        # target price for dump mode
        self.dump_speed = 0.006        # how fast to approach dump target per tick
        self.spike_chance = 0.08       # chance of a random micro-spike per tick
        self.spike_magnitude = 0.06    # max spike size as fraction of price
        self.regime = "balanced"       # balanced | trend | squeeze | panic
        self.regime_ticks_left = 0
        self.last_return = 0.0
        self.order_flow_bias = 0.0
        self.shock_memory = 0.0
        self.volume_heat = 1.0

    def get_state(self):
        with self._lock:
            return {
                "mode": self.mode,
                "tick_interval": self.tick_interval,
                "volatility": self.volatility,
                "drift": self.drift,
                "pump_target": self.pump_target,
                "pump_speed": self.pump_speed,
                "dump_target": self.dump_target,
                "dump_speed": self.dump_speed,
                "regime": self.regime,
                "regime_ticks_left": self.regime_ticks_left,
                "running": self._running,
            }

    def configure(self, **kwargs):
        with self._lock:
            for k, v in kwargs.items():
                if hasattr(self, k) and not k.startswith("_"):
                    setattr(self, k, v)

    def set_mode(self, mode, **kwargs):
        with self._lock:
            self.mode = mode
            for k, v in kwargs.items():
                if hasattr(self, k) and not k.startswith("_"):
                    setattr(self, k, v)

    def start(self):
        if self._running:
            return
        self._running = True
        self._thread = threading.Thread(target=self._run_loop, daemon=True)
        self._thread.start()

    def stop(self):
        self._running = False

    def _run_loop(self):
        while self._running:
            try:
                self._tick()
            except Exception as e:
                print(f"[PriceEngine] tick error: {e}")
            time.sleep(self.tick_interval)

    def _roll_regime_transition(self, mode: str):
        if self.regime_ticks_left > 0:
            self.regime_ticks_left -= 1
            return

        transitions = {
            "organic": [
                ("balanced", 0.50, (10, 24)),
                ("trend", 0.22, (8, 20)),
                ("squeeze", 0.18, (5, 12)),
                ("panic", 0.10, (4, 9)),
            ],
            "pump": [
                ("trend", 0.58, (8, 18)),
                ("squeeze", 0.27, (4, 10)),
                ("balanced", 0.15, (6, 14)),
            ],
            "dump": [
                ("panic", 0.45, (5, 12)),
                ("trend", 0.25, (6, 14)),
                ("balanced", 0.30, (8, 18)),
            ],
            "crash": [
                ("panic", 0.72, (5, 11)),
                ("squeeze", 0.18, (3, 7)),
                ("balanced", 0.10, (4, 8)),
            ],
        }
        pool = transitions.get(mode, transitions["organic"])
        roll = random.random()
        cumulative = 0.0
        for regime, weight, duration in pool:
            cumulative += weight
            if roll <= cumulative:
                self.regime = regime
                self.regime_ticks_left = random.randint(*duration)
                break

    def _simulate_market_step(self, old_price: float, mode: str, base_vol: float, base_drift: float):
        self._roll_regime_transition(mode)

        regime_profiles = {
            "balanced": {"vol_mult": 0.8, "drift_bias": 0.0, "shock_odds": 0.05, "follow": 0.12},
            "trend": {"vol_mult": 1.2, "drift_bias": 0.0008 if self.order_flow_bias >= 0 else -0.0008, "shock_odds": 0.09, "follow": 0.32},
            "squeeze": {"vol_mult": 1.75, "drift_bias": self.order_flow_bias * 0.002, "shock_odds": 0.17, "follow": 0.45},
            "panic": {"vol_mult": 2.45, "drift_bias": -0.0016 + self.order_flow_bias * 0.0005, "shock_odds": 0.26, "follow": 0.58},
        }
        profile = regime_profiles[self.regime]

        self.order_flow_bias = (self.order_flow_bias * 0.78) + random.gauss(0, 0.08)
        self.order_flow_bias = max(-1.5, min(1.5, self.order_flow_bias))

        clustered_vol = base_vol * profile["vol_mult"] * (1 + min(2.2, abs(self.last_return) * 14))
        noise = random.gauss(0, clustered_vol)
        follow_through = self.last_return * profile["follow"]
        shock = 0.0

        if random.random() < profile["shock_odds"]:
            direction = 1 if self.order_flow_bias >= 0 else -1
            if mode == "pump":
                direction = 1
            elif mode in ("dump", "crash"):
                direction = -1
            shock = direction * random.uniform(0.008, self.spike_magnitude * profile["vol_mult"])

            if random.random() < 0.35:
                reversal = -direction * random.uniform(0.003, 0.015)
                shock += reversal

        if random.random() < self.spike_chance * (1.25 if self.regime in ("squeeze", "panic") else 0.85):
            micro_direction = random.choice([-1, 1])
            if mode == "pump":
                micro_direction = 1
            elif mode in ("dump", "crash"):
                micro_direction = -1
            shock += micro_direction * random.uniform(0.004, self.spike_magnitude * 0.55)

        log_return = base_drift + profile["drift_bias"] + noise + follow_through + shock + (self.shock_memory * 0.2)
        self.shock_memory = shock * 0.55
        self.last_return = log_return
        self.volume_heat = min(4.5, max(0.7, 0.88 * self.volume_heat + abs(log_return) * 14))

        return max(0.000001, old_price * math.exp(log_return))

    def _tick(self):
        with self._lock:
            mode = self.mode
            vol = self.volatility
            drift = self.drift
            pump_target = self.pump_target
            pump_speed = self.pump_speed
            dump_target = self.dump_target
            dump_speed = self.dump_speed

        if mode == "pause":
            return

        db = SessionLocal()
        try:
            last = db.query(models.Price).order_by(models.Price.id.desc()).first()
            if not last:
                return
            old_price = last.price
            new_price = self._simulate_market_step(old_price, mode, vol, drift)

            # Mode-specific adjustments
            if mode == "pump" and pump_target is not None:
                if old_price < pump_target:
                    # Pull price toward target with some randomness
                    gap = pump_target - old_price
                    pull = gap * pump_speed * (0.5 + random.random())
                    new_price = new_price + pull
                    # Don't overshoot by too much
                    new_price = min(new_price, pump_target * 1.02)
                else:
                    # Target reached — switch to organic with upward bias
                    self.set_mode("organic", drift=abs(self.drift))

            elif mode == "dump" and dump_target is not None:
                if old_price > dump_target:
                    gap = old_price - dump_target
                    pull = gap * dump_speed * (0.5 + random.random())
                    new_price = new_price - pull
                    new_price = max(new_price, dump_target * 0.98)
                else:
                    self.set_mode("organic", drift=-abs(self.drift) * 0.5)

            elif mode == "crash":
                crash_leg = random.uniform(0.03, 0.11)
                new_price *= (1 - crash_leg)
                if dump_target and new_price <= dump_target:
                    new_price = dump_target * (0.98 + random.random() * 0.04)
                    self.set_mode("organic", drift=-0.001)

            # Floor at 0.000001
            new_price = max(0.000001, new_price)
            new_price = round(new_price, 8)

            # Calculate change vs 24h ago
            day_ago = datetime.utcnow() - timedelta(hours=24)
            old_24h = db.query(models.Price).filter(
                models.Price.updated_at <= day_ago
            ).order_by(models.Price.id.desc()).first()
            if old_24h and old_24h.price > 0:
                change_24h = round((new_price - old_24h.price) / old_24h.price * 100, 2)
            else:
                # Fallback: compare to previous tick
                change_24h = round((new_price - old_price) / old_price * 100, 2) if old_price > 0 else 0

            # Volume reacts to movement, regime intensity, and short-term heat
            base_volume = new_price * 1_500_000
            movement_factor = 1 + (abs(new_price - old_price) / old_price * 28 if old_price > 0 else 1)
            regime_factor = {
                "balanced": 0.95,
                "trend": 1.25,
                "squeeze": 1.55,
                "panic": 1.95,
            }.get(self.regime, 1.0)
            volume = round(base_volume * movement_factor * regime_factor * self.volume_heat * (0.82 + random.random() * 0.55), 2)

            market_cap = round(new_price * SUPPLY, 2)

            price_row = models.Price(
                price=new_price,
                change_24h=change_24h,
                volume=volume,
                market_cap=market_cap,
                updated_at=datetime.utcnow(),
            )
            db.add(price_row)
            db.commit()
        finally:
            db.close()


def seed_price_history(starting_price=0.0042, hours=24, ticks_per_hour=20):
    """Seed realistic-looking price history so the chart isn't empty on first load."""
    db = SessionLocal()
    try:
        count = db.query(models.Price).count()
        if count > 5:
            return  # Already have history

        # Clear any existing single seed price
        db.query(models.Price).delete()
        db.commit()

        now = datetime.utcnow()
        total_ticks = hours * ticks_per_hour
        interval_seconds = 3600 / ticks_per_hour

        price = starting_price
        last_return = 0.0
        flow_bias = 0.0
        regime = "balanced"
        regime_ticks_left = 0

        phases = [
            (0.0, 0.22, 0.00004, 0.0032, "balanced"),
            (0.22, 0.42, 0.00012, 0.0048, "trend"),
            (0.42, 0.56, -0.00018, 0.0075, "panic"),
            (0.56, 0.74, 0.00015, 0.0062, "squeeze"),
            (0.74, 0.9, 0.00006, 0.0038, "balanced"),
            (0.9, 1.0, 0.00016, 0.0052, "trend"),
        ]

        prices = []
        for i in range(total_ticks):
            progress = i / total_ticks
            current_drift = 0.0002
            current_vol = 0.006
            preferred_regime = regime
            for start, end, d, v, phase_regime in phases:
                if start <= progress < end:
                    current_drift = d
                    current_vol = v
                    preferred_regime = phase_regime
                    break

            if regime_ticks_left <= 0 or random.random() < 0.12:
                regime = preferred_regime
                regime_ticks_left = random.randint(3, 10)
            else:
                regime_ticks_left -= 1

            regime_mult = {
                "balanced": 0.85,
                "trend": 1.15,
                "squeeze": 1.75,
                "panic": 2.25,
            }[regime]

            flow_bias = max(-1.4, min(1.4, flow_bias * 0.8 + random.gauss(0, 0.09)))
            noise = random.gauss(0, current_vol * regime_mult * (1 + min(1.8, abs(last_return) * 10)))
            follow = last_return * (0.18 if regime == "balanced" else 0.34 if regime == "trend" else 0.45 if regime == "squeeze" else 0.52)
            shock = 0.0
            if random.random() < (0.03 if regime == "balanced" else 0.08 if regime == "trend" else 0.13 if regime == "squeeze" else 0.19):
                direction = 1 if flow_bias >= 0 else -1
                if regime == "panic":
                    direction = -1 if random.random() < 0.75 else 1
                shock = direction * random.uniform(0.006, 0.035 if regime == "balanced" else 0.055 if regime == "trend" else 0.075 if regime == "squeeze" else 0.11)

            log_return = current_drift + noise + follow + shock
            last_return = log_return
            price = price * math.exp(log_return)
            price = max(0.000001, price)

            t = now - timedelta(seconds=(total_ticks - i) * interval_seconds)
            prices.append((round(price, 8), t))

        # Calculate 24h changes and insert
        for i, (p, t) in enumerate(prices):
            if i > 0:
                change = round((p - prices[0][0]) / prices[0][0] * 100, 2)
            else:
                change = 0.0
            base_vol = p * 1_500_000
            move_intensity = abs((p - prices[i - 1][0]) / prices[i - 1][0]) if i > 0 and prices[i - 1][0] > 0 else 0
            vol_noise = (0.82 + random.random() * 0.55) * (1 + move_intensity * 22)
            db.add(models.Price(
                price=p,
                change_24h=change,
                volume=round(base_vol * vol_noise, 2),
                market_cap=round(p * SUPPLY, 2),
                updated_at=t,
            ))

        db.commit()
        print(f"[PriceEngine] Seeded {total_ticks} price history ticks over {hours}h")
        print(f"[PriceEngine] Price range: ${prices[0][0]:.6f} → ${prices[-1][0]:.6f}")
    finally:
        db.close()


# Singleton
engine = PriceEngine()
