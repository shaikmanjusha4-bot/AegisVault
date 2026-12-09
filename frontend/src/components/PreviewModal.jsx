import React, { useEffect, useState } from 'react';
import { X, ShieldAlert, Download } from 'lucide-react';
import { fetchProtectedBlob } from '../api/client';

export default function PreviewModal({ doc, onClose, onDownload, onAccessDenied }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [blobUrl, setBlobUrl] = useState('');
  const [textContent, setTextContent] = useState('');
  const [mimeType, setMimeType] = useState(doc.mimeType);

  const canDownloadFile = ['OWNER', 'ADMIN', 'DOWNLOAD'].includes(doc.accessLevel);
  const isInlineSupported =
    doc.mimeType?.startsWith('text/') ||
    doc.mimeType === 'application/json' ||
    doc.mimeType?.startsWith('image/') ||
    doc.mimeType === 'application/pdf';

  useEffect(() => {
    let active = true;
    let createdUrl = '';

    async function loadPreview() {
      if (!canDownloadFile && !isInlineSupported) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      try {
        const { blob, contentType } = await fetchProtectedBlob(`/documents/${doc.id}/view`);
        if (!active) return;

        setMimeType(contentType || doc.mimeType);

        if (
          contentType.startsWith('text/') ||
          contentType.includes('application/json')
        ) {
          const text = await blob.text();
          if (active) setTextContent(text);
        } else {
          createdUrl = URL.createObjectURL(blob);
          if (active) setBlobUrl(createdUrl);
        }
      } catch (err) {
        if (!active) return;
        setError(err.message);
        if (err.status === 403 && onAccessDenied) {
          onAccessDenied();
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadPreview();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [doc.id, doc.mimeType, canDownloadFile, isInlineSupported, onAccessDenied]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-warm-300 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="bg-vault-emerald px-6 py-4 flex items-center justify-between text-warm-50 shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg font-bold truncate">{doc.title}</h3>
            <p className="text-xs text-emerald-100/80 truncate">
              {doc.originalFilename} · Permission: {doc.accessLevel}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canDownloadFile && !error && (
              <button
                type="button"
                onClick={() => onDownload(doc)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-vault-goldBright text-slate-900 text-xs font-bold hover:bg-amber-400 transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-emerald-800/70 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div
          className="flex-1 overflow-auto p-6 bg-warm-50 flex items-center justify-center min-h-[320px]"
          onContextMenu={(e) => {
            if (!canDownloadFile) e.preventDefault();
          }}
        >
          {loading ? (
            <p className="text-sm text-slate-500">Verifying server-side permissions &amp; streaming...</p>
          ) : error ? (
            <div className="max-w-md text-center space-y-3 bg-white p-6 rounded-2xl border border-red-200">
              <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
              <h4 className="font-bold text-slate-900">Access Denied</h4>
              <p className="text-sm text-red-700">{error}</p>
            </div>
          ) : textContent !== '' ? (
            <pre
              className={`w-full h-full max-h-[65vh] overflow-auto bg-white border border-warm-300 rounded-xl p-5 text-xs sm:text-sm font-mono text-slate-800 whitespace-pre-wrap ${
                !canDownloadFile ? 'select-none' : ''
              }`}
            >
              {textContent}
            </pre>
          ) : mimeType.startsWith('image/') && blobUrl ? (
            <img
              src={blobUrl}
              alt={doc.title}
              draggable={canDownloadFile}
              className={`max-h-[68vh] rounded-xl border border-warm-300 shadow-sm object-contain ${
                !canDownloadFile ? 'select-none' : ''
              }`}
            />
          ) : mimeType === 'application/pdf' && blobUrl ? (
            <iframe
              src={!canDownloadFile ? `${blobUrl}#toolbar=0&navpanes=0&scrollbar=1` : blobUrl}
              title={doc.title}
              className="w-full h-[68vh] rounded-xl border border-warm-300 bg-white"
            />
          ) : (
            <div className="text-center space-y-2 bg-white p-6 rounded-2xl border border-warm-300">
              <p className="text-sm font-semibold text-slate-800">
                Inline browser preview is not supported for {mimeType}.
              </p>
              <p className="text-xs text-slate-500">
                {canDownloadFile
                  ? 'Use the Download button above to open this document locally.'
                  : 'You currently have VIEW-only permission for this file format.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
