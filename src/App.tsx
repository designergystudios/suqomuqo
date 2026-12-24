import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Plus,
  ReceiptText,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import {
  ActiveView,
  AppState,
  ContainerOwner,
  Property,
  RentPayment,
} from './types';
import {
  buildAsemboMainOwner,
  createInitialState,
  loadState,
  saveState,
} from './store/storage';
import { DashboardView } from './components/DashboardView';
import { OwnersView } from './components/OwnersView';
import { LedgerView } from './components/LedgerView';
import { PropertiesView } from './components/PropertiesView';
import { PropertyWorkspaceView } from './components/PropertyWorkspaceView';
import { ReceiptsView } from './components/ReceiptsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { AdminView } from './components/AdminView';
import { OwnerModal } from './components/OwnerModal';
import { BulkAddOwnersModal } from './components/BulkAddOwnersModal';
import { ReminderMode, WhatsAppRemindersModal } from './components/WhatsAppRemindersModal';
import { DatabaseStatusLight } from './components/DatabaseStatusLight';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  SyncStatusInfo,
  deleteOwnerFromSupabase,
  deletePropertyFromSupabase,
  pullStateFromSupabase,
  pushFullStateToSupabase,
  runSupabaseDiagnostics,
  syncOwnerToSupabase,
  syncPaymentsToSupabase,
  syncPropertyToSupabase,
  syncSettingsToSupabase,
} from './store/supabaseSync';

const SYNCED_TABLES = [
  'company_settings',
  'properties',
  'container_owners',
  'tenants',
  'rent_payments',
] as const;

const GLOBAL_NAV: {
  id: ActiveView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'owners', label: 'All Owners', icon: Users },
  { id: 'receipts', label: 'M-Pesa Receipts', icon: ReceiptText },
  { id: 'reports', label: 'Ledger Reports', icon: FileText },
  { id: 'properties', label: 'Manage Properties', icon: Building2 },
  { id: 'settings', label: 'Terms & Settings', icon: Settings },
  { id: 'admin', label: 'Admin Section', icon: ShieldCheck },
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [activeView, setActiveView] = useState<ActiveView | 'property'>('dashboard');
  const [activePropertyId, setActivePropertyId] = useState<string | null>(
    () =>
      state.properties.find((p) => p.id === 'prop-riat-market')?.id ||
      state.properties[0]?.id ||
      null
  );
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number>(
    () => new Date().getMonth()
  );
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(
    () => state.owners[0]?.id || null
  );

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [editingOwner, setEditingOwner] = useState<ContainerOwner | null>(null);
  const [modalDefaultPropertyId, setModalDefaultPropertyId] = useState<string | undefined>(undefined);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkPropertyId, setBulkPropertyId] = useState<string | undefined>(undefined);
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waDefaultPropertyId, setWaDefaultPropertyId] = useState<string>('all');
  const [waDefaultMode, setWaDefaultMode] = useState<ReminderMode>('rent');
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);

  const [syncInfo, setSyncInfo] = useState<SyncStatusInfo>({
    status: isSupabaseConfigured ? 'connecting' : 'local',
    realtimeState: isSupabaseConfigured ? 'SUBSCRIBING' : 'OFFLINE',
    realtimeError: null,
    restOk: null,
    lastSyncedAt: null,
    errorMessage: null,
    isConfigured: isSupabaseConfigured,
    remoteEmpty: false,
    counts: null,
    diagnostics: null,
  });

  const stateRef = useRef<AppState>(state);
  const isMountedRef = useRef(true);
  const restErrorRef = useRef<string | null>(null);
  const realtimeStateRef = useRef<string>(isSupabaseConfigured ? 'SUBSCRIBING' : 'OFFLINE');
  const pullTimerRef = useRef<number | null>(null);
  const ownerDebounceTimersRef = useRef<Record<string, number>>({});
  const inFlightSyncCountRef = useRef(0);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    isMountedRef.current = true;
    const timersMap = ownerDebounceTimersRef.current;
    return () => {
      isMountedRef.current = false;
      if (pullTimerRef.current !== null) {
        window.clearTimeout(pullTimerRef.current);
      }
      Object.values(timersMap).forEach((timerId) => window.clearTimeout(timerId));
    };
  }, []);

  const resolveRestSuccessStatus = useCallback(() => {
    return realtimeStateRef.current === 'CHANNEL_ERROR' ||
      realtimeStateRef.current === 'TIMED_OUT' ||
      realtimeStateRef.current === 'CLOSED'
      ? 'rest_only'
      : 'synced';
  }, []);

  const runSyncTask = useCallback(async (task: () => Promise<{ error: string | null }>) => {
    if (!isSupabaseConfigured || !supabase) return;
    inFlightSyncCountRef.current += 1;
    setSyncInfo((prev) => ({
      ...prev,
      status: 'syncing',
      errorMessage: null,
    }));
    const result = await task();
    inFlightSyncCountRef.current = Math.max(0, inFlightSyncCountRef.current - 1);
    if (!isMountedRef.current) return;

    if (result.error) {
      restErrorRef.current = result.error;
      setSyncInfo((prev) => ({
        ...prev,
        status: 'error',
        restOk: false,
        errorMessage: result.error,
      }));
    } else if (inFlightSyncCountRef.current === 0) {
      restErrorRef.current = null;
      setSyncInfo((prev) => ({
        ...prev,
        status: resolveRestSuccessStatus(),
        restOk: true,
        lastSyncedAt: new Date().toISOString(),
        errorMessage: null,
        remoteEmpty: false,
      }));
    }
  }, [resolveRestSuccessStatus]);

  const handleSyncNow = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    setSyncInfo((prev) => ({
      ...prev,
      status: prev.lastSyncedAt ? 'syncing' : 'connecting',
      errorMessage: null,
    }));

    const { state: remoteState, isEmpty, counts, error } = await pullStateFromSupabase(stateRef.current);
    if (!isMountedRef.current) return;

    if (error) {
      restErrorRef.current = error;
      setSyncInfo((prev) => ({
        ...prev,
        status: 'error',
        restOk: false,
        errorMessage: error,
      }));
      return;
    }

    restErrorRef.current = null;

    if (isEmpty) {
      setSyncInfo((prev) => ({
        ...prev,
        status: resolveRestSuccessStatus(),
        restOk: true,
        lastSyncedAt: new Date().toISOString(),
        errorMessage: null,
        remoteEmpty: true,
        counts,
      }));
      return;
    }

    if (remoteState) {
      setState(remoteState);
      setSelectedOwnerId((prevId) =>
        prevId && remoteState.owners.some((o) => o.id === prevId)
          ? prevId
          : remoteState.owners[0]?.id || null
      );
      setActivePropertyId((prevId) =>
        prevId && remoteState.properties.some((p) => p.id === prevId)
          ? prevId
          : remoteState.properties.find((p) => p.id === 'prop-riat-market')?.id ||
            remoteState.properties[0]?.id ||
            null
      );
    }

    setSyncInfo((prev) => ({
      ...prev,
      status: resolveRestSuccessStatus(),
      restOk: true,
      lastSyncedAt: new Date().toISOString(),
      errorMessage: null,
      remoteEmpty: false,
      counts,
    }));
  }, [resolveRestSuccessStatus]);

  const handlePushLocalToRemote = useCallback(async () => {
    await runSyncTask(() => pushFullStateToSupabase(stateRef.current));
    if (isMountedRef.current && !restErrorRef.current) {
      handleSyncNow();
    }
  }, [runSyncTask, handleSyncNow]);

  const handleRunDiagnostics = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    const checks = await runSupabaseDiagnostics();
    if (!isMountedRef.current) return;
    const firstErr = checks.find((c) => !c.ok)?.error || null;
    if (firstErr) {
      restErrorRef.current = firstErr;
    }
    setSyncInfo((prev) => ({
      ...prev,
      diagnostics: checks,
      restOk: !firstErr,
      status: firstErr ? 'error' : resolveRestSuccessStatus(),
      errorMessage: firstErr,
    }));
  }, [resolveRestSuccessStatus]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return;
    }
    const client = supabase;
    let active = true;

    client.auth.getSession().then(({ data }) => {
      if (!active) return;
      setAdminUser(data.session?.user ?? null);
      setAuthLoading(false);
    });

    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setAdminUser(session?.user ?? null);
      setAuthLoading(false);
      // Re-pull after sign-in/out so RLS-protected tables load immediately
      handleSyncNow();
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [handleSyncNow]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    let disposed = false;

    handleSyncNow();

    const schedulePull = () => {
      if (disposed) return;
      if (pullTimerRef.current !== null) {
        window.clearTimeout(pullTimerRef.current);
      }
      pullTimerRef.current = window.setTimeout(() => {
        pullTimerRef.current = null;
        if (!disposed && inFlightSyncCountRef.current === 0) {
          handleSyncNow();
        }
      }, 600);
    };

    const channel = client.channel(`suqomuqo-db-sync-${Date.now()}`);
    SYNCED_TABLES.forEach((table) => {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        schedulePull
      );
    });

    channel.subscribe((channelStatus, err) => {
      if (disposed || !isMountedRef.current) return;
      realtimeStateRef.current = channelStatus;
      if (channelStatus === 'SUBSCRIBED') {
        setSyncInfo((prev) => ({
          ...prev,
          realtimeState: 'SUBSCRIBED',
          realtimeError: null,
          status: restErrorRef.current
            ? 'error'
            : prev.restOk
            ? 'synced'
            : prev.status,
          errorMessage: restErrorRef.current ? restErrorRef.current : null,
        }));
      } else if (channelStatus === 'CHANNEL_ERROR' || channelStatus === 'TIMED_OUT') {
        const detail = err?.message ? ` (${err.message})` : '';
        const rtMsg = `Realtime channel ${channelStatus}${detail}.`;
        setSyncInfo((prev) => ({
          ...prev,
          realtimeState: channelStatus,
          realtimeError: rtMsg,
          status: restErrorRef.current
            ? 'error'
            : prev.restOk
            ? 'rest_only'
            : 'error',
          errorMessage: restErrorRef.current
            ? restErrorRef.current
            : prev.restOk
            ? null
            : `${rtMsg} Check Supabase Realtime replication.`,
        }));
      } else {
        setSyncInfo((prev) => ({
          ...prev,
          realtimeState: channelStatus,
        }));
      }
    });

    // Gentle fallback polling if Realtime WebSocket is blocked or unavailable
    const fallbackPollId = window.setInterval(() => {
      if (
        !disposed &&
        inFlightSyncCountRef.current === 0 &&
        realtimeStateRef.current !== 'SUBSCRIBED' &&
        !restErrorRef.current
      ) {
        handleSyncNow();
      }
    }, 15000);

    return () => {
      disposed = true;
      window.clearInterval(fallbackPollId);
      if (pullTimerRef.current !== null) {
        window.clearTimeout(pullTimerRef.current);
        pullTimerRef.current = null;
      }
      client.removeChannel(channel);
    };
  }, [handleSyncNow]);

  const updateState = (updater: (prev: AppState) => AppState): AppState => {
    const next: AppState = {
      ...updater(stateRef.current),
      lastSavedAt: new Date().toISOString(),
    };
    stateRef.current = next;
    setState(next);
    return next;
  };

  const handleSaveOwnerWithReceipts = (
    owner: ContainerOwner,
    receipts: RentPayment[],
    deletedPaymentKeys: string[]
  ) => {
    updateState((prev) => {
      const exists = prev.owners.some((o) => o.id === owner.id);
      const nextPayments = { ...prev.payments };
      deletedPaymentKeys.forEach((k) => {
        delete nextPayments[k];
      });
      receipts.forEach((r) => {
        nextPayments[r.key] = r;
      });
      return {
        ...prev,
        owners: exists
          ? prev.owners.map((o) => (o.id === owner.id ? owner : o))
          : [...prev.owners, owner],
        payments: nextPayments,
      };
    });
    if (!editingOwner) {
      setSelectedOwnerId(owner.id);
    }
    runSyncTask(async () => {
      const ownerRes = await syncOwnerToSupabase(owner);
      if (ownerRes.error) return ownerRes;
      if (receipts.length > 0 || deletedPaymentKeys.length > 0) {
        return syncPaymentsToSupabase(receipts, deletedPaymentKeys);
      }
      return { error: null };
    });
  };

  const handleUpdateOwner = (owner: ContainerOwner) => {
    updateState((prev) => ({
      ...prev,
      owners: prev.owners.map((o) => (o.id === owner.id ? owner : o)),
    }));
    if (isSupabaseConfigured && supabase) {
      const existingTimer = ownerDebounceTimersRef.current[owner.id];
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      ownerDebounceTimersRef.current[owner.id] = window.setTimeout(() => {
        delete ownerDebounceTimersRef.current[owner.id];
        runSyncTask(() => syncOwnerToSupabase(owner));
      }, 500);
    }
  };

  const handleDeleteOwner = (ownerId: string) => {
    updateState((prev) => {
      const nextOwners = prev.owners.filter((o) => o.id !== ownerId);
      const nextPayments: Record<string, RentPayment> = {};
      Object.entries(prev.payments).forEach(([k, v]) => {
        if (v.ownerId !== ownerId) nextPayments[k] = v;
      });
      if (selectedOwnerId === ownerId) {
        setSelectedOwnerId(nextOwners[0]?.id || null);
      }
      return {
        ...prev,
        owners: nextOwners,
        payments: nextPayments,
      };
    });
    runSyncTask(() => deleteOwnerFromSupabase(ownerId));
  };

  const handleBulkAddOwners = (newOwners: ContainerOwner[]) => {
    updateState((prev) => ({
      ...prev,
      owners: [...prev.owners, ...newOwners],
    }));
    const pid = newOwners[0]?.propertyId;
    if (pid) {
      setActivePropertyId(pid);
      setActiveView('property');
    } else {
      setActiveView('owners');
    }
    if (newOwners.length > 0) {
      runSyncTask(async () => {
        const results = await Promise.all(newOwners.map((o) => syncOwnerToSupabase(o)));
        const firstErr = results.find((r) => r.error);
        return firstErr || { error: null };
      });
    }
  };

  const handleUpsertPayment = (payment: RentPayment) => {
    updateState((prev) => ({
      ...prev,
      payments: {
        ...prev.payments,
        [payment.key]: payment,
      },
    }));
    runSyncTask(() => syncPaymentsToSupabase([payment]));
  };

  const handleBatchUpsertPayments = (payments: RentPayment[]) => {
    updateState((prev) => {
      const next = { ...prev.payments };
      payments.forEach((p) => {
        next[p.key] = p;
      });
      return { ...prev, payments: next };
    });
    if (payments.length > 0) {
      runSyncTask(() => syncPaymentsToSupabase(payments));
    }
  };

  const handleSaveProperty = (property: Property) => {
    updateState((prev) => {
      const exists = prev.properties.some((p) => p.id === property.id);
      return {
        ...prev,
        properties: exists
          ? prev.properties.map((p) => (p.id === property.id ? property : p))
          : [...prev.properties, property],
      };
    });
    runSyncTask(() => syncPropertyToSupabase(property));
  };

  const handleDeleteProperty = (propertyId: string) => {
    updateState((prev) => {
      const nextProps = prev.properties.filter((p) => p.id !== propertyId);
      if (activePropertyId === propertyId) {
        setActivePropertyId(nextProps[0]?.id || null);
        setActiveView('dashboard');
      }
      return { ...prev, properties: nextProps };
    });
    runSyncTask(() => deletePropertyFromSupabase(propertyId));
  };

  const handleAddYear = (year: number) => {
    const next = updateState((prev) => ({
      ...prev,
      availableYears: Array.from(new Set([...prev.availableYears, year])).sort(
        (a, b) => a - b
      ),
    }));
    setSelectedYear(year);
    runSyncTask(() => syncSettingsToSupabase(next));
  };

  const handleUpdateSettings = (
    patch: Partial<
      Pick<
        AppState,
        | 'companyName'
        | 'defaultPaybill'
        | 'defaultAccountNo'
        | 'agreementTitle'
        | 'agreementTerms'
      >
    >
  ) => {
    const next = updateState((prev) => ({ ...prev, ...patch }));
    runSyncTask(() => syncSettingsToSupabase(next));
  };

  const handleImportState = (nextState: AppState) => {
    const normalized: AppState = {
      ...nextState,
      version: 4,
      lastSavedAt: new Date().toISOString(),
    };
    stateRef.current = normalized;
    setState(normalized);
    setSelectedOwnerId(normalized.owners[0]?.id || null);
    setActivePropertyId(normalized.properties[0]?.id || null);
    if (
      normalized.availableYears?.length &&
      !normalized.availableYears.includes(selectedYear)
    ) {
      setSelectedYear(normalized.availableYears[normalized.availableYears.length - 1]);
    }
    runSyncTask(() => pushFullStateToSupabase(normalized));
  };

  const handleInitializeAsemboOwner = (): ContainerOwner => {
    const existing = stateRef.current.owners.find(
      (o) => o.propertyId === 'prop-asembo-hardware'
    );
    if (existing) {
      setSelectedOwnerId(existing.id);
      return existing;
    }
    const created = buildAsemboMainOwner();
    updateState((prev) => ({
      ...prev,
      owners: [...prev.owners, created],
      availableYears: Array.from(
        new Set([...prev.availableYears, 2021, 2022, 2023, 2024, 2025, 2026])
      ).sort((a, b) => a - b),
    }));
    setSelectedOwnerId(created.id);
    runSyncTask(async () => {
      const ownerRes = await syncOwnerToSupabase(created);
      if (ownerRes.error) return ownerRes;
      return syncSettingsToSupabase(stateRef.current);
    });
    return created;
  };

  const handleResetState = () => {
    const fresh = createInitialState();
    stateRef.current = fresh;
    setState(fresh);
    setSelectedOwnerId(fresh.owners[0]?.id || null);
    setActivePropertyId(fresh.properties[0]?.id || null);
    setSelectedYear(2026);
    setActiveView('dashboard');
  };

  const openAddOwnerModal = (propertyId?: string) => {
    setEditingOwner(null);
    setModalDefaultPropertyId(
      propertyId || (activeView === 'property' ? activePropertyId || undefined : undefined)
    );
    setOwnerModalOpen(true);
  };

  const openEditOwnerModal = (owner: ContainerOwner) => {
    setEditingOwner(owner);
    setModalDefaultPropertyId(owner.propertyId);
    setOwnerModalOpen(true);
  };

  const openBulkAddModal = (propertyId?: string) => {
    setBulkPropertyId(
      propertyId || (activeView === 'property' ? activePropertyId || undefined : undefined)
    );
    setBulkModalOpen(true);
  };

  const openWhatsAppModal = (options?: { propertyId?: string; mode?: ReminderMode }) => {
    setWaDefaultPropertyId(
      options?.propertyId || (activeView === 'property' && activePropertyId ? activePropertyId : 'all')
    );
    setWaDefaultMode(options?.mode || 'rent');
    setWaModalOpen(true);
    setMobileMenuOpen(false);
  };

  const handleUpdateOwnerPhone = (owner: ContainerOwner, phone: string) => {
    handleUpdateOwner({ ...owner, phone });
  };

  const openPropertyWorkspace = (propertyId: string) => {
    setActivePropertyId(propertyId);
    setActiveView('property');
    setMobileMenuOpen(false);
  };

  const openOwnerLedger = (ownerId: string, year?: number) => {
    const owner = state.owners.find((o) => o.id === ownerId);
    setSelectedOwnerId(ownerId);
    if (year) setSelectedYear(year);
    if (owner) {
      setActivePropertyId(owner.propertyId);
    }
    setActiveView('ledger');
    setMobileMenuOpen(false);
  };

  const activeProperty = state.properties.find((p) => p.id === activePropertyId) || null;
  const currentOwner = state.owners.find((o) => o.id === selectedOwnerId);
  const currentOwnerProperty = currentOwner
    ? state.properties.find((p) => p.id === currentOwner.propertyId)
    : undefined;

  const breadcrumbText = (() => {
    if (activeView === 'property' && activeProperty) {
      return `${state.companyName} / ${activeProperty.name}`;
    }
    switch (activeView) {
      case 'dashboard':
        return `${state.companyName} / Dashboard`;
      case 'owners':
        return `${state.companyName} / All Container Owners`;
      case 'ledger':
        return currentOwner
          ? `${currentOwnerProperty?.name || 'Property'} / ${currentOwner.name} / Rent Ledger`
          : 'Rent Ledger';
      case 'properties':
        return `${state.companyName} / Manage Properties`;
      case 'receipts':
        return `${state.companyName} / M-Pesa Receipts`;
      case 'reports':
        return `${state.companyName} / Ledger Reports & PDFs`;
      case 'settings':
        return `${state.companyName} / Terms & Settings`;
      case 'admin':
        return `${state.companyName} / Admin Section`;
      default:
        return state.companyName;
    }
  })();

  const formattedSavedTime = new Date(state.lastSavedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const renderSidebarNav = (closeOnSelect = false) => (
    <div className="flex-1 p-3 space-y-5 overflow-y-auto">
      {/* Separated Properties Section */}
      <div>
        <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
          Properties
        </div>
        <div className="space-y-1">
          {state.properties.map((prop) => {
            const count = state.owners.filter((o) => o.propertyId === prop.id).length;
            const active = activeView === 'property' && activePropertyId === prop.id;
            return (
              <button
                key={prop.id}
                type="button"
                onClick={() => openPropertyWorkspace(prop.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-[#14532D]'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span className="truncate">{prop.name}</span>
                <span className="ml-auto text-xs font-mono tabular-nums text-slate-400">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Portfolio Navigation */}
      <div>
        <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
          Portfolio
        </div>
        <div className="space-y-1">
          {GLOBAL_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  if (closeOnSelect) setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-[#14532D]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => openWhatsAppModal({ mode: 'rent' })}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg text-[#14532D] bg-emerald-50 hover:bg-emerald-100 transition-colors whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>WhatsApp Reminders</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveView('ledger');
              if (closeOnSelect) setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeView === 'ledger'
                ? 'bg-emerald-50 text-[#14532D]'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>Rent Ledger</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F7F9] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveView('dashboard')}
            className="text-left"
          >
            <div className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Suqomuqo Enterprises
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Rent Management
            </div>
          </button>
        </div>

        {renderSidebarNav(false)}

        <div className="p-4 border-t border-slate-200">
          <div className="text-xs text-slate-500">
            {state.properties.length} properties · Saved {formattedSavedTime}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-slate-200 shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="text-base font-bold tracking-tight text-slate-900">
                Suqomuqo Enterprises
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderSidebarNav(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-600 truncate">
              <span className="font-semibold text-slate-900 lg:hidden mr-2">
                Suqomuqo
              </span>
              <span className="hidden sm:inline">{breadcrumbText}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <DatabaseStatusLight
              syncInfo={syncInfo}
              onSyncNow={handleSyncNow}
              onPushLocalToRemote={handlePushLocalToRemote}
              onRunDiagnostics={handleRunDiagnostics}
            />
            <button
              type="button"
              onClick={() => openAddOwnerModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Owner
            </button>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeView === 'dashboard' && (
            <DashboardView
              state={state}
              selectedYear={selectedYear}
              selectedMonthIndex={selectedMonthIndex}
              onSelectYear={setSelectedYear}
              onSelectMonth={setSelectedMonthIndex}
              onNavigate={setActiveView}
              onOpenPropertyWorkspace={openPropertyWorkspace}
              onOpenOwnerLedger={(id) => openOwnerLedger(id)}
              onOpenAddOwner={openAddOwnerModal}
              onOpenBulkAdd={openBulkAddModal}
              onOpenWhatsApp={openWhatsAppModal}
            />
          )}

          {activeView === 'property' && activeProperty && (
            <PropertyWorkspaceView
              property={activeProperty}
              state={state}
              selectedYear={selectedYear}
              selectedOwnerId={selectedOwnerId}
              onSelectYear={setSelectedYear}
              onSelectOwner={setSelectedOwnerId}
              onAddYear={handleAddYear}
              onAddOwner={openAddOwnerModal}
              onEditOwner={openEditOwnerModal}
              onDeleteOwner={handleDeleteOwner}
              onUpdateOwner={handleUpdateOwner}
              onBulkAdd={openBulkAddModal}
              onUpsertPayment={handleUpsertPayment}
              onBatchUpsertPayments={handleBatchUpsertPayments}
              onOpenPropertiesManager={() => setActiveView('properties')}
              onInitializeAsemboOwner={handleInitializeAsemboOwner}
            />
          )}

          {activeView === 'owners' && (
            <OwnersView
              state={state}
              selectedYear={selectedYear}
              onSelectYear={setSelectedYear}
              onOpenLedger={(id) => openOwnerLedger(id)}
              onAddOwner={openAddOwnerModal}
              onEditOwner={openEditOwnerModal}
              onDeleteOwner={handleDeleteOwner}
              onBulkAdd={openBulkAddModal}
            />
          )}

          {activeView === 'ledger' && (
            <LedgerView
              state={state}
              selectedOwnerId={selectedOwnerId}
              selectedYear={selectedYear}
              onSelectOwner={setSelectedOwnerId}
              onSelectYear={setSelectedYear}
              onAddYear={handleAddYear}
              onUpdateOwner={handleUpdateOwner}
              onEditOwnerModal={openEditOwnerModal}
              onUpsertPayment={handleUpsertPayment}
              onBatchUpsertPayments={handleBatchUpsertPayments}
              onAddOwner={() => openAddOwnerModal()}
            />
          )}

          {activeView === 'properties' && (
            <PropertiesView
              state={state}
              selectedYear={selectedYear}
              onSaveProperty={handleSaveProperty}
              onDeleteProperty={handleDeleteProperty}
              onAddOwnerToProperty={(pid) => openAddOwnerModal(pid)}
            />
          )}

          {activeView === 'receipts' && (
            <ReceiptsView
              state={state}
              onOpenOwnerLedger={(id, yr) => openOwnerLedger(id, yr)}
            />
          )}

          {activeView === 'reports' && (
            <ReportsView
              state={state}
              selectedYear={selectedYear}
              selectedOwnerId={selectedOwnerId}
              onSelectYear={setSelectedYear}
              onSelectOwner={setSelectedOwnerId}
              onOpenOwnerLedger={(id, yr) => openOwnerLedger(id, yr)}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              state={state}
              onUpdateSettings={handleUpdateSettings}
              onImportState={handleImportState}
              onResetState={handleResetState}
            />
          )}

          {activeView === 'admin' && (
            <AdminView
              state={state}
              selectedYear={selectedYear}
              adminUser={adminUser}
              authLoading={authLoading}
              syncInfo={syncInfo}
              onSyncNow={handleSyncNow}
              onPushLocalToRemote={handlePushLocalToRemote}
              onRunDiagnostics={handleRunDiagnostics}
              onImportState={handleImportState}
              onResetState={handleResetState}
              onNavigate={setActiveView}
            />
          )}
        </main>
      </div>

      {/* Shared Modals */}
      <OwnerModal
        isOpen={ownerModalOpen}
        onClose={() => setOwnerModalOpen(false)}
        onSave={handleSaveOwnerWithReceipts}
        properties={state.properties}
        owners={state.owners}
        payments={state.payments}
        availableYears={state.availableYears}
        editingOwner={editingOwner}
        defaultPropertyId={modalDefaultPropertyId}
      />

      <BulkAddOwnersModal
        isOpen={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        onBulkAdd={handleBulkAddOwners}
        properties={state.properties}
        owners={state.owners}
        defaultPropertyId={bulkPropertyId}
      />

      <WhatsAppRemindersModal
        key={`${waModalOpen}-${waDefaultPropertyId}-${waDefaultMode}`}
        isOpen={waModalOpen}
        onClose={() => setWaModalOpen(false)}
        state={state}
        selectedYear={selectedYear}
        selectedMonthIndex={selectedMonthIndex}
        defaultPropertyId={waDefaultPropertyId}
        defaultMode={waDefaultMode}
        onUpdateOwnerPhone={handleUpdateOwnerPhone}
      />
    </div>
  );
}
