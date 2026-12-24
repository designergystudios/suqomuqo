import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, RefreshCw, Stethoscope, UploadCloud } from 'lucide-react';
import { SyncStatusInfo } from '../store/supabaseSync';
import { supabaseHost, supabaseKeyFormat } from '../lib/supabase';

interface DatabaseStatusLightProps {
  syncInfo: SyncStatusInfo;
  onSyncNow: () => void;
  onPushLocalToRemote: () => void;
  onRunDiagnostics: () => void;
}

export const DatabaseStatusLight: React.FC<DatabaseStatusLightProps> = ({
  syncInfo,
  onSyncNow,
  onPushLocalToRemote,
  onRunDiagnostics,
}) => {
  const [open, setOpen] = useState(false);
  const [copiedDiag, setCopiedDiag] = useState(false);
  const [testing, setTesting] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const visual = (() => {
    switch (syncInfo.status) {
      case 'synced':
        return {
          label: 'DB Synced',
          dotClass: 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.85)]',
          pingClass: 'bg-emerald-400',
          showPing: false,
          textClass: 'text-[#14532D]',
          bgClass: 'bg-emerald-50/90 border-emerald-200 hover:bg-emerald-100/80',
        };
      case 'rest_only':
        return {
          label: 'REST Synced',
          dotClass: 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.65)]',
          pingClass: 'bg-amber-400',
          showPing: false,
          textClass: 'text-amber-900',
          bgClass: 'bg-amber-50/90 border-amber-200 hover:bg-amber-100/80',
        };
      case 'syncing':
      case 'connecting':
        return {
          label: syncInfo.status === 'connecting' ? 'Connecting…' : 'Syncing…',
          dotClass: 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.75)]',
          pingClass: 'bg-amber-400',
          showPing: true,
          textClass: 'text-amber-900',
          bgClass: 'bg-amber-50/90 border-amber-200 hover:bg-amber-100/80',
        };
      case 'error':
        return {
          label: 'Sync Error',
          dotClass: 'bg-red-600 shadow-[0_0_8px_rgba(220,38,38,0.75)]',
          pingClass: 'bg-red-400',
          showPing: false,
          textClass: 'text-red-800',
          bgClass: 'bg-red-50/90 border-red-200 hover:bg-red-100/80',
        };
      case 'local':
      default:
        return {
          label: 'Local Mode',
          dotClass: 'bg-slate-400',
          pingClass: 'bg-slate-300',
          showPing: false,
          textClass: 'text-slate-600',
          bgClass: 'bg-slate-100 border-slate-200 hover:bg-slate-200/70',
        };
    }
  })();

  const formattedLastSync = syncInfo.lastSyncedAt
    ? new Date(syncInfo.lastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Not yet synced';

  const keyFormatLabel = {
    publishable: 'publishable',
    jwt: 'anon JWT',
    secret_warning: 'SECRET (invalid)',
    custom: 'custom',
    missing: 'missing',
  }[supabaseKeyFormat];

  const handleRunTest = async () => {
    setTesting(true);
    try {
      await Promise.resolve(onRunDiagnostics());
    } finally {
      setTimeout(() => setTesting(false), 300);
    }
  };

  const handleCopyDiag = async () => {
    const lines = [
      `Status: ${syncInfo.status}`,
      `Host: ${supabaseHost || 'none'}`,
      `Key format: ${keyFormatLabel}`,
      `REST OK: ${syncInfo.restOk === null ? 'pending' : syncInfo.restOk ? 'yes' : 'no'}`,
      `Realtime: ${syncInfo.realtimeState}`,
      syncInfo.errorMessage ? `Error: ${syncInfo.errorMessage}` : null,
      syncInfo.realtimeError ? `Realtime error: ${syncInfo.realtimeError}` : null,
      syncInfo.counts
        ? `Rows: properties=${syncInfo.counts.properties}, owners=${syncInfo.counts.owners}, payments=${syncInfo.counts.payments}`
        : null,
      syncInfo.diagnostics
        ? `Checks: ${syncInfo.diagnostics
            .map((d) => `${d.table}=${d.ok ? `ok(${d.count})` : `ERR(${d.error})`}`)
            .join('; ')}`
        : null,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedDiag(true);
      setTimeout(() => setCopiedDiag(false), 2200);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${visual.bgClass} ${visual.textClass}`}
        aria-expanded={open}
        aria-label={`Database status: ${visual.label}`}
      >
        <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
          {visual.showPing && (
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${visual.pingClass}`}
            />
          )}
          <span
            className={`relative inline-flex rounded-full h-2.5 w-2.5 ${visual.dotClass}`}
          />
        </span>
        <span>{visual.label}</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[92vw] bg-white border border-slate-200 rounded-xl shadow-xl p-4 z-50 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900">
                Database Connection Status
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {syncInfo.isConfigured
                  ? 'Supabase PostgreSQL'
                  : 'Browser Local Storage'}
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap ${visual.textClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${visual.dotClass}`} />
              {visual.label}
            </span>
          </div>

          <div className="text-xs space-y-1.5 py-2.5 border-y border-slate-100">
            {syncInfo.isConfigured && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 shrink-0">Project</span>
                  <span className="font-mono text-[11px] text-slate-800 truncate">
                    {supabaseHost}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 shrink-0">Key type</span>
                  <span
                    className={`font-mono text-[11px] ${
                      supabaseKeyFormat === 'secret_warning'
                        ? 'text-red-700 font-semibold'
                        : 'text-slate-800'
                    }`}
                  >
                    {keyFormatLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 shrink-0">REST API</span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      syncInfo.restOk === true
                        ? 'text-[#15803D]'
                        : syncInfo.restOk === false
                        ? 'text-red-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {syncInfo.restOk === true
                      ? 'OK'
                      : syncInfo.restOk === false
                      ? 'FAILED'
                      : 'PENDING'}
                  </span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 shrink-0">Realtime</span>
              <span className="font-mono text-[11px] text-slate-800">
                {syncInfo.isConfigured ? syncInfo.realtimeState : 'OFFLINE'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 shrink-0">Last synced</span>
              <span className="font-mono tabular-nums text-[11px] text-slate-800">
                {syncInfo.isConfigured ? formattedLastSync : 'Browser only'}
              </span>
            </div>
            {syncInfo.counts && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 shrink-0">Remote rows</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-800">
                  {syncInfo.counts.properties} prop · {syncInfo.counts.owners} owners · {syncInfo.counts.payments} receipts
                </span>
              </div>
            )}
          </div>

          {!syncInfo.isConfigured && (
            <p className="text-xs text-slate-600 leading-relaxed">
              Add <code className="font-mono text-[11px] text-slate-900">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono text-[11px] text-slate-900">VITE_SUPABASE_ANON_KEY</code> in Vercel (or <code className="font-mono text-[11px]">.env</code>) to turn this light green with live Supabase syncing.
            </p>
          )}

          {syncInfo.isConfigured && supabaseKeyFormat === 'secret_warning' && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5 leading-relaxed">
              You pasted a <strong>secret</strong> key (<code className="font-mono">sb_secret_…</code>). Replace <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> with your <strong>publishable / anon</strong> key.
            </div>
          )}

          {syncInfo.errorMessage && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5 leading-relaxed break-words">
              {syncInfo.errorMessage}
            </div>
          )}

          {!syncInfo.errorMessage && syncInfo.realtimeError && (
            <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5 leading-relaxed break-words">
              REST reads & writes are working. {syncInfo.realtimeError} Auto-polling every 15s while Realtime reconnects.
            </div>
          )}

          {syncInfo.diagnostics && syncInfo.diagnostics.length > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-1">
              <div className="text-[11px] font-semibold text-slate-700 mb-1">
                Table Checks
              </div>
              {syncInfo.diagnostics.map((d) => (
                <div
                  key={d.table}
                  className="text-[11px] flex items-start justify-between gap-2"
                >
                  <span className="font-mono text-slate-700 truncate">
                    {d.table}
                  </span>
                  <span
                    className={`font-mono shrink-0 text-right ${
                      d.ok ? 'text-[#15803D]' : 'text-red-700'
                    }`}
                  >
                    {d.ok ? `OK (${d.count})` : 'ERR'}
                  </span>
                </div>
              ))}
              {syncInfo.diagnostics.some((d) => !d.ok) && (
                <div className="pt-1 text-[11px] text-red-700 break-words">
                  {syncInfo.diagnostics.find((d) => !d.ok)?.error}
                </div>
              )}
            </div>
          )}

          {syncInfo.isConfigured && syncInfo.remoteEmpty && (
            <div className="text-xs text-slate-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5 space-y-2">
              <p>
                Your Supabase tables returned 0 rows. Push your current local records (including all 40 RIAT Market owners) — or check RLS if you already seeded them.
              </p>
              <button
                type="button"
                onClick={() => {
                  onPushLocalToRemote();
                  setOpen(false);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Push Local Records to Supabase
              </button>
            </div>
          )}

          {syncInfo.isConfigured && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSyncNow();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sync Now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPushLocalToRemote();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  Push All
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunTest}
                  disabled={testing}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg disabled:opacity-60"
                >
                  <Stethoscope className="w-3.5 h-3.5" />
                  {testing ? 'Testing…' : 'Test Tables'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyDiag}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                >
                  {copiedDiag ? (
                    <Check className="w-3.5 h-3.5 text-[#15803D]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedDiag ? 'Copied' : 'Copy Details'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
