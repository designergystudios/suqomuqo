import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, UploadCloud } from 'lucide-react';
import { SyncStatusInfo } from '../store/supabaseSync';

interface DatabaseStatusLightProps {
  syncInfo: SyncStatusInfo;
  onSyncNow: () => void;
  onPushLocalToRemote: () => void;
}

export const DatabaseStatusLight: React.FC<DatabaseStatusLightProps> = ({
  syncInfo,
  onSyncNow,
  onPushLocalToRemote,
}) => {
  const [open, setOpen] = useState(false);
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
        <div className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-xl p-4 z-50 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900">
                Database Connection Status
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {syncInfo.isConfigured ? 'Supabase PostgreSQL (Realtime)' : 'Browser Local Storage'}
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${visual.textClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${visual.dotClass}`} />
              {visual.label}
            </span>
          </div>

          <div className="text-xs space-y-1.5 py-2.5 border-y border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Channel</span>
              <span className="font-mono text-[11px] text-slate-800">
                {syncInfo.isConfigured ? syncInfo.realtimeState : 'OFFLINE'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Last synced</span>
              <span className="font-mono tabular-nums text-[11px] text-slate-800">
                {syncInfo.isConfigured ? formattedLastSync : 'Browser only'}
              </span>
            </div>
          </div>

          {!syncInfo.isConfigured && (
            <p className="text-xs text-slate-600 leading-relaxed">
              Add <code className="font-mono text-[11px] text-slate-900">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono text-[11px] text-slate-900">VITE_SUPABASE_ANON_KEY</code> in Vercel (or <code className="font-mono text-[11px]">.env</code>) to turn this light green with live Supabase syncing.
            </p>
          )}

          {syncInfo.errorMessage && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5 leading-relaxed">
              {syncInfo.errorMessage}
            </div>
          )}

          {syncInfo.isConfigured && syncInfo.remoteEmpty && (
            <div className="text-xs text-slate-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5 space-y-2">
              <p>Your Supabase tables are empty. Push your current local records (including all 40 RIAT Market owners) to initialize the database.</p>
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
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onSyncNow();
                  setOpen(false);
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
                  setOpen(false);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Push All
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
