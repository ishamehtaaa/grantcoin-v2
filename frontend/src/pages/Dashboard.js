import React, { useState, useEffect, useCallback, useRef } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { useAuth } from "../context/AuthContext";
import Nav from "../components/Nav";
import Ticker from "../components/Ticker";
import FlappyBonusGame from "../components/FlappyBonusGame";

// ─── utils ────────────────────────────────────────────────────────────────────
function fmt(n) {
  return Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// ─── constants ────────────────────────────────────────────────────────────────
const ANNOUNCE_MSGS = [
  "🚀  GTC up 847% YTD — analysts target $1.00 by Q3 2026. Buy before the listing!",
  "⚡  BREAKING: Top-5 exchange listing rumored — insiders are loading up RIGHT NOW",
  "🔥  LIMITED TIME: 200% deposit match bonus — offer ends soon!",
  "💎  Whale alert: 2.4 million GTC scooped up in the last 60 minutes",
  "🏆  GTC ranked #1 fastest-growing asset — GrantCoin Exchange internal report",
  "⏰  FLASH SALE: VIP Elite upgrade 50% OFF — only 6 spots remaining!",
  "📈  New all-time high incoming? Chart analysts say 99% probability by EOD",
];

const FOMO_MSGS = [
  { icon: "🐳", text: "whale_master_99 just bought 50,000 GTC", sub: "Worth ~$4,230 — executed in 90 seconds" },
  { icon: "💸", text: "RetiredEarly2024 withdrew $84,200 profit", sub: "Started with $1,000 just 14 months ago" },
  { icon: "🚀", text: "GTC hit a new 30-day high just now", sub: "Up 23.4% in the past hour alone" },
  { icon: "👑", text: "VIP member earned 2,500 GTC daily bonus", sub: "That's $212 in free tokens — today" },
  { icon: "⚡", text: "Insider BUY signal just triggered", sub: "14 verified traders acting on this right now" },
  { icon: "🔥", text: "22 new users registered this hour", sub: "Early adopters earn the most — don't wait" },
  { icon: "💎", text: "SatoshiDisciple locked in 180% APY vault", sub: "90-day lock, projecting $18K return" },
  { icon: "📈", text: "AI Bot closed 11 winning trades today", sub: "Win rate: 94.2% — VIP members only" },
  { icon: "🎯", text: "FLASH SALE: VIP Elite — only 4 spots left", sub: "50% off ends when spots fill" },
];

const SIGNALS = [
  { symbol: "GTC/USDT", type: "STRONG BUY", reason: "Whale accumulation + RSI deeply oversold", target: "+340%", expires: 847, confidence: 97 },
  { symbol: "GTC/BTC",  type: "BUY",         reason: "Exchange listing leak — unverified insider", target: "+180%", expires: 1203, confidence: 91 },
  { symbol: "GTC/ETH",  type: "ACCUMULATE",  reason: "On-chain: large institutional buys detected", target: "+85%", expires: 2741, confidence: 88 },
  { symbol: "GTC/USDT", type: "FLASH BUY ⚡", reason: "Breakout imminent — act immediately", target: "+520%", expires: 312, confidence: 99 },
];

const LEADERBOARD = [
  { name: "whale_master_99",    gain: "+84,200%", usd: "$842,000", strategy: "VIP AI Bot + Signals" },
  { name: "GTC_diamond_hands",  gain: "+21,000%", usd: "$210,000", strategy: "VIP Staking + Bot" },
  { name: "RetiredEarly2024",   gain: "+9,400%",  usd: "$94,500",  strategy: "180% APY Vault" },
  { name: "SatoshiDisciple",    gain: "+4,200%",  usd: "$42,000",  strategy: "Signals + Manual Trade" },
  { name: "moon_trajectory",    gain: "+1,850%",  usd: "$18,500",  strategy: "AI Bot (VIP)" },
  { name: "crypto_nurse88",     gain: "+890%",    usd: "$8,900",   strategy: "Daily Bonus Stacking" },
  { name: "techbro_yolo",       gain: "+420%",    usd: "$4,200",   strategy: "Manual Trading" },
];

const BOT_TRADES = [
  { type: "BUY",  amount: "12.40 GTC", price: "$0.0847", profit: null },
  { type: "SELL", amount: "12.40 GTC", price: "$0.0921", profit: "+$0.91" },
  { type: "BUY",  amount: "28.10 GTC", price: "$0.0899", profit: null },
  { type: "SELL", amount: "28.10 GTC", price: "$0.0974", profit: "+$2.11" },
  { type: "BUY",  amount: "8.50 GTC",  price: "$0.0912", profit: null },
  { type: "SELL", amount: "8.50 GTC",  price: "$0.0987", profit: "+$0.64" },
  { type: "BUY",  amount: "41.00 GTC", price: "$0.0835", profit: null },
  { type: "SELL", amount: "41.00 GTC", price: "$0.0924", profit: "+$3.65" },
];

// ─── CustomTooltip ─────────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload }) => {
  if (active && payload?.length) {
    return (
      <div style={{ background: "var(--card2)", border: "1px solid var(--border)", padding: "0.5rem 0.75rem", fontFamily: "var(--mono)", fontSize: "0.75rem", color: "var(--gold)" }}>
        ${payload[0].value.toFixed(6)}
      </div>
    );
  }
  return null;
};

// ─── AnnouncementBar ──────────────────────────────────────────────────────────
function AnnouncementBar() {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setIdx(i => (i + 1) % ANNOUNCE_MSGS.length), 7000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="announcement-bar">
      <span className="announcement-badge">LIVE</span>
      <span className="announcement-text">{ANNOUNCE_MSGS[idx]}</span>
    </div>
  );
}

// ─── FOMOToasts ───────────────────────────────────────────────────────────────
function FOMOToasts() {
  const [toasts, setToasts] = useState([]);
  const counterRef = useRef(0);
  useEffect(() => {
    function showToast() {
      const msg = FOMO_MSGS[Math.floor(Math.random() * FOMO_MSGS.length)];
      const id = ++counterRef.current;
      setToasts(prev => [...prev.slice(-2), { id, ...msg }]);
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 5500);
    }
    const first = setTimeout(showToast, 4000);
    const interval = setInterval(() => {
      showToast();
    }, 20000 + Math.random() * 10000);
    return () => { clearTimeout(first); clearInterval(interval); };
  }, []);

  if (!toasts.length) return null;
  return (
    <div className="fomo-toasts-stack">
      {toasts.map(t => (
        <div key={t.id} className="fomo-toast">
          <span className="fomo-avatar">{t.icon}</span>
          <div className="fomo-msg">
            <div style={{ color: "var(--text)", marginBottom: "0.2rem" }}>{t.text}</div>
            <div style={{ color: "var(--text-dim)", fontSize: "0.68rem" }}>{t.sub}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── VIPModal — full payment flow ─────────────────────────────────────────────
function VIPModal({ onClose, onActivate }) {
  const [selected, setSelected] = useState(1);
  const [step, setStep] = useState("tiers");
  const [attempt, setAttempt] = useState(0);
  const [card, setCard] = useState({ name: "", number: "", expiry: "", cvv: "" });
  const timerRef = useRef(null);
  const [errorRef] = useState(() => ({ code: Math.random().toString(36).slice(2, 8).toUpperCase() }));

  const tiers = [
    { name: "SILVER", price: "$49",  perks: ["2× daily bonus", "10 signals/day", "Priority support", "0% trading fee"] },
    { name: "GOLD",   price: "$99",  perks: ["5× daily bonus", "Unlimited signals", "Dedicated manager", "Early access deals", "+10% referral bonus"] },
    { name: "ELITE",  price: "$249", perks: ["10× daily bonus", "Personal analyst", "AI Bot (94% win rate)", "Guaranteed 200% ROI*", "Direct whale alerts", "Tax consultation"] },
  ];

  function handlePay() {
    if (!card.name || !card.number || !card.expiry || !card.cvv) return;
    setStep("processing");
    timerRef.current = setTimeout(() => {
      if (attempt === 0) {
        setAttempt(1);
        setStep("declined");
      } else {
        setStep("success");
      }
    }, 3200);
  }

  useEffect(() => () => clearTimeout(timerRef.current), []);

  function formatCardNum(val) {
    return val.replace(/\D/g, "").slice(0, 16).replace(/(.{4})/g, "$1 ").trim();
  }
  function formatExpiry(val) {
    const digits = val.replace(/\D/g, "").slice(0, 4);
    return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
  }

  const canClose = step !== "processing";

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && canClose && onClose()}>
      <div className="modal-card" style={{ maxWidth: step === "tiers" ? 580 : 440 }}>
        <div className="modal-header">
          <span className="modal-title">
            {step === "success" ? "✅ VIP ACTIVATED!" : "👑 UPGRADE TO VIP"}
          </span>
          {canClose && step !== "success" && <button className="modal-close" onClick={onClose}>✕</button>}
        </div>
        <div className="modal-body">

          {/* ── Step 1: Tier selection ── */}
          {step === "tiers" && (
            <>
              <p style={{ fontFamily: "var(--body)", fontSize: "0.9rem", color: "var(--text-dim)", marginBottom: "1.5rem", lineHeight: 1.7 }}>
                VIP members earn <strong style={{ color: "var(--gold)" }}>up to 10× more</strong> than standard accounts. Elite members averaged <strong style={{ color: "var(--green)" }}>+420% returns</strong> last quarter alone.
              </p>
              <div className="vip-tiers">
                {tiers.map((t, i) => (
                  <div key={t.name} className={`vip-tier${selected === i ? " selected" : ""}`} onClick={() => setSelected(i)}>
                    <div className="vip-tier-name">{t.name}</div>
                    <div className="vip-tier-price">{t.price}<span style={{ fontSize: "0.7em", color: "var(--text-dim)" }}>/mo</span></div>
                    <ul className="vip-perks">{t.perks.map(p => <li key={p}>{p}</li>)}</ul>
                  </div>
                ))}
              </div>
              <button className="btn-primary" onClick={() => setStep("pay")}>
                UPGRADE NOW — {tiers[selected].price}/month
              </button>
              <p style={{ fontFamily: "var(--body)", fontSize: "0.72rem", color: "var(--text-dim)", marginTop: "0.75rem", textAlign: "center", lineHeight: 1.5 }}>
                *ROI guarantee subject to T&amp;Cs. GrantCoin Financial Services LLC is not a registered investment advisor. Cancel anytime.
              </p>
            </>
          )}

          {/* ── Step 2: Payment form ── */}
          {step === "pay" && (
            <div className="vip-pay-form">
              <div className="pay-secure-badge">🔒 256-bit SSL — Secured by StripePay™</div>
              <div className="pay-tier-summary">
                {tiers[selected].name} Plan · <strong style={{ color: "var(--gold)" }}>{tiers[selected].price}/month</strong>
              </div>
              <div className="pay-field">
                <label className="pay-field-label">Cardholder Name</label>
                <input type="text" className="pay-input" placeholder="Full name on card"
                  value={card.name} onChange={e => setCard(c => ({ ...c, name: e.target.value }))} />
              </div>
              <div className="pay-field">
                <label className="pay-field-label">Card Number</label>
                <input type="text" className="pay-input" placeholder="1234 5678 9012 3456" maxLength={19}
                  value={card.number} onChange={e => setCard(c => ({ ...c, number: formatCardNum(e.target.value) }))} />
              </div>
              <div className="pay-row">
                <div className="pay-field">
                  <label className="pay-field-label">Expiry</label>
                  <input type="text" className="pay-input" placeholder="MM/YY" maxLength={5}
                    value={card.expiry} onChange={e => setCard(c => ({ ...c, expiry: formatExpiry(e.target.value) }))} />
                </div>
                <div className="pay-field">
                  <label className="pay-field-label">CVV</label>
                  <input type="text" className="pay-input" placeholder="•••" maxLength={4}
                    value={card.cvv} onChange={e => setCard(c => ({ ...c, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) }))} />
                </div>
              </div>
              <button className="btn-primary" onClick={handlePay}
                disabled={!card.name || card.number.length < 19 || card.expiry.length < 5 || !card.cvv}>
                PAY {tiers[selected].price} SECURELY
              </button>
              <div className="pay-footer">Charges appear as "GCX Services LLC" · Billed monthly · Cancel anytime</div>
              <button className="btn-ghost" style={{ marginTop: "0.5rem", width: "100%" }} onClick={() => setStep("tiers")}>← Change plan</button>
            </div>
          )}

          {/* ── Step 3: Processing ── */}
          {step === "processing" && (
            <div style={{ textAlign: "center", padding: "2.5rem 1rem" }}>
              <div className="spinner-large" />
              <div style={{ fontFamily: "var(--mono)", color: "var(--gold)", marginTop: "1.75rem", fontSize: "0.9rem", letterSpacing: "2px" }}>PROCESSING PAYMENT...</div>
              <div style={{ fontFamily: "var(--body)", color: "var(--text-dim)", marginTop: "0.5rem", fontSize: "0.8rem" }}>Please do not close this window</div>
            </div>
          )}

          {/* ── Step 4a: Declined (first attempt) ── */}
          {step === "declined" && (
            <div className="pay-declined">
              <div style={{ fontSize: "2.5rem", textAlign: "center", marginBottom: "0.75rem" }}>⚠️</div>
              <div style={{ fontFamily: "var(--display)", fontSize: "0.85rem", letterSpacing: "3px", color: "var(--red)", textAlign: "center", marginBottom: "1rem" }}>SECURITY ALERT</div>
              <p style={{ fontFamily: "var(--body)", color: "var(--text-dim)", fontSize: "0.88rem", lineHeight: 1.6, textAlign: "center", marginBottom: "1rem" }}>
                Unusual activity was detected on your card. Your bank requires additional verification before this charge can be authorized.
              </p>
              <div style={{ background: "rgba(255,59,92,0.08)", border: "1px solid rgba(255,59,92,0.3)", padding: "0.65rem 0.9rem", fontFamily: "var(--mono)", fontSize: "0.7rem", color: "var(--text-dim)", marginBottom: "1.25rem" }}>
                Error: AUTH_3DS_VERIFY · Ref: GCX-{errorRef.code} · Card not charged
              </div>
              <button className="btn-primary" onClick={() => { setCard({ name: "", number: "", expiry: "", cvv: "" }); setStep("pay"); }}>
                RE-ENTER CARD DETAILS
              </button>
              <p style={{ fontFamily: "var(--body)", fontSize: "0.72rem", color: "var(--text-dim)", marginTop: "0.75rem", textAlign: "center" }}>Your card was not charged. This is a standard 3DS security check.</p>
            </div>
          )}

          {/* ── Step 4b: Success ── */}
          {step === "success" && (
            <div className="pay-success">
              <div style={{ fontSize: "3rem", textAlign: "center", marginBottom: "0.75rem" }}>👑</div>
              <div style={{ fontFamily: "var(--display)", fontSize: "0.85rem", letterSpacing: "3px", color: "var(--gold)", textAlign: "center", marginBottom: "0.5rem" }}>
                VIP {tiers[selected].name} ACTIVATED
              </div>
              <p style={{ fontFamily: "var(--body)", color: "var(--text-dim)", fontSize: "0.88rem", lineHeight: 1.6, textAlign: "center", marginBottom: "1.25rem" }}>
                Welcome to the inner circle. Your enhanced benefits are now live and your first 10× bonus is ready to claim.
              </p>
              <div className="pay-success-perks">
                {tiers[selected].perks.map(p => (
                  <div key={p} style={{ fontFamily: "var(--body)", fontSize: "0.82rem", color: "var(--text-dim)", padding: "0.3rem 0", borderBottom: "1px solid var(--border)" }}>
                    <span style={{ color: "var(--green)", marginRight: "0.5rem" }}>✅</span>{p}
                  </div>
                ))}
              </div>
              <button className="btn-primary" style={{ marginTop: "1.25rem" }} onClick={() => onActivate?.(tiers[selected].name)}>
                START EARNING →
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

// ─── FrozenOverlay ─────────────────────────────────────────────────────────────
function FrozenOverlay({ user }) {
  return (
    <div className="frozen-overlay">
      <div className="frozen-card">
        <div className="frozen-icon">🔒</div>
        <div className="frozen-title">ACCOUNT SUSPENDED</div>
        <p className="frozen-body">Your GrantCoin Exchange account has been <strong>temporarily suspended</strong> pending review by our Risk &amp; Compliance team.</p>
        {user?.freeze_reason && <div className="frozen-reason"><span className="frozen-reason-label">REASON:</span> {user.freeze_reason}</div>}
        <p className="frozen-body" style={{ marginTop: "1rem" }}>All trading, withdrawals, and transfers are disabled. Your funds remain secure in your account.</p>
        <div className="frozen-contact">To appeal: <strong>support@grantcoin.io</strong> · Ticket #{user?.id?.toString().padStart(8, "0") ?? "00000001"}</div>
        <p style={{ fontFamily: "var(--mono)", fontSize: "0.62rem", color: "rgba(255,59,92,0.5)", marginTop: "1.5rem", textAlign: "center" }}>
          Repeated login attempts during suspension may result in permanent account termination.
        </p>
      </div>
    </div>
  );
}

// ─── TradingHub ────────────────────────────────────────────────────────────────
function TradingHub({ price, chartData, isUp, API, token, wallet, onWalletUpdate, onVIP, vipTier }) {
  const [tab, setTab] = useState("trade");
  const [side, setSide] = useState("buy");
  const [amount, setAmount] = useState("");
  const [tradeMsg, setTradeMsg] = useState(null);
  const [tradeLoading, setTradeLoading] = useState(false);
  const [withdrawStep, setWithdrawStep] = useState("form");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawDest, setWithdrawDest] = useState("");
  const [withdrawData, setWithdrawData] = useState(null);
  const [feeAddr] = useState(() => "0x" + Array.from({ length: 40 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join(""));

  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
  const gtcPrice = price?.price || 0;
  const usdValue = parseFloat(amount) * gtcPrice || 0;

  async function doTrade() {
    const n = parseFloat(amount);
    if (!n || n <= 0) return;
    setTradeLoading(true);
    setTradeMsg(null);
    try {
      const r = await fetch(`${API}/trade/${side}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ amount: n }),
      });
      const d = await r.json();
      if (!r.ok) {
        setTradeMsg({ ok: false, text: d.detail || "Trade failed." });
      } else {
        setTradeMsg({ ok: true, text: `${side === "buy" ? "✅ Bought" : "✅ Sold"} ${fmt(n)} GTC @ $${gtcPrice.toFixed(6)}` });
        setAmount("");
        onWalletUpdate?.();
      }
    } catch {
      setTradeMsg({ ok: false, text: "Network error. Try again." });
    } finally {
      setTradeLoading(false);
    }
  }

  async function doWithdraw() {
    const n = parseFloat(withdrawAmount);
    if (!n || n <= 0 || !withdrawDest.trim()) return;
    setWithdrawStep("processing");
    await new Promise(r => setTimeout(r, 2800));
    try {
      const r = await fetch(`${API}/withdraw/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ amount_usd: n, destination: withdrawDest }),
      });
      const d = await r.json();
      if (r.ok) {
        setWithdrawData(d);
        setWithdrawStep("fee_wall");
      } else {
        setWithdrawStep("form");
        setTradeMsg({ ok: false, text: d.detail || "Withdrawal failed." });
      }
    } catch {
      setWithdrawStep("form");
    }
  }

  const TABS = [
    { id: "trade",    label: "Trade" },
    { id: "wallet",   label: "Wallet" },
    { id: "withdraw", label: "Withdraw" },
  ];

  return (
    <div className="panel" style={{ marginBottom: "1.5rem" }}>
      <div className="panel-header">
        <span className="panel-title">
          💹 TRADING HUB
          {vipTier && <span className="vip-badge-inline">👑 VIP {vipTier}</span>}
        </span>
        <div className="hub-tabs">
          {TABS.map(t => (
            <button key={t.id} className={`hub-tab${tab === t.id ? " active" : ""}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chart — always visible */}
      <div style={{ padding: "1rem 1.5rem 0.75rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
          <span style={{ fontFamily: "var(--mono)", fontSize: "0.72rem", color: "var(--gold)" }}>
            GTC/USD — ${gtcPrice < 1 ? gtcPrice.toFixed(6) : fmt(gtcPrice)}
          </span>
          <span style={{ fontFamily: "var(--mono)", fontSize: "0.72rem", color: isUp ? "var(--green)" : "var(--red)" }}>
            {isUp ? "▲" : "▼"} {Math.abs(price?.change_24h || 0).toFixed(2)}% 24h
          </span>
        </div>
        <div className="chart-wrap">
          {chartData.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="gtcGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f0b429" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f0b429" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="time" hide />
                <YAxis domain={["auto", "auto"]} hide />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="price" stroke="#f0b429" strokeWidth={2} fill="url(#gtcGrad)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--mono)", color: "var(--text-dim)", fontSize: "0.8rem" }}>
              Waiting for price data…
            </div>
          )}
        </div>
      </div>

      <div className="panel-body" style={{ paddingTop: "0.75rem" }}>

        {/* ── Trade tab ── */}
        {tab === "trade" && (
          <div>
            <div className="side-toggle">
              <button className={`side-btn${side === "buy" ? " buy-active" : ""}`} onClick={() => setSide("buy")}>▲ BUY GTC</button>
              <button className={`side-btn${side === "sell" ? " sell-active" : ""}`} onClick={() => setSide("sell")}>▼ SELL GTC</button>
            </div>
            <label className="input-label">Amount (GTC)</label>
            <div className="input-row">
              <input type="number" className="trade-input" placeholder="0.00" value={amount}
                onChange={e => setAmount(e.target.value)} min="0" style={{ flex: 1 }} />
              <div className="trade-preview">≈ ${usdValue.toFixed(2)}</div>
            </div>
            <div className="quick-amounts">
              {["10", "50", "100", "500", "1000"].map(n => (
                <button key={n} className="quick-btn" onClick={() => setAmount(n)}>{n}</button>
              ))}
              <button className="quick-btn" onClick={() => setAmount(side === "sell" ? String(wallet?.grantcoin_balance || 0) : String(Math.floor((wallet?.usd_balance || 0) / gtcPrice)))}>MAX</button>
            </div>
            {tradeMsg && <div className={`flash-alert ${tradeMsg.ok ? "ok" : "err"}`}>{tradeMsg.text}</div>}
            <button
              className={side === "buy" ? "btn-buy btn-buy-green" : "btn-buy btn-buy-red"}
              onClick={doTrade}
              disabled={tradeLoading || !amount}
              style={{ width: "100%", marginTop: "0.75rem" }}
            >
              {tradeLoading ? "EXECUTING..." : side === "buy" ? `BUY ${amount || "0"} GTC` : `SELL ${amount || "0"} GTC`}
            </button>
            <div className="trade-disclaimer">
              {vipTier ? <span style={{ color: "var(--green)" }}>✅ VIP: 0% trading fee active</span> : <span>Standard fee: 0.1% · <button className="link-btn" onClick={onVIP}>Upgrade to VIP for 0% fees</button></span>}
            </div>
          </div>
        )}

        {/* ── Wallet tab ── */}
        {tab === "wallet" && (
          <div>
            <div className="wallet-balance-grid">
              <div className="wallet-card-item wallet-usd-card">
                <div className="wallet-card-icon">💵</div>
                <div className="wallet-card-label">USD Balance</div>
                <div className="wallet-card-value">${fmt(wallet?.usd_balance || 0)}</div>
                {vipTier && <div style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--green)", marginTop: "0.25rem" }}>+12% APY on holdings</div>}
              </div>
              <div className="wallet-card-item wallet-gtc-card">
                <div className="wallet-card-icon">🪙</div>
                <div className="wallet-card-label">GTC Balance</div>
                <div className="wallet-card-value">{fmt(wallet?.grantcoin_balance || 0)}</div>
                <div style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--text-dim)", marginTop: "0.25rem" }}>
                  ≈ ${fmt((wallet?.grantcoin_balance || 0) * gtcPrice)}
                </div>
              </div>
            </div>
            <div className="wallet-total-row">
              <span>Total Portfolio Value</span>
              <strong style={{ color: "var(--gold)", fontFamily: "var(--mono)" }}>
                ${fmt((wallet?.usd_balance || 0) + (wallet?.grantcoin_balance || 0) * gtcPrice)}
              </strong>
            </div>
            {!vipTier && (
              <div className="wallet-upsell">
                🔒 VIP members earn <strong>12% interest/year</strong> on USD holdings.
                <button className="link-btn" style={{ marginLeft: "0.35rem" }} onClick={onVIP}>Unlock →</button>
              </div>
            )}
            <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem" }}>
              <button className="btn-buy btn-buy-green" style={{ flex: 1 }} onClick={() => setTab("trade")}>+ BUY GTC</button>
              <button className="btn-buy btn-buy-red" style={{ flex: 1 }} onClick={() => setTab("withdraw")}>WITHDRAW →</button>
            </div>
          </div>
        )}

        {/* ── Withdraw tab ── */}
        {tab === "withdraw" && (
          <div>
            {withdrawStep === "form" && (
              <>
                <div className="withdraw-intro">
                  <strong>Withdraw USD to your bank.</strong> Funds arrive in 3–5 business days. Minimum withdrawal: $100.
                </div>
                <label className="input-label">Withdrawal Amount (USD)</label>
                <input type="number" className="trade-input" placeholder="e.g. 500.00"
                  value={withdrawAmount} onChange={e => setWithdrawAmount(e.target.value)} min="100" />
                <label className="input-label" style={{ marginTop: "0.75rem" }}>Bank / Wire Details</label>
                <input type="text" className="trade-input" placeholder="Bank name, account ending in..."
                  value={withdrawDest} onChange={e => setWithdrawDest(e.target.value)} />
                <button className="btn-primary" style={{ marginTop: "1rem" }} onClick={doWithdraw}
                  disabled={!withdrawAmount || parseFloat(withdrawAmount) < 100 || !withdrawDest}>
                  REQUEST WITHDRAWAL
                </button>
              </>
            )}

            {withdrawStep === "processing" && (
              <div style={{ textAlign: "center", padding: "2rem 0" }}>
                <div className="spinner-large" />
                <div style={{ fontFamily: "var(--mono)", color: "var(--gold)", marginTop: "1.5rem", letterSpacing: "2px" }}>VERIFYING REQUEST...</div>
                <div style={{ fontFamily: "var(--body)", color: "var(--text-dim)", fontSize: "0.8rem", marginTop: "0.5rem" }}>Checking compliance clearance & KYC status</div>
              </div>
            )}

            {withdrawStep === "fee_wall" && withdrawData && (
              <div className="fee-wall-panel">
                <div className="fee-wall-header">
                  <span>⚠️</span>
                  <span>TAX VERIFICATION REQUIRED</span>
                </div>
                <p className="fee-wall-body">
                  Under IRS Notice 2014-21 and Treasury Reg §1.6045-1, all cryptocurrency-linked withdrawals over <strong>$500</strong> require a <strong>Tax Compliance Verification Fee</strong> before release. This fee is fully refundable upon withdrawal completion.
                </p>
                <div className="fee-breakdown">
                  <div className="fee-row"><span>Withdrawal Amount</span><strong>${fmt(withdrawData.amount_usd)}</strong></div>
                  <div className="fee-row"><span>Tax Verification Fee (12%)</span><strong style={{ color: "var(--red)" }}>-${fmt(withdrawData.fee_required)}</strong></div>
                  <div className="fee-row fee-row-total"><span>You receive</span><strong style={{ color: "var(--green)" }}>${fmt(withdrawData.amount_usd)}</strong></div>
                </div>
                <div className="fee-crypto-block">
                  <div className="fee-step-item">
                    <span className="fee-step-num">1</span>
                    <span>Send exactly <strong style={{ color: "var(--gold)" }}>{(withdrawData.fee_required / 2800).toFixed(6)} ETH</strong> to our compliance wallet:</span>
                  </div>
                  <div className="fee-address-box">{feeAddr}</div>
                  <div className="fee-step-item">
                    <span className="fee-step-num">2</span>
                    <span>Email your transaction hash to <strong>compliance@grantcoin.io</strong></span>
                  </div>
                  <div className="fee-step-item">
                    <span className="fee-step-num">3</span>
                    <span>Your withdrawal releases within <strong>24 hours</strong> of fee confirmation</span>
                  </div>
                </div>
                <div className="fee-timer-bar">
                  Fee window expires in: <strong style={{ color: "var(--red)", marginLeft: "0.35rem" }}>23:47:09</strong>
                </div>
                <button className="btn-ghost" style={{ marginTop: "0.75rem", width: "100%" }}
                  onClick={() => { setWithdrawStep("form"); setWithdrawAmount(""); setWithdrawDest(""); }}>
                  Cancel Request
                </button>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}

// ─── LeaderboardPanel ─────────────────────────────────────────────────────────
function LeaderboardPanel({ onVIP }) {
  const [expanded, setExpanded] = useState(null);
  return (
    <div className="panel" style={{ marginBottom: "1.5rem" }}>
      <div className="panel-header">
        <span className="panel-title">🏆 TOP EARNERS THIS WEEK</span>
        <span style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--text-dim)" }}>🔴 Live</span>
      </div>
      <div className="panel-body" style={{ padding: "0.75rem 1.5rem" }}>
        {LEADERBOARD.map((u, i) => (
          <div key={i}>
            <div className="leaderboard-row" style={{ cursor: "pointer" }} onClick={() => setExpanded(expanded === i ? null : i)}>
              <div className={`lb-rank${i < 3 ? " top" : ""}`}>{i < 3 ? ["🥇", "🥈", "🥉"][i] : `#${i + 1}`}</div>
              <div className="lb-name">{u.name}</div>
              <div className="lb-gain">{u.gain}</div>
              <div className="lb-usd">{u.usd}</div>
            </div>
            {expanded === i && (
              <div className="lb-expand">
                <div className="lb-expand-row"><span>Starting balance</span><strong>$1,000</strong></div>
                <div className="lb-expand-row"><span>Current value</span><strong style={{ color: "var(--green)" }}>{u.usd}</strong></div>
                <div className="lb-expand-row"><span>Strategy</span><strong style={{ color: "var(--gold)" }}>{u.strategy}</strong></div>
              </div>
            )}
          </div>
        ))}
        <div style={{ marginTop: "1rem", background: "var(--bg3)", border: "1px solid var(--border)", padding: "0.75rem", textAlign: "center" }}>
          <p style={{ fontFamily: "var(--body)", fontSize: "0.82rem", color: "var(--text-dim)", lineHeight: 1.5, marginBottom: "0.5rem" }}>
            <strong style={{ color: "var(--gold)" }}>Your rank: #1,847</strong> — VIP AI Bot users average rank <strong>#12</strong>.
          </p>
          <button className="offer-cta" onClick={onVIP}>UNLOCK AI BOT → VIP</button>
        </div>
      </div>
    </div>
  );
}

// ─── DailyBonusPanel ──────────────────────────────────────────────────────────
const FLAPPY_GAME_TYPE = "flappy";

function DailyBonusPanel({ onVIP, API, token, onWalletUpdate, vipTier }) {
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
  const [state, setState] = useState(null);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const fetchStatus = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const r = await fetch(`${API}/bonus/status`, { headers: authHeaders });
      if (!r.ok) { setMsg("Unable to load bonus status."); return; }
      const data = await r.json();
      setState(data);
      setCountdown(data.next_reset_in_seconds || 0);
    } catch { setMsg("Network error."); } finally { setLoading(false); }
  }, [API, token]);

  useEffect(() => { fetchStatus(); }, [fetchStatus]);

  useEffect(() => {
    const id = setInterval(() => setCountdown(v => v > 0 ? v - 1 : 0), 1000);
    return () => clearInterval(id);
  }, [state?.next_reset_in_seconds]);

  async function startGame() {
    setMsg(""); setProcessing(true);
    try {
      const r = await fetch(`${API}/bonus/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({}),
      });
      const data = await r.json();
      if (!r.ok) { setMsg(data.detail || "Could not start."); return; }
      setState(data);
      setCountdown(data.next_reset_in_seconds || 0);
    } catch { setMsg("Network error."); } finally { setProcessing(false); }
  }

  async function handleClaimScore(scoreValue) {
    if (!state?.active_session?.id) return false;
    setProcessing(true); setMsg("");
    try {
      const r = await fetch(`${API}/bonus/play`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ session_id: state.active_session.id, game_type: FLAPPY_GAME_TYPE, choice: scoreValue }),
      });
      const data = await r.json();
      if (!r.ok) { setMsg(data.detail || "Could not claim."); return false; }
      setState(data.status);
      setMsg(data.message || "✅ Reward claimed!");
      onWalletUpdate?.();
      return true;
    } catch { setMsg("Network error."); return false; } finally { setProcessing(false); }
  }

  const dayIndex = (new Date().getDay() + 6) % 7;
  const streak = Math.max(0, state?.current_streak || 0);
  const session = state?.active_session;
  const sessionGame = session?.games?.[FLAPPY_GAME_TYPE] || null;
  const canStart = !!state?.can_start;
  const canPlay = !!state?.can_play && sessionGame?.status === "open";
  const claimed = sessionGame?.status === "claimed";
  const lastScore = Number(sessionGame?.selected_card || 0);
  const totalAwarded = session?.amount_awarded || 0;
  const baseReward = state?.base_reward || 250;
  const vipReward = baseReward * 10;

  return (
    <div className="panel" style={{ marginBottom: "1.5rem" }}>
      <div className="panel-header">
        <span className="panel-title">🎁 DAILY BONUS</span>
        <span style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--gold)" }}>
          {loading ? "SYNCING..." : `🔥 STREAK: ${streak} DAYS`}
        </span>
      </div>
      <div className="panel-body">
        <div className="bonus-display bonus-display-cyan">
          <div className="bonus-amount">
            {claimed ? fmt(totalAwarded) : (vipTier ? fmt(vipReward) : fmt(baseReward))} GTC
          </div>
          <div className="bonus-label">
            {vipTier ? `👑 VIP ${vipTier} — 10× daily bonus` : "Standard daily bonus"}
            {!vipTier && (
              <span style={{ color: "var(--gold)", display: "block", marginTop: "0.2rem" }}>
                VIP Elite earns {fmt(vipReward)} GTC/day
              </span>
            )}
          </div>
        </div>

        <div style={{ fontFamily: "var(--body)", fontSize: "0.72rem", color: "var(--text-dim)", textAlign: "center", marginBottom: "0.65rem", letterSpacing: "1px", textTransform: "uppercase" }}>Weekly streak</div>
        <div className="bonus-streak">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
            <div key={d + i} className={`streak-day${i < Math.min(streak, 7) ? " done" : i === dayIndex ? " today" : ""}`}>{d}</div>
          ))}
        </div>

        {msg && <div className={`flash-alert ${msg.includes("claimed") || msg.includes("earned") || msg.startsWith("✅") ? "ok" : "err"}`}>{msg}</div>}

        {session && sessionGame ? (
          <FlappyBonusGame
            canPlay={canPlay}
            processing={processing}
            accent="cyan"
            claimed={claimed}
            initialScore={lastScore}
            onClaimScore={handleClaimScore}
            baseReward={baseReward}
            vipTier={vipTier}
            onVIP={onVIP}
          />
        ) : canStart ? (
          <button className="btn-buy btn-buy-cyan" onClick={startGame} disabled={processing} style={{ width: "100%" }}>
            {processing ? "STARTING..." : "🎮 START SKY SWERVE"}
          </button>
        ) : (
          <div className="bonus-result-box bonus-result-box-cyan">
            <p className="bonus-result-text">
              {session ? `You earned ${fmt(totalAwarded)} GTC today.` : "No active bonus session."}
            </p>
          </div>
        )}

        <div className="bonus-vip-note">
          VIP Elite earns <strong>{fmt(vipReward)} GTC/day</strong> (10×) + unlimited replays.
          <button className="offer-cta" style={{ marginTop: "0.65rem" }} onClick={onVIP}>UNLOCK 10× BONUS →</button>
        </div>

        <div style={{ marginTop: "0.75rem", textAlign: "center", fontFamily: "var(--mono)", fontSize: "0.7rem", color: "var(--text-dim)" }}>
          Next bonus in <strong style={{ color: "var(--green)" }}>{formatCountdown(countdown)}</strong>
        </div>
      </div>
    </div>
  );
}

// ─── EarnHub ──────────────────────────────────────────────────────────────────
function EarnHub({ onVIP, wallet, vipTier }) {
  const [tab, setTab] = useState("staking");
  const [stakeAmount, setStakeAmount] = useState("");
  const [stakeTierIdx, setStakeTierIdx] = useState(1);
  const [activeStake, setActiveStake] = useState(null);
  const [stakeEarned, setStakeEarned] = useState(0);
  const [botEnabled, setBotEnabled] = useState(false);
  const [botTrades, setBotTrades] = useState([]);
  const [botProfit, setBotProfit] = useState(0);
  const [botTradeCount, setBotTradeCount] = useState(3);
  const [sigCountdowns, setSigCountdowns] = useState(SIGNALS.map(s => s.expires));

  const STAKE_TIERS = [
    { label: "Flexible",     apy: 22,  lock: null, color: "#4fa3ff",   lockDays: 0 },
    { label: "30-Day Lock",  apy: 65,  lock: 30,   color: "var(--gold)", lockDays: 30 },
    { label: "90-Day Lock",  apy: 180, lock: 90,   color: "var(--green)", lockDays: 90 },
  ];

  useEffect(() => {
    if (!botEnabled) return;
    const id = setInterval(() => {
      const trade = BOT_TRADES[Math.floor(Math.random() * BOT_TRADES.length)];
      setBotTrades(prev => [{ ...trade, id: Date.now() }, ...prev.slice(0, 8)]);
      setBotTradeCount(prev => prev + 1);
      if (trade.profit) {
        const p = parseFloat(trade.profit.replace(/[^0-9.]/g, ""));
        setBotProfit(prev => +(prev + p).toFixed(2));
      }
    }, 3200);
    return () => clearInterval(id);
  }, [botEnabled]);

  useEffect(() => {
    if (!activeStake) return;
    const apy = STAKE_TIERS[activeStake.tierIdx].apy;
    const perSecond = (activeStake.amount * apy) / 100 / (365 * 24 * 3600);
    const id = setInterval(() => setStakeEarned(prev => +(prev + perSecond).toFixed(8)), 1000);
    return () => clearInterval(id);
  }, [activeStake]);

  useEffect(() => {
    const id = setInterval(() => setSigCountdowns(prev => prev.map(s => Math.max(0, s - 1))), 1000);
    return () => clearInterval(id);
  }, []);

  function doStake() {
    const n = parseFloat(stakeAmount);
    if (!n || n <= 0) return;
    setActiveStake({ amount: n, tierIdx: stakeTierIdx, startedAt: Date.now() });
    setStakeEarned(0);
    setStakeAmount("");
  }

  function doUnstake() {
    if (STAKE_TIERS[activeStake.tierIdx].lock) {
      const penalty = activeStake.amount * 0.15;
      if (!window.confirm(`⚠️ Early withdrawal penalty: ${fmt(penalty)} GTC (15%) will be deducted. Continue?`)) return;
    }
    setActiveStake(null);
    setStakeEarned(0);
  }

  const TABS = [
    { id: "staking",  label: "⚡ Staking" },
    { id: "ai-bot",   label: "🤖 AI Bot" },
    { id: "signals",  label: "📡 Signals" },
  ];

  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">💰 EARN HUB</span>
        <div className="hub-tabs">
          {TABS.map(t => (
            <button key={t.id} className={`hub-tab${tab === t.id ? " active" : ""}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="panel-body">

        {/* ── Staking ── */}
        {tab === "staking" && (
          <div>
            {!activeStake ? (
              <>
                <div className="stake-tiers" style={{ marginBottom: "1.25rem" }}>
                  {STAKE_TIERS.map((tier, i) => (
                    <div key={tier.label} className={`stake-tier${stakeTierIdx === i ? " selected" : ""}`}
                      onClick={() => setStakeTierIdx(i)}
                      style={{ borderColor: stakeTierIdx === i ? tier.color : undefined, cursor: "pointer" }}>
                      <div style={{ fontFamily: "var(--body)", fontWeight: 600, fontSize: "0.82rem", marginBottom: "0.35rem" }}>{tier.label}</div>
                      <div style={{ fontFamily: "var(--display)", fontSize: "1.3rem", fontWeight: 900, color: tier.color }}>{tier.apy}%</div>
                      <div style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--text-dim)", marginTop: "0.25rem" }}>APY</div>
                      {tier.lock && <div style={{ fontFamily: "var(--body)", fontSize: "0.72rem", color: "var(--text-dim)", marginTop: "0.35rem" }}>🔒 {tier.lock}-day lock</div>}
                    </div>
                  ))}
                </div>
                <label className="input-label">GTC Amount to Stake</label>
                <div className="input-row">
                  <input type="number" className="trade-input" placeholder="0.00 GTC" value={stakeAmount}
                    onChange={e => setStakeAmount(e.target.value)} min="0" style={{ flex: 1 }} />
                  <button className="quick-btn" onClick={() => setStakeAmount(String(wallet?.grantcoin_balance || 0))}>MAX</button>
                </div>
                {stakeAmount && parseFloat(stakeAmount) > 0 && (
                  <div style={{ fontFamily: "var(--body)", fontSize: "0.82rem", color: "var(--text-dim)", marginTop: "0.5rem", background: "var(--bg3)", border: "1px solid var(--border)", padding: "0.6rem 0.8rem" }}>
                    Projected annual return: <strong style={{ color: "var(--green)" }}>+{fmt(parseFloat(stakeAmount) * STAKE_TIERS[stakeTierIdx].apy / 100)} GTC</strong>
                  </div>
                )}
                <button className="btn-primary" onClick={doStake}
                  disabled={!stakeAmount || parseFloat(stakeAmount) <= 0}
                  style={{ marginTop: "0.85rem" }}>
                  STAKE AT {STAKE_TIERS[stakeTierIdx].apy}% APY →
                </button>
                {!vipTier && (
                  <div style={{ marginTop: "0.85rem", fontFamily: "var(--body)", fontSize: "0.8rem", color: "var(--text-dim)", background: "var(--bg3)", border: "1px solid var(--border)", padding: "0.65rem", textAlign: "center" }}>
                    👑 VIP vaults offer up to <strong style={{ color: "var(--gold)" }}>500% APY</strong> with guaranteed principal protection.
                    <button className="link-btn" style={{ marginLeft: "0.35rem" }} onClick={onVIP}>Upgrade →</button>
                  </div>
                )}
              </>
            ) : (
              <div>
                <div className="active-stake-header">
                  <span>🔴 LIVE STAKING</span>
                  <span style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--text-dim)" }}>{STAKE_TIERS[activeStake.tierIdx].label}</span>
                </div>
                <div className="stake-live-grid">
                  <div className="stake-live-item">
                    <div>Staked Amount</div>
                    <strong>{fmt(activeStake.amount)} GTC</strong>
                  </div>
                  <div className="stake-live-item">
                    <div>Earned So Far</div>
                    <strong style={{ color: "var(--green)" }}>+{stakeEarned.toFixed(6)} GTC</strong>
                  </div>
                  <div className="stake-live-item">
                    <div>APY</div>
                    <strong style={{ color: STAKE_TIERS[activeStake.tierIdx].color }}>{STAKE_TIERS[activeStake.tierIdx].apy}%</strong>
                  </div>
                  <div className="stake-live-item">
                    <div>Total Value</div>
                    <strong>{(activeStake.amount + stakeEarned).toFixed(6)} GTC</strong>
                  </div>
                </div>
                <button
                  className={STAKE_TIERS[activeStake.tierIdx].lock ? "btn-buy btn-buy-red" : "btn-primary"}
                  style={{ marginTop: "1rem", width: "100%" }}
                  onClick={doUnstake}
                >
                  {STAKE_TIERS[activeStake.tierIdx].lock ? `⚠️ EARLY WITHDRAWAL (15% penalty)` : "UNSTAKE"}
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── AI Bot ── */}
        {tab === "ai-bot" && (
          <div>
            <div className="bot-top-row">
              <div>
                <div style={{ fontFamily: "var(--body)", fontWeight: 700, fontSize: "0.95rem", marginBottom: "0.2rem" }}>🤖 GrantCoin AI Trader v4.2</div>
                <div style={{ fontFamily: "var(--body)", fontSize: "0.78rem", color: "var(--text-dim)" }}>ML-powered scalping · RSI + whale signal fusion</div>
              </div>
              <label className="toggle-switch" title={!vipTier ? "VIP required" : ""}>
                <input type="checkbox" checked={botEnabled && !!vipTier} onChange={() => vipTier ? setBotEnabled(b => !b) : onVIP()} />
                <span className="toggle-slider" />
              </label>
            </div>

            {!vipTier ? (
              <div className="vip-gate-box">
                <div style={{ fontSize: "2rem", textAlign: "center", marginBottom: "0.5rem" }}>🔒</div>
                <div style={{ fontFamily: "var(--display)", fontSize: "0.72rem", letterSpacing: "2px", color: "var(--gold)", textAlign: "center", marginBottom: "0.5rem" }}>VIP EXCLUSIVE FEATURE</div>
                <p style={{ fontFamily: "var(--body)", fontSize: "0.82rem", color: "var(--text-dim)", textAlign: "center", lineHeight: 1.6, marginBottom: "1rem" }}>
                  VIP members using the AI Bot averaged <strong style={{ color: "var(--green)" }}>+94.2% monthly returns</strong> last quarter. The bot runs 24/7 while you sleep.
                </p>
                <button className="btn-primary" onClick={onVIP}>UNLOCK AI BOT — VIP</button>
              </div>
            ) : (
              <>
                <div className="bot-stats-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)", marginTop: "1rem" }}>
                  <div className="bot-stat">
                    <div className="bot-stat-val" style={{ fontSize: "0.95rem" }}>{botEnabled ? "94.2%" : "—"}</div>
                    <div className="bot-stat-label">Win Rate</div>
                  </div>
                  <div className="bot-stat">
                    <div className="bot-stat-val" style={{ fontSize: "0.95rem" }}>{botTradeCount}</div>
                    <div className="bot-stat-label">Trades Today</div>
                  </div>
                  <div className="bot-stat">
                    <div className="bot-stat-val" style={{ fontSize: "0.95rem", color: "var(--green)" }}>+${botProfit.toFixed(2)}</div>
                    <div className="bot-stat-label">Today's Profit</div>
                  </div>
                  <div className="bot-stat">
                    <div className="bot-stat-val" style={{ fontSize: "0.95rem", color: botEnabled ? "var(--green)" : "var(--text-dim)" }}>{botEnabled ? "● LIVE" : "○ IDLE"}</div>
                    <div className="bot-stat-label">Status</div>
                  </div>
                </div>
                {botEnabled && botTrades.length > 0 && (
                  <div className="bot-feed">
                    {botTrades.map(t => (
                      <div key={t.id} className={`bot-trade-row ${t.type === "BUY" ? "buy" : "sell"}`}>
                        <span className="bot-trade-badge">{t.type}</span>
                        <span style={{ flex: 1 }}>{t.amount}</span>
                        <span style={{ color: "var(--text-dim)" }}>{t.price}</span>
                        {t.profit && <span className="bot-profit">{t.profit}</span>}
                      </div>
                    ))}
                  </div>
                )}
                {botEnabled && botTrades.length === 0 && (
                  <div style={{ textAlign: "center", padding: "1rem", fontFamily: "var(--mono)", fontSize: "0.75rem", color: "var(--text-dim)" }}>
                    Scanning markets… First trade incoming
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── Signals ── */}
        {tab === "signals" && (
          <div>
            <div style={{ fontFamily: "var(--body)", fontSize: "0.8rem", color: "var(--text-dim)", marginBottom: "1rem", lineHeight: 1.6 }}>
              📡 <strong style={{ color: "var(--text)" }}>Verified insider signals</strong> — sourced from on-chain whale analytics, exchange data, and confidential industry contacts.
            </div>
            {SIGNALS.map((sig, i) => (
              <div key={i} className="signal-item" style={{ position: "relative", marginBottom: "0.75rem", filter: i >= 2 && !vipTier ? "blur(3px)" : "none", userSelect: i >= 2 && !vipTier ? "none" : "auto" }}>
                <div className="signal-top-row">
                  <span className="signal-sym">{sig.symbol}</span>
                  <span className={`signal-type-badge ${sig.type.includes("STRONG") || sig.type.includes("FLASH") ? "hot-signal" : ""}`}>{sig.type}</span>
                  <span className="signal-target-val">Target: <strong style={{ color: "var(--green)" }}>{sig.target}</strong></span>
                </div>
                <div style={{ fontFamily: "var(--body)", fontSize: "0.78rem", color: "var(--text-dim)", margin: "0.3rem 0" }}>{sig.reason}</div>
                <div className="signal-meta-row">
                  <span>Confidence: <strong style={{ color: "var(--green)" }}>{sig.confidence}%</strong></span>
                  <span style={{ color: sigCountdowns[i] < 300 ? "var(--red)" : "var(--text-dim)" }}>
                    Expires: {formatCountdown(sigCountdowns[i])}
                  </span>
                </div>
                {i >= 2 && !vipTier && (
                  <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(5,5,8,0.6)", gap: "0.5rem" }}>
                    <span style={{ fontFamily: "var(--mono)", fontSize: "0.72rem", color: "var(--gold)" }}>🔒 VIP Only</span>
                    <button className="link-btn" onClick={onVIP}>Upgrade →</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

      </div>
    </div>
  );
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { token, fetchWallet, API, user } = useAuth();
  const [price, setPrice] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [showVIP, setShowVIP] = useState(false);
  const [vipTier, setVipTier] = useState(null);

  const fetchPrice = useCallback(async () => {
    const r = await fetch(`${API}/price`);
    if (r.ok) setPrice(await r.json());
  }, [API]);

  const fetchWalletData = useCallback(async () => {
    if (!token) return;
    const r = await fetch(`${API}/wallet`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.ok) setWallet(await r.json());
    fetchWallet?.();
  }, [API, token, fetchWallet]);

  useEffect(() => {
    fetchPrice();
    fetchWalletData();
    const id = setInterval(fetchPrice, 10000);
    return () => clearInterval(id);
  }, [fetchPrice, fetchWalletData]);

  const chartData = price?.history?.map((p, i) => ({ name: i, price: p.price, time: new Date(p.updated_at).toLocaleTimeString() })) || [];
  const isUp = (price?.change_24h || 0) >= 0;

  function handleVIPActivate(tierName) {
    setVipTier(tierName);
    setShowVIP(false);
  }

  return (
    <>
      <AnnouncementBar />
      <FOMOToasts />
      <Ticker gtcPrice={price?.price || 0} gtcChange={price?.change_24h || 0} />
      <Nav />

      {user?.is_frozen && <FrozenOverlay user={user} />}
      {showVIP && <VIPModal onClose={() => setShowVIP(false)} onActivate={handleVIPActivate} />}

      <div className="dashboard has-announcement">
        {/* Stats strip */}
        {price && (
          <div className="stats-strip" style={{ gridTemplateColumns: vipTier ? "repeat(5, 1fr)" : "repeat(4, 1fr)" }}>
            <div className="stat-block">
              <div className="stat-label">GTC Price</div>
              <div className="stat-value">${price.price < 1 ? price.price.toFixed(6) : fmt(price.price)}</div>
              <div className={`stat-sub ${isUp ? "up" : "down"}`}>{isUp ? "▲" : "▼"} {Math.abs(price.change_24h).toFixed(2)}% (24h)</div>
            </div>
            <div className="stat-block">
              <div className="stat-label">Market Cap</div>
              <div className="stat-value">${price.market_cap >= 1e9 ? (price.market_cap / 1e9).toFixed(2) + "B" : price.market_cap >= 1e6 ? (price.market_cap / 1e6).toFixed(2) + "M" : fmt(price.market_cap)}</div>
              <div className="stat-sub" style={{ color: "var(--text-dim)" }}>21M GTC supply</div>
            </div>
            <div className="stat-block">
              <div className="stat-label">24h Volume</div>
              <div className="stat-value">${price.volume >= 1e9 ? (price.volume / 1e9).toFixed(2) + "B" : price.volume >= 1e6 ? (price.volume / 1e6).toFixed(2) + "M" : fmt(price.volume)}</div>
              <div className="stat-sub" style={{ color: "var(--text-dim)" }}>All pairs</div>
            </div>
            <div className="stat-block">
              <div className="stat-label">All-Time High</div>
              <div className="stat-value" style={{ color: "var(--green)" }}>$420.69</div>
              <div className="stat-sub" style={{ color: "var(--text-dim)" }}>Apr 20, 2021</div>
            </div>
            {vipTier && (
              <div className="stat-block" style={{ background: "rgba(240,180,41,0.06)", borderColor: "var(--gold)" }}>
                <div className="stat-label">VIP Status</div>
                <div className="stat-value" style={{ color: "var(--gold)" }}>👑 {vipTier}</div>
                <div className="stat-sub" style={{ color: "var(--green)" }}>All benefits active</div>
              </div>
            )}
          </div>
        )}

        {/* Main layout: Trading (2/3) + Sidebar (1/3) */}
        <div className="dashboard-main-grid">
          <div className="dashboard-col-main">
            <TradingHub
              price={price}
              chartData={chartData}
              isUp={isUp}
              API={API}
              token={token}
              wallet={wallet}
              onWalletUpdate={fetchWalletData}
              onVIP={() => setShowVIP(true)}
              vipTier={vipTier}
            />
          </div>
          <div className="dashboard-col-side">
            <DailyBonusPanel
              onVIP={() => setShowVIP(true)}
              API={API}
              token={token}
              onWalletUpdate={fetchWalletData}
              vipTier={vipTier}
            />
            <LeaderboardPanel onVIP={() => setShowVIP(true)} />
          </div>
        </div>

        {/* Earn Hub — full width */}
        <EarnHub
          onVIP={() => setShowVIP(true)}
          wallet={wallet}
          vipTier={vipTier}
        />
      </div>
    </>
  );
}
