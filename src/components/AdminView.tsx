import React, { useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Building2,
  Check,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  Stethoscope,
  Upload,
  UploadCloud,
} from 'lucide-react';
import { ActiveView, AppState } from '../types';
import { isSupabaseConfigured, supabase, supabaseHost } from '../lib/supabase';
import { SyncStatusInfo } from '../store/supabaseSync';
import { downloadFile, formatKsh } from '../utils/format';
import { SUPABASE_LOCKDOWN_RLS_SQL } from '../utils/supabaseSchema';

interface AdminViewProps {
  state: AppState;
  selectedYear: number;
  adminUser: User | null;
  authLoading: boolean;
  syncInfo: SyncStatusInfo;
  onSyncNow: () => void;
  onPushLocalToRemote: () => void;
  onRunDiagnostics: () => void;
  onImportState: (nextState: AppState) => void;
  onResetState: () => void;
  onNavigate: (view: ActiveView) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  state,
  selectedYear,
  adminUser,
  authLoading,
  syncInfo,
  onSyncNow,
  onPushLocalToRemote,
  onRunDiagnostics,
  onImportState,
  onResetState,
  onNavigate,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);

  // Sign-in form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  // Admin panel controls state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const summary = useMemo(() => {
    const totalTenants = state.owners.reduce((sum, o) => sum + o.tenants.length, 0);
    const allPayments = Object.values(state.payments);
    const receiptsCount = allPayments.filter((p) => p.mpesaCode?.trim()).length;
    const yearCollected = allPayments
      .filter((p) => p.year === selectedYear)
      .reduce((sum, p) => sum + (Number(p.paidAmount) || 0), 0);
    return {
      properties: state.properties.length,
      owners: state.owners.length,
      tenants: totalTenants,
      receiptsCount,
      yearCollected,
    };
  }, [state, selectedYear]);

  const showNotice = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!supabase) {
      setAuthError('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY first.');
      return;
    }
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setAuthError('Enter both your admin email and password.');
      return;
    }
    setSigningIn(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) {
        setAuthError(error.message || 'Invalid email or password.');
        return;
      }
      setPassword('');
    } catch {
      setAuthError('Could not reach Supabase Auth. Check your connection and try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setConfirmReset(false);
    setNewPassword('');
    setConfirmPassword('');
    setFeedback(null);
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (newPassword.length < 8) {
      showNotice('err', 'New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showNotice('err', 'Passwords do not match.');
      return;
    }
    setUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        showNotice('err', error.message || 'Could not update password.');
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      showNotice('ok', 'Admin password updated in Supabase Auth.');
    } catch {
      showNotice('err', 'Failed to reach Supabase Auth.');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleCopyLockdownSql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_LOCKDOWN_RLS_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      showNotice('err', 'Could not copy automatically — please download the .sql file.');
    }
  };

  const handleDownloadLockdownSql = () => {
    downloadFile(
      'suqomuqo-lockdown-rls.sql',
      SUPABASE_LOCKDOWN_RLS_SQL,
      'text/sql;charset=utf-8;'
    );
    showNotice('ok', 'Hardened RLS SQL script downloaded.');
  };

  const handleExportJson = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(
      `suqomuqo-admin-backup-${stamp}.json`,
      JSON.stringify(state, null, 2),
      'application/json'
    );
    showNotice('ok', 'Full JSON backup downloaded.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppState;
        if (!parsed || !Array.isArray(parsed.owners) || !Array.isArray(parsed.properties)) {
          showNotice('err', 'Invalid backup file format.');
          return;
        }
        onImportState(parsed);
        showNotice('ok', 'Backup restored and synced.');
      } catch {
        showNotice('err', 'Could not parse JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  if (authLoading) {
    return (
      <div className="max-w-md mx-auto py-16 text-center text-sm text-slate-500">
        Checking admin session…
      </div>
    );
  }

  if (!adminUser) {
    return (
      <div className="max-w-lg mx-auto py-6 sm:py-10 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="bg-[#0F2A1D] text-white px-6 py-6 sm:px-8">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-emerald-300">
              <Lock className="w-3.5 h-3.5" />
              Restricted Access
            </div>
            <h1 className="text-2xl font-bold tracking-tight mt-2">
              Admin Sign In
            </h1>
            <p className="text-sm text-emerald-100/80 mt-1">
              Sign in with your Supabase Auth administrator account to access database controls, security policies, and backups for {state.companyName}.
            </p>
          </div>

          <form onSubmit={handleSignIn} className="p-6 sm:p-8 space-y-4">
            {!isSupabaseConfigured && (
              <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 leading-relaxed">
                Supabase environment variables (<code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>) are not configured in this build yet.
              </div>
            )}

            {authError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 leading-relaxed">
                {authError}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Admin Email
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@suqomuqo.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/30 focus:border-[#166534]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/30 focus:border-[#166534]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={signingIn || !isSupabaseConfigured}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              {signingIn ? 'Verifying…' : 'Sign In to Admin Section'}
            </button>
          </form>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            First-Time Admin Account Setup
          </div>
          <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>
              Open your Supabase project{supabaseHost ? ` (${supabaseHost})` : ''} and go to{' '}
              <strong className="text-slate-900">Authentication → Users → Add user → Create new user</strong>.
            </li>
            <li>
              Enter your admin email, set your chosen password, check{' '}
              <strong className="text-slate-900">Auto Confirm User</strong>, and click <strong className="text-slate-900">Create user</strong>.
            </li>
            <li>
              Under <strong className="text-slate-900">Authentication → Sign In / Providers</strong>, turn off{' '}
              <strong className="text-slate-900">Allow new users to sign up</strong> so only you control admin access.
            </li>
          </ol>
          <p className="text-[11px] text-slate-500 pt-1">
            Credentials are verified directly by Supabase Auth over HTTPS — no password is stored inside this app’s code or browser storage.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="bg-[#0F2A1D] text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
            <ShieldCheck className="w-4 h-4" />
            Admin Control Center
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
            {state.companyName}
          </h1>
          <p className="text-sm text-emerald-100/80 mt-1">
            Signed in as <span className="font-mono text-white">{adminUser.email}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      {feedback && (
        <div
          className={`text-sm rounded-lg px-4 py-2.5 border ${
            feedback.kind === 'ok'
              ? 'text-[#15803D] bg-emerald-50 border-emerald-200'
              : 'text-red-700 bg-red-50 border-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Portfolio Audit Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Properties
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.properties}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Container Owners
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.owners}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Tenant Slots
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.tenants}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            M-Pesa Receipts
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.receiptsCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {selectedYear} Collected
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#14532D] mt-1.5">
            {formatKsh(summary.yearCollected)}
          </div>
        </div>
      </div>

      {/* Quick Admin Shortcuts */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Quick Admin Navigation</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('properties')}
            className="flex items-center gap-3 px-4 py-3 text-left text-sm font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
          >
            <Building2 className="w-4 h-4 text-[#166534] shrink-0" />
            <span>Manage Properties</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="flex items-center gap-3 px-4 py-3 text-left text-sm font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
          >
            <Settings className="w-4 h-4 text-[#166534] shrink-0" />
            <span>Terms & Settings</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="flex items-center gap-3 px-4 py-3 text-left text-sm font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
          >
            <FileText className="w-4 h-4 text-[#166534] shrink-0" />
            <span>PDF Ledger Reports</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('receipts')}
            className="flex items-center gap-3 px-4 py-3 text-left text-sm font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
          >
            <ReceiptText className="w-4 h-4 text-[#166534] shrink-0" />
            <span>M-Pesa Receipts</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Database Sync & Backup Controls */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#166534]" />
            <h2 className="text-sm font-semibold text-slate-900">
              Database Sync & Backups
            </h2>
          </div>
          <div className="text-xs text-slate-600 space-y-1 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div className="flex justify-between gap-2">
              <span>Project</span>
              <span className="font-mono text-slate-900 truncate">{supabaseHost || 'Not configured'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Sync status</span>
              <span className="font-mono font-semibold text-slate-900">{syncInfo.status}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Realtime channel</span>
              <span className="font-mono text-slate-900">{syncInfo.realtimeState}</span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                onSyncNow();
                showNotice('ok', 'Sync requested from Supabase.');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sync Now
            </button>
            <button
              type="button"
              onClick={() => {
                onPushLocalToRemote();
                showNotice('ok', 'Pushing local snapshot to Supabase.');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              Push All
            </button>
            <button
              type="button"
              onClick={onRunDiagnostics}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              Test Tables
            </button>
          </div>
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON Backup
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              <Upload className="w-3.5 h-3.5" />
              Restore Backup
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>

        {/* Change Admin Password */}
        <form
          onSubmit={handleUpdatePassword}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#166534]" />
            <h2 className="text-sm font-semibold text-slate-900">
              Change Admin Password
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Updates the password for <span className="font-mono text-slate-700">{adminUser.email}</span> directly inside Supabase Auth.
          </p>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                New Password (min 8 characters)
              </label>
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={updatingPassword}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg disabled:opacity-60"
          >
            {updatingPassword ? 'Updating…' : 'Update Password'}
          </button>
        </form>
      </div>

      {/* Authenticated-Only RLS Lockdown SQL */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Lock Down Supabase Tables to Signed-In Admins
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              Once you verify Admin sign-in works above and disable public sign-ups in Supabase Auth, run this SQL in Supabase SQL Editor to revoke public <code className="font-mono text-slate-700">anon</code> access so only your signed-in Admin session can read or update rent records.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyLockdownSql}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              {copiedSql ? (
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedSql ? 'Copied SQL' : 'Copy SQL'}
            </button>
            <button
              type="button"
              onClick={handleDownloadLockdownSql}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download .sql
            </button>
          </div>
        </div>
        <pre className="max-h-52 overflow-auto text-[11px] leading-relaxed font-mono bg-slate-950 text-slate-200 p-4 rounded-lg border border-slate-800">
          {SUPABASE_LOCKDOWN_RLS_SQL}
        </pre>
      </div>

      {/* Danger Zone */}
      <div className="bg-white border border-red-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-red-900">
            Reset Local Browser Cache
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Resets this browser’s local copy back to defaults without deleting records in Supabase. Use <strong>Sync Now</strong> afterwards to reload from the database.
          </p>
        </div>
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 border border-red-300 hover:bg-red-50 rounded-lg whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Local Data
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onResetState();
                setConfirmReset(false);
                showNotice('ok', 'Local browser data reset.');
              }}
              className="px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
            >
              Confirm Reset
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
