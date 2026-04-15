import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Nav() {
  const { user, logout } = useAuth();
  return (
    <nav className="nav">
      <Link to="/" className="nav-logo">GRANT<span>COIN</span> <span style={{fontSize:"0.6rem",letterSpacing:"2px",color:"var(--text-dim)"}}>EXCHANGE</span></Link>
      <div className="nav-right">
        {user && (
          <>
            <span className="nav-user">Logged in as <strong>{user.username}</strong>{user.is_admin && <span style={{marginLeft:"0.4rem",color:"var(--gold-dark)",fontSize:"0.65rem"}}>[ADMIN]</span>}</span>
            {user.is_admin && <Link to="/admin" className="nav-btn">Admin Panel</Link>}
            <button className="nav-btn danger" onClick={logout}>Logout</button>
          </>
        )}
      </div>
    </nav>
  );
}
