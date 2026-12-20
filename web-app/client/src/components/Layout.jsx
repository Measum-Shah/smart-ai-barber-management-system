import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Scissors,
  Menu,
  X,
  LogOut,
  User,
  Calendar,
  LayoutDashboard,
  ShieldCheck,
  Camera,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BarberPoleIcon } from './icons/BarberIcons';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/');
  }

  const navItems = [
    { label: 'Home', to: '/', icon: BarberPoleIcon },
    { label: 'AI Style Studio', to: '/ai-studio', icon: Camera },
    { label: 'Services & Booking', to: '/services', icon: Scissors },
  ];

  const profileRoute =
    user?.role === 'admin' ? '/admin' : user?.role === 'barber' ? '/barber' : '/customer';

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <div className="h-1.5 w-full barber-pole-strip" />
      <header className="bg-obsidian text-white border-b border-white/10 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 group shrink-0">
            <div className="w-9 h-9 rounded-lg bg-brass/15 border border-brass/40 flex items-center justify-center text-brass group-hover:bg-brass group-hover:text-obsidian transition-colors">
              <BarberPoleIcon className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display text-lg font-bold tracking-tight block leading-none">
                Smart Barber AI
              </span>
              <span className="text-[11px] uppercase tracking-[0.18em] text-brass/90 font-medium">
                Executive Grooming Lounge
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
                    active
                      ? 'bg-brass text-obsidian'
                      : 'text-gray-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <>
                <Link
                  to={profileRoute}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors ${
                    location.pathname === profileRoute
                      ? 'bg-brass text-obsidian'
                      : 'bg-slate-steel text-white hover:bg-white/10'
                  }`}
                >
                  <User className="w-4 h-4" />
                  My Profile
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3 py-2 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-oxblood/80 flex items-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                className="px-4 py-2 rounded-lg bg-brass hover:bg-brass-hover text-obsidian font-semibold text-sm transition-colors"
              >
                Sign In / Register
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-lg text-gray-300 hover:text-white hover:bg-white/10"
          >
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-white/10 bg-slate-steel px-4 py-3 space-y-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-200 hover:bg-white/10"
                >
                  <Icon className="w-4 h-4 text-brass" />
                  {item.label}
                </Link>
              );
            })}
            {user ? (
              <>
                <Link
                  to={profileRoute}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold text-brass hover:bg-white/10"
                >
                  <User className="w-4 h-4" />
                  My Profile ({user.name})
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    handleLogout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-red-300 hover:bg-oxblood/40"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                onClick={() => setMobileOpen(false)}
                className="block text-center px-4 py-2.5 rounded-lg bg-brass text-obsidian font-semibold text-sm"
              >
                Sign In / Register
              </Link>
            )}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-obsidian text-gray-400 border-t border-white/10 py-6 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Scissors className="w-4 h-4 text-brass" />
            <span>Smart Barber AI — Precision Scheduling, AI Style Guidance & Dual Payments</span>
          </div>
          <span className="font-mono text-gray-500">Single-Branch MVP | Stripe Test Mode</span>
        </div>
      </footer>
    </div>
  );
}
