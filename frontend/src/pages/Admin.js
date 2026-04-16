import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import Nav from "../components/Nav";
import Ticker from "../components/Ticker";

export default function Admin() {
  const { token, API } = useAuth();
  const [price, setPrice] = useState(null);
  const [newPrice, setNewPrice] = useState("");
  const [newVolume, setNewVolume] = useState("");
  const [users, setUsers] = useState([]);
  const [msg, setMsg] = useState(null);

  // Make admin form
  const [adminUsername, setAdminUsername] = useState("");

  // Adjust wallet form
  const [adjUser, setAdjUser] = useState("");
  const [adjUsd, setAdjUsd] = useState("");
  const [adjGtc, setAdjGtc] = useState("");
  const [tsunamiSeverity, setTsunamiSeverity] = useState("1");
  const [tsunamiBusy, setTsunamiBusy] = useState(false);

  // Freeze user form
  const [freezeUser, setFreezeUser] = useState("");
  const [freezeReason, setFreezeReason] = useState("");

  // Simulation state
  const [sim, setSim] = useState(null);
  const [pumpTarget, setPumpTarget] = useState("");
  const [pumpSpeed, setPumpSpeed] = useState("0.003");
  const [dumpTarget, setDumpTarget] = useState("");
  const [dumpSpeed, setDumpSpeed] = useState("0.006");
  const [simVolatility, setSimVolatility] = useState("");
  const [simInterval, setSimInterval] = useState("");

  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  const fetchAll = useCallback(async () => {
    const [pr, ur, sr] = await Promise.all([
      fetch(`${API}/price`),
      fetch(`${API}/admin/users`, { headers }),
      fetch(`${API}/admin/simulation`, { headers }),
    ]);
    if (pr.ok) setPrice(await pr.json());
    if (ur.ok) setUsers(await ur.json());
    if (sr.ok) setSim(await sr.json());
  }, [API, token]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Auto-refresh price and sim state
  useEffect(() => {
    const id = setInterval(async () => {
      const [pr, sr] = await Promise.all([
        fetch(`${API}/price`),
        fetch(`${API}/admin/simulation`, { headers }),
      ]);
      if (pr.ok) setPrice(await pr.json());
      if (sr.ok) setSim(await sr.json());
    }, 3000);
    return () => clearInterval(id);
  }, [API, token]);

  function flash(type, text) {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  }

  async function readJsonSafe(response) {
    try {
      return await response.json();
    } catch {
      return {};
    }
  }

  async function handleSetPrice(e) {
    e.preventDefault();
    const r = await fetch(`${API}/admin/set-price`, {
      method: "POST", headers,
      body: JSON.stringify({ price: Number(newPrice), volume: newVolume ? Number(newVolume) : undefined }),
    });
    if (r.ok) {
      flash("ok", `Price set to $${Number(newPrice).toFixed(6)}`);
      setNewPrice(""); setNewVolume("");
      fetchAll();
    } else {
      flash("err", (await r.json()).detail);
    }
  }

  async function handleMakeAdmin(e) {
    e.preventDefault();
    const r = await fetch(`${API}/admin/make-admin`, {
      method: "POST", headers,
      body: JSON.stringify({ username: adminUsername }),
    });
    if (r.ok) { flash("ok", `${adminUsername} is now an admin`); setAdminUsername(""); fetchAll(); }
    else flash("err", (await r.json()).detail);
  }

  async function handleAdjWallet(e) {
    e.preventDefault();
    const body = { username: adjUser };
    if (adjUsd !== "") body.usd_balance = Number(adjUsd);
    if (adjGtc !== "") body.grantcoin_balance = Number(adjGtc);
    const r = await fetch(`${API}/admin/adjust-wallet`, {
      method: "POST", headers,
      body: JSON.stringify(body),
    });
    if (r.ok) { flash("ok", `Wallet updated for ${adjUser}`); setAdjUser(""); setAdjUsd(""); setAdjGtc(""); fetchAll(); }
    else flash("err", (await r.json()).detail);
  }

  async function handleTsunamiStrike() {
    setTsunamiBusy(true);
    try {
      const r = await fetch(`${API}/admin/disasters/tsunami`, {
        method: "POST",
        headers,
        body: JSON.stringify({ severity: Number(tsunamiSeverity) || 1 }),
      });
      const data = await readJsonSafe(r);
      if (r.ok) {
        flash(
          "ok",
          `Tsunami hit ${data.impacted_users || 0} wallets. Lost $${Number(data.total_usd_loss || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} and ${Number(data.total_gtc_loss || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} GTC.`
        );
        fetchAll();
      } else {
        flash("err", data.detail || "Tsunami strike failed");
      }
    } catch {
      flash("err", "Tsunami strike failed. The server did not return a usable response.");
    } finally {
      setTsunamiBusy(false);
    }
  }

  async function handleFreezeUser(e, frozen) {
    e.preventDefault();
    const r = await fetch(`${API}/admin/freeze-user`, {
      method: "POST", headers,
      body: JSON.stringify({ username: freezeUser, frozen, reason: freezeReason }),
    });
    if (r.ok) {
      flash("ok", frozen ? `🔒 ${freezeUser} account SUSPENDED` : `🔓 ${freezeUser} account UNFROZEN`);
      setFreezeUser(""); setFreezeReason(""); fetchAll();
    } else {
      flash("err", (await r.json()).detail);
    }
  }

  async function simAction(body) {
    const r = await fetch(`${API}/admin/simulation`, {
      method: "POST", headers,
      body: JSON.stringify(body),
    });
    if (r.ok) {
      const data = await r.json();
      setSim(data);
      flash("ok", `Simulation → ${data.mode.toUpperCase()}`);
    } else {
      flash("err", (await r.json()).detail);
    }
  }

  async function resetHistory() {
    const r = await fetch(`${API}/admin/simulation/reset-history`, {
      method: "POST", headers,
    });
    if (r.ok) {
      flash("ok", "Price history reset & re-seeded");
      fetchAll();
    }
  }

  // Quick price buttons
  const presets = [
    { label: "Rug Pull 💀", value: 0.0001 },
    { label: "Crash -90%", value: price ? price.price * 0.1 : 0.001 },
    { label: "Dump -50%", value: price ? price.price * 0.5 : 0.01 },
    { label: "Moon +200%", value: price ? price.price * 3 : 0.1 },
    { label: "10x 🚀", value: price ? price.price * 10 : 1 },
    { label: "100x 🌕", value: price ? price.price * 100 : 10 },
  ];

  // Freeze presets
  const freezeReasons = [
    "Suspicious trading activity detected",
    "KYC verification required — account pending review",
    "Unauthorized access attempt flagged",
    "AML compliance hold — funds under review",
    "Multiple failed withdrawal attempts detected",
    "Account flagged for regulatory review (IRS Notice 2024-57)",
  ];

  return (
    <>
      <Ticker gtcPrice={price?.price || 0} gtcChange={price?.change_24h || 0} />
      <Nav />
      <div className="admin-page">
        <h1>⚙ ADMIN CONTROL PANEL</h1>

        {msg && <div className={`flash-alert ${msg.type}`}>{msg.type === "ok" ? "✓" : "⚠"} {msg.text}</div>}

        <div className="admin-grid">
          {/* Price Control */}
          <div className="panel">
            <div className="panel-header"><span className="panel-title">🎛 Price Manipulation</span></div>
            <div className="panel-body">
              <p style={{fontFamily:"var(--mono)",fontSize:"0.75rem",color:"var(--text-dim)",marginBottom:"1rem"}}>
                Current price: <strong style={{color:"var(--gold)"}}>${price?.price?.toFixed(6) || "..."}</strong>
                &nbsp;|&nbsp;Change: <span style={{color: price?.change_24h >= 0 ? "var(--green)" : "var(--red)"}}>{price?.change_24h?.toFixed(2)}%</span>
              </p>

              <p style={{fontFamily:"var(--mono)",fontSize:"0.7rem",color:"var(--text-dim)",marginBottom:"0.75rem",letterSpacing:"1px"}}>QUICK ACTIONS</p>
              <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"1.5rem"}}>
                {presets.map(p => (
                  <button key={p.label} className="btn-admin" onClick={async () => {
                    await fetch(`${API}/admin/set-price`, {
                      method: "POST", headers,
                      body: JSON.stringify({ price: Number(p.value.toFixed(8)) }),
                    });
                    flash("ok", `${p.label} executed! Price → $${Number(p.value.toFixed(8))}`);
                    fetchAll();
                  }}>
                    {p.label}
                  </button>
                ))}
              </div>

              <p style={{fontFamily:"var(--mono)",fontSize:"0.7rem",color:"var(--text-dim)",marginBottom:"0.75rem",letterSpacing:"1px"}}>CUSTOM PRICE</p>
              <form onSubmit={handleSetPrice}>
                <input className="admin-input" type="number" step="any" min="0.000001" placeholder="New price in USD (e.g. 1.5042)" value={newPrice} onChange={e => setNewPrice(e.target.value)} required />
                <input className="admin-input" type="number" step="any" min="0" placeholder="24h Volume (optional — auto-calculated)" value={newVolume} onChange={e => setNewVolume(e.target.value)} />
                <button className="btn-admin" type="submit" disabled={!newPrice}>SET PRICE</button>
              </form>
            </div>
          </div>

          {/* Simulation Control */}
          <div className="panel" style={{gridColumn:"1 / -1",marginBottom:"1.5rem"}}>
            <div className="panel-header">
              <span className="panel-title">📈 PRICE SIMULATION ENGINE</span>
              <span style={{fontFamily:"var(--mono)",fontSize:"0.65rem",color: sim?.mode === "pause" ? "var(--text-dim)" : "var(--green)"}}>
                {sim ? (sim.running ? `● ${sim.mode.toUpperCase()}` : "○ STOPPED") : "..."}
              </span>
            </div>
            <div className="panel-body">
              <p style={{fontFamily:"var(--body)",fontSize:"0.82rem",color:"var(--text-dim)",marginBottom:"1rem",lineHeight:1.6}}>
                The price engine auto-ticks every <strong style={{color:"var(--gold)"}}>{sim?.tick_interval || 3}s</strong> with
                realistic volatility. Use the controls below to orchestrate pump-and-dump cycles.
                Users see the chart moving in real-time.
              </p>

              {/* Mode buttons */}
              <p style={{fontFamily:"var(--mono)",fontSize:"0.7rem",color:"var(--text-dim)",marginBottom:"0.5rem",letterSpacing:"1px"}}>QUICK MODES</p>
              <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"1.5rem"}}>
                <button className="btn-admin" style={{background: sim?.mode === "organic" ? "var(--green)" : undefined, color: sim?.mode === "organic" ? "#fff" : undefined}}
                  onClick={() => simAction({mode:"organic"})}>
                  🌿 Organic
                </button>
                <button className="btn-admin" style={{background: sim?.mode === "pause" ? "var(--text-dim)" : undefined, color: sim?.mode === "pause" ? "#fff" : undefined}}
                  onClick={() => simAction({mode:"pause"})}>
                  ⏸ Pause
                </button>
                <button className="btn-admin" style={{background:"rgba(31,139,95,0.15)",borderColor:"var(--green)"}}
                  onClick={() => simAction({mode:"pump", target: price ? price.price * 3 : 0.01, speed: 0.005})}>
                  🚀 Quick Pump 3×
                </button>
                <button className="btn-admin" style={{background:"rgba(31,139,95,0.15)",borderColor:"var(--green)"}}
                  onClick={() => simAction({mode:"pump", target: price ? price.price * 10 : 0.04, speed: 0.003})}>
                  🌕 Slow Pump 10×
                </button>
                <button className="btn-admin" style={{background:"rgba(182,79,99,0.15)",borderColor:"var(--red)"}}
                  onClick={() => simAction({mode:"dump", target: price ? price.price * 0.5 : 0.002, speed: 0.008})}>
                  📉 Dump -50%
                </button>
                <button className="btn-admin" style={{background:"rgba(182,79,99,0.25)",borderColor:"var(--red)"}}
                  onClick={() => simAction({mode:"crash", target: price ? price.price * 0.1 : 0.0004})}>
                  💀 CRASH -90%
                </button>
                <button className="btn-admin" style={{background:"rgba(182,79,99,0.35)",borderColor:"var(--red)",color:"var(--red)"}}
                  onClick={() => simAction({mode:"crash", target: 0.0001})}>
                  ☠️ RUG PULL
                </button>
              </div>

              {/* Custom pump/dump controls */}
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem",marginBottom:"1rem"}}>
                <div style={{background:"rgba(31,139,95,0.05)",border:"1px solid rgba(31,139,95,0.2)",padding:"1rem"}}>
                  <p style={{fontFamily:"var(--mono)",fontSize:"0.7rem",color:"var(--green)",marginBottom:"0.75rem",letterSpacing:"1px"}}>CUSTOM PUMP</p>
                  <input className="admin-input" type="number" step="any" min="0" placeholder="Target price (e.g. 0.50)"
                    value={pumpTarget} onChange={e => setPumpTarget(e.target.value)} />
                  <input className="admin-input" type="number" step="0.001" min="0.001" max="0.1" placeholder="Speed (0.001–0.05, default 0.003)"
                    value={pumpSpeed} onChange={e => setPumpSpeed(e.target.value)} />
                  <button className="btn-admin" style={{background:"var(--green)",color:"#fff"}}
                    onClick={() => simAction({mode:"pump", target: Number(pumpTarget), speed: Number(pumpSpeed) || 0.003})}
                    disabled={!pumpTarget}>
                    START PUMP →
                  </button>
                </div>
                <div style={{background:"rgba(182,79,99,0.05)",border:"1px solid rgba(182,79,99,0.2)",padding:"1rem"}}>
                  <p style={{fontFamily:"var(--mono)",fontSize:"0.7rem",color:"var(--red)",marginBottom:"0.75rem",letterSpacing:"1px"}}>CUSTOM DUMP</p>
                  <input className="admin-input" type="number" step="any" min="0" placeholder="Target price (e.g. 0.001)"
                    value={dumpTarget} onChange={e => setDumpTarget(e.target.value)} />
                  <input className="admin-input" type="number" step="0.001" min="0.001" max="0.1" placeholder="Speed (0.001–0.05, default 0.006)"
                    value={dumpSpeed} onChange={e => setDumpSpeed(e.target.value)} />
                  <button className="btn-admin" style={{background:"var(--red)",color:"#fff"}}
                    onClick={() => simAction({mode:"dump", target: Number(dumpTarget), speed: Number(dumpSpeed) || 0.006})}
                    disabled={!dumpTarget}>
                    START DUMP →
                  </button>
                </div>
              </div>

              {/* Fine-tune */}
              <div style={{display:"flex",gap:"0.75rem",flexWrap:"wrap",marginBottom:"1rem"}}>
                <div style={{flex:1,minWidth:"150px"}}>
                  <label style={{fontFamily:"var(--mono)",fontSize:"0.65rem",color:"var(--text-dim)",display:"block",marginBottom:"0.25rem"}}>VOLATILITY</label>
                  <input className="admin-input" type="number" step="0.001" min="0" placeholder={sim?.volatility || "0.008"}
                    value={simVolatility} onChange={e => setSimVolatility(e.target.value)} />
                </div>
                <div style={{flex:1,minWidth:"150px"}}>
                  <label style={{fontFamily:"var(--mono)",fontSize:"0.65rem",color:"var(--text-dim)",display:"block",marginBottom:"0.25rem"}}>TICK INTERVAL (sec)</label>
                  <input className="admin-input" type="number" step="0.5" min="0.5" placeholder={sim?.tick_interval || "3"}
                    value={simInterval} onChange={e => setSimInterval(e.target.value)} />
                </div>
                <div style={{display:"flex",alignItems:"flex-end",gap:"0.5rem"}}>
                  <button className="btn-admin" onClick={() => simAction({
                    volatility: simVolatility ? Number(simVolatility) : undefined,
                    tick_interval: simInterval ? Number(simInterval) : undefined,
                  })}>APPLY</button>
                  <button className="btn-admin" style={{borderColor:"var(--red)"}} onClick={resetHistory}>RESET HISTORY</button>
                </div>
              </div>

              {/* Current state readout */}
              {sim && (
                <div style={{background:"var(--bg3)",border:"1px solid var(--border)",padding:"0.75rem",fontFamily:"var(--mono)",fontSize:"0.72rem",color:"var(--text-dim)",display:"flex",flexWrap:"wrap",gap:"1rem"}}>
                  <span>Mode: <strong style={{color:"var(--gold)"}}>{sim.mode}</strong></span>
                  <span>Tick: <strong>{sim.tick_interval}s</strong></span>
                  <span>Vol: <strong>{sim.volatility}</strong></span>
                  <span>Drift: <strong>{sim.drift}</strong></span>
                  {sim.pump_target && <span>Pump→: <strong style={{color:"var(--green)"}}>${Number(sim.pump_target).toFixed(6)}</strong></span>}
                  {sim.dump_target && <span>Dump→: <strong style={{color:"var(--red)"}}>${Number(sim.dump_target).toFixed(6)}</strong></span>}
                </div>
              )}
            </div>
          </div>

          {/* Right column: wallet + admin + freeze */}
          <div>
            <div className="panel" style={{marginBottom:"1.5rem"}}>
              <div className="panel-header"><span className="panel-title">💰 Adjust User Wallet</span></div>
              <div className="panel-body">
                <form onSubmit={handleAdjWallet}>
                  <input className="admin-input" placeholder="Username" value={adjUser} onChange={e => setAdjUser(e.target.value)} required />
                  <input className="admin-input" type="number" step="any" min="0" placeholder="USD balance (leave blank to keep)" value={adjUsd} onChange={e => setAdjUsd(e.target.value)} />
                  <input className="admin-input" type="number" step="any" min="0" placeholder="GTC balance (leave blank to keep)" value={adjGtc} onChange={e => setAdjGtc(e.target.value)} />
                  <button className="btn-admin" type="submit">UPDATE WALLET</button>
                </form>
              </div>
            </div>

            <div className="panel panel-danger" style={{marginBottom:"1.5rem"}}>
              <div className="panel-header" style={{borderBottom:"1px solid rgba(255,59,92,0.25)"}}>
                <span className="panel-title" style={{color:"var(--red)"}}>🌊 Global Tsunami Strike</span>
              </div>
              <div className="panel-body">
                <p style={{fontFamily:"var(--mono)",fontSize:"0.72rem",color:"var(--text-dim)",marginBottom:"1rem"}}>
                  Simulate a platform-wide tsunami event. Every non-admin wallet loses a large chunk of cash and GTC, and each hit is logged as a disaster transaction.
                </p>
                <input
                  className="admin-input"
                  type="number"
                  step="0.05"
                  min="0.1"
                  max="1"
                  placeholder="Severity 0.1 - 1.0"
                  value={tsunamiSeverity}
                  onChange={e => setTsunamiSeverity(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-freeze"
                  onClick={handleTsunamiStrike}
                  disabled={tsunamiBusy}
                >
                  {tsunamiBusy ? "PROCESSING TSUNAMI..." : "🌊 CRASH EVERY WALLET"}
                </button>
              </div>
            </div>

            <div className="panel" style={{marginBottom:"1.5rem"}}>
              <div className="panel-header"><span className="panel-title">👑 Grant Admin Role</span></div>
              <div className="panel-body">
                <form onSubmit={handleMakeAdmin}>
                  <input className="admin-input" placeholder="Username to promote" value={adminUsername} onChange={e => setAdminUsername(e.target.value)} required />
                  <button className="btn-admin" type="submit">MAKE ADMIN</button>
                </form>
              </div>
            </div>

            {/* Freeze Account — the scary one */}
            <div className="panel panel-danger">
              <div className="panel-header" style={{borderBottom:"1px solid rgba(255,59,92,0.25)"}}>
                <span className="panel-title" style={{color:"var(--red)"}}>🔒 Freeze / Suspend Account</span>
              </div>
              <div className="panel-body">
                <p style={{fontFamily:"var(--mono)",fontSize:"0.72rem",color:"var(--text-dim)",marginBottom:"1rem"}}>
                  Suspending an account locks the user out of trading and withdrawals. They will see a full-screen suspension notice with a "contact support" message.
                </p>
                <input
                  className="admin-input"
                  placeholder="Username to freeze"
                  value={freezeUser}
                  onChange={e => setFreezeUser(e.target.value)}
                />
                <input
                  className="admin-input"
                  placeholder="Suspension reason (shown to user)"
                  value={freezeReason}
                  onChange={e => setFreezeReason(e.target.value)}
                />
                <div style={{marginBottom:"0.75rem"}}>
                  <p style={{fontFamily:"var(--mono)",fontSize:"0.65rem",color:"var(--text-dim)",marginBottom:"0.4rem",letterSpacing:"1px"}}>PRESET REASONS</p>
                  <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem"}}>
                    {freezeReasons.map(r => (
                      <button key={r} className="btn-preset-reason" onClick={() => setFreezeReason(r)}>
                        {r.split("—")[0].trim()}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{display:"flex",gap:"0.5rem"}}>
                  <button
                    className="btn-freeze"
                    onClick={e => handleFreezeUser(e, true)}
                    disabled={!freezeUser}
                  >
                    🔒 SUSPEND ACCOUNT
                  </button>
                  <button
                    className="btn-unfreeze"
                    onClick={e => handleFreezeUser(e, false)}
                    disabled={!freezeUser}
                  >
                    🔓 UNFREEZE
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Users table */}
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">👥 All Users ({users.length})</span>
            <button className="nav-btn" onClick={fetchAll} style={{fontSize:"0.6rem"}}>↻ Refresh</button>
          </div>
          <div className="panel-body" style={{padding:0,overflowX:"auto"}}>
            <table className="users-table">
              <thead>
                <tr>
                  <th>ID</th><th>Username</th><th>Email</th><th>USD Balance</th><th>GTC Balance</th><th>Role</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id} style={u.is_frozen ? {background:"rgba(255,59,92,0.04)"} : {}}>
                    <td style={{color:"var(--text-dim)"}}>{u.id}</td>
                    <td style={{color:"var(--gold)"}}>{u.username}</td>
                    <td style={{color:"var(--text-dim)",fontSize:"0.75rem"}}>{u.email}</td>
                    <td style={{color:"var(--green)",fontFamily:"var(--mono)"}}>
                      ${Number(u.usd_balance).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}
                    </td>
                    <td style={{color:"var(--gold)",fontFamily:"var(--mono)"}}>
                      ₲ {Number(u.grantcoin_balance).toLocaleString("en-US",{minimumFractionDigits:4,maximumFractionDigits:4})}
                    </td>
                    <td>{u.is_admin ? <span className="badge-admin">ADMIN</span> : <span style={{color:"var(--text-dim)",fontSize:"0.75rem"}}>user</span>}</td>
                    <td>
                      {u.is_frozen
                        ? <span className="badge-frozen" title={u.freeze_reason || ""}>🔒 FROZEN</span>
                        : <span style={{color:"var(--green)",fontFamily:"var(--mono)",fontSize:"0.72rem"}}>● active</span>
                      }
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
