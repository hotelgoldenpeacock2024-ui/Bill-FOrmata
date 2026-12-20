import React, { useEffect, useState } from 'react';
import { Lock, Eye, EyeOff, ShieldCheck, Briefcase, ConciergeBell, Sparkles, Hotel } from 'lucide-react';
import { StaffRole, StaffRoleInfo, StaffUser } from './types';

interface StaffAuthGateProps {
  hotelName: string;
  logoUrl?: string;
  onAuthenticated: (user: StaffUser, token: string) => void;
}

const ROLE_ICONS: Record<StaffRole, React.ComponentType<{ size?: number; className?: string }>> = {
  GENERAL_MANAGER: ShieldCheck,
  MANAGER: Briefcase,
  FRONT_OFFICE: ConciergeBell,
  HOUSE_KEEPING: Sparkles,
};

const DEFAULT_ROLES: StaffRoleInfo[] = [
  { id: 'GENERAL_MANAGER', label: 'General Manager', description: 'Full access, reports, settings, and staff passwords', hasPassword: false },
  { id: 'MANAGER', label: 'Manager', description: 'Operations, billing, reports, and team passwords', hasPassword: false },
  { id: 'FRONT_OFFICE', label: 'Front Office', description: 'Reservations, guests, tape chart, and billing desk', hasPassword: false },
  { id: 'HOUSE_KEEPING', label: 'House Keeping', description: 'Check-out, room service, and Day 3 bed sheet change lists', hasPassword: false },
];

export const StaffAuthGate: React.FC<StaffAuthGateProps> = ({
  hotelName,
  logoUrl,
  onAuthenticated,
}) => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [initialized, setInitialized] = useState(true);
  const [roles, setRoles] = useState<StaffRoleInfo[]>(DEFAULT_ROLES);
  const [selectedRole, setSelectedRole] = useState<StaffRole>('GENERAL_MANAGER');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // First-run setup fields
  const [setupPasswords, setSetupPasswords] = useState<Record<StaffRole, string>>({
    GENERAL_MANAGER: '',
    MANAGER: '',
    FRONT_OFFICE: '',
    HOUSE_KEEPING: '',
  });

  const loadStatus = async () => {
    setLoadingStatus(true);
    setError(null);
    try {
      // Attempt seamless session resume via HttpOnly cookie (keeps APK signed in across reloads)
      try {
        const meRes = await fetch('/api/auth/me', { credentials: 'same-origin' });
        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData?.user && meData?.token) {
            onAuthenticated(meData.user, meData.token);
            return;
          }
        }
      } catch {
        // Proceed to normal login status check
      }

      const res = await fetch('/api/auth/status');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not verify staff access status.');
      setInitialized(Boolean(data.initialized));
      if (Array.isArray(data.roles) && data.roles.length > 0) {
        setRoles(data.roles);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to connect to authentication server.');
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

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
        throw new Error(data.error || 'Invalid credentials.');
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
    if (setupPasswords.GENERAL_MANAGER.trim().length < 4) {
      setError('Please enter at least 4 characters for the General Manager password.');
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

  return (
    <div className="min-h-screen bg-[#121821] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden border border-white/10">
        {/* Top Property Header */}
        <div className="bg-[#18202c] px-6 sm:px-8 py-6 text-white flex items-center gap-4 border-b border-white/10">
          <div className="w-12 h-12 rounded-xl bg-[#b48a3e]/20 border border-[#b48a3e]/40 flex items-center justify-center text-[#e0c182] overflow-hidden shrink-0">
            {logoUrl ? (
              <img src={logoUrl} alt={hotelName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <Hotel size={22} />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-white truncate">
              {hotelName || 'Golden Peacock'}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
              <Lock size={12} className="text-[#e0c182]" />
              {initialized ? 'Password-Protected Staff Access' : 'First-Time Staff Password Setup'}
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {loadingStatus ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Checking property access...
            </div>
          ) : !initialized ? (
            <form onSubmit={handleSetup} className="space-y-5">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
                Welcome! Set a password for <strong>General Manager</strong> (required) to lock your property system. You can also set passwords for the other three roles now or update them anytime in <strong>Settings</strong>.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {roles.map((r) => {
                  const Icon = ROLE_ICONS[r.id];
                  const isGM = r.id === 'GENERAL_MANAGER';
                  return (
                    <div key={r.id} className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                        <Icon size={14} className="text-primary" />
                        {r.label}
                        {isGM && <span className="text-rose-500">*</span>}
                      </label>
                      <input
                        type="password"
                        required={isGM}
                        minLength={4}
                        placeholder={isGM ? 'Min 4 characters (required)' : 'Optional (set now or later)'}
                        value={setupPasswords[r.id]}
                        onChange={(e) =>
                          setSetupPasswords((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-primary outline-none text-sm"
                      />
                      <p className="text-[11px] text-slate-500 leading-snug">{r.description}</p>
                    </div>
                  );
                })}
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold text-sm transition-colors disabled:opacity-50"
              >
                {submitting ? 'Saving passwords...' : 'Save Passwords & Enter PMS'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-6">
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-3">Select Staff Role</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {roles.map((r) => {
                    const Icon = ROLE_ICONS[r.id];
                    const active = selectedRole === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setSelectedRole(r.id);
                          setError(null);
                        }}
                        className={`p-4 rounded-xl border text-left transition-all ${
                          active
                            ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                            <Icon size={16} className={active ? 'text-primary' : 'text-slate-400'} />
                            {r.label}
                          </span>
                          {!r.hasPassword && (
                            <span className="text-[10px] font-medium text-amber-700">Not set</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1.5 leading-snug">{r.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  {roles.find((r) => r.id === selectedRole)?.label} Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoFocus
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
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !password}
                className="w-full h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Lock size={15} />
                {submitting ? 'Verifying...' : `Sign in as ${roles.find((r) => r.id === selectedRole)?.label}`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
