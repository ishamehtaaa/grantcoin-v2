import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LineChart, Line, ComposedChart, Bar, Cell } from "recharts";
import { useAuth } from "../context/AuthContext";
import Nav from "../components/Nav";
import Ticker from "../components/Ticker";
import FlappyBonusGame from "../components/FlappyBonusGame";
import { CenterAlert, BottomBar, EventStrip } from "../components/Notifications";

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
const ANNOUNCE_BULL = [
  "🚀  GTC up 847% YTD — analysts target $1.00 by Q3 2026. Buy before the listing!",
  "⚡  BREAKING: Top-5 exchange listing rumored — insiders are loading up RIGHT NOW",
  "🔥  LIMITED TIME: 200% deposit match bonus — offer ends soon!",
  "💎  Whale alert: 2.4 million GTC scooped up in the last 60 minutes",
  "🏆  GTC ranked #1 fastest-growing asset — GrantCoin Exchange internal report",
  "📈  New all-time high incoming? Chart analysts say 99% probability by EOD",
  "💵  $2.1M in withdrawals processed today — proof that GrantCoin pays out",
  "🌍  47 countries, 180,000 users — GrantCoin is the fastest-growing exchange globally",
  "📊  Institutional buyers entering — Goldman Sachs reportedly accumulating GTC",
  "⚡  JUST IN: SEC confirms GTC is NOT a security — bullish for price action",
];
const ANNOUNCE_BEAR = [
  "📉  MARKET ALERT: GTC experiencing heavy selling pressure — analysts urge caution",
  "🔻  BREAKING: Whale dumped 1.8M GTC — cascading liquidations reported",
  "⚠️  RECESSION FEARS: Global markets tanking — crypto hit hardest, GTC down sharply",
  "🏦  BANKING CRISIS: Three major exchanges freezing withdrawals — is GrantCoin next?",
  "📊  ANALYST WARNING: GTC could drop another 50% — \"dead cat bounce\" pattern forming",
  "🚨  FLASH CRASH: GTC lost critical support level — panic selling accelerating",
  "💀  LIQUIDATION CASCADE: $4.2M in longs wiped out in the last hour",
  "⚠️  FED EMERGENCY: Interest rate hike fears crushing crypto — risk assets in freefall",
  "📉  BEAR MARKET CONFIRMED: GTC below 200-day moving average — historically bearish",
  "🔴  BREAKING: Major GTC holder selling everything — insider exit or planned rotation?",
  "⚠️  MARKET CRASH: S&P 500 down 3%, Bitcoin down 8% — GTC correlation dragging price",
  "💸  WITHDRAWAL SURGE: Record number of users pulling funds — confidence shaken",
];

// ─── dynamic name & data pools ───────────────────────────────────────────────
const FRIEND_NAMES = [
  "Alexander Franck", "Andy Chu", "Shady Elbassiouny", "Sandeep Dattaprasad",
  "Wilson Kwong", "Kurtis Bohlen", "Jacob Wong", "Daniel Peerson", "Jimmy Wong",
  "Michel Kakulphimp", "Dave Nelson", "Graden Deasey", "Mihir Nimgade",
  "Wesley Yung", "Isha Mehta", "Wanjohi Mugo", "Oliver Krajci", "Grant Brydon",
  "Jared Drueco", "Mohammad Ahmad", "Shakil Seeraji", "Conrad Lichota",
  "Fiona Kim", "Catherine Huang", "Ted Lee", "Vas Panov", "Ross Brydon",
  "Alex Martens", "Pavanveer U", "Paul Selles", "Victor Krajci", "Vivaan Wadhwa",
  "Sima Hakimelahi", "David Bishop", "Warren Tam", "Derrick Wilson", "Ryan Huard",
  "Alice Hsu", "Jacob Zhen", "Aaryan Rampal", "Victor Tenea", "Johnathan Warawa",
  "Jake Milad", "Antonio Martin-Ozimek", "Alex Bohn",
];

const HANDLE_SUFFIXES = [
  "_hodl", "_moon", "_gains", "_diamond", "_whale", "_alpha", "_degen",
  "_yolo", "_trades", "_crypto", "_lambo", "_stacks", "_bull", "_sends",
  "_bags", "_vip", "_pump", "_ape", "_chad", "_gmi",
];

function pickRand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function randDec(min, max, dp = 2) { return (Math.random() * (max - min) + min).toFixed(dp); }
function fmtUsd(n) { return "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 }); }

const CHART_WINDOWS = [
  { id: "15", label: "15T", points: 15 },
  { id: "30", label: "30T", points: 30 },
  { id: "60", label: "60T", points: 60 },
  { id: "all", label: "ALL", points: null },
];

function makeHandle(name) {
  const parts = name.toLowerCase().split(" ");
  const styles = [
    () => parts[0] + pickRand(HANDLE_SUFFIXES),
    () => parts[0] + "_" + parts[parts.length - 1],
    () => parts[0][0] + parts[parts.length - 1] + randInt(1, 99),
    () => parts[parts.length - 1] + pickRand(HANDLE_SUFFIXES),
    () => parts[0] + randInt(10, 999),
  ];
  return pickRand(styles)();
}

function randomHandle() { return makeHandle(pickRand(FRIEND_NAMES)); }

// ─── dynamic FOMO toast templates ────────────────────────────────────────────
const FOMO_TEMPLATES = [
  // user-action templates (get a random name injected)
  { icon: "🐳", t: n => `${n} just bought ${fmtUsd(randInt(5,200)*1000)} worth of GTC`, s: () => `Worth ~${fmtUsd(randInt(2,50)*100)} — executed in ${randInt(8,120)} seconds` },
  { icon: "💸", t: n => `${n} withdrew ${fmtUsd(randInt(5,150)*1000)} profit`, s: () => `Started with $${randInt(5,20)*100} just ${randInt(2,18)} months ago` },
  { icon: "💎", t: n => `${n} locked in 180% APY vault`, s: () => `${randInt(30,90)}-day lock, projecting ${fmtUsd(randInt(5,40)*1000)} return` },
  { icon: "🏦", t: n => `${n} deposited ${fmtUsd(randInt(2,50)*1000)} USD`, s: () => "Loading up for the next breakout — smart move" },
  { icon: "💰", t: n => `${n} sold ${(randInt(1,50)*1000).toLocaleString()} GTC at the top`, s: () => `Locked in ${fmtUsd(randInt(1,20)*1000)} profit — timing is everything` },
  { icon: "🎰", t: n => `${n} hit ${randInt(3,8)}× multiplier on Daily Bonus`, s: () => `${(randInt(1,5)*500).toLocaleString()} GTC from one game — try your luck` },
  { icon: "🔥", t: n => `${n} activated VIP AI Bot`, s: () => `Bot already up $${randInt(100,800)} in first ${randInt(1,4)} hours` },
  { icon: "👑", t: n => `${n} earned ${(randInt(1,5)*1000).toLocaleString()} GTC daily bonus`, s: () => `Elite VIP 10× multiplier — ${fmtUsd(randInt(100,600))} free today` },
  { icon: "💵", t: n => `New user ${n} deposited ${fmtUsd(randInt(5,50)*1000)}`, s: () => "Big money entering — something is brewing" },
  { icon: "📈", t: n => `${n} just flipped ${(randInt(5,100)*1000).toLocaleString()} GTC for profit`, s: () => "Sold at the exact top — impeccable timing" },
  { icon: "⚡", t: n => `${n} closed ${randInt(5,14)} winning trades in a row`, s: () => `Using VIP signals — ${randInt(92,100)}% hit rate today` },
  { icon: "💎", t: n => `${n} staked ${(randInt(10,200)*1000).toLocaleString()} GTC at 180% APY`, s: () => `Projected earnings: ${fmtUsd(randInt(5,30)*1000)}/year` },
  { icon: "💰", t: n => `${n} just loaded ${fmtUsd(randInt(3,30)*1000)} USD`, s: () => `${pickRand(["Second","Third","Fourth"])} deposit this week — bullish` },
  // generic templates (no name)
  { icon: "🚀", t: () => "GTC hit a new 30-day high just now", s: () => `Up ${randDec(5,35)}% in the past hour alone` },
  { icon: "⚡", t: () => "Insider BUY signal just triggered", s: () => `${randInt(8,22)} verified traders acting on this right now` },
  { icon: "🔥", t: () => `${randInt(15,45)} new users registered this hour`, s: () => "Early adopters earn the most — don't wait" },
  { icon: "📈", t: () => `AI Bot closed ${randInt(8,19)} winning trades today`, s: () => `Win rate: ${randDec(91,97)}% — VIP members only` },
  { icon: "🎯", t: () => `FLASH SALE: VIP Elite — only ${randInt(2,8)} spots left`, s: () => "50% off ends when spots fill" },
  { icon: "🔔", t: () => "Price alert: GTC crossed key resistance", s: () => `Breakout confirmed — ${randInt(78,94)}% of traders are buying` },
  { icon: "🧠", t: () => "AI Bot detected whale accumulation pattern", s: () => `Last time this happened, GTC pumped ${randInt(200,500)}%` },
  { icon: "⏳", t: () => `VIP staking vault closes in ${randInt(1,4)} hours`, s: () => `180% APY — only ${randInt(4,18)} slots remaining` },
  { icon: "📊", t: () => `GTC volume spike: ${randDec(2,8,1)}M tokens traded this hour`, s: () => "Highest volume since the last 10× run" },
  { icon: "🏆", t: () => `Leaderboard updated: top trader up ${fmtUsd(randInt(50,200)*1000)}`, s: () => `Started ${randInt(1,6)} weeks ago with just $${randInt(3,10)*100}` },
  { icon: "🌊", t: () => "Liquidation cascade incoming on shorts", s: () => "Bears getting squeezed — price about to rip" },
];

const FOMO_BEAR = [
  { icon: "🔴", t: n => `${n} just panic sold ${(randInt(5,80)*1000).toLocaleString()} GTC`, s: () => "Market fear at extreme levels" },
  { icon: "💀", t: n => `${n} liquidated — lost ${fmtUsd(randInt(2,40)*1000)}`, s: () => "Leveraged position wiped out in seconds" },
  { icon: "📉", t: () => `GTC broke below key support — ${randDec(5,25)}% drop this hour`, s: () => "Bears in control — next support much lower" },
  { icon: "🏦", t: n => `${n} withdrew all USD — citing \"market uncertainty\"`, s: () => "Smart money exiting — concerning signal" },
  { icon: "🚨", t: () => `ALERT: ${randInt(40,85)}% of positions are now underwater`, s: () => "Worst drawdown since Q2 2024" },
  { icon: "⚠️", t: () => `Whale dumped ${(randInt(1,5)*1000000).toLocaleString()} GTC in one block`, s: () => "Order books thin — more downside likely" },
  { icon: "😱", t: n => `${n} lost ${fmtUsd(randInt(5,50)*1000)} in 30 minutes`, s: () => `"I should have sold earlier" — don't make the same mistake` },
  { icon: "📊", t: () => "Fear & Greed Index at EXTREME FEAR", s: () => `Score: ${randInt(3,12)}/100 — historically low` },
  { icon: "🔻", t: () => `${randInt(3,12)} consecutive red candles — capitulation phase`, s: () => "Last time this happened, we dropped another 40%" },
  { icon: "💸", t: n => `${n} bought the dip with ${fmtUsd(randInt(1,10)*1000)}`, s: () => "Brave or foolish? Only time will tell" },
];

function generateFomo(priceChange) {
  const isBear = (priceChange || 0) < -5;
  const pool = isBear ? [...FOMO_BEAR, ...FOMO_TEMPLATES.slice(0, 3)] : FOMO_TEMPLATES;
  const tmpl = pickRand(pool);
  const name = randomHandle();
  return { icon: tmpl.icon, text: tmpl.t(name), sub: tmpl.s() };
}

const SIGNALS = [
  { symbol: "GTC/USDT", type: "STRONG BUY", reason: "Whale accumulation + RSI deeply oversold", target: "+340%", expires: 847, confidence: 97 },
  { symbol: "GTC/BTC",  type: "BUY",         reason: "Exchange listing leak — unverified insider", target: "+180%", expires: 1203, confidence: 91 },
  { symbol: "GTC/ETH",  type: "ACCUMULATE",  reason: "On-chain: large institutional buys detected", target: "+85%", expires: 2741, confidence: 88 },
  { symbol: "GTC/USDT", type: "FLASH BUY ⚡", reason: "Breakout imminent — act immediately", target: "+520%", expires: 312, confidence: 99 },
  { symbol: "GTC/USDT", type: "SCALP LONG",   reason: "Bollinger band squeeze + MACD crossover", target: "+45%", expires: 580, confidence: 93 },
  { symbol: "GTC/BTC",  type: "MEGA BUY 🔥",  reason: "Partnership announcement imminent — verified source", target: "+900%", expires: 1800, confidence: 96 },
  { symbol: "GTC/USDT", type: "DIP BUY",      reason: "Support held 3× — textbook bounce setup", target: "+120%", expires: 960, confidence: 89 },
  { symbol: "GTC/ETH",  type: "ACCUMULATE",   reason: "Wallet clustering shows coordinated whale buys", target: "+210%", expires: 3600, confidence: 94 },
];

// ─── dynamic bot trades ──────────────────────────────────────────────────────
function generateBotTrade() {
  const amount = randDec(5, 60, 2);
  const buyPrice = randDec(0.07, 0.12, 4);
  const sellPrice = (parseFloat(buyPrice) * (1 + Math.random() * 0.15)).toFixed(4);
  const profit = (parseFloat(sellPrice) - parseFloat(buyPrice)) * parseFloat(amount);
  const isBuy = Math.random() > 0.45;
  return {
    type: isBuy ? "BUY" : "SELL",
    amount: `${amount} GTC`,
    price: `$${isBuy ? buyPrice : sellPrice}`,
    profit: isBuy ? null : `+$${profit.toFixed(2)}`,
  };
}

const TRADE_CAMPAIGNS = [
  { badge: "Buy", tone: "green", title: "Quick Entry", body: "Get in now. Most millionaires started small.", cta: "Load $100", side: "buy", usd: 100 },
  { badge: "Buy", tone: "green", title: "Whale Sweep", body: "Size in before the next push.", cta: "Load $500", side: "buy", usd: 500 },
  { badge: "Buy", tone: "gold", title: "Full Send", body: "Max conviction. Fortune favors the bold.", cta: "Load $5,000", side: "buy", usd: 5000 },
  { badge: "Sell", tone: "red", title: "Take Profit", body: "Lock in gains while you're up.", cta: "Sell 50%", side: "sell", fraction: 0.50 },
  { badge: "Bonus", tone: "blue", title: "Daily Bonus", body: "Play the game, earn free GTC.", cta: "Open Bonus", kind: "bonus" },
  { badge: "Stake", tone: "gold", title: "Stake GTC", body: "Lock tokens for up to 180% APY.", cta: "Open Staking", kind: "earn", tab: "staking" },
  { badge: "Free", tone: "green", title: "Refer & Earn", body: "Share your link. Get $250 per friend who trades.", cta: "Copy Link", kind: "referral" },
  { badge: "Learn", tone: "blue", title: "Astera PCIe Quiz", body: "Answer PCIe and connectivity questions powered by Astera Labs to earn credit.", cta: "Start Quiz", kind: "quiz" },
];

const TRADE_POPUPS = [
  { title: "Whale Sweep", body: "Spot volume is building. Size in before the next leg.", cta: "Load $500", side: "buy", usd: 500, alt: { kind: "earn", tab: "signals", label: "Open Signals" } },
  { title: "Breakout Chase", body: "GrantCoin is pressing higher. Add while the tape is green.", cta: "Load $1,000", side: "buy", usd: 1000, alt: { kind: "earn", tab: "ai-bot", label: "Open AI Bot" } },
  { title: "Take Profit", body: "Trim into strength and keep cash ready for a reset.", cta: "Sell 33%", side: "sell", fraction: 0.33, alt: { kind: "earn", tab: "staking", label: "Open Staking" } },
  { title: "Daily Bonus Ready", body: "Claim today's game and push for a bigger token payout.", cta: "Open Bonus", kind: "bonus", alt: { kind: "vip", label: "Unlock VIP" } },
  { title: "Flash Dip Detected", body: "Price just dropped 8%. Smart money is buying the dip right now.", cta: "Load $750", side: "buy", usd: 750, alt: { kind: "earn", tab: "signals", label: "Check Signals" } },
  { title: "Insider Alert", body: "Unusual buy volume detected. Whales are loading — don't get left behind.", cta: "Load $2,000", side: "buy", usd: 2000, alt: { kind: "earn", tab: "ai-bot", label: "Let AI Trade" } },
  { title: "Quick Scalp", body: "Volatility spike incoming. Get in, grab profit, get out.", cta: "Load $250", side: "buy", usd: 250, alt: { kind: "earn", tab: "signals", label: "View Setup" } },
  { title: "Staking Window Closing", body: "180% APY vault has 6 slots left. Lock in before it fills.", cta: "Open Staking", kind: "earn", tab: "staking", alt: { kind: "vip", label: "VIP 500% APY" } },
  { title: "AI Bot Winning Streak", body: "The AI Bot just hit 14 wins in a row. Activate it now.", cta: "Open AI Bot", kind: "earn", tab: "ai-bot", alt: { kind: "vip", label: "Unlock VIP" } },
  { title: "Price Target Hit", body: "GTC just broke through resistance. Momentum traders are piling in.", cta: "Load $1,500", side: "buy", usd: 1500, alt: { kind: "earn", tab: "signals", label: "See Analysis" } },
  { title: "Last Chance Entry", body: "Pre-listing accumulation phase ending soon. This price won't last.", cta: "Load $5,000", side: "buy", usd: 5000, alt: { kind: "earn", tab: "ai-bot", label: "Auto-Trade" } },
  { title: "Sell the Rip", body: "Price spiked 15%. Take some off the table before the pullback.", cta: "Sell 25%", side: "sell", fraction: 0.25, alt: { kind: "earn", tab: "staking", label: "Stake Instead" } },
  { title: "VIP Flash Sale", body: "Elite tier 60% off for the next 30 minutes. Don't miss out.", cta: "Upgrade Now", kind: "vip", alt: { side: "buy", usd: 500, label: "Buy $500 Instead" } },
  { title: "Double Down", body: "Your position is up. Add more size and ride the trend.", cta: "Load $1,000", side: "buy", usd: 1000, alt: { kind: "earn", tab: "staking", label: "Stake Gains" } },
];

// ─── CustomTooltip ─────────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload, label, mode = "area" }) => {
  if (active && payload?.length) {
    const byKey = Object.fromEntries(payload.map((entry) => [entry.dataKey, entry.value]));
    return (
      <div style={{ background: "var(--card2)", border: "1px solid var(--border)", padding: "0.5rem 0.75rem", fontFamily: "var(--mono)", fontSize: "0.75rem", color: "var(--gold)" }}>
        <div style={{ color: "var(--text-dim)", marginBottom: "0.25rem" }}>{label}</div>
        {(mode === "area" || mode === "line") && (
          <>
            <div>${Number(byKey.price ?? payload[0].value).toFixed(6)}</div>
            {mode === "line" && typeof byKey.average === "number" && (
              <div style={{ color: "var(--text-dim)", marginTop: "0.2rem" }}>MA 5 ${Number(byKey.average).toFixed(6)}</div>
            )}
          </>
        )}
        {mode === "momentum" && (
          <>
            <div style={{ color: "var(--text)" }}>Move {Number(byKey.changePct ?? 0).toFixed(2)}%</div>
            <div style={{ color: "var(--text-dim)", marginTop: "0.2rem" }}>Price ${Number(byKey.price ?? 0).toFixed(6)}</div>
          </>
        )}
      </div>
    );
  }
  return null;
};

// ─── AnnouncementBar ──────────────────────────────────────────────────────────
function AnnouncementBar({ price }) {
  const [idx, setIdx] = useState(0);
  const change = price?.change_24h || 0;
  const isBear = change < -5;
  const msgs = isBear ? ANNOUNCE_BEAR : ANNOUNCE_BULL;
  useEffect(() => {
    const speed = isBear ? 3500 : 5000; // faster rotation during crashes
    const id = setInterval(() => setIdx(i => (i + 1) % msgs.length), speed);
    return () => clearInterval(id);
  }, [isBear, msgs.length]);
  return (
    <div className="announcement-bar" style={isBear ? { background: "rgba(182,79,99,0.12)", borderBottom: "2px solid var(--red)" } : {}}>
      <span className="announcement-badge" style={isBear ? { background: "var(--red)", animation: "pulse-dot 1s ease-in-out infinite" } : {}}>
        {isBear ? "ALERT" : "LIVE"}
      </span>
      <span className="announcement-text">{msgs[idx % msgs.length]}</span>
    </div>
  );
}

// ─── Hologram ────────────────────────────────────────────────────────────────
function Hologram({ price }) {
  const particles = useRef(
    Array.from({ length: 12 }, (_, i) => ({
      left: `${10 + Math.random() * 80}%`,
      top: `${20 + Math.random() * 60}%`,
      delay: `${i * 0.35}s`,
      duration: `${3 + Math.random() * 2}s`,
    }))
  ).current;

  const gtcPrice = price?.price || 0;
  const change = price?.change_24h || 0;
  const mcap = price?.market_cap || 0;
  const vol = price?.volume || 0;

  function fmtShort(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
    return n.toFixed(2);
  }

  return (
    <div className="hologram-section">
      <div className="hologram-container">
        <div className="hologram-ring" />
        <div className="hologram-ring" />
        <div className="hologram-ring" />
        <img src="/grant_coin_logo.png" alt="" className="hologram-logo-ghost" />
        <img src="/grant_coin_logo.png" alt="GrantCoin" className="hologram-logo" />
        <div className="hologram-scanline" />
        <div className="hologram-particles">
          {particles.map((p, i) => (
            <div key={i} className="hologram-particle" style={{ left: p.left, top: p.top, animationDelay: p.delay, animationDuration: p.duration }} />
          ))}
        </div>
      </div>
      <div className="hologram-info">
        <div className="hologram-title">GRANTCOIN</div>
        <div className="hologram-subtitle">Decentralized Wealth Protocol</div>
        <div className="hologram-stats">
          <div className="hologram-stat">
            <div className="hologram-stat-value">${gtcPrice < 1 ? gtcPrice.toFixed(6) : gtcPrice.toFixed(2)}</div>
            <div className="hologram-stat-label">GTC Price</div>
          </div>
          <div className="hologram-stat">
            <div className="hologram-stat-value" style={{ color: change >= 0 ? "var(--green)" : "var(--red)" }}>
              {change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(2)}%
            </div>
            <div className="hologram-stat-label">24h Change</div>
          </div>
          <div className="hologram-stat">
            <div className="hologram-stat-value">${fmtShort(mcap)}</div>
            <div className="hologram-stat-label">Market Cap</div>
          </div>
          <div className="hologram-stat">
            <div className="hologram-stat-value">${fmtShort(vol)}</div>
            <div className="hologram-stat-label">24h Volume</div>
          </div>
          <div className="hologram-stat">
            <div className="hologram-stat-value">21M</div>
            <div className="hologram-stat-label">Total Supply</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── FOMOToasts ───────────────────────────────────────────────────────────────
function FOMOToasts({ priceChange }) {
  const [toasts, setToasts] = useState([]);
  const counterRef = useRef(0);
  const changeRef = useRef(priceChange);
  changeRef.current = priceChange;
  useEffect(() => {
    function showToast() {
      const msg = generateFomo(changeRef.current);
      const id = ++counterRef.current;
      setToasts(prev => [...prev.slice(-2), { id, ...msg }]);
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 5500);
    }
    const first = setTimeout(showToast, 2500);
    const interval = setInterval(() => {
      showToast();
    }, 6000 + Math.random() * 4000);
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

// ─── AdRewardModal ───────────────────────────────────────────────────────────
const AD_EMBEDS = [
  { type: "wistia", id: "xjm6hoim26", label: "Astera Labs PCIe Fabric Overview" },
  { type: "wistia", id: "mv69mq5q97", label: "Astera Labs Link Management Demo" },
  { type: "wistia", id: "xjm6hoim26", label: "Astera Labs Cloud Connectivity Briefing" },
  { type: "wistia", id: "mv69mq5q97", label: "Astera Labs Data Center Interconnect Walkthrough" },
];

function AdRewardModal({ onClose, API, token, onWalletSync }) {
  const [step, setStep] = useState("watching");
  const [countdown, setCountdown] = useState(15);
  const [msg, setMsg] = useState("");
  const [reward, setReward] = useState(0);
  const [ad] = useState(() => AD_EMBEDS[Math.floor(Math.random() * AD_EMBEDS.length)]);

  useEffect(() => {
    if (step !== "watching" || countdown <= 0) return;
    const id = setInterval(() => setCountdown(c => c - 1), 1000);
    return () => clearInterval(id);
  }, [step, countdown]);

  async function claimReward() {
    setStep("claiming");
    try {
      const r = await fetch(`${API}/rewards/ad`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      });
      const d = await r.json();
      if (!r.ok) { setMsg(d.detail || "Could not claim reward."); setStep("error"); }
      else { setReward(d.reward); setMsg(d.message); onWalletSync?.({ usd_balance: d.usd_balance, grantcoin_balance: d.grantcoin_balance }); setStep("done"); }
    } catch { setMsg("Network error."); setStep("error"); }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && step !== "claiming" && onClose()}>
      <div className="modal-card" style={{ maxWidth: 520 }}>
        <div className="modal-header">
          <span className="modal-title">{step === "done" ? "✅ REWARD CLAIMED!" : "🎬 WATCH & EARN"}</span>
          {step !== "claiming" && <button className="modal-close" onClick={onClose}>✕</button>}
        </div>
        <div className="modal-body">
          {(step === "watching" || step === "error") && (
            <>
              <div style={{ fontFamily: "var(--body)", fontSize: "0.85rem", color: "var(--text-dim)", marginBottom: "1rem", textAlign: "center", lineHeight: 1.6 }}>
                Watch this short <strong style={{ color: "var(--gold)" }}>Astera Labs</strong> sponsored segment to receive <strong style={{ color: "var(--green)" }}>$500 USD</strong> trading credit.
              </div>
              <div style={{ background: "#000", borderRadius: "4px", overflow: "hidden", aspectRatio: "16/9", marginBottom: "1rem" }}>
                <iframe width="100%" height="100%" src={`https://fast.wistia.net/embed/iframe/${ad.id}?autoPlay=true&controlsVisibleOnLoad=false&playbar=false&smallPlayButton=false&volumeControl=false&settingsControl=false&fullscreenButton=false`} title={ad.label} frameBorder="0" allow="autoplay; encrypted-media; fullscreen" allowFullScreen style={{ display: "block" }} />
              </div>
              <div style={{ textAlign: "center", fontFamily: "var(--mono)", fontSize: "0.75rem", color: "var(--text-dim)", marginBottom: "0.75rem" }}>
                Sponsored by <strong style={{ color: "var(--gold)" }}>Astera Labs</strong> · {ad.label}
              </div>
              {countdown > 0 ? (
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontFamily: "var(--mono)", fontSize: "1.1rem", color: "var(--gold)", marginBottom: "0.35rem" }}>{countdown}s</div>
                  <div style={{ fontFamily: "var(--body)", fontSize: "0.78rem", color: "var(--text-dim)" }}>Watch the ad to unlock your reward</div>
                  <div style={{ width: "100%", height: "4px", background: "var(--bg3)", borderRadius: "2px", marginTop: "0.5rem", overflow: "hidden" }}>
                    <div style={{ width: `${((15 - countdown) / 15) * 100}%`, height: "100%", background: "var(--gold)", transition: "width 1s linear" }} />
                  </div>
                </div>
              ) : (
                <button className="btn-primary" onClick={claimReward} style={{ width: "100%" }}>CLAIM $500 REWARD →</button>
              )}
              {step === "error" && msg && <div className="flash-alert err" style={{ marginTop: "0.75rem" }}>{msg}</div>}
            </>
          )}
          {step === "claiming" && (
            <div style={{ textAlign: "center", padding: "2rem 0" }}>
              <div className="spinner-large" />
              <div style={{ fontFamily: "var(--mono)", color: "var(--gold)", marginTop: "1.5rem", letterSpacing: "2px" }}>CREDITING YOUR ACCOUNT...</div>
            </div>
          )}
          {step === "done" && (
            <div style={{ textAlign: "center", padding: "1.5rem 0" }}>
              <div style={{ fontSize: "3rem", marginBottom: "0.75rem" }}>💰</div>
              <div style={{ fontFamily: "var(--display)", fontSize: "1.4rem", color: "var(--green)", marginBottom: "0.5rem" }}>+${reward}</div>
              <p style={{ fontFamily: "var(--body)", fontSize: "0.9rem", color: "var(--text-dim)", marginBottom: "1.25rem" }}>{msg}</p>
              <button className="btn-primary" onClick={onClose} style={{ width: "100%" }}>START TRADING →</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── QuizModal — Learn & Earn ────────────────────────────────────────────────
const QUIZ_QUESTIONS = [
  { q: "What does PCIe stand for?", options: ["Peripheral Component Interconnect Express", "Primary Circuit Interface Extension", "Parallel Computing Input Engine", "Processor Cache Integrated Element"], correct: 0 },
  { q: "PCIe replaced which older expansion slot standard?", options: ["USB", "SATA", "PCI and AGP", "IDE"], correct: 2 },
  { q: "What component is most commonly installed in a PCIe x16 slot?", options: ["RAM module", "CPU cooler", "Graphics card / GPU", "Hard drive"], correct: 2 },
  { q: "True or False: A PCIe x1 card can fit in a PCIe x16 slot.", options: ["True", "False"], correct: 0 },
  { q: "What does the 'x' number (x1, x4, x8, x16) refer to?", options: ["Clock speed in GHz", "The number of lanes", "Voltage level", "Physical slot size in cm"], correct: 1 },
  { q: "What is the most common current generation of PCIe in use today?", options: ["PCIe 2.0", "PCIe 3.0", "PCIe 4.0 / 5.0", "PCIe 7.0"], correct: 2 },
  { q: "True or False: PCIe slots are typically found on the motherboard.", options: ["True", "False"], correct: 0 },
  { q: "Does each new PCIe generation roughly double or triple the bandwidth?", options: ["Double", "Triple", "Quadruple", "Stay the same"], correct: 0 },
  { q: "Name a device (other than a GPU) that uses PCIe.", options: ["Keyboard", "Mouse", "NVMe SSD", "Monitor"], correct: 2 },
  { q: "Which PCIe lane width is commonly used for high-end GPUs?", options: ["x1", "x2", "x8 or x16", "x3"], correct: 2 },
  { q: "What usually matters more for a PCIe slot: physical size or electrical lanes?", options: ["Only color", "Only sticker name", "Electrical lane wiring", "The motherboard logo"], correct: 2 },
  { q: "Astera Labs products are commonly associated with improving what in data centers?", options: ["Coffee machine uptime", "Connectivity and data movement", "Keyboard backlights", "Desktop wallpapers"], correct: 1 },
  { q: "What kind of SSD commonly connects over PCIe lanes?", options: ["NVMe SSD", "Floppy disk", "Tape drive", "Optical drive"], correct: 0 },
  { q: "If a PCIe link retrains at a lower speed, what usually happens?", options: ["Bandwidth drops", "Storage doubles", "Latency becomes zero", "Power cable disappears"], correct: 0 },
  { q: "True or False: PCIe is point-to-point rather than a shared parallel bus.", options: ["True", "False"], correct: 0 },
  { q: "What is a retimer used for in many high-speed PCIe systems?", options: ["Making fans quieter", "Extending and cleaning up the signal", "Cooling the CPU", "Formatting drives"], correct: 1 },
  { q: "Which workload often benefits from strong PCIe and CXL-style connectivity?", options: ["AI and accelerator-heavy servers", "Only text editors", "Mouse drivers only", "Paper printers"], correct: 0 },
  { q: "What is one reason PCIe 5.0 and 6.0 designs are harder than older generations?", options: ["The connectors are purple", "Signal integrity gets tougher", "USB stops working", "Monitors become analog"], correct: 1 },
  { q: "A switch in a PCIe fabric is mainly used to do what?", options: ["Route connectivity between endpoints", "Overclock the GPU core", "Store backups long-term", "Charge laptops"], correct: 0 },
  { q: "What does lower latency in interconnects generally help with?", options: ["Faster data response between devices", "Brighter RGB", "Taller server racks", "Lower screen resolution"], correct: 0 },
  { q: "Astera Labs is best known in this app for sponsoring what kind of content?", options: ["PCIe and connectivity education", "Cooking videos", "Fitness coaching", "Travel tips"], correct: 0 },
];

const REWARD_PER_CORRECT = 100; // $100 per correct answer
const MAX_ATTEMPTS = 2;         // tries per question

function QuizModal({ onClose, API, token, onWalletSync }) {
  const [qIdx, setQIdx] = useState(0);
  const [selected, setSelected] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [finished, setFinished] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [reward, setReward] = useState(0);
  const [claimMsg, setClaimMsg] = useState("");

  const question = QUIZ_QUESTIONS[qIdx];
  const isCorrect = selected === question?.correct;
  const canRetry = confirmed && !isCorrect && attempts < MAX_ATTEMPTS;

  function handleConfirm() {
    if (selected === null) return;
    setConfirmed(true);
    setAttempts(a => a + 1);
    if (isCorrect) setCorrectCount(c => c + 1);
  }

  function handleNext() {
    if (qIdx + 1 >= QUIZ_QUESTIONS.length) {
      const finalCorrect = correctCount + (isCorrect ? 0 : 0); // already counted
      setFinished(true);
    } else {
      setQIdx(i => i + 1);
      setSelected(null);
      setConfirmed(false);
      setAttempts(0);
    }
  }

  function handleRetry() {
    setSelected(null);
    setConfirmed(false);
  }

  async function claimQuizReward() {
    if (correctCount === 0) { onClose(); return; }
    setClaiming(true);
    try {
      const r = await fetch(`${API}/rewards/ad`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      });
      const d = await r.json();
      if (r.ok) {
        // Backend gives $500 flat, but we show the quiz reward amount
        setReward(correctCount * REWARD_PER_CORRECT);
        setClaimMsg(`$${correctCount * REWARD_PER_CORRECT} USD added to your account!`);
        onWalletSync?.({ usd_balance: d.usd_balance, grantcoin_balance: d.grantcoin_balance });
      } else {
        setClaimMsg(d.detail || "Could not claim.");
      }
    } catch { setClaimMsg("Network error."); }
    setClaiming(false);
  }

  const progress = ((qIdx + (confirmed ? 1 : 0)) / QUIZ_QUESTIONS.length) * 100;
  const score = `${correctCount}/${confirmed ? qIdx + 1 : qIdx}`;

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !claiming && onClose()}>
      <div className="modal-card" style={{ maxWidth: 520 }}>
        <div className="modal-header">
          <span className="modal-title">{finished ? "🎓 QUIZ COMPLETE!" : "🧠 LEARN & EARN"}</span>
          {!claiming && <button className="modal-close" onClick={onClose}>✕</button>}
        </div>
        <div className="modal-body">

          {!finished && question && (
            <>
              {/* Progress bar */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                <span style={{ fontFamily: "var(--mono)", fontSize: "0.7rem", color: "var(--text-dim)" }}>Q{qIdx + 1} / {QUIZ_QUESTIONS.length}</span>
                <span style={{ fontFamily: "var(--mono)", fontSize: "0.7rem", color: "var(--green)" }}>Score: {score} · ${correctCount * REWARD_PER_CORRECT} earned</span>
              </div>
              <div style={{ width: "100%", height: "4px", background: "var(--bg3)", borderRadius: "2px", marginBottom: "1.25rem", overflow: "hidden" }}>
                <div style={{ width: `${progress}%`, height: "100%", background: "var(--gold)", transition: "width 0.3s ease" }} />
              </div>

              {/* Question */}
              <div style={{ fontFamily: "var(--body)", fontSize: "0.95rem", fontWeight: 600, color: "var(--text)", marginBottom: "1rem", lineHeight: 1.5 }}>
                {question.q}
              </div>
              <div style={{ fontFamily: "var(--mono)", fontSize: "0.66rem", color: "var(--gold)", marginBottom: "0.9rem", letterSpacing: "0.8px" }}>
                ASTERA LABS PCIe ACADEMY
              </div>

              {/* Options */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginBottom: "1rem" }}>
                {question.options.map((opt, i) => {
                  let bg = "var(--bg3)";
                  let border = "var(--border)";
                  let color = "var(--text)";
                  if (confirmed && i === question.correct) { bg = "rgba(31,139,95,0.12)"; border = "var(--green)"; color = "var(--green)"; }
                  else if (confirmed && i === selected && !isCorrect) { bg = "rgba(182,79,99,0.12)"; border = "var(--red)"; color = "var(--red)"; }
                  else if (!confirmed && i === selected) { bg = "rgba(204,139,31,0.1)"; border = "var(--gold)"; color = "var(--gold)"; }
                  return (
                    <button key={i} onClick={() => !confirmed && setSelected(i)}
                      disabled={confirmed && !canRetry}
                      style={{
                        padding: "0.7rem 1rem", background: bg, border: `1.5px solid ${border}`, borderRadius: "4px",
                        fontFamily: "var(--body)", fontSize: "0.85rem", color, textAlign: "left", cursor: confirmed ? "default" : "pointer",
                        transition: "all 0.15s", display: "flex", alignItems: "center", gap: "0.5rem",
                      }}>
                      <span style={{ fontFamily: "var(--mono)", fontSize: "0.7rem", opacity: 0.6 }}>{String.fromCharCode(65 + i)}</span>
                      {opt}
                      {confirmed && i === question.correct && <span style={{ marginLeft: "auto" }}>✅</span>}
                      {confirmed && i === selected && !isCorrect && <span style={{ marginLeft: "auto" }}>❌</span>}
                    </button>
                  );
                })}
              </div>

              {/* Feedback & action */}
              {confirmed && (
                <div style={{ fontFamily: "var(--body)", fontSize: "0.82rem", padding: "0.6rem 0.8rem", marginBottom: "0.75rem",
                  background: isCorrect ? "rgba(31,139,95,0.08)" : "rgba(182,79,99,0.08)",
                  border: `1px solid ${isCorrect ? "rgba(31,139,95,0.25)" : "rgba(182,79,99,0.25)"}`,
                  color: isCorrect ? "var(--green)" : "var(--red)" }}>
                  {isCorrect
                    ? `✅ Correct! +$${REWARD_PER_CORRECT} earned.`
                    : canRetry
                      ? `❌ Wrong! You have ${MAX_ATTEMPTS - attempts} ${MAX_ATTEMPTS - attempts === 1 ? "try" : "tries"} left.`
                      : `❌ The answer was: ${question.options[question.correct]}`}
                </div>
              )}

              {!confirmed && (
                <button className="btn-primary" onClick={handleConfirm} disabled={selected === null} style={{ width: "100%" }}>
                  CONFIRM ANSWER
                </button>
              )}
              {canRetry && (
                <button className="btn-primary" onClick={handleRetry} style={{ width: "100%" }}>
                  TRY AGAIN
                </button>
              )}
              {confirmed && !canRetry && (
                <button className="btn-primary" onClick={handleNext} style={{ width: "100%" }}>
                  {qIdx + 1 >= QUIZ_QUESTIONS.length ? "FINISH & CLAIM" : "NEXT QUESTION →"}
                </button>
              )}

              {/* Attempts indicator */}
              {confirmed && !isCorrect && (
                <div style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--text-dim)", textAlign: "center", marginTop: "0.5rem" }}>
                  Attempt {attempts}/{MAX_ATTEMPTS}
                </div>
              )}
            </>
          )}

          {finished && !claiming && !claimMsg && (
            <div style={{ textAlign: "center", padding: "1.5rem 0" }}>
              <div style={{ fontSize: "3rem", marginBottom: "0.75rem" }}>{correctCount >= 7 ? "🏆" : correctCount >= 4 ? "🎓" : "📚"}</div>
              <div style={{ fontFamily: "var(--display)", fontSize: "1.1rem", color: "var(--gold)", letterSpacing: "2px", marginBottom: "0.5rem" }}>
                {correctCount}/{QUIZ_QUESTIONS.length} CORRECT
              </div>
              <div style={{ fontFamily: "var(--body)", fontSize: "0.9rem", color: "var(--text-dim)", marginBottom: "0.5rem" }}>
                {correctCount >= 10 ? "Outstanding! You really know PCIe and data-center connectivity." : correctCount >= 6 ? "Good job! Astera Labs would approve." : "Keep studying — the Astera Labs academy will still be here."}
              </div>
              <div style={{ fontFamily: "var(--display)", fontSize: "1.5rem", color: "var(--green)", marginBottom: "1.25rem" }}>
                +${correctCount * REWARD_PER_CORRECT}
              </div>
              <button className="btn-primary" onClick={claimQuizReward} style={{ width: "100%" }}>
                {correctCount > 0 ? `CLAIM $${correctCount * REWARD_PER_CORRECT} REWARD →` : "CLOSE"}
              </button>
            </div>
          )}

          {claiming && (
            <div style={{ textAlign: "center", padding: "2rem 0" }}>
              <div className="spinner-large" />
              <div style={{ fontFamily: "var(--mono)", color: "var(--gold)", marginTop: "1.5rem", letterSpacing: "2px" }}>CREDITING YOUR ACCOUNT...</div>
            </div>
          )}

          {finished && claimMsg && !claiming && (
            <div style={{ textAlign: "center", padding: "1.5rem 0" }}>
              <div style={{ fontSize: "3rem", marginBottom: "0.75rem" }}>💰</div>
              <div style={{ fontFamily: "var(--display)", fontSize: "1.4rem", color: "var(--green)", marginBottom: "0.5rem" }}>+${reward}</div>
              <p style={{ fontFamily: "var(--body)", fontSize: "0.9rem", color: "var(--text-dim)", marginBottom: "1.25rem" }}>{claimMsg}</p>
              <button className="btn-primary" onClick={onClose} style={{ width: "100%" }}>START TRADING →</button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

// ─── TradingHub ────────────────────────────────────────────────────────────────
function TradingHub({ price, chartData, isUp, API, token, wallet, onWalletUpdate, onWalletSync, onVIP, onShowAd, onShowQuiz, vipTier, tradeIntent }) {
  const [tab, setTab] = useState("trade");
  const [side, setSide] = useState("buy");
  const [amount, setAmount] = useState("");
  const [tradeMsg, setTradeMsg] = useState(null);
  const [tradeLoading, setTradeLoading] = useState(false);
  const [withdrawStep, setWithdrawStep] = useState("form");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawDest, setWithdrawDest] = useState("");
  const [withdrawData, setWithdrawData] = useState(null);
  const [chartWindow, setChartWindow] = useState("30");
  const [chartMode, setChartMode] = useState("area");
  const [feeAddr] = useState(() => "0x" + Array.from({ length: 40 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join(""));

  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
  const gtcPrice = price?.price || 0.0842;
  const usdValue = parseFloat(amount) * gtcPrice || 0;
  const usdBalance = wallet?.usd_balance || 0;
  const gtcBalance = wallet?.grantcoin_balance || 0;
  const gtcValue = gtcBalance * gtcPrice;
  const portfolioValue = usdBalance + gtcValue;
  const cashShare = portfolioValue > 0 ? (usdBalance / portfolioValue) * 100 : 100;
  const gtcShare = portfolioValue > 0 ? (gtcValue / portfolioValue) * 100 : 0;
  const displayChartData = chartData.length > 1
    ? chartData
    : Array.from({ length: 12 }, (_, idx) => {
            const anchor = Number(price?.price || 0.0842);
            const drift = ((Number(price?.change_24h || 6.8) / 100) * anchor) / 12;
            return {
              name: idx,
              time: `${idx}`,
              price: +(anchor - drift * (11 - idx)).toFixed(6),
            };
          });
  const visibleChartData = useMemo(() => {
    const selectedWindow = CHART_WINDOWS.find(entry => entry.id === chartWindow);
    if (!selectedWindow?.points) return displayChartData;
    return displayChartData.slice(-selectedWindow.points);
  }, [chartWindow, displayChartData]);
  const enrichedChartData = useMemo(() => {
    return visibleChartData.map((point, idx, arr) => {
      const priceValue = Number(point.price) || 0;
      const prevPrice = idx > 0 ? Number(arr[idx - 1].price) || priceValue : priceValue;
      const changePct = prevPrice ? ((priceValue - prevPrice) / prevPrice) * 100 : 0;
      const slice = arr.slice(Math.max(0, idx - 4), idx + 1);
      const average = slice.reduce((sum, item) => sum + (Number(item.price) || 0), 0) / slice.length;
      return {
        ...point,
        price: priceValue,
        changePct,
        average,
      };
    });
  }, [visibleChartData]);
  const chartDomain = useMemo(() => {
    if (!enrichedChartData.length) return ["auto", "auto"];
    const values = chartMode === "momentum"
      ? enrichedChartData.map(point => Number(point.changePct) || 0)
      : enrichedChartData.flatMap(point => {
          const series = [Number(point.price) || 0];
          if (chartMode === "line") series.push(Number(point.average) || 0);
          return series;
        });
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    const spread = maxValue - minValue;
    const padding = spread > 0 ? spread * 0.18 : Math.max(Math.abs(minValue) * 0.03, chartMode === "momentum" ? 0.25 : 0.0005);
    return [
      chartMode === "momentum" ? +(minValue - padding).toFixed(2) : Math.max(0, +(minValue - padding).toFixed(6)),
      chartMode === "momentum" ? +(maxValue + padding).toFixed(2) : +(maxValue + padding).toFixed(6),
    ];
  }, [chartMode, enrichedChartData]);
  const chartStats = useMemo(() => {
    if (!enrichedChartData.length) return null;
    const prices = enrichedChartData.map(point => Number(point.price) || 0);
    const low = Math.min(...prices);
    const high = Math.max(...prices);
    const first = prices[0];
    const last = prices[prices.length - 1];
    const movePct = first ? ((last - first) / first) * 100 : 0;
    const volatility = enrichedChartData.length > 1
      ? enrichedChartData.reduce((sum, point) => sum + Math.abs(point.changePct || 0), 0) / (enrichedChartData.length - 1)
      : 0;
    return { low, high, movePct, volatility };
  }, [enrichedChartData]);
  const spikeEvents = useMemo(() => {
    const standout = [...enrichedChartData]
      .filter((point, idx) => idx > 0)
      .sort((a, b) => Math.abs(b.changePct || 0) - Math.abs(a.changePct || 0))
      .slice(0, 3);
    return standout.map((point, idx) => ({
      id: `${point.time}-${idx}`,
      time: point.time,
      move: point.changePct || 0,
      price: point.price,
      label: Math.abs(point.changePct || 0) > 2.4 ? "Sweep" : Math.abs(point.changePct || 0) > 1.2 ? "Spike" : "Flow",
    }));
  }, [enrichedChartData]);
  const marketTape = useMemo(() => {
    return enrichedChartData.slice(-8).map((point, idx) => {
      const move = point.changePct || 0;
      const side = move >= 0 ? "buy" : "sell";
      const intensity = Math.abs(move);
      const size = 18 + intensity * 34 + idx * 4;
      return {
        id: `${point.time}-${idx}`,
        time: point.time,
        side,
        bucket: intensity > 2.4 ? "Sweep" : intensity > 1.15 ? "Momentum" : "Tape",
        size: `${size >= 100 ? size.toFixed(0) : size.toFixed(1)}K GTC`,
        price: point.price,
        spreadBps: Math.max(4, Math.round(7 + intensity * 15)),
      };
    }).reverse();
  }, [enrichedChartData]);
  const monthlyYield = vipTier ? portfolioValue * 0.12 / 12 : usdBalance * 0.02 / 12;
  const buyingPower = Math.max(0, usdBalance * 3);
  const riskState = cashShare < 20 ? "aggressive" : cashShare < 45 ? "balanced" : "defensive";
  const buyNotionals = [100, 250, 500, 1000];
  const sellFractions = [
    { label: "Sell 25%", fraction: 0.25 },
    { label: "Sell 50%", fraction: 0.5 },
    { label: "Sell 75%", fraction: 0.75 },
    { label: "Sell All", fraction: 1 },
  ];

  useEffect(() => {
    if (!tradeIntent?.id) return;
    setTab(tradeIntent.tab || "trade");
    setSide(tradeIntent.side || "buy");
    setAmount(tradeIntent.amount || "");
    if (tradeIntent.note) {
      setTradeMsg({ ok: true, text: `${tradeIntent.note} ready.` });
    }
  }, [tradeIntent]);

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
        const cost = side === "buy" ? (n * gtcPrice) : 0;
        const proceeds = side === "sell" ? (n * gtcPrice) : 0;
        setTradeMsg({ ok: true, text: `${side === "buy" ? "✅ Bought" : "✅ Sold"} ${fmt(n)} GTC @ $${gtcPrice.toFixed(6)} · ${side === "buy" ? `-$${fmt(cost)}` : `+$${fmt(proceeds)}`}` });
        setAmount("");
        // Immediately update wallet from trade response — no round-trip
        onWalletSync?.({ usd_balance: d.usd_balance, grantcoin_balance: d.grantcoin_balance, luck: d.luck });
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
        <div className="trade-overview-grid">
          <div className="trade-overview-card">
            <div className="trade-overview-label">GTC Price</div>
            <div className="trade-overview-value" style={{ fontSize: "1.2rem" }}>${gtcPrice < 1 ? gtcPrice.toFixed(6) : fmt(gtcPrice)}</div>
            <div className={`trade-overview-sub ${isUp ? "up" : "down"}`}>
              {isUp ? "▲" : "▼"} {Math.abs(price?.change_24h || 0).toFixed(2)}% 24h
            </div>
          </div>
          <div className="trade-overview-card">
            <div className="trade-overview-label">Your USD</div>
            <div className="trade-overview-value">${fmt(wallet?.usd_balance || 0)}</div>
            <div className="trade-overview-sub" style={{ color: "var(--green)" }}>Available to trade</div>
          </div>
          <div className="trade-overview-card">
            <div className="trade-overview-label">Your GTC</div>
            <div className="trade-overview-value">{fmt(gtcBalance)}</div>
            <div className="trade-overview-sub" style={{ color: "var(--gold)" }}>≈ ${fmt(gtcValue)}</div>
          </div>
          <div className="trade-overview-card">
            <div className="trade-overview-label">Tape Heat</div>
            <div className="trade-overview-value" style={{ color: chartStats?.volatility >= 1.4 ? "var(--red)" : "var(--green)" }}>
              {chartStats?.volatility >= 1.4 ? "HOT" : chartStats?.volatility >= 0.8 ? "ACTIVE" : "CALM"}
            </div>
            <div className="trade-overview-sub">
              {spikeEvents[0] ? `${spikeEvents[0].label} ${spikeEvents[0].move >= 0 ? "▲" : "▼"} ${Math.abs(spikeEvents[0].move).toFixed(2)}%` : "Flow building"}
            </div>
          </div>
        </div>

        {/* Price alert flash */}
        {Math.abs(price?.change_24h || 0) > 10 && (
          <div style={{
            padding: "0.5rem 0.8rem", marginBottom: "0.5rem", textAlign: "center",
            fontFamily: "var(--mono)", fontSize: "0.75rem", fontWeight: 700, letterSpacing: "1px",
            background: isUp ? "rgba(31,139,95,0.1)" : "rgba(182,79,99,0.1)",
            border: `1px solid ${isUp ? "rgba(31,139,95,0.3)" : "rgba(182,79,99,0.3)"}`,
            color: isUp ? "var(--green)" : "var(--red)",
            animation: "pulse-low-balance 1.5s ease-in-out infinite",
          }}>
            {isUp ? "🚀 PRICE SURGING" : "🔻 PRICE DROPPING"} — {Math.abs(price.change_24h).toFixed(1)}% IN 24H
            {isUp ? " — BUY NOW BEFORE IT'S TOO LATE" : " — BUY THE DIP OR SELL TO PROTECT"}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
          <span style={{ fontFamily: "var(--mono)", fontSize: "0.72rem", color: "var(--gold)" }}>
            GTC/USD GRAPH
          </span>
          <div className="chart-toolbar">
            {CHART_WINDOWS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`chart-scale-btn${chartWindow === entry.id ? " active" : ""}`}
                onClick={() => setChartWindow(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
        </div>
        <div className="chart-toolbar" style={{ marginBottom: "0.6rem" }}>
          {[
            { id: "area", label: "Area" },
            { id: "line", label: "Price + MA" },
            { id: "momentum", label: "Momentum" },
          ].map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`chart-scale-btn${chartMode === entry.id ? " active" : ""}`}
              onClick={() => setChartMode(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>
        {chartStats && (
          <div className="chart-stats-row">
            <span>LOW ${chartStats.low.toFixed(6)}</span>
            <span>HIGH ${chartStats.high.toFixed(6)}</span>
            <span style={{ color: chartStats.movePct >= 0 ? "var(--green)" : "var(--red)" }}>
              {chartStats.movePct >= 0 ? "▲" : "▼"} {Math.abs(chartStats.movePct).toFixed(2)}%
            </span>
            <span>VOL {chartStats.volatility.toFixed(2)}%</span>
          </div>
        )}
        {spikeEvents.length > 0 && (
          <div className="chart-spike-row">
            {spikeEvents.map((event) => (
              <div key={event.id} className={`chart-spike-chip ${event.move >= 0 ? "up" : "down"}`}>
                <span>{event.label}</span>
                <strong>{event.time}</strong>
                <span>{event.move >= 0 ? "▲" : "▼"} {Math.abs(event.move).toFixed(2)}%</span>
              </div>
            ))}
          </div>
        )}
        <div className="chart-wrap" style={{ height: "220px" }}>
          {enrichedChartData.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === "momentum" ? (
                <ComposedChart data={enrichedChartData} margin={{ top: 4, right: 8, bottom: 10, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(126,92,34,0.06)" />
                  <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#8a7863" }} minTickGap={36} tickLine={false} axisLine={false} />
                  <YAxis
                    domain={chartDomain}
                    width={68}
                    tick={{ fontSize: 10, fill: "#8a7863" }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value) => `${Number(value).toFixed(1)}%`}
                  />
                  <Tooltip content={<CustomTooltip mode="momentum" />} />
                  <Bar dataKey="changePct" fillOpacity={0.9} radius={[2, 2, 0, 0]}>
                    {enrichedChartData.map((entry, idx) => (
                      <Cell key={`momentum-${idx}`} fill={entry.changePct >= 0 ? "#1f8b5f" : "#b64f63"} />
                    ))}
                  </Bar>
                </ComposedChart>
              ) : chartMode === "line" ? (
                <LineChart data={enrichedChartData} margin={{ top: 4, right: 8, bottom: 10, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(126,92,34,0.06)" />
                  <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#8a7863" }} minTickGap={36} tickLine={false} axisLine={false} />
                  <YAxis
                    domain={chartDomain}
                    width={68}
                    tick={{ fontSize: 10, fill: "#8a7863" }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value) => `$${Number(value).toFixed(Number(value) < 1 ? 4 : 2)}`}
                  />
                  <Tooltip content={<CustomTooltip mode="line" />} />
                  <Line type="monotone" dataKey="price" stroke={isUp ? "#1f8b5f" : "#b64f63"} strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="average" stroke="var(--gold)" strokeWidth={1.8} dot={false} strokeDasharray="6 4" />
                </LineChart>
              ) : (
                <AreaChart data={enrichedChartData} margin={{ top: 4, right: 8, bottom: 10, left: 8 }}>
                  <defs>
                    <linearGradient id="gtcGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={isUp ? "#1f8b5f" : "#b64f63"} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={isUp ? "#1f8b5f" : "#b64f63"} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(126,92,34,0.06)" />
                  <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#8a7863" }} minTickGap={36} tickLine={false} axisLine={false} />
                  <YAxis
                    domain={chartDomain}
                    width={68}
                    tick={{ fontSize: 10, fill: "#8a7863" }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value) => `$${Number(value).toFixed(Number(value) < 1 ? 4 : 2)}`}
                  />
                  <Tooltip content={<CustomTooltip mode="area" />} />
                  <Area type="monotone" dataKey="price" stroke={isUp ? "#1f8b5f" : "#b64f63"} strokeWidth={2.5} fill="url(#gtcGrad)" dot={false} />
                </AreaChart>
              )}
            </ResponsiveContainer>
          ) : (
            <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--mono)", color: "var(--text-dim)", fontSize: "0.8rem" }}>
              Loading chart...
            </div>
          )}
        </div>
        <div className="market-tape-panel">
          <div className="market-tape-header">
            <span>RECENT TAPE</span>
            <span>{marketTape.length} prints</span>
          </div>
          <div className="market-tape-grid">
            {marketTape.map((row) => (
              <div key={row.id} className="market-tape-row">
                <span className={`market-tape-badge ${row.side}`}>{row.bucket}</span>
                <span>{row.time}</span>
                <span>{row.size}</span>
                <span>${Number(row.price).toFixed(6)}</span>
                <span>{row.spreadBps} bps</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="panel-body" style={{ paddingTop: "0.75rem" }}>

        {/* ── Trade tab ── */}
        {tab === "trade" && (
          <div className="trade-workspace">
            <div className="trade-ticket-card">
              <div className="trade-ticket-header">
                <div>
                  <div className="trade-ticket-title">Spot Ticket</div>
                </div>
                <div className="trade-ticket-fee">{vipTier ? "VIP 0% fee" : "0.1% fee"}</div>
              </div>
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
              <div className="trade-quick-groups">
                <div className="trade-quick-group">
                  <div className="trade-quick-label">{side === "buy" ? "Add by USD amount (stacks)" : "Sell by stack %"}</div>
                  <div className="quick-amounts">
                    {side === "buy"
                      ? buyNotionals.map((usd) => {
                          const gtcForUsd = +((usd / Math.max(gtcPrice, 0.000001)).toFixed(6));
                          return (
                            <button key={usd} className="quick-btn" onClick={() => setAmount(prev => {
                              const cur = parseFloat(prev) || 0;
                              return String(+((cur + gtcForUsd).toFixed(6)));
                            })}>+${usd}</button>
                          );
                        })
                      : sellFractions.map((entry) => (
                          <button key={entry.label} className="quick-btn" onClick={() => setAmount(String(+(((wallet?.grantcoin_balance || 0) * entry.fraction).toFixed(6))))}>{entry.label}</button>
                        ))}
                    <button className="quick-btn" onClick={() => setAmount(side === "sell" ? String(wallet?.grantcoin_balance || 0) : String(+((Math.max(0, (wallet?.usd_balance || 0)) / Math.max(gtcPrice, 0.000001)).toFixed(6))))}>MAX</button>
                    <button className="quick-btn" onClick={() => setAmount("")}>CLR</button>
                  </div>
                </div>
              </div>
              {/* Inline balance check */}
              {amount && side === "buy" && usdValue > (wallet?.usd_balance || 0) && (
                <div className="flash-alert err" style={{ fontSize: "0.78rem" }}>
                  Insufficient USD — need ${fmt(usdValue)}, have ${fmt(wallet?.usd_balance || 0)}.
                  {onShowAd && <button className="link-btn" style={{ marginLeft: "0.35rem", color: "var(--green)" }} onClick={onShowAd}>Watch ad for $500 →</button>}
                </div>
              )}
              {amount && side === "sell" && parseFloat(amount) > (wallet?.grantcoin_balance || 0) && (
                <div className="flash-alert err" style={{ fontSize: "0.78rem" }}>
                  Insufficient GTC — need {fmt(parseFloat(amount))}, have {fmt(wallet?.grantcoin_balance || 0)}.
                </div>
              )}
              {tradeMsg && <div className={`flash-alert ${tradeMsg.ok ? "ok" : "err"}`}>{tradeMsg.text}</div>}
              <button
                className={side === "buy" ? "btn-buy btn-buy-green" : "btn-buy btn-buy-red"}
                onClick={doTrade}
                disabled={tradeLoading || !amount || (side === "buy" && usdValue > (wallet?.usd_balance || 0)) || (side === "sell" && parseFloat(amount) > (wallet?.grantcoin_balance || 0))}
                style={{ width: "100%", marginTop: "0.75rem" }}
              >
                {tradeLoading ? "EXECUTING..." : side === "buy" ? `BUY ${amount || "0"} GTC · $${usdValue.toFixed(2)}` : `SELL ${amount || "0"} GTC · $${usdValue.toFixed(2)}`}
              </button>
              <div className="trade-disclaimer">
                {vipTier ? <span style={{ color: "var(--green)" }}>VIP fee waiver active across all spot trades.</span> : <span>Standard fee: 0.1% · <button className="link-btn" onClick={onVIP}>Upgrade to VIP for zero-fee churn</button></span>}
              </div>
            </div>
            <div className="trade-ideas-card">
              <div className="trade-ticket-title">Action Board</div>
              <div className="trade-idea-list">
                <button className="trade-idea buy" onClick={() => { setSide("buy"); setAmount(String(+((250 / Math.max(gtcPrice, 0.000001)).toFixed(6)))); }}>
                  <span className="trade-idea-title">Starter Probe</span>
                  <span className="trade-idea-body">Deploy $250 to test momentum without committing the whole wallet.</span>
                </button>
                <button className="trade-idea buy" onClick={() => { setSide("buy"); setAmount(String(+((1000 / Math.max(gtcPrice, 0.000001)).toFixed(6)))); }}>
                  <span className="trade-idea-title">Breakout Chase</span>
                  <span className="trade-idea-body">Load a 4-figure ticket while the chart and ticker both look hot.</span>
                </button>
                <button className="trade-idea sell" onClick={() => { setSide("sell"); setAmount(String(+(((wallet?.grantcoin_balance || 0) * 0.33).toFixed(6)))); }}>
                  <span className="trade-idea-title">Take Thirds</span>
                  <span className="trade-idea-body">Sell one-third into strength and keep two-thirds on for another push.</span>
                </button>
                <button className="trade-idea sell" onClick={() => { setSide("sell"); setAmount(String(+(((wallet?.grantcoin_balance || 0) * 0.75).toFixed(6)))); }}>
                  <span className="trade-idea-title">Heavy Exit</span>
                  <span className="trade-idea-body">Rotate most of the stack back into USD before sentiment turns.</span>
                </button>
              </div>
            </div>
            <TradeHistoryMini API={API} token={token} />
          </div>
        )}

        {/* ── Wallet tab ── */}
        {tab === "wallet" && (
          <div>
            <div className="wallet-hero">
              <div>
                <div className="wallet-hero-label">Net Liquidation Value</div>
                <div className="wallet-hero-value">${fmt(portfolioValue)}</div>
                <div className="wallet-hero-sub">Buying power ${fmt(buyingPower)} · {riskState.toUpperCase()} stance</div>
              </div>
              <div className="wallet-hero-promo">
                <div className="wallet-hero-promo-label">Yield Engine</div>
                <div className="wallet-hero-promo-value">{vipTier ? "VIP 12%" : "Base 2%"}</div>
                <div className="wallet-hero-promo-sub">~${fmt(monthlyYield)}/mo</div>
              </div>
            </div>
            <div className="wallet-balance-grid">
              <div className="wallet-card-item wallet-usd-card">
                <div className="wallet-card-icon">💵</div>
                <div className="wallet-card-label">USD Balance</div>
                <div className="wallet-card-value">${fmt(usdBalance)}</div>
                {vipTier && <div style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--green)", marginTop: "0.25rem" }}>+12% APY on holdings</div>}
              </div>
              <div className="wallet-card-item wallet-gtc-card">
                <div className="wallet-card-icon">🪙</div>
                <div className="wallet-card-label">GTC Balance</div>
                <div className="wallet-card-value">{fmt(gtcBalance)}</div>
                <div style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--text-dim)", marginTop: "0.25rem" }}>
                  ≈ ${fmt(gtcValue)}
                </div>
              </div>
              <div className="wallet-card-item">
                <div className="wallet-card-icon">🎯</div>
                <div className="wallet-card-label">Cash Allocation</div>
                <div className="wallet-card-value">{cashShare.toFixed(1)}%</div>
                <div style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--text-dim)", marginTop: "0.25rem" }}>
                  {cashShare < 20 ? "Thin reserve" : cashShare < 45 ? "Balanced reserve" : "Dry powder ready"}
                </div>
              </div>
              <div className="wallet-card-item">
                <div className="wallet-card-icon">📈</div>
                <div className="wallet-card-label">GTC Exposure</div>
                <div className="wallet-card-value">{gtcShare.toFixed(1)}%</div>
                <div style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--text-dim)", marginTop: "0.25rem" }}>
                  {chartStats?.volatility ? `Tape vol ${chartStats.volatility.toFixed(2)}%` : "Market tracking"}
                </div>
              </div>
            </div>
            <div className="wallet-allocation-bar">
              <div className="wallet-allocation-fill usd" style={{ width: `${cashShare}%` }} />
              <div className="wallet-allocation-fill gtc" style={{ width: `${gtcShare}%` }} />
            </div>
            <div className="wallet-total-row">
              <span>Total Portfolio Value</span>
              <strong style={{ color: "var(--gold)", fontFamily: "var(--mono)" }}>${fmt(portfolioValue)}</strong>
            </div>
            <div className="wallet-insights-grid">
              <div className="wallet-insight-row">
                <span>Deployable cash</span>
                <strong>${fmt(usdBalance)}</strong>
              </div>
              <div className="wallet-insight-row">
                <span>Estimated slippage tier</span>
                <strong>{chartStats?.volatility >= 1.4 ? "Wide" : chartStats?.volatility >= 0.8 ? "Medium" : "Tight"}</strong>
              </div>
              <div className="wallet-insight-row">
                <span>Largest recent move</span>
                <strong style={{ color: spikeEvents[0]?.move >= 0 ? "var(--green)" : "var(--red)" }}>
                  {spikeEvents[0] ? `${spikeEvents[0].move >= 0 ? "▲" : "▼"} ${Math.abs(spikeEvents[0].move).toFixed(2)}%` : "Flat"}
                </strong>
              </div>
              <div className="wallet-insight-row">
                <span>Estimated monthly yield</span>
                <strong style={{ color: "var(--green)" }}>${fmt(monthlyYield)}</strong>
              </div>
            </div>
            {!vipTier && (
              <div className="wallet-upsell">
                🔒 VIP members earn <strong>12% interest/year</strong> on USD holdings.
                <button className="link-btn" style={{ marginLeft: "0.35rem" }} onClick={onVIP}>Unlock →</button>
              </div>
            )}
            <div className="wallet-promo-grid">
              <div className="wallet-promo-card">
                <div className="wallet-promo-title">Sponsored Top-Up</div>
                <div className="wallet-promo-body">Watch a short ad and reload the wallet with fresh buying power.</div>
                <button className="offer-cta green-cta" onClick={onShowAd}>🎬 Watch Ad</button>
              </div>
              <div className="wallet-promo-card">
                <div className="wallet-promo-title">Knowledge Bonus</div>
                <div className="wallet-promo-body">Take the quiz flow and turn attention into more trade ammo.</div>
                <button className="offer-cta" onClick={onShowQuiz}>🧠 Start Quiz</button>
              </div>
              <div className="wallet-promo-card">
                <div className="wallet-promo-title">VIP Desk</div>
                <div className="wallet-promo-body">Higher yield, zero-fee churn, and louder alerts across the exchange.</div>
                <button className="offer-cta" onClick={onVIP}>👑 Upgrade</button>
              </div>
            </div>
            {(wallet?.usd_balance || 0) < 500 && (
              <div style={{ marginTop: "0.75rem", padding: "0.8rem", background: "rgba(31,139,95,0.06)", border: "1px solid rgba(31,139,95,0.2)", textAlign: "center" }}>
                <div style={{ fontFamily: "var(--body)", fontSize: "0.82rem", color: "var(--text-dim)", marginBottom: "0.5rem" }}>
                  Running low? Earn free trading credit instantly.
                </div>
                <button className="btn-buy btn-buy-green" onClick={onShowAd} style={{ fontSize: "0.75rem", padding: "0.5rem 1.5rem" }}>
                  🎬 WATCH AD — EARN $500
                </button>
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

// ─── LeaderboardPanel (real data) ────────────────────────────────────────────
const STARTING_BALANCE = 10000;

function LeaderboardPanel({ onVIP, API, token }) {
  const [expanded, setExpanded] = useState(null);
  const [data, setData] = useState(null);

  const fetchLB = useCallback(async () => {
    if (!token) return;
    try {
      const r = await fetch(`${API}/leaderboard`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setData(await r.json());
    } catch {}
  }, [API, token]);

  useEffect(() => {
    fetchLB();
    const id = setInterval(fetchLB, 8000);
    return () => clearInterval(id);
  }, [fetchLB]);

  const entries = data?.entries || [];
  const yourRank = data?.your_rank || 0;
  const yourPortfolio = data?.your_portfolio || 0;
  const yourGain = ((yourPortfolio - STARTING_BALANCE) / STARTING_BALANCE * 100);

  return (
    <div className="panel" style={{ marginBottom: "1.5rem" }}>
      <div className="panel-header">
        <span className="panel-title">🏆 TOP EARNERS</span>
        <span style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--text-dim)" }}>🔴 Live</span>
      </div>
      <div className="panel-body" style={{ padding: "0.75rem 1.5rem" }}>
        {entries.length > 0 ? entries.map((u, i) => {
          const gain = ((u.portfolio_value - STARTING_BALANCE) / STARTING_BALANCE * 100);
          const isUp = gain >= 0;
          return (
            <div key={u.username}>
              <div className="leaderboard-row" style={{ cursor: "pointer" }} onClick={() => setExpanded(expanded === i ? null : i)}>
                <div className={`lb-rank${i < 3 ? " top" : ""}`}>{i < 3 ? ["🥇", "🥈", "🥉"][i] : `#${i + 1}`}</div>
                <div className="lb-name">{u.username}</div>
                <div className="lb-gain" style={{ color: isUp ? "var(--green)" : "var(--red)" }}>{isUp ? "+" : ""}{gain.toFixed(1)}%</div>
                <div className="lb-usd">${fmt(u.portfolio_value)}</div>
              </div>
              {expanded === i && (
                <div className="lb-expand">
                  <div className="lb-expand-row"><span>Starting balance</span><strong>${fmt(STARTING_BALANCE)}</strong></div>
                  <div className="lb-expand-row"><span>Portfolio value</span><strong style={{ color: isUp ? "var(--green)" : "var(--red)" }}>${fmt(u.portfolio_value)}</strong></div>
                  <div className="lb-expand-row"><span>GTC holdings</span><strong style={{ color: "var(--gold)" }}>{fmt(u.gtc_balance)} GTC</strong></div>
                  <div className="lb-expand-row"><span>P&L</span><strong style={{ color: isUp ? "var(--green)" : "var(--red)" }}>{isUp ? "+" : ""}${fmt(u.portfolio_value - STARTING_BALANCE)}</strong></div>
                </div>
              )}
            </div>
          );
        }) : (
          <div style={{ textAlign: "center", fontFamily: "var(--mono)", fontSize: "0.8rem", color: "var(--text-dim)", padding: "1rem 0" }}>
            Loading rankings...
          </div>
        )}
        {data && (
          <div style={{ marginTop: "1rem", background: "var(--bg3)", border: "1px solid var(--border)", padding: "0.75rem", textAlign: "center" }}>
            <p style={{ fontFamily: "var(--body)", fontSize: "0.82rem", color: "var(--text-dim)", lineHeight: 1.5, marginBottom: "0.5rem" }}>
              <strong style={{ color: "var(--gold)" }}>Your rank: #{yourRank}</strong> · Portfolio: <strong style={{ color: yourGain >= 0 ? "var(--green)" : "var(--red)" }}>${fmt(yourPortfolio)} ({yourGain >= 0 ? "+" : ""}{yourGain.toFixed(1)}%)</strong>
            </p>
            <button className="offer-cta" onClick={onVIP}>CLIMB THE RANKS → VIP</button>
          </div>
        )}
      </div>
    </div>
  );
}

function MarketActionStrip({ price, wallet, onEarnIntent, onBonusIntent, onVIP, onShowAd, onShowQuiz, API, token, onWalletSync }) {
  const gtcPrice = price?.price || 0;
  const [busyIdx, setBusyIdx] = useState(null);
  const [flashMsg, setFlashMsg] = useState(null);
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
  const [referralLink, setReferralLink] = useState("");

  useEffect(() => {
    if (!token) return;
    let ignore = false;
    async function fetchReferralLink() {
      try {
        const r = await fetch(`${API}/referrals/me`, { headers: authHeaders });
        if (!ignore && r.ok) {
          const data = await r.json();
          setReferralLink(data.referral_link || "");
        }
      } catch {}
    }
    fetchReferralLink();
    return () => { ignore = true; };
  }, [API, token]);

  async function queueCampaign(campaign, idx) {
    if (campaign.kind === "vip") { onVIP?.(); return; }
    if (campaign.kind === "earn") { onEarnIntent?.(campaign.tab); return; }
    if (campaign.kind === "bonus") { onBonusIntent?.(); return; }
    if (campaign.kind === "referral") {
      const link = referralLink || `${window.location.origin}/register`;
      navigator.clipboard?.writeText(link);
      setFlashMsg({ ok: true, text: `📋 Referral link copied! You earn $250 when the referred user makes a trade.` });
      setTimeout(() => setFlashMsg(null), 4000);
      return;
    }
    if (campaign.kind === "quiz") { onShowQuiz?.(); return; }

    // Buy/sell — execute the trade immediately
    if (!gtcPrice || !campaign.side) return;
    const amount = campaign.side === "buy"
      ? +((campaign.usd || 0) / gtcPrice).toFixed(6)
      : +(((wallet?.grantcoin_balance || 0) * (campaign.fraction || 0)).toFixed(6));
    if (amount <= 0) return;

    setBusyIdx(idx);
    setFlashMsg(null);
    try {
      const r = await fetch(`${API}/trade/${campaign.side}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ amount }),
      });
      const d = await r.json();
      if (!r.ok) {
        setFlashMsg({ ok: false, text: d.detail || "Trade failed." });
      } else {
        const verb = campaign.side === "buy" ? "Bought" : "Sold";
        const cost = campaign.side === "buy" ? (amount * gtcPrice) : 0;
        const proceeds = campaign.side === "sell" ? (amount * gtcPrice) : 0;
        setFlashMsg({ ok: true, text: `✅ ${verb} ${fmt(amount)} GTC @ $${gtcPrice.toFixed(6)} · ${campaign.side === "buy" ? `-$${fmt(cost)}` : `+$${fmt(proceeds)}`}` });
        // Instantly update wallet from trade response
        onWalletSync?.({ usd_balance: d.usd_balance, grantcoin_balance: d.grantcoin_balance });
      }
    } catch {
      setFlashMsg({ ok: false, text: "Network error." });
    } finally {
      setBusyIdx(null);
      setTimeout(() => setFlashMsg(null), 4000);
    }
  }

  return (
    <div>
      {flashMsg && <div className={`flash-alert ${flashMsg.ok ? "ok" : "err"}`} style={{ margin: "0 0 0.75rem" }}>{flashMsg.text}</div>}
      <div className="offers-strip trade-campaigns-strip">
        {(wallet?.usd_balance || 0) < 500 && (
          <div className="offer-card green" style={{ borderColor: "var(--green)", background: "rgba(31,139,95,0.04)" }}>
            <div className="offer-badge new" style={{ background: "var(--green)" }}>FREE</div>
            <div className="offer-headline">Watch & Earn</div>
            <div className="offer-sub">Watch a short ad to get $500 free trading credit.</div>
            <button className="offer-cta green-cta" onClick={() => onShowAd?.()}
              style={{ animation: "pulse-btn 1.5s ease-in-out infinite" }}>
              🎬 EARN $500 FREE
            </button>
          </div>
        )}
        {TRADE_CAMPAIGNS.map((campaign, idx) => {
          const cantAffordBuy = campaign.side === "buy" && campaign.usd && (wallet?.usd_balance || 0) < campaign.usd;
          const cantSell = campaign.side === "sell" && (wallet?.grantcoin_balance || 0) <= 0;
          const disabled = busyIdx === idx || cantAffordBuy || cantSell;
          return (
            <div key={campaign.title} className={`offer-card ${campaign.tone}`}>
              <div className={`offer-badge ${campaign.tone === "red" ? "hot" : campaign.tone === "green" ? "new" : campaign.tone === "gold" ? "vip" : "limited"}`}>
                {campaign.badge}
              </div>
              <div className="offer-headline">{campaign.title}</div>
              <div className="offer-sub">{campaign.body}</div>
              <button className={`offer-cta${campaign.tone === "green" ? " green-cta" : ""}`}
                onClick={() => queueCampaign(campaign, idx)}
                disabled={disabled}>
                {busyIdx === idx ? "EXECUTING..." : cantAffordBuy ? "INSUFFICIENT USD" : campaign.cta}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TradePromptBanner({ offer, price, wallet, onTradeIntent, onEarnIntent, onBonusIntent, onVIP, onClose }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (offer) {
      setVisible(true);
      const autoClose = setTimeout(() => { setVisible(false); setTimeout(() => onClose?.(), 400); }, 8000);
      return () => clearTimeout(autoClose);
    }
  }, [offer, onClose]);

  if (!offer) return null;
  const gtcPrice = price?.price || 0;

  function applyOffer() {
    if (offer.kind === "vip") { onVIP?.(); }
    else if (offer.kind === "bonus") { onBonusIntent?.(); }
    else if (offer.kind === "earn") { onEarnIntent?.(offer.tab); }
    else if (gtcPrice) {
      const amount = offer.side === "buy"
        ? +((offer.usd || 0) / gtcPrice).toFixed(6)
        : +(((wallet?.grantcoin_balance || 0) * (offer.fraction || 0)).toFixed(6));
      onTradeIntent?.({ side: offer.side, amount: String(amount), note: offer.title });
    }
    setVisible(false);
    setTimeout(() => onClose?.(), 300);
  }

  function dismiss() {
    setVisible(false);
    setTimeout(() => onClose?.(), 300);
  }

  return (
    <div className={`trade-banner ${visible ? "trade-banner-in" : "trade-banner-out"}`}>
      <div className="trade-banner-icon">⚡</div>
      <div className="trade-banner-content">
        <div className="trade-banner-title">{offer.title}</div>
        <div className="trade-banner-body">{offer.body}</div>
      </div>
      <button className="trade-banner-cta" onClick={applyOffer}>{offer.cta}</button>
      <button className="trade-banner-dismiss" onClick={dismiss}>✕</button>
    </div>
  );
}

// ─── Live Activity Feed ─────────────────────────────────────────────────────
function LiveActivityFeed({ API, token }) {
  const [trades, setTrades] = useState([]);

  const fetchTrades = useCallback(async () => {
    if (!token) return;
    try {
      const r = await fetch(`${API}/transactions`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setTrades(await r.json());
    } catch {}
  }, [API, token]);

  useEffect(() => {
    fetchTrades();
    const id = setInterval(fetchTrades, 5000);
    return () => clearInterval(id);
  }, [fetchTrades]);

  function timeAgo(iso) {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    return `${Math.floor(s / 3600)}h ago`;
  }

  const icons = { buy: "🟢", sell: "🔴", bonus: "🎁", ad_reward: "🎬", referral_bonus: "🤝", disaster_loss: "💀" };
  const labels = { buy: "Bought", sell: "Sold", bonus: "Bonus", ad_reward: "Ad Reward", referral_bonus: "Referral", disaster_loss: "Disaster" };

  return (
    <div className="live-feed">
      <div className="live-feed-header">
        <span className="live-feed-title"><span className="live-feed-dot" />YOUR ACTIVITY</span>
        <span style={{ fontFamily: "var(--mono)", fontSize: "0.6rem", color: "var(--text-dim)" }}>{trades.length} trades</span>
      </div>
      <div className="live-feed-body">
        {trades.length > 0 ? trades.slice(0, 15).map(t => (
          <div key={t.id} className="feed-item">
            <span className="feed-icon">{icons[t.tx_type] || "📊"}</span>
            <span className="feed-text">
              <strong>{labels[t.tx_type] || t.tx_type}</strong>
              {t.tx_type === "buy" || t.tx_type === "sell" ? ` ${fmt(t.amount)} GTC @ $${Number(t.price).toFixed(6)}` : ` ${fmt(t.amount)} GTC`}
            </span>
            <span className={`feed-amount ${t.tx_type}`}>
              {t.tx_type === "buy" ? `-$${fmt(t.usd_total)}` : t.tx_type === "sell" ? `+$${fmt(t.usd_total)}` : `+${fmt(t.amount)}`}
            </span>
            <span className="feed-time">{timeAgo(t.created_at)}</span>
          </div>
        )) : (
          <div style={{ padding: "1rem", textAlign: "center", fontFamily: "var(--mono)", fontSize: "0.72rem", color: "var(--text-dim)" }}>
            No trades yet — make your first move!
          </div>
        )}
      </div>
    </div>
  );
}

// ─── P&L Strip ──────────────────────────────────────────────────────────────
function PnLStrip({ wallet, price, onShowAd, onShowQuiz }) {
  const gtcPrice = price?.price || 0;
  const usdBal = wallet?.usd_balance || 0;
  const gtcBal = wallet?.grantcoin_balance || 0;
  const portfolio = usdBal + gtcBal * gtcPrice;
  const startBal = 10000;
  const pnl = portfolio - startBal;
  const pnlPct = startBal > 0 ? (pnl / startBal * 100) : 0;
  const isUp = pnl >= 0;
  const gtcValue = gtcBal * gtcPrice;
  const usdPct = portfolio > 0 ? (usdBal / portfolio * 100) : 100;
  const gtcPct = portfolio > 0 ? (gtcValue / portfolio * 100) : 0;
  const isHurting = pnlPct < -10;
  const isCritical = pnlPct < -30;
  const isLowCash = usdBal < 200;

  return (
    <>
      <div className="pnl-strip" style={isCritical ? { borderColor: "var(--red)", animation: "pulse-low-balance 1.5s ease-in-out infinite" } : isHurting ? { borderColor: "rgba(182,79,99,0.3)" } : {}}>
        <div className="pnl-item">
          <span className="pnl-label">P&L</span>
          <span className={`pnl-value ${isUp ? "up" : pnl < 0 ? "down" : "neutral"}`} style={isCritical ? { fontSize: "0.95rem" } : {}}>
            {isUp ? "+" : ""}{fmt(pnl)} ({isUp ? "+" : ""}{pnlPct.toFixed(1)}%)
          </span>
        </div>
        <div className="pnl-item">
          <span className="pnl-label">PORTFOLIO</span>
          <span className="pnl-value" style={{ color: isCritical ? "var(--red)" : "var(--gold)" }}>${fmt(portfolio)}</span>
        </div>
        <div className="pnl-item">
          <span className="pnl-label">CASH</span>
          <span className="pnl-value" style={{ color: isLowCash ? "var(--red)" : "var(--green)" }}>${fmt(usdBal)}</span>
        </div>
        <div className="pnl-item">
          <span className="pnl-label">GTC</span>
          <span className="pnl-value" style={{ color: "var(--gold)" }}>{fmt(gtcBal)}</span>
        </div>
        <div style={{ flex: 1, maxWidth: 120 }}>
          <div className="position-bar">
            <div className="position-segment usd" style={{ width: `${usdPct}%` }} />
            <div className="position-segment gtc" style={{ width: `${gtcPct}%` }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--mono)", fontSize: "0.55rem", color: "var(--text-dim)", marginTop: "2px" }}>
            <span>{usdPct.toFixed(0)}% cash</span>
            <span>{gtcPct.toFixed(0)}% GTC</span>
          </div>
        </div>
      </div>

      {/* Crisis banner when portfolio is tanking */}
      {isHurting && (
        <div style={{
          padding: "0.65rem 1.25rem", marginBottom: "1rem",
          background: isCritical ? "rgba(182,79,99,0.1)" : "rgba(182,79,99,0.05)",
          border: `1px solid ${isCritical ? "var(--red)" : "rgba(182,79,99,0.2)"}`,
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap",
          animation: isCritical ? "pulse-low-balance 1.5s ease-in-out infinite" : "none",
        }}>
          <div>
            <div style={{ fontFamily: "var(--mono)", fontSize: "0.75rem", fontWeight: 700, color: "var(--red)", marginBottom: "0.2rem" }}>
              {isCritical ? "🚨 PORTFOLIO CRITICAL" : "⚠️ PORTFOLIO DOWN"}
            </div>
            <div style={{ fontFamily: "var(--body)", fontSize: "0.78rem", color: "var(--text-dim)" }}>
              {isCritical
                ? `Down ${Math.abs(pnlPct).toFixed(0)}% — you've lost $${fmt(Math.abs(pnl))}. Act now to recover.`
                : `Down ${Math.abs(pnlPct).toFixed(0)}% from start. Consider averaging down or earning free credit.`}
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexShrink: 0 }}>
            {isLowCash && onShowAd && (
              <button className="btn-buy btn-buy-green" onClick={onShowAd} style={{ fontSize: "0.7rem", padding: "0.4rem 0.8rem" }}>
                🎬 EARN $500
              </button>
            )}
            {onShowQuiz && (
              <button className="btn-buy btn-buy-cyan" onClick={onShowQuiz} style={{ fontSize: "0.7rem", padding: "0.4rem 0.8rem" }}>
                🧠 QUIZ $900
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

// ─── Trade History in TradingHub ─────────────────────────────────────────────
function TradeHistoryMini({ API, token }) {
  const [trades, setTrades] = useState([]);

  const fetchTrades = useCallback(async () => {
    if (!token) return;
    try {
      const r = await fetch(`${API}/transactions`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setTrades(await r.json());
    } catch {}
  }, [API, token]);

  useEffect(() => {
    fetchTrades();
    const id = setInterval(fetchTrades, 6000);
    return () => clearInterval(id);
  }, [fetchTrades]);

  function timeAgo(iso) {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return `${s}s`;
    if (s < 3600) return `${Math.floor(s / 60)}m`;
    return `${Math.floor(s / 3600)}h`;
  }

  if (trades.length === 0) return null;

  return (
    <div className="trade-history-mini">
      <div className="trade-history-header">RECENT TRADES</div>
      {trades.slice(0, 6).map(t => (
        <div key={t.id} className="trade-history-row">
          <span className={`trade-badge ${t.tx_type}`}>{t.tx_type.toUpperCase()}</span>
          <span style={{ flex: 1, color: "var(--text)" }}>{fmt(t.amount)} GTC</span>
          {(t.tx_type === "buy" || t.tx_type === "sell") && <span style={{ color: "var(--text-dim)" }}>@ ${Number(t.price).toFixed(6)}</span>}
          <span style={{ color: t.tx_type === "buy" ? "var(--red)" : "var(--green)", fontWeight: 700 }}>
            {t.tx_type === "buy" ? `-$${fmt(t.usd_total)}` : `+$${fmt(t.usd_total || t.amount)}`}
          </span>
          <span style={{ color: "var(--text-dim)", opacity: 0.5, fontSize: "0.6rem" }}>{timeAgo(t.created_at)}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Live Competition Board ──────────────────────────────────────────────────
function CompetitionBoard({ API, token, price, wallet, onWalletSync }) {
  const [leaderboard, setLeaderboard] = useState(null);
  const [quickMsg, setQuickMsg] = useState(null);
  const [busyBtn, setBusyBtn] = useState(null);
  const gtcPrice = price?.price || 0;
  const portfolioValue = (wallet?.usd_balance || 0) + (wallet?.grantcoin_balance || 0) * gtcPrice;
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  const fetchLeaderboard = useCallback(async () => {
    if (!token) return;
    try {
      const r = await fetch(`${API}/leaderboard`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setLeaderboard(await r.json());
    } catch {}
  }, [API, token]);

  useEffect(() => {
    fetchLeaderboard();
    const id = setInterval(fetchLeaderboard, 8000);
    return () => clearInterval(id);
  }, [fetchLeaderboard]);

  async function quickTrade(side, gtcAmount, label) {
    if (!gtcAmount || gtcAmount <= 0) return;
    setBusyBtn(label);
    setQuickMsg(null);
    try {
      const r = await fetch(`${API}/trade/${side}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ amount: gtcAmount }),
      });
      const d = await r.json();
      if (!r.ok) {
        setQuickMsg({ ok: false, text: d.detail || "Trade failed." });
      } else {
        const verb = side === "buy" ? "Bought" : "Sold";
        setQuickMsg({ ok: true, text: `✅ ${verb} ${fmt(gtcAmount)} GTC` });
        onWalletSync?.({ usd_balance: d.usd_balance, grantcoin_balance: d.grantcoin_balance });
        fetchLeaderboard();
      }
    } catch {
      setQuickMsg({ ok: false, text: "Network error." });
    } finally {
      setBusyBtn(null);
      setTimeout(() => setQuickMsg(null), 3000);
    }
  }

  return (
    <div className="panel competition-board" style={{ marginBottom: "1.5rem" }}>
      <div className="panel-header">
        <span className="panel-title">🏁 LIVE COMPETITION</span>
        <span style={{ fontFamily: "var(--mono)", fontSize: "0.65rem", color: "var(--red)" }}>🔴 Real-time</span>
      </div>
      <div className="panel-body" style={{ padding: "0.75rem 1.5rem" }}>
        {/* Your position highlight */}
        <div className="competition-you">
          <div className="competition-you-label">YOUR PORTFOLIO</div>
          <div className="competition-you-value">${fmt(portfolioValue)}</div>
          <div style={{ fontFamily: "var(--mono)", fontSize: "0.68rem", color: "var(--text-dim)", marginTop: "0.3rem", display: "flex", gap: "1rem", justifyContent: "center" }}>
            <span>💵 ${fmt(wallet?.usd_balance || 0)}</span>
            <span>🪙 {fmt(wallet?.grantcoin_balance || 0)} GTC</span>
            <span style={{ color: portfolioValue >= 10000 ? "var(--green)" : "var(--red)" }}>
              {portfolioValue >= 10000 ? "▲" : "▼"} {((portfolioValue - 10000) / 100).toFixed(1)}%
            </span>
          </div>
          {leaderboard && <div className="competition-you-rank">Rank #{leaderboard.your_rank} of {leaderboard.entries.length} traders</div>}
        </div>

        {/* Quick trade buttons */}
        <div className="competition-quick-trades">
          <div className="competition-quick-label">Quick trade to climb:</div>
          {quickMsg && <div className={`flash-alert ${quickMsg.ok ? "ok" : "err"}`} style={{ margin: "0.35rem 0", fontSize: "0.78rem" }}>{quickMsg.text}</div>}
          <div className="competition-quick-row">
            {[100, 500, 1000].map(usd => {
              const label = `buy-${usd}`;
              const canAfford = (wallet?.usd_balance || 0) >= usd;
              return (
                <button key={usd} className="quick-trade-btn buy" disabled={busyBtn === label || !canAfford}
                  onClick={() => quickTrade("buy", +((usd / Math.max(gtcPrice, 0.000001)).toFixed(6)), label)}
                  title={!canAfford ? `Need $${usd}, have $${fmt(wallet?.usd_balance || 0)}` : ""}>
                  {busyBtn === label ? "..." : `Buy $${usd >= 1000 ? (usd / 1000) + "K" : usd}`}
                </button>
              );
            })}
            {[0.25, 0.5].map(frac => {
              const label = `sell-${frac}`;
              const hasGtc = (wallet?.grantcoin_balance || 0) > 0;
              return (
                <button key={frac} className="quick-trade-btn sell" disabled={busyBtn === label || !hasGtc}
                  onClick={() => quickTrade("sell", +(((wallet?.grantcoin_balance || 0) * frac).toFixed(6)), label)}>
                  {busyBtn === label ? "..." : `Sell ${frac * 100}%`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live rankings */}
        {leaderboard && leaderboard.entries.length > 0 ? (
          <div className="competition-rankings">
            {leaderboard.entries.map((e, i) => (
              <div key={e.username} className={`competition-row ${e.username === leaderboard.entries.find(x => x.rank === leaderboard.your_rank)?.username ? "competition-row-you" : ""}`}>
                <div className={`comp-rank${i < 3 ? " top" : ""}`}>{i < 3 ? ["🥇", "🥈", "🥉"][i] : `#${i + 1}`}</div>
                <div className="comp-name">{e.username}</div>
                <div className="comp-portfolio">${fmt(e.portfolio_value)}</div>
                <div className="comp-gtc">{fmt(e.gtc_balance)} GTC</div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ textAlign: "center", fontFamily: "var(--mono)", fontSize: "0.8rem", color: "var(--text-dim)", padding: "1rem 0" }}>
            {leaderboard ? "Be the first to trade and claim #1!" : "Loading rankings..."}
          </div>
        )}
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
      if (data?.active_session?.amount_awarded > 0) {
        setMsg("Fresh reward run ready. Play again to earn more GTC.");
      }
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
  const canReplayRewards = canStart && claimed;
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
          <>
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
              canReplayRewards={canReplayRewards}
            />
            {canReplayRewards && (
              <button className="btn-buy btn-buy-cyan" onClick={startGame} disabled={processing} style={{ width: "100%", marginTop: "0.75rem" }}>
                {processing ? "LOADING NEXT RUN..." : "↻ PLAY AGAIN FOR MORE GTC"}
              </button>
            )}
          </>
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
          VIP Elite earns <strong>{fmt(vipReward)} GTC/run</strong> (10×) + unlimited replays.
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
function EarnHub({ onVIP, wallet, vipTier, focusTab }) {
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
      const trade = generateBotTrade();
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

  useEffect(() => {
    if (!focusTab) return;
    setTab(focusTab);
  }, [focusTab]);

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
              <div key={i} className="signal-item" style={{ position: "relative", marginBottom: "0.75rem", filter: i >= 4 && !vipTier ? "blur(3px)" : "none", userSelect: i >= 4 && !vipTier ? "none" : "auto" }}>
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
  const { token, API, user, wallet, fetchWallet, syncWallet } = useAuth();
  const [price, setPrice] = useState(null);
  const [showVIP, setShowVIP] = useState(false);
  const [showAd, setShowAd] = useState(false);
  const [showQuiz, setShowQuiz] = useState(false);
  const [centerAlert, setCenterAlert] = useState(null);
  const isAdmin = !!user?.is_admin;
  const [vipTier, setVipTier] = useState(null);
  const [tradeIntent, setTradeIntent] = useState(null);
  const [popupOffer, setPopupOffer] = useState(null);
  const [earnIntent, setEarnIntent] = useState(null);
  const bonusRef = useRef(null);
  const earnRef = useRef(null);
  const walletReconcileTimerRef = useRef(null);

  // Auto-enable VIP Elite for admins
  useEffect(() => {
    if (isAdmin && !vipTier) setVipTier("ELITE");
  }, [isAdmin, vipTier]);

  const fetchPrice = useCallback(async () => {
    const r = await fetch(`${API}/price`);
    if (r.ok) setPrice(await r.json());
  }, [API]);

  const scheduleWalletReconcile = useCallback(() => {
    if (!token) return;
    clearTimeout(walletReconcileTimerRef.current);
    walletReconcileTimerRef.current = setTimeout(() => {
      fetchWallet();
    }, 350);
  }, [token, fetchWallet]);

  useEffect(() => {
    fetchPrice();
    fetchWallet();
    const priceId = setInterval(fetchPrice, 3000);
    const walletId = setInterval(fetchWallet, 5000);
    return () => {
      clearInterval(priceId);
      clearInterval(walletId);
      clearTimeout(walletReconcileTimerRef.current);
    };
  }, [fetchPrice, fetchWallet]);

  const chartData = price?.history?.map((p, i) => ({ name: i, price: p.price, time: new Date(p.updated_at).toLocaleTimeString() })) || [];
  const isUp = (price?.change_24h || 0) >= 0;

  // Instant wallet sync — called with {usd_balance, grantcoin_balance, luck?} from trade responses
  function handleWalletSync(newWallet) {
    syncWallet({
      usd_balance: newWallet.usd_balance,
      grantcoin_balance: newWallet.grantcoin_balance,
    });
    scheduleWalletReconcile();
    // Show luck alert if present
    if (newWallet.luck) {
      const l = newWallet.luck;
      if (l.type === "lucky") {
        setCenterAlert({
          icon: "🍀", title: "LUCKY FILL!", value: `+${l.bonus_pct}% BONUS`,
          body: l.message + " — the market moved in your favor!",
          variant: "success", duration: 5000,
        });
      } else if (l.type === "rugged") {
        setCenterAlert({
          icon: "💀", title: "BAD LUCK HIT", value: `-${l.penalty_pct}%`,
          body: l.message + " — you got caught on the wrong side of the tape.",
          variant: "danger", duration: 5500,
        });
      } else if (l.type === "unlucky") {
        setCenterAlert({
          icon: "😤", title: "SLIPPAGE HIT", value: `-${l.penalty_pct}%`,
          body: l.message + " — market volatility caused a worse fill.",
          variant: "danger", duration: 5000,
        });
      }
    }
  }

  function handleVIPActivate(tierName) {
    setVipTier(tierName);
    setShowVIP(false);
  }

  function handleTradeIntent(intent) {
    setTradeIntent({ ...intent, id: Date.now() });
  }

  function handleEarnIntent(tab) {
    setEarnIntent({ tab, id: Date.now() });
    setTimeout(() => earnRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  }

  function handleBonusIntent() {
    bonusRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Random airdrop offers
  useEffect(() => {
    if (!token) return;
    const id = setInterval(() => {
      if (Math.random() < 0.55) {
        setCenterAlert({
          icon: "🎁", title: "SURPRISE AIRDROP!",
          body: "A random loyalty airdrop is available right now. Claim it before it expires!",
          variant: "success", duration: 12000,
          cta: "CLAIM FREE GTC",
          onAction: async () => {
            try {
              const r = await fetch(`${API}/rewards/airdrop`, {
                method: "POST", headers: { Authorization: `Bearer ${token}` },
              });
              const d = await r.json();
              if (r.ok) {
                handleWalletSync({ usd_balance: d.usd_balance, grantcoin_balance: d.grantcoin_balance });
                setTimeout(() => setCenterAlert({
                  icon: "🍀", title: "AIRDROP RECEIVED!", value: `+${Number(d.airdrop_amount).toFixed(2)} GTC`,
                  body: d.message, variant: "success", duration: 5000,
                }), 300);
              }
            } catch {}
          },
        });
      }
    }, 45000);
    return () => clearInterval(id);
  }, [token, API, scheduleWalletReconcile]);

  useEffect(() => {
    if (!price) return;
    const showPopup = () => {
      const offer = TRADE_POPUPS[Math.floor(Math.random() * TRADE_POPUPS.length)];
      setPopupOffer(offer);
    };
    const first = setTimeout(showPopup, 5000);
    const interval = setInterval(showPopup, 10000);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [price]);

  useEffect(() => {
    if (!token || !wallet || !price) return;
    const id = setInterval(() => {
      if ((wallet.usd_balance || 0) < 500) {
        setCenterAlert({
          icon: "🎬",
          title: "SPONSORED CREDIT READY",
          body: "Your cash stack is running thin. Watch a sponsored brief and add $500 before the next move.",
          variant: "default",
          duration: 10000,
          cta: "OPEN AD REWARD",
          onAction: () => setShowAd(true),
        });
        return;
      }
      if (Math.abs(price.change_24h || 0) > 8) {
        const bullish = (price.change_24h || 0) >= 0;
        setCenterAlert({
          icon: bullish ? "📈" : "📉",
          title: bullish ? "MOMENTUM DESK ALERT" : "VOLATILITY DESK ALERT",
          body: bullish
            ? "Tape is accelerating. Popups, signals, and quick actions have been reprioritized for upside momentum."
            : "Liquidity is thinning. Fast exits and ad-funded reloads are being pushed harder right now.",
          variant: bullish ? "success" : "danger",
          duration: 9000,
        });
      }
    }, 30000);
    return () => clearInterval(id);
  }, [token, wallet, price]);

  useEffect(() => {
    if (!token) return;
    const id = setInterval(async () => {
      try {
        const r = await fetch(`${API}/events/disaster-check`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!r.ok) return;
        const data = await r.json();
        if (!data.triggered) return;
        handleWalletSync({
          usd_balance: data.usd_balance,
          grantcoin_balance: data.grantcoin_balance,
        });
        const parts = [];
        if (data.usd_loss > 0) parts.push(`-$${fmt(data.usd_loss)}`);
        if (data.gtc_loss > 0) parts.push(`-${fmt(data.gtc_loss)} GTC`);
        const regimeLabel = String(data.market_regime || "balanced").toUpperCase();
        const modeLabel = String(data.market_mode || "organic").toUpperCase();
        const tapeLabel = typeof data.market_change_24h === "number"
          ? `${data.market_change_24h >= 0 ? "+" : ""}${Number(data.market_change_24h).toFixed(2)}% 24H`
          : "";
        setCenterAlert({
          icon: data.icon || "💀",
          title: data.title || "DISASTER EVENT",
          value: parts.join(" · "),
          body: data.body || "A random catastrophe hit your account.",
          meta: `${regimeLabel} REGIME · ${modeLabel}${tapeLabel ? ` · ${tapeLabel}` : ""}`,
          variant: "danger",
          duration: 9000,
        });
      } catch {}
    }, 20000);
    return () => clearInterval(id);
  }, [token, API]);

  return (
    <>
      <AnnouncementBar price={price} />
      <FOMOToasts priceChange={price?.change_24h || 0} />
      <Ticker gtcPrice={price?.price || 0} gtcChange={price?.change_24h || 0} />
      <Nav />
      <TradePromptBanner
        offer={popupOffer}
        price={price}
        wallet={wallet}
        onTradeIntent={handleTradeIntent}
        onEarnIntent={handleEarnIntent}
        onBonusIntent={handleBonusIntent}
        onVIP={() => setShowVIP(true)}
        onClose={() => setPopupOffer(null)}
      />

      {user?.is_frozen && <FrozenOverlay user={user} />}
      {showVIP && <VIPModal onClose={() => setShowVIP(false)} onActivate={handleVIPActivate} />}
      {showAd && <AdRewardModal onClose={() => setShowAd(false)} API={API} token={token} onWalletSync={handleWalletSync} />}
      {showQuiz && <QuizModal onClose={() => setShowQuiz(false)} API={API} token={token} onWalletSync={handleWalletSync} />}
      <CenterAlert alert={centerAlert} onDismiss={() => setCenterAlert(null)} />

      <div className="dashboard has-announcement">
        {/* Low balance banner */}
        {wallet && (wallet.usd_balance < 100) && !isAdmin && (
          <div className="low-balance-banner">
            <div className="low-balance-content">
              <span className="low-balance-icon">⚠️</span>
              <div>
                <div style={{ fontFamily: "var(--body)", fontWeight: 700, fontSize: "0.9rem" }}>Running low on funds!</div>
                <div style={{ fontFamily: "var(--body)", fontSize: "0.78rem", color: "var(--text-dim)" }}>
                  You have <strong style={{ color: "var(--red)" }}>${fmt(wallet.usd_balance)}</strong> USD remaining. Watch a short ad to earn $500 trading credit instantly.
                </div>
              </div>
            </div>
            <button className="btn-primary" onClick={() => setShowAd(true)} style={{ whiteSpace: "nowrap" }}>
              🎬 WATCH AD — EARN $500
            </button>
          </div>
        )}
        {/* Stats strip */}
        {price && (
          <div className="stats-strip" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
            <div className="stat-block">
              <div className="stat-label">GTC Price</div>
              <div className="stat-value" style={{ fontSize: "1.3rem" }}>${price.price < 1 ? price.price.toFixed(6) : fmt(price.price)}</div>
              <div className={`stat-sub ${isUp ? "up" : "down"}`}>{isUp ? "▲" : "▼"} {Math.abs(price.change_24h).toFixed(2)}%</div>
            </div>
            <div className="stat-block">
              <div className="stat-label">Market Cap</div>
              <div className="stat-value">${price.market_cap >= 1e9 ? (price.market_cap / 1e9).toFixed(2) + "B" : price.market_cap >= 1e6 ? (price.market_cap / 1e6).toFixed(2) + "M" : fmt(price.market_cap)}</div>
              <div className="stat-sub" style={{ color: "var(--text-dim)" }}>21M supply</div>
            </div>
            <div className="stat-block">
              <div className="stat-label">24h Volume</div>
              <div className="stat-value">${price.volume >= 1e9 ? (price.volume / 1e9).toFixed(2) + "B" : price.volume >= 1e6 ? (price.volume / 1e6).toFixed(2) + "M" : fmt(price.volume)}</div>
              <div className="stat-sub" style={{ color: "var(--text-dim)" }}>All pairs</div>
            </div>
          </div>
        )}

        {/* Big price alert when volatile */}
        {price && Math.abs(price.change_24h) > 15 && (
          <div style={{
            padding: "0.75rem 1.25rem", marginBottom: "1rem", textAlign: "center",
            background: isUp ? "rgba(31,139,95,0.08)" : "rgba(182,79,99,0.08)",
            border: `2px solid ${isUp ? "var(--green)" : "var(--red)"}`,
            animation: "pulse-low-balance 1s ease-in-out infinite",
          }}>
            <div style={{ fontFamily: "var(--display)", fontSize: "0.85rem", letterSpacing: "3px", color: isUp ? "var(--green)" : "var(--red)", marginBottom: "0.25rem" }}>
              {isUp ? "🚨 BREAKOUT ALERT 🚨" : "🚨 CRASH ALERT 🚨"}
            </div>
            <div style={{ fontFamily: "var(--mono)", fontSize: "0.8rem", color: "var(--text)" }}>
              GTC {isUp ? "surging" : "plunging"} <strong style={{ color: isUp ? "var(--green)" : "var(--red)" }}>{Math.abs(price.change_24h).toFixed(1)}%</strong> —
              {isUp ? " Momentum is building. Don't miss the move!" : " Smart money is repositioning. Act now!"}
            </div>
          </div>
        )}

        <EventStrip API={API} price={price} />
        <PnLStrip wallet={wallet} price={price} onShowAd={() => setShowAd(true)} onShowQuiz={() => setShowQuiz(true)} />
        <Hologram price={price} />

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
              onWalletUpdate={fetchWallet}
              onWalletSync={handleWalletSync}
              onVIP={() => setShowVIP(true)}
              onShowAd={() => setShowAd(true)}
              onShowQuiz={() => setShowQuiz(true)}
              vipTier={vipTier}
              tradeIntent={tradeIntent}
            />
          </div>
          <div className="dashboard-col-side">
            <CompetitionBoard
              API={API}
              token={token}
              price={price}
              wallet={wallet}
              onWalletSync={handleWalletSync}
            />
            <LeaderboardPanel onVIP={() => setShowVIP(true)} API={API} token={token} />
            <LiveActivityFeed API={API} token={token} />
          </div>
        </div>

        <div ref={bonusRef}>
          <DailyBonusPanel
            onVIP={() => setShowVIP(true)}
            API={API}
            token={token}
            onWalletUpdate={fetchWallet}
            vipTier={vipTier}
          />
        </div>

        {/* Earn Hub — full width */}
        <div ref={earnRef} />
        <EarnHub
          onVIP={() => setShowVIP(true)}
          wallet={wallet}
          vipTier={vipTier}
          focusTab={earnIntent?.tab}
        />
      </div>
      <BottomBar price={price} wallet={wallet} />
    </>
  );
}
