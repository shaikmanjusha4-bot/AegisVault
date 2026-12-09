import React, { useState } from 'react';
import { Shield, Lock, Mail, User as UserIcon, ArrowRight, CheckCircle2 } from 'lucide-react';
import { api } from '../api/client';

export default function AuthView({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ name, email, password });
      onAuthenticated(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-warm-100 flex flex-col lg:flex-row">
      {/* Left Emerald Brand & Security Architecture Panel */}
      <div className="lg:w-5/12 bg-vault-emerald text-warm-50 p-8 sm:p-12 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-emerald-800/40 blur-2xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-vault-gold/15 blur-2xl pointer-events-none" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-3 mb-10">
            <div className="w-11 h-11 rounded-xl bg-emerald-900/90 border border-vault-goldBright/40 flex items-center justify-center shadow-lg">
              <Shield className="w-6 h-6 text-vault-goldBright" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-warm-50">AegisVault</span>
              <p className="text-xs text-emerald-200/80 tracking-wide uppercase">
                Zero-Trust Document Vault
              </p>
            </div>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold leading-tight text-warm-50 mb-4">
            Private document sharing with{' '}
            <span className="text-vault-goldBright">server-enforced</span> control.
          </h1>
          <p className="text-emerald-100/85 text-sm sm:text-base leading-relaxed max-w-md">
            Every file stays inside private GridFS storage. No public URLs, instant permission
            revocation, and a tamper-evident SHA-256 audit ledger.
          </p>
        </div>

        <div className="relative z-10 mt-10 space-y-3 border-t border-emerald-800/80 pt-6">
          {[
            'Private GridFS storage — zero public file links',
            'Least-privilege VIEW vs DOWNLOAD enforcement',
            'Instant revocation verified per request in MongoDB',
            'Append-only SHA-256 hash-chained audit logs',
          ].map((item) => (
            <div key={item} className="flex items-center gap-2.5 text-sm text-emerald-100/90">
              <CheckCircle2 className="w-4 h-4 text-vault-goldBright shrink-0" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right Auth Form Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white rounded-2xl border border-warm-300 shadow-sm p-8">
          <div className="flex rounded-xl bg-warm-100 p-1 mb-7 border border-warm-200">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                mode === 'login'
                  ? 'bg-vault-emerald text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                mode === 'register'
                  ? 'bg-vault-emerald text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Account
            </button>
          </div>

          <h2 className="text-2xl font-bold text-slate-900 mb-1">
            {mode === 'login' ? 'Welcome back' : 'Open your private vault'}
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            {mode === 'login'
              ? 'Sign in with your verified AegisVault credentials.'
              : 'Passwords are hashed with bcrypt and stored in HttpOnly sessions.'}
          </p>

          {error && (
            <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-warm-300 bg-warm-50 text-sm focus:outline-none focus:ring-2 focus:ring-vault-emerald/30 focus:border-vault-emerald"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-warm-300 bg-warm-50 text-sm focus:outline-none focus:ring-2 focus:ring-vault-emerald/30 focus:border-vault-emerald"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'At least 8 characters' : '••••••••'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-warm-300 bg-warm-50 text-sm focus:outline-none focus:ring-2 focus:ring-vault-emerald/30 focus:border-vault-emerald"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-2.5 px-4 rounded-xl bg-vault-emerald hover:bg-vault-emeraldHover text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 shadow-sm"
            >
              <span>
                {loading
                  ? 'Securing session...'
                  : mode === 'login'
                  ? 'Sign In to Vault'
                  : 'Create Vault Account'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
