import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";

const API = process.env.REACT_APP_API_URL || "";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem("gtc_token"));
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);
  const walletRevisionRef = useRef(0);
  const walletRef = useRef(null);

  useEffect(() => {
    walletRef.current = wallet;
  }, [wallet]);

  useEffect(() => {
    if (token) {
      fetchMe();
    } else {
      setLoading(false);
    }
  }, [token]);

  const syncWallet = useCallback((nextWallet) => {
    if (!nextWallet) return;
    walletRevisionRef.current += 1;
    setWallet((prev) => ({
      ...(prev || {}),
      ...nextWallet,
    }));
  }, []);

  const fetchWallet = useCallback(async () => {
    if (!token) return null;
    const startedRevision = walletRevisionRef.current;
    const r = await fetch(`${API}/wallet`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) return null;
    const data = await r.json();
    if (walletRevisionRef.current !== startedRevision && walletRef.current) {
      return walletRef.current;
    }
    walletRevisionRef.current += 1;
    setWallet(data);
    return data;
  }, [token]);

  async function fetchMe() {
    try {
      const r = await fetch(`${API}/me`, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error();
      const data = await r.json();
      setUser(data);
      await fetchWallet();
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  }

  async function login(username, password) {
    const form = new FormData();
    form.append("username", username);
    form.append("password", password);
    const r = await fetch(`${API}/auth/login`, { method: "POST", body: form });
    if (!r.ok) throw new Error((await r.json()).detail || "Login failed");
    const { access_token } = await r.json();
    localStorage.setItem("gtc_token", access_token);
    setToken(access_token);
  }

  async function register(username, email, password, referralCode = "") {
    const r = await fetch(`${API}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, email, password, referral_code: referralCode || null }),
    });
    if (!r.ok) throw new Error((await r.json()).detail || "Registration failed");
  }

  function logout() {
    localStorage.removeItem("gtc_token");
    setToken(null);
    setUser(null);
    setWallet(null);
    walletRevisionRef.current = 0;
  }

  return (
    <AuthContext.Provider value={{ user, token, wallet, loading, login, register, logout, fetchWallet, syncWallet, API }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
