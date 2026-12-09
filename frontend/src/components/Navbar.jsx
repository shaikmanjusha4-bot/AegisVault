import React from 'react';
import { Shield, LogOut, FileText, ScrollText, Crown } from 'lucide-react';

export default function Navbar({ user, activeTab, onTabChange, onLogout }) {
  return (
    <header className="sticky top-0 z-30 bg-warm-50/95 backdrop-blur border-b border-warm-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-vault-emerald flex items-center justify-center border border-vault-goldBright/40 shadow-sm">
            <Shield className="w-5 h-5 text-vault-goldBright" />
          </div>
          <div>
            <span className="font-bold text-slate-900 tracking-tight text-lg">AegisVault</span>
            <span className="hidden sm:inline-block ml-2 text-[11px] font-medium px-2 py-0.5 rounded-full bg-vault-goldSoft text-vault-gold border border-vault-gold/25">
              Private GridFS
            </span>
          </div>
        </div>

        <nav className="flex items-center gap-1 bg-warm-100 p-1 rounded-xl border border-warm-200">
          <button
            type="button"
            onClick={() => onTabChange('vault')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
              activeTab === 'vault'
                ? 'bg-vault-emerald text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Documents</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('audit')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
              activeTab === 'audit'
                ? 'bg-vault-emerald text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ScrollText className="w-4 h-4" />
            <span>Audit Ledger</span>
          </button>
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex flex-col items-end">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold text-slate-800">{user.name}</span>
              {user.role === 'admin' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-vault-goldSoft text-vault-gold border border-vault-gold/30">
                  <Crown className="w-3 h-3" /> Admin
                </span>
              )}
            </div>
            <span className="text-xs text-slate-500">{user.email}</span>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-warm-300 bg-white hover:bg-warm-100 text-slate-700 text-sm font-medium transition"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
