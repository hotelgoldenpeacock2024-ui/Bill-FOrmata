import React, { useEffect, useState } from 'react';
import { ShieldCheck, KeyRound, CheckCircle2 } from 'lucide-react';
import { StaffRole, StaffRoleInfo, StaffUser } from './types';
import { apiFetch } from '../utils/apiFetch';

interface StaffAccessPanelProps {
  currentUser: StaffUser;
}

export const StaffAccessPanel: React.FC<StaffAccessPanelProps> = ({ currentUser }) => {
  const [roles, setRoles] = useState<StaffRoleInfo[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingRole, setSavingRole] = useState<StaffRole | null>(null);
  const [savedRole, setSavedRole] = useState<StaffRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRoles = async () => {
    try {
      const res = await fetch('/api/auth/status');
      const data = await res.json();
      if (Array.isArray(data.roles)) setRoles(data.roles);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadRoles();
  }, []);

  const canEditRole = (role: StaffRole) => {
    if (currentUser.role === 'GENERAL_MANAGER') return true;
    if (currentUser.role === 'MANAGER') return role === 'FRONT_OFFICE' || role === 'HOUSE_KEEPING';
    return false;
  };

  const handleSave = async (role: StaffRole) => {
    const newPassword = (drafts[role] || '').trim();
    if (newPassword.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    setSavingRole(role);
    setError(null);
    setSavedRole(null);
    try {
      const res = await apiFetch('/api/auth/passwords', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update password.');
      setDrafts((prev) => ({ ...prev, [role]: '' }));
      setSavedRole(role);
      await loadRoles();
      setTimeout(() => setSavedRole((cur) => (cur === role ? null : cur)), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to update password.');
    } finally {
      setSavingRole(null);
    }
  };

  return (
    <div className="bg-white rounded-xl p-6 border border-slate-200 space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="text-primary" size={20} />
        <h3 className="text-xl font-semibold">Staff Role Passwords</h3>
      </div>
      <p className="text-xs text-slate-500">
        Passwords are stored securely as salted hashes on the server. Leave blank if you do not want to change a role's password.
      </p>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {roles.map((r) => {
          const editable = canEditRole(r.id) && !r.managedByEnv;
          return (
            <div key={r.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{r.label}</p>
                  <p className="text-[11px] text-slate-500">{r.description}</p>
                </div>
                <span
                  className={`text-[11px] font-medium shrink-0 ${
                    r.hasPassword ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {r.managedByEnv ? 'Server env' : r.hasPassword ? 'Protected' : 'Not set'}
                </span>
              </div>

              {editable && (
                <div className="flex items-center gap-2 pt-1">
                  <div className="relative flex-1">
                    <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      placeholder="New password (min 4 chars)"
                      value={drafts[r.id] || ''}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm outline-none focus:border-primary"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingRole === r.id || !(drafts[r.id] || '').trim()}
                    onClick={() => handleSave(r.id)}
                    className="h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
                  >
                    {savedRole === r.id ? (
                      <>
                        <CheckCircle2 size={14} /> Saved
                      </>
                    ) : savingRole === r.id ? (
                      'Saving...'
                    ) : (
                      'Update'
                    )}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
