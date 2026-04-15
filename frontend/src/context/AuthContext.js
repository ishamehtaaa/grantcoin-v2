import React, { createContext, useContext, useState, useEffect } from "react";

const API = process.env.REACT_APP_API_URL || "http://localhost:8000";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem("gtc_token"));
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (token) {
      fetchMe();
    } else {
      setLoading(false);
    }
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

  async function fetchWallet() {
    const r = await fetch(`${API}/wallet`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.ok) setWallet(await r.json());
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

  async function register(username, email, password) {
    const r = await fetch(`${API}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, email, password }),
    });
    if (!r.ok) throw new Error((await r.json()).detail || "Registration failed");
  }

  function logout() {
    localStorage.removeItem("gtc_token");
    setToken(null);
    setUser(null);
    setWallet(null);
  }

  return (
    <AuthContext.Provider value={{ user, token, wallet, loading, login, register, logout, fetchWallet, API }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
