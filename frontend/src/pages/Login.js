import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(username, password);
      nav("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-logo">
        <span className="coin-symbol">₲ GRANTCOIN</span>
        <span className="tagline">The Future of Decentralized Wealth</span>
      </div>

      <div className="auth-card">
        <h2>Secure Login</h2>
        <p className="subtitle">Access your portfolio &amp; trading desk</p>

        {error && <div className="error-msg">⚠ {error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Username</label>
            <input value={username} onChange={e => setUsername(e.target.value)} placeholder="your_username" required autoComplete="username" />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required autoComplete="current-password" />
          </div>
          <button className="btn-primary" disabled={loading}>
            {loading ? "AUTHENTICATING..." : "LOGIN TO EXCHANGE"}
          </button>
        </form>

        <div className="auth-link">
          New to GrantCoin? <Link to="/register">Create Account</Link>
        </div>
      </div>

      <p style={{marginTop:"1.5rem",fontFamily:"var(--mono)",fontSize:"0.65rem",color:"var(--text-dim)",textAlign:"center",maxWidth:"380px"}}>
        🔒 256-bit encrypted · Cold wallet storage · SOC2 certified · Your funds are SAFU
      </p>
    </div>
  );
}
