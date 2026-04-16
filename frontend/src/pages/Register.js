import React, { useMemo, useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({ username: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const referralCode = useMemo(() => (searchParams.get("ref") || "").trim(), [searchParams]);

  function set(k) { return e => setForm(f => ({ ...f, [k]: e.target.value })); }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm) { setError("Passwords do not match"); return; }
    setLoading(true);
    try {
      await register(form.username, form.email, form.password, referralCode);
      nav("/login");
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
        <span className="tagline">Join 2.4 Million Investors Worldwide</span>
      </div>

      <div className="auth-card">
        <h2>Create Account</h2>
        <p className="subtitle">Get $10,000 in paper USD to start trading</p>

        {error && <div className="error-msg">⚠ {error}</div>}
        {referralCode && (
          <div className="error-msg" style={{ background: "rgba(31,139,95,0.1)", borderColor: "rgba(31,139,95,0.25)", color: "var(--green)" }}>
            Referral applied: <strong>{referralCode}</strong>. Your signup will be linked automatically.
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Username</label>
            <input value={form.username} onChange={set("username")} placeholder="satoshi_junior" required />
          </div>
          <div className="form-group">
            <label>Email Address</label>
            <input type="email" value={form.email} onChange={set("email")} placeholder="you@example.com" required />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input type="password" value={form.password} onChange={set("password")} placeholder="Min. 8 characters" required minLength={6} />
          </div>
          <div className="form-group">
            <label>Confirm Password</label>
            <input type="password" value={form.confirm} onChange={set("confirm")} placeholder="Re-enter password" required />
          </div>
          <button className="btn-primary" disabled={loading}>
            {loading ? "CREATING ACCOUNT..." : "CREATE FREE ACCOUNT"}
          </button>
        </form>

        <div className="auth-link">
          Already have an account? <Link to="/login">Login</Link>
        </div>
      </div>

      <p style={{marginTop:"1.5rem",fontFamily:"var(--mono)",fontSize:"0.65rem",color:"var(--text-dim)",textAlign:"center",maxWidth:"380px"}}>
        ✓ Free to join · ✓ $10k starting balance · ✓ No KYC required
      </p>
    </div>
  );
}
