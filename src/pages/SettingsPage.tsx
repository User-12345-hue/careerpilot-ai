import { useState } from 'react';
import { Link } from 'react-router-dom';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../services/apiClient';

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const { notify } = useToast();
  const [token, setToken] = useState('');

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      await refreshUser();
      setToken('');
      notify('Email address verified.', 'success');
    } catch (err: any) {
      notify(err.message || 'Verification failed', 'error');
    }
  };

  return (
    <WorkspaceLayout title="Account Settings" breadcrumb="Account / Settings">
      <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-xl space-y-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Account Security</h2>
          <p className="text-xs text-slate-500 mt-1">
            Signed in as {user?.email} ({user?.role})
          </p>
          <p className="text-xs mt-2 font-medium text-slate-700">
            Email verification status:{' '}
            <span className={user?.emailVerified ? 'text-teal-700' : 'text-amber-700'}>
              {user?.emailVerified ? 'Verified' : 'Pending verification'}
            </span>
          </p>
        </div>

        {!user?.emailVerified && (
          <form onSubmit={handleVerifyEmail} className="pt-4 border-t border-slate-200 space-y-3">
            <label className="block text-xs font-medium text-slate-700">
              Verify Email Token (if issued during registration)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste verification token..."
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
              >
                Verify
              </button>
            </div>
          </form>
        )}

        <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>Need to rotate your password?</span>
          <Link to="/forgot-password" className="text-blue-700 font-medium hover:underline">
            Open Password Reset Workflow
          </Link>
        </div>
      </div>
    </WorkspaceLayout>
  );
}
