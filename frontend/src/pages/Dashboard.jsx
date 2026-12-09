import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, FolderLock, Users, Crown } from 'lucide-react';
import { api, fetchProtectedBlob } from '../api/client';
import Navbar from '../components/Navbar';
import DocumentCard from '../components/DocumentCard';
import UploadModal from '../components/UploadModal';
import ShareModal from '../components/ShareModal';
import PreviewModal from '../components/PreviewModal';
import AuditLogPanel from '../components/AuditLogPanel';

export default function Dashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('vault');
  const [owned, setOwned] = useState([]);
  const [shared, setShared] = useState([]);
  const [adminDocuments, setAdminDocuments] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [bannerError, setBannerError] = useState('');

  const [showUpload, setShowUpload] = useState(false);
  const [shareDoc, setShareDoc] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [auditDoc, setAuditDoc] = useState(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setBannerError('');
    try {
      const data = await api.listDocuments();
      setOwned(data.owned || []);
      setShared(data.shared || []);
      setAdminDocuments(data.adminDocuments || []);
    } catch (err) {
      setBannerError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  async function handleDownload(doc) {
    setBannerError('');
    try {
      const { blob } = await fetchProtectedBlob(`/api/documents/${doc.id}/download`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalFilename || 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setBannerError(err.message);
      if (err.status === 403) {
        loadDocuments();
      }
    }
  }

  async function handleDelete(doc) {
    if (!window.confirm(`Permanently delete "${doc.title}" from GridFS?`)) {
      return;
    }
    setBannerError('');
    try {
      await api.deleteDocument(doc.id);
      await loadDocuments();
    } catch (err) {
      setBannerError(err.message);
    }
  }

  function handleInspectAudit(doc) {
    setAuditDoc(doc);
    setActiveTab('audit');
  }

  const filterList = (items) => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.originalFilename.toLowerCase().includes(q) ||
        (d.description && d.description.toLowerCase().includes(q))
    );
  };

  const filteredOwned = filterList(owned);
  const filteredShared = filterList(shared);
  const filteredAdmin = filterList(adminDocuments);

  return (
    <div className="min-h-screen bg-warm-100 flex flex-col">
      <Navbar
        user={user}
        activeTab={activeTab}
        onTabChange={(tab) => {
          if (tab === 'vault') setAuditDoc(null);
          setActiveTab(tab);
        }}
        onLogout={onLogout}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {bannerError && (
          <div className="mb-6 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {bannerError}
          </div>
        )}

        {activeTab === 'audit' ? (
          <AuditLogPanel selectedDoc={auditDoc} onClearDoc={() => setAuditDoc(null)} />
        ) : (
          <div className="space-y-8">
            {/* Summary & Action Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  Private Document Vault
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                  Files are stored privately in MongoDB GridFS and authorized per request.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search vault documents..."
                    className="w-full sm:w-64 pl-10 pr-4 py-2 rounded-xl border border-warm-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-vault-emerald/30 focus:border-vault-emerald"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowUpload(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-vault-emerald hover:bg-vault-emeraldHover text-white text-sm font-semibold shadow-sm transition"
                >
                  <Plus className="w-4 h-4 text-vault-goldBright" />
                  <span>Upload Document</span>
                </button>
              </div>
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl border border-warm-300 p-4 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-vault-emeraldLight flex items-center justify-center">
                  <FolderLock className="w-5 h-5 text-vault-emerald" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Owned Documents</p>
                  <p className="text-xl font-bold text-slate-900">{owned.length}</p>
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-warm-300 p-4 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-vault-goldSoft flex items-center justify-center">
                  <Users className="w-5 h-5 text-vault-gold" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Shared With Me</p>
                  <p className="text-xl font-bold text-slate-900">{shared.length}</p>
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-warm-300 p-4 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center">
                  <Crown className="w-5 h-5 text-vault-emerald" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Account Role</p>
                  <p className="text-xl font-bold text-slate-900 capitalize">{user.role}</p>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Loading your vault...
              </div>
            ) : (
              <>
                {/* Owned Documents */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-slate-900">
                      My Owned Documents ({filteredOwned.length})
                    </h2>
                  </div>
                  {filteredOwned.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-warm-300 p-8 text-center text-sm text-slate-500">
                      {owned.length === 0
                        ? 'Your vault is empty. Upload a private document to get started.'
                        : 'No owned documents match your search.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {filteredOwned.map((doc) => (
                        <DocumentCard
                          key={doc.id}
                          doc={doc}
                          onPreview={setPreviewDoc}
                          onDownload={handleDownload}
                          onShare={setShareDoc}
                          onAudit={handleInspectAudit}
                          onDelete={handleDelete}
                        />
                      ))}
                    </div>
                  )}
                </section>

                {/* Shared Documents */}
                <section className="space-y-4">
                  <h2 className="text-lg font-bold text-slate-900">
                    Shared With Me ({filteredShared.length})
                  </h2>
                  {filteredShared.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-warm-300 p-8 text-center text-sm text-slate-500">
                      No documents are currently shared with your account.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {filteredShared.map((doc) => (
                        <DocumentCard
                          key={doc.id}
                          doc={doc}
                          onPreview={setPreviewDoc}
                          onDownload={handleDownload}
                          onShare={setShareDoc}
                          onAudit={handleInspectAudit}
                          onDelete={handleDelete}
                        />
                      ))}
                    </div>
                  )}
                </section>

                {/* Admin Vault Oversight Section */}
                {user.role === 'admin' && (
                  <section className="space-y-4">
                    <h2 className="text-lg font-bold text-slate-900">
                      Admin Oversight — Other Users&apos; Documents ({filteredAdmin.length})
                    </h2>
                    {filteredAdmin.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-warm-300 p-8 text-center text-sm text-slate-500">
                        No other documents in the vault.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {filteredAdmin.map((doc) => (
                          <DocumentCard
                            key={doc.id}
                            doc={doc}
                            onPreview={setPreviewDoc}
                            onDownload={handleDownload}
                            onShare={setShareDoc}
                            onAudit={handleInspectAudit}
                            onDelete={handleDelete}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {showUpload && (
        <UploadModal
          onClose={() => setShowUpload(false)}
          onUploaded={() => {
            setShowUpload(false);
            loadDocuments();
          }}
        />
      )}

      {shareDoc && (
        <ShareModal doc={shareDoc} onClose={() => setShareDoc(null)} />
      )}

      {previewDoc && (
        <PreviewModal
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onDownload={handleDownload}
          onAccessDenied={loadDocuments}
        />
      )}
    </div>
  );
}
