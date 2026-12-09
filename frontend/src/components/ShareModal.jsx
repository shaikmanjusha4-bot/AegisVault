import React, { useEffect, useState, useCallback } from 'react';
import { X, UserPlus, ShieldAlert, Ban } from 'lucide-react';
import { api } from '../api/client';

export default function ShareModal({ doc, onClose }) {
  const [shares, setShares] = useState([]);
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState('VIEW');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadShares = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.listShares(doc.id);
      setShares(data.shares);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [doc.id]);

  useEffect(() => {
    loadShares();
  }, [loadShares]);

  async function handleGrant(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      await api.grantShare(doc.id, { email, permission });
      setEmail('');
      setFeedback(`Granted ${permission} access.`);
      await loadShares();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke(recipientId, recipientEmail) {
    setError('');
    setFeedback('');
    try {
      await api.revokeShare(doc.id, recipientId);
      setFeedback(`Immediately revoked access for ${recipientEmail}.`);
      await loadShares();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl bg-white rounded-2xl border border-warm-300 shadow-xl overflow-hidden">
        <div className="bg-vault-emerald px-6 py-4 flex items-center justify-between text-warm-50">
          <div className="min-w-0">
            <h3 className="text-lg font-bold truncate">Manage Access — {doc.title}</h3>
            <p className="text-xs text-emerald-100/80">
              Permissions are verified in MongoDB on every request.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-emerald-800/70 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {feedback && (
            <div className="rounded-xl bg-vault-emeraldLight border border-emerald-200 px-4 py-3 text-sm text-vault-emerald">
              {feedback}
            </div>
          )}

          <form onSubmit={handleGrant} className="space-y-3">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Share with Registered User
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-warm-300 bg-warm-50 text-sm focus:outline-none focus:ring-2 focus:ring-vault-emerald/30 focus:border-vault-emerald"
              />
              <select
                value={permission}
                onChange={(e) => setPermission(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-warm-300 bg-warm-50 text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-vault-emerald/30"
              >
                <option value="VIEW">VIEW only</option>
                <option value="DOWNLOAD">VIEW &amp; DOWNLOAD</option>
              </select>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-vault-emerald hover:bg-vault-emeraldHover text-white text-sm font-semibold transition disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                <span>{submitting ? 'Saving...' : 'Share'}</span>
              </button>
            </div>
          </form>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-3">
              Active Recipients ({shares.length})
            </h4>

            {loading ? (
              <p className="text-sm text-slate-500 py-4 text-center">Loading active shares...</p>
            ) : shares.length === 0 ? (
              <div className="rounded-xl bg-warm-50 border border-warm-200 p-4 text-sm text-slate-500 text-center">
                No active shares. Only the owner and admins can currently access this file.
              </div>
            ) : (
              <div className="divide-y divide-warm-200 border border-warm-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                {shares.map((s) => (
                  <div
                    key={s.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 bg-white"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">
                        {s.recipient?.name || 'User'}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{s.recipient?.email}</p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          s.permission === 'DOWNLOAD'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {s.permission}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRevoke(s.recipient.id, s.recipient.email)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold transition"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Revoke</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
