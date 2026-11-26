import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { gsap, reducedMotion } from '../lib/motion.js';

export function Logo() {
  return (
    <Link to="/" className="brand" aria-label="Mistri home">
      <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#0F2A33" />
        <path fill="#FFC20E" d="M32 12l3.4 5.2 6-1.6 1.6 6 5.2 3.4-3.2 5.4 3.2 5.4-5.2 3.4-1.6 6-6-1.6L32 52l-3.4-5.2-6 1.6-1.6-6-5.2-3.4 3.2-5.4-3.2-5.4 5.2-3.4 1.6-6 6 1.6z" />
        <circle cx="32" cy="32" r="8" fill="#0F2A33" />
      </svg>
      <span>Mistri</span>
    </Link>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const { unread } = useSocket();
  const [open, setOpen] = useState(false);
  const menu = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);

  // Mobile menu: links slide in when the person opens it
  useEffect(() => {
    if (open && menu.current && !reducedMotion()) {
      gsap.fromTo(menu.current.children, { x: 24, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.05, duration: 0.35, ease: 'power2.out' });
    }
  }, [open]);

  return (
    <header className="nav">
      <div className="container nav-inner">
        <Logo />
        <button className="nav-toggle" aria-expanded={open} aria-controls="nav-menu" onClick={() => setOpen((o) => !o)}>
          {open ? 'Close' : 'Menu'}
        </button>
        <nav id="nav-menu" ref={menu} className={`nav-menu ${open ? 'open' : ''}`}>
          <NavLink to="/workers">Find workers</NavLink>
          {user && <NavLink to="/dashboard">{user.role === 'worker' ? 'Job requests' : 'My jobs'}</NavLink>}
          {user && (
            <NavLink to="/chat">
              Messages {unread > 0 && <span className="badge" aria-label={`${unread} unread`}>{unread}</span>}
            </NavLink>
          )}
          {user ? (
            <>
              <NavLink to="/profile">{user.name.split(' ')[0]}</NavLink>
              <button className="btn btn-ghost btn-sm" onClick={logout}>Sign out</button>
            </>
          ) : (
            <>
              <NavLink to="/login">Sign in</NavLink>
              <Link className="btn btn-primary btn-sm" to="/register">Join free</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
