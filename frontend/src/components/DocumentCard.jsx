import React from 'react';
import {
  FileText,
  Eye,
  Download,
  Share2,
  Trash2,
  ScrollText,
  Lock,
} from 'lucide-react';

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const BADGE_STYLES = {
  OWNER: 'bg-vault-emeraldLight text-vault-emerald border-emerald-200',
  ADMIN: 'bg-vault-goldSoft text-vault-gold border-vault-gold/30',
  DOWNLOAD: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  VIEW: 'bg-amber-50 text-amber-800 border-amber-200',
};

export default function DocumentCard({
  doc,
  onPreview,
  onDownload,
  onShare,
  onAudit,
  onDelete,
}) {
  const canManage = doc.accessLevel === 'OWNER' || doc.accessLevel === 'ADMIN';
  const canDownloadFile = canManage || doc.accessLevel === 'DOWNLOAD';

  return (
    <div className="bg-white rounded-2xl border border-warm-300 hover:border-vault-gold/60 transition shadow-sm p-5 flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-vault-emeraldLight border border-emerald-200 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-vault-emerald" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-900 truncate" title={doc.title}>
                {doc.title}
              </h3>
              <p className="text-xs text-slate-500 truncate" title={doc.originalFilename}>
                {doc.originalFilename} · {formatBytes(doc.sizeBytes)}
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
              BADGE_STYLES[doc.accessLevel] || 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {doc.accessLevel}
          </span>
        </div>

        {doc.description && (
          <p className="text-xs text-slate-600 line-clamp-2 mb-3">{doc.description}</p>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
          {doc.owner && (
            <span>
              Owner: <strong className="text-slate-700">{doc.owner.name}</strong>
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-mono" title={`SHA-256: ${doc.sha256Checksum}`}>
            <Lock className="w-3 h-3 text-vault-gold" />
            {doc.sha256Checksum?.slice(0, 10)}…
          </span>
        </div>
      </div>

      <div className="pt-3 border-t border-warm-200 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onPreview(doc)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-vault-emerald text-white hover:bg-vault-emeraldHover text-xs font-semibold transition"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>View</span>
        </button>

        {canDownloadFile && (
          <button
            type="button"
            onClick={() => onDownload(doc)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-warm-300 bg-warm-50 hover:bg-warm-200 text-slate-700 text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>
        )}

        {canManage && (
          <>
            <button
              type="button"
              onClick={() => onShare(doc)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-vault-gold/40 bg-vault-goldSoft hover:bg-amber-100/70 text-vault-gold text-xs font-semibold transition"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={() => onAudit(doc)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-warm-300 hover:bg-warm-100 text-slate-600 text-xs font-medium transition"
              title="View document audit logs"
            >
              <ScrollText className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(doc)}
              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 text-xs font-medium transition"
              title="Delete document"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
