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

  // Freeze user form
  const [freezeUser, setFreezeUser] = useState("");
  const [freezeReason, setFreezeReason] = useState("");

  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  const fetchAll = useCallback(async () => {
    const [pr, ur] = await Promise.all([
      fetch(`${API}/price`),
      fetch(`${API}/admin/users`, { headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` } }),
    ]);
    if (pr.ok) setPrice(await pr.json());
    if (ur.ok) setUsers(await ur.json());
  }, [API, token]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  function flash(type, text) {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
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
