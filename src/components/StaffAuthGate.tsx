import React, { useEffect, useState } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  Crown,
  ConciergeBell,
  Sparkles,
  Hotel,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { StaffRole, StaffRoleInfo, StaffUser } from './types';

interface StaffAuthGateProps {
  hotelName: string;
  logoUrl?: string;
  skipAutoResume?: boolean;
  onAuthenticated: (user: StaffUser, token: string) => void;
}

const ROLE_ICONS: Record<StaffRole, React.ComponentType<{ size?: number; className?: string }>> = {
  MANAGING_DIRECTOR: Crown,
  FRONT_OFFICE_MANAGER: ConciergeBell,
  HOUSE_KEEPING: Sparkles,
};

const DEFAULT_ROLES: StaffRoleInfo[] = [
  {
    id: 'MANAGING_DIRECTOR',
    label: 'Managing Director',
    description: 'Full access, finance, reports, settings, and all passwords',
    hasPassword: true,
  },
  {
    id: 'FRONT_OFFICE_MANAGER',
    label: 'Front Office & Manager',
    description: 'Bookings, billing, tape chart, inventory, and operations',
    hasPassword: true,
  },
  {
    id: 'HOUSE_KEEPING',
    label: 'Housekeeping',
    description: 'Check-out, room service, and Day 3 bed sheet change lists',
    hasPassword: true,
  },
];

export const StaffAuthGate: React.FC<StaffAuthGateProps> = ({
  hotelName,
  logoUrl,
  skipAutoResume = false,
  onAuthenticated,
}) => {
  const [initialized, setInitialized] = useState(true);
  const [checkingSession, setCheckingSession] = useState(!skipAutoResume);
  const [roles, setRoles] = useState<StaffRoleInfo[]>(DEFAULT_ROLES);
  const [selectedRole, setSelectedRole] = useState<StaffRole>('MANAGING_DIRECTOR');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [setupPasswords, setSetupPasswords] = useState<Record<StaffRole, string>>({
    MANAGING_DIRECTOR: '',
    FRONT_OFFICE_MANAGER: '',
    HOUSE_KEEPING: '',
  });

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      // Run session resume (unless user just signed out) and status check in parallel for instant load
      const statusPromise = fetch('/api/auth/status')
        .then(async (res) => {
          if (res.status === 429) return null;
          const text = await res.text();
          if (/rate exceeded/i.test(text)) return null;
          try {
            return { ok: res.ok, data: JSON.parse(text) };
          } catch {
            return null;
          }
        })
        .catch(() => null);

      const mePromise = !skipAutoResume
        ? fetch('/api/auth/me', { credentials: 'same-origin' })
            .then(async (res) => {
              if (!res.ok || res.status === 429) return null;
              const text = await res.text();
              if (/rate exceeded/i.test(text)) return null;
              try {
                return JSON.parse(text);
              } catch {
                return null;
              }
            })
            .catch(() => null)
        : Promise.resolve(null);

      const meData = await mePromise;
      if (cancelled) return;
      if (meData?.user && meData?.token) {
        onAuthenticated(meData.user, meData.token);
        return;
      }
      setCheckingSession(false);

      const statusRes = await statusPromise;
      if (cancelled) return;
      if (statusRes?.ok && statusRes.data) {
        setInitialized(Boolean(statusRes.data.initialized));
        if (Array.isArray(statusRes.data.roles) && statusRes.data.roles.length > 0) {
          setRoles(statusRes.data.roles);
        }
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [skipAutoResume]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: selectedRole, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Incorrect password.');
      }
      setPassword('');
      onAuthenticated(data.user, data.token);
    } catch (err: any) {
      setError(err.message || 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (setupPasswords.MANAGING_DIRECTOR.trim().length < 4) {
      setError('Please enter at least 4 characters for the Managing Director password.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passwords: setupPasswords }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Setup failed.');
      }
      onAuthenticated(data.user, data.token);
    } catch (err: any) {
      setError(err.message || 'Failed to save staff passwords.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeRoleInfo = roles.find((r) => r.id === selectedRole) || roles[0];

  return (
    <div className="min-h-screen bg-[#0f151e] relative flex items-center justify-center p-4 sm:p-6 overflow-hidden">
      {/* Subtle luxury radial lighting */}
      <div
        className="pointer-events-none absolute -top-40 -right-40 w-96 h-96 rounded-full bg-[#b48a3e]/12 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-40 -left-40 w-96 h-96 rounded-full bg-emerald-600/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden border border-white/10">
        {/* Property Header */}
        <div className="bg-gradient-to-br from-[#161f2b] to-[#0f151e] px-6 sm:px-8 py-6 text-white flex items-center justify-between gap-4 border-b border-[#b48a3e]/25">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[#b48a3e]/15 border border-[#b48a3e]/40 flex items-center justify-center text-[#e0c182] overflow-hidden shrink-0">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={hotelName}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Hotel size={22} />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-white truncate">
                {hotelName || 'Golden Peacock'}
              </h1>
              <p className="text-xs text-slate-300/80 mt-0.5 flex items-center gap-1.5">
                <Lock size={12} className="text-[#e0c182]" />
                {initialized ? 'Hotel Management System' : 'First-Time Password Setup'}
              </p>
            </div>
          </div>
          {checkingSession && (
            <Loader2 size={18} className="animate-spin text-[#e0c182] shrink-0" />
          )}
        </div>

        <div className="p-6 sm:p-8">
          {!initialized ? (
            <form onSubmit={handleSetup} className="space-y-5">
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
                Set a password for <strong>Managing Director</strong> (required) to lock your property system. You can set the other two passwords now or anytime in <strong>Settings</strong>.
              </div>

              <div className="space-y-3.5">
                {roles.map((r) => {
                  const Icon = ROLE_ICONS[r.id] || Lock;
                  const isMD = r.id === 'MANAGING_DIRECTOR';
                  return (
                    <div key={r.id} className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                        <Icon size={14} className="text-primary" />
                        {r.label}
                        {isMD && <span className="text-rose-500">*</span>}
                      </label>
                      <input
                        type="password"
                        required={isMD}
                        minLength={4}
                        placeholder={isMD ? 'Min 4 characters (required)' : 'Optional (set now or later)'}
                        value={setupPasswords[r.id]}
                        onChange={(e) =>
                          setSetupPasswords((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-primary outline-none text-sm"
                      />
                      <p className="text-[11px] text-slate-500">{r.description}</p>
                    </div>
                  );
                })}
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold text-sm transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                {submitting ? 'Saving...' : 'Save Passwords & Enter'}
                {!submitting && <ArrowRight size={16} />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-3">Choose your account</p>
                <div className="space-y-2.5">
                  {roles.map((r) => {
                    const Icon = ROLE_ICONS[r.id] || Lock;
                    const active = selectedRole === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setSelectedRole(r.id);
                          setError(null);
                        }}
                        className={`w-full p-3.5 sm:p-4 rounded-xl border text-left transition-all flex items-center gap-3.5 ${
                          active
                            ? 'border-primary bg-primary/[0.04] ring-1 ring-primary/30 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                        }`}
                      >
                        <span
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                            active
                              ? 'bg-primary text-white'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          <Icon size={18} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm text-slate-900 truncate">
                              {r.label}
                            </span>
                            {!r.hasPassword && (
                              <span className="text-[10px] font-medium text-amber-700 shrink-0">
                                Not set
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                            {r.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  {activeRoleInfo?.label} Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-12 pl-4 pr-11 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-primary outline-none text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !password}
                className="w-full h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Signing in...
                  </>
                ) : (
                  <>
                    <Lock size={15} />
                    Sign in as {activeRoleInfo?.label}
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
