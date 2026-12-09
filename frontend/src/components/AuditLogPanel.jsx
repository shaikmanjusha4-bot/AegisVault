import React, { useEffect, useState, useCallback } from 'react';
import { ShieldCheck, ShieldAlert, RefreshCw, ArrowLeft } from 'lucide-react';
import { api } from '../api/client';

const OUTCOME_STYLES = {
  SUCCESS: 'bg-vault-emeraldLight text-vault-emerald border-emerald-200',
  DENIED: 'bg-red-50 text-red-700 border-red-200',
  FAILURE: 'bg-amber-50 text-amber-800 border-amber-200',
};

export default function AuditLogPanel({ selectedDoc, onClearDoc }) {
  const [logs, setLogs] = useState([]);
  const [integrity, setIntegrity] = useState(null);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = selectedDoc
        ? await api.listDocumentAuditLogs(selectedDoc.id)
        : await api.listAuditLogs(actionFilter);
      setLogs(data.logs);
      setIntegrity(data.integrity);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedDoc, actionFilter]);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            {selectedDoc && (
              <button
                type="button"
                onClick={onClearDoc}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-warm-300 bg-white hover:bg-warm-100 text-xs font-semibold text-slate-700"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>All My Logs</span>
              </button>
            )}
            <h2 className="text-xl font-bold text-slate-900">
              {selectedDoc ? `Audit Trail: ${selectedDoc.title}` : 'Hash-Chained Audit Ledger'}
            </h2>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Append-only SHA-256 ledger visible strictly to document owners and admins.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {!selectedDoc && (
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-warm-300 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-vault-emerald/30"
            >
              <option value="">All Actions</option>
              <option value="DOC_UPLOAD">DOC_UPLOAD</option>
              <option value="DOC_VIEW">DOC_VIEW</option>
              <option value="DOC_DOWNLOAD">DOC_DOWNLOAD</option>
              <option value="DOC_DELETE">DOC_DELETE</option>
              <option value="DOC_ACCESS_DENIED">DOC_ACCESS_DENIED</option>
              <option value="SHARE_GRANT">SHARE_GRANT</option>
              <option value="SHARE_REVOKE">SHARE_REVOKE</option>
              <option value="SHARE_DENIED">SHARE_DENIED</option>
            </select>
          )}
          <button
            type="button"
            onClick={loadAudit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-warm-300 bg-white hover:bg-warm-100 text-sm font-medium text-slate-700 transition"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Verify &amp; Refresh</span>
          </button>
        </div>
      </div>

      {/* Hash Chain Integrity Banner */}
      {integrity && (
        <div
          className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            integrity.valid
              ? 'bg-vault-emeraldLight/70 border-emerald-200'
              : 'bg-red-50 border-red-200'
          }`}
        >
          <div className="flex items-center gap-3">
            {integrity.valid ? (
              <ShieldCheck className="w-6 h-6 text-vault-emerald shrink-0" />
            ) : (
              <ShieldAlert className="w-6 h-6 text-red-600 shrink-0" />
            )}
            <div>
              <p
                className={`text-sm font-bold ${
                  integrity.valid ? 'text-vault-emerald' : 'text-red-800'
                }`}
              >
                {integrity.valid
                  ? `Chain Integrity Verified (${integrity.totalEntries} immutable entries)`
                  : `Tampering Detected at Sequence #${integrity.brokenAtSequence}`}
              </p>
              <p className="text-xs text-slate-600 font-mono truncate max-w-xl">
                {integrity.valid
                  ? `Head SHA-256: ${integrity.headHash}`
                  : integrity.reason}
              </p>
            </div>
          </div>
          <span className="self-start sm:self-center px-3 py-1 rounded-full text-xs font-semibold bg-vault-goldSoft text-vault-gold border border-vault-gold/30">
            SHA-256 Linked
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-warm-300 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-warm-100 border-b border-warm-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Outcome</th>
                <th className="py-3 px-4">Document / Details</th>
                <th className="py-3 px-4">Entry Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-warm-200 text-xs sm:text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Verifying SHA-256 audit chain...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No audit entries found for your owned documents yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-warm-50 transition">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">
                      #{log.sequence}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-800">
                      {log.actorEmail}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-vault-emerald">
                      {log.action}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          OUTCOME_STYLES[log.outcome] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {log.outcome}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                      {log.documentTitle && (
                        <span className="font-semibold text-slate-800 block truncate">
                          {log.documentTitle}
                        </span>
                      )}
                      <span>{log.details}</span>
                      {log.targetEmail && (
                        <span className="text-slate-500 block">
                          Target: {log.targetEmail}
                        </span>
                      )}
                    </td>
                    <td
                      className="py-3 px-4 font-mono text-[11px] text-slate-500"
                      title={`prevHash: ${log.prevHash}\nentryHash: ${log.entryHash}`}
                    >
                      {log.entryHash.slice(0, 14)}…
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
