import React, { useState } from 'react';
import { X, UploadCloud, FileCheck2 } from 'lucide-react';
import { api } from '../api/client';

export default function UploadModal({ onClose, onUploaded }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!file) {
      setError('Please select a file to upload.');
      return;
    }

    setError('');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (title.trim()) formData.append('title', title.trim());
      if (description.trim()) formData.append('description', description.trim());

      await api.uploadDocument(formData);
      onUploaded();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-warm-300 shadow-xl overflow-hidden">
        <div className="bg-vault-emerald px-6 py-4 flex items-center justify-between text-warm-50">
          <div>
            <h3 className="text-lg font-bold">Upload Private Document</h3>
            <p className="text-xs text-emerald-100/80">
              Stored privately in MongoDB GridFS (10 MB max)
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <label className="block border-2 border-dashed border-warm-300 hover:border-vault-emerald rounded-xl p-6 text-center cursor-pointer bg-warm-50 transition">
            <input
              type="file"
              className="hidden"
              accept=".pdf,.txt,.csv,.json,.png,.jpg,.jpeg,.webp,.docx,.xlsx"
              onChange={(e) => {
                const selected = e.target.files?.[0] || null;
                setFile(selected);
                if (selected && !title) {
                  setTitle(selected.name.replace(/\.[^.]+$/, ''));
                }
              }}
            />
            {file ? (
              <div className="flex flex-col items-center gap-1.5">
                <FileCheck2 className="w-8 h-8 text-vault-emerald" />
                <span className="text-sm font-semibold text-slate-800">{file.name}</span>
                <span className="text-xs text-slate-500">
                  {(file.size / 1024).toFixed(1)} KB
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <UploadCloud className="w-8 h-8 text-vault-gold" />
                <span className="text-sm font-semibold text-slate-700">
                  Click to choose a file
                </span>
                <span className="text-xs text-slate-500">
                  PDF, TXT, CSV, JSON, PNG, JPEG, WEBP, DOCX, XLSX
                </span>
              </div>
            )}
          </label>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Document Title
            </label>
            <input
              type="text"
              maxLength={150}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Q4 Architecture Specification"
              className="w-full px-3.5 py-2.5 rounded-xl border border-warm-300 bg-warm-50 text-sm focus:outline-none focus:ring-2 focus:ring-vault-emerald/30 focus:border-vault-emerald"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Description (Optional)
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief summary or classification note..."
              className="w-full px-3.5 py-2 rounded-xl border border-warm-300 bg-warm-50 text-sm focus:outline-none focus:ring-2 focus:ring-vault-emerald/30 focus:border-vault-emerald"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-warm-300 text-sm font-medium text-slate-700 hover:bg-warm-100 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="px-5 py-2 rounded-xl bg-vault-emerald hover:bg-vault-emeraldHover text-white text-sm font-semibold transition disabled:opacity-60"
            >
              {uploading ? 'Encrypting & Storing...' : 'Upload to Vault'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
