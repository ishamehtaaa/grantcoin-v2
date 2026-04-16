import React, { useState, useEffect, useRef } from "react";

// ─── Center Alert ─────────────────────────────────────────────────────────────
// Big center-screen modal for important events (airdrops, milestones, crashes)
export function CenterAlert({ alert, onDismiss }) {
  useEffect(() => {
    if (!alert) return;
    const id = setTimeout(() => onDismiss?.(), alert.duration || 8000);
    return () => clearTimeout(id);
  }, [alert, onDismiss]);

  if (!alert) return null;

  const variant = alert.variant || "default"; // default | danger | success

  return (
    <div className="center-alert-overlay" onClick={() => onDismiss?.()}>
      <div className={`center-alert-card ${variant}`} onClick={e => e.stopPropagation()}>
        <div className="center-alert-icon">{alert.icon}</div>
        <div className="center-alert-title" style={{ color: variant === "danger" ? "var(--red)" : variant === "success" ? "var(--green)" : "var(--gold)" }}>
          {alert.title}
        </div>
        {alert.value && (
          <div className="center-alert-value" style={{ color: variant === "danger" ? "var(--red)" : variant === "success" ? "var(--green)" : "var(--gold)" }}>
            {alert.value}
          </div>
        )}
        <div className="center-alert-body">{alert.body}</div>
        {alert.meta && <div className="center-alert-meta">{alert.meta}</div>}
        {alert.cta ? (
          <button className="btn-primary" onClick={() => { alert.onAction?.(); onDismiss?.(); }} style={{ width: "100%", marginBottom: "0.5rem" }}>
            {alert.cta}
          </button>
        ) : null}
        <button className="center-alert-dismiss" onClick={() => onDismiss?.()}>DISMISS</button>
      </div>
    </div>
  );
}

// ─── Bottom Bar ───────────────────────────────────────────────────────────────
// Persistent bar showing live stats (users online, trades happening, etc.)
export function BottomBar({ price, wallet }) {
  const [usersOnline, setUsersOnline] = useState(() => 847 + Math.floor(Math.random() * 200));
  const [tradesPerMin, setTradesPerMin] = useState(() => 42 + Math.floor(Math.random() * 30));
  const change = price?.change_24h || 0;
  const isBear = change < -5;

  useEffect(() => {
    const id = setInterval(() => {
      setUsersOnline(prev => prev + Math.floor(Math.random() * 11) - 5);
      setTradesPerMin(prev => Math.max(10, prev + Math.floor(Math.random() * 15) - 7));
    }, 8000);
    return () => clearInterval(id);
  }, []);

  const gtcPrice = price?.price || 0;
  const portfolio = (wallet?.usd_balance || 0) + (wallet?.grantcoin_balance || 0) * gtcPrice;

  return (
    <div className="bottom-bar">
      <div className="bottom-bar-item">
        <span className={`bottom-bar-dot ${isBear ? "red" : ""}`} />
        <span>{usersOnline.toLocaleString()} traders online</span>
      </div>
      <div className="bottom-bar-item">
        <span>{tradesPerMin} trades/min</span>
      </div>
      <div className="bottom-bar-item">
        <span>GTC ${gtcPrice < 1 ? gtcPrice.toFixed(6) : gtcPrice.toFixed(2)}</span>
        <span style={{ color: change >= 0 ? "var(--green)" : "var(--red)" }}>
          {change >= 0 ? "▲" : "▼"}{Math.abs(change).toFixed(1)}%
        </span>
      </div>
      <div className="bottom-bar-item">
        <span>Portfolio: ${portfolio.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
      </div>
      <div className="bottom-bar-item" style={{ color: "rgba(204,139,31,0.4)" }}>
        GrantCoin Exchange v2.4.1
      </div>
    </div>
  );
}

// ─── Event Strip ──────────────────────────────────────────────────────────────
// Horizontal strip showing active market events
export function EventStrip({ API, price }) {
  const [events, setEvents] = useState([]);

  useEffect(() => {
    async function fetchEvents() {
      try {
        const r = await fetch(`${API}/events/active`);
        if (r.ok) { const d = await r.json(); setEvents(d.events || d || []); }
      } catch {}
    }
    fetchEvents();
    const id = setInterval(fetchEvents, 30000);
    return () => clearInterval(id);
  }, [API]);

  const [timers, setTimers] = useState({});
  useEffect(() => {
    const initial = {};
    events.forEach(e => { initial[e.id] = e.expires_in; });
    setTimers(initial);
    const id = setInterval(() => {
      setTimers(prev => {
        const next = { ...prev };
        Object.keys(next).forEach(k => { next[k] = Math.max(0, next[k] - 1); });
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [events]);

  function fmtTimer(s) {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${String(sec).padStart(2, "0")}`;
  }

  const isBear = (price?.change_24h || 0) < -5;

  if (events.length === 0) return null;

  return (
    <div className="event-strip">
      {events.map(e => (
        <div key={e.id} className={`event-card ${isBear ? "urgent" : ""}`}>
          <span className="event-icon">{e.icon}</span>
          <div>
            <div className="event-title">{e.title}</div>
            <div className="event-desc">{e.description}</div>
          </div>
          <span className="event-timer">{fmtTimer(timers[e.id] || 0)}</span>
        </div>
      ))}
    </div>
  );
}
