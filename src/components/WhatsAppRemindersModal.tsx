import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MessageSquare,
  Phone,
  Users,
  X,
} from 'lucide-react';
import { AppState, ContainerOwner } from '../types';
import {
  MONTH_NAMES,
  computeOwnerYearLedger,
  formatKsh,
} from '../utils/format';

export type ReminderMode = 'rent' | 'meeting';

interface WhatsAppRemindersModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  selectedYear: number;
  selectedMonthIndex: number;
  defaultPropertyId?: string;
  defaultMode?: ReminderMode;
  onUpdateOwnerPhone: (owner: ContainerOwner, phone: string) => void;
}

export function formatKenyanWhatsAppNumber(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('254') && digits.length >= 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }
  return digits.length >= 9 ? digits : '';
}

export const WhatsAppRemindersModal: React.FC<WhatsAppRemindersModalProps> = ({
  isOpen,
  onClose,
  state,
  selectedYear,
  selectedMonthIndex,
  defaultPropertyId = 'all',
  defaultMode = 'rent',
  onUpdateOwnerPhone,
}) => {
  const [mode, setMode] = useState<ReminderMode>(defaultMode);
  const [propertyFilter, setPropertyFilter] = useState<string>(defaultPropertyId);
  const [recipientScope, setRecipientScope] = useState<'unpaid' | 'all'>(
    defaultMode === 'rent' ? 'unpaid' : 'all'
  );
  const [meetingDate, setMeetingDate] = useState('');
  const [meetingTime, setMeetingTime] = useState('10:00 AM');
  const [meetingVenue, setMeetingVenue] = useState('RIAT Market Offices');
  const [meetingAgenda, setMeetingAgenda] = useState(
    'Rent collection review, container maintenance, and general market updates.'
  );
  const [customNote, setCustomNote] = useState(
    'Kindly settle your balance promptly to avoid arrears.'
  );
  const [sentIds, setSentIds] = useState<Set<string>>(() => new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedBroadcast, setCopiedBroadcast] = useState(false);

  const propsById = useMemo(
    () => new Map(state.properties.map((p) => [p.id, p])),
    [state.properties]
  );

  const monthName = MONTH_NAMES[selectedMonthIndex] || 'DECEMBER';

  const ownerRows = useMemo(() => {
    return state.owners
      .filter((o) => propertyFilter === 'all' || o.propertyId === propertyFilter)
      .sort((a, b) => {
        if (a.propertyId !== b.propertyId) return a.propertyId.localeCompare(b.propertyId);
        return a.slotNumber - b.slotNumber;
      })
      .map((owner) => {
        const prop = propsById.get(owner.propertyId);
        const yearLedger = computeOwnerYearLedger(owner, selectedYear, state.payments);
        const monthRow = yearLedger.rows[selectedMonthIndex];
        const dueThisMonth = Math.max(0, monthRow?.arrears ?? owner.monthlyRate);
        const paidThisMonth = monthRow?.paidAmount ?? 0;
        const expectedThisMonth = monthRow?.expectedAmount ?? owner.monthlyRate;
        const isPaid = paidThisMonth >= expectedThisMonth && expectedThisMonth > 0;
        const waNumber = formatKenyanWhatsAppNumber(owner.phone);

        return {
          owner,
          propertyName: prop?.name || 'Property',
          expectedThisMonth,
          paidThisMonth,
          dueThisMonth,
          yearArrears: yearLedger.totalArrears,
          isPaid,
          waNumber,
        };
      })
      .filter((row) => {
        if (mode === 'rent' && recipientScope === 'unpaid') {
          return !row.isPaid;
        }
        return true;
      });
  }, [
    state.owners,
    state.payments,
    propsById,
    propertyFilter,
    selectedYear,
    selectedMonthIndex,
    mode,
    recipientScope,
  ]);

  if (!isOpen) return null;

  const buildMessage = (row: (typeof ownerRows)[number]): string => {
    const company = state.companyName.toUpperCase();
    if (mode === 'rent') {
      const paybillText = row.owner.paybill
        ? `\nM-Pesa Paybill: ${row.owner.paybill}`
        : '';
      const acctText = row.owner.accountNo
        ? `\nAccount No: ${row.owner.accountNo}`
        : '';
      const totalArrearsLine =
        row.yearArrears > row.dueThisMonth
          ? `\nTotal ${selectedYear} Arrears: ${formatKsh(row.yearArrears)}`
          : '';
      return `Hello ${row.owner.name},\n\nThis is a friendly rent reminder from *${company}* (${row.propertyName} — Slot #${row.owner.slotNumber}).\n\nPeriod: ${monthName} ${selectedYear}\nMonthly Target: ${formatKsh(row.expectedThisMonth)}\nAmount Paid: ${formatKsh(row.paidThisMonth)}\nBalance Due: *${formatKsh(row.dueThisMonth)}*${totalArrearsLine}${paybillText}${acctText}\n\n${customNote}\n\nAfter paying, please forward your M-Pesa confirmation code for receipting. Thank you.`;
    }

    const dateStr = meetingDate || 'To be confirmed';
    return `Hello ${row.owner.name},\n\n*${company}* — Container Owners Meeting Notice (${row.propertyName}).\n\nDate: ${dateStr}\nTime: ${meetingTime || '10:00 AM'}\nVenue: ${meetingVenue || row.propertyName}\nAgenda: ${meetingAgenda}\n\nYour attendance is important. Kindly confirm availability. Thank you.`;
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors gracefully
    }
  };

  const handleCopyBroadcastGroup = async () => {
    const company = state.companyName.toUpperCase();
    const scopeLabel =
      propertyFilter === 'all'
        ? 'All Properties'
        : propsById.get(propertyFilter)?.name || 'Property';
    const numbers = ownerRows
      .filter((r) => Boolean(r.waNumber))
      .map((r) => `+${r.waNumber} (${r.owner.name})`);

    const genericBody =
      mode === 'rent'
        ? `*${company} — RENT REMINDER*\n${scopeLabel} · ${monthName} ${selectedYear}\n\nDear Container Owners,\nKindly clear your ${monthName} ${selectedYear} rent balance via M-Pesa Paybill ${state.defaultPaybill || '222111'} and share your M-Pesa receipt code for updating.\n\n${customNote}\n\nThank you.`
        : `*${company} — MEETING NOTICE*\n${scopeLabel}\n\nDear Container Owners,\nYou are invited to a container owners meeting:\nDate: ${meetingDate || 'To be confirmed'}\nTime: ${meetingTime || '10:00 AM'}\nVenue: ${meetingVenue || scopeLabel}\nAgenda: ${meetingAgenda}\n\nPlease make a point to attend. Thank you.`;

    const payload = `${genericBody}\n\n---\nRecipients with phone numbers (${numbers.length}/${ownerRows.length}):\n${numbers.join('\n') || 'No phone numbers entered yet.'}`;

    try {
      await navigator.clipboard.writeText(payload);
      setCopiedBroadcast(true);
      setTimeout(() => setCopiedBroadcast(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const withPhoneCount = ownerRows.filter((r) => Boolean(r.waNumber)).length;
  const sentCount = ownerRows.filter((r) => sentIds.has(r.owner.id)).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0B3B20] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 id="wa-modal-title" className="text-base font-bold tracking-tight">
                WhatsApp Reminders Center
              </h2>
              <p className="text-xs text-emerald-100/90 mt-0.5">
                {state.companyName} · Send rent collection & meeting reminders to container holders
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close reminders modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="p-5 bg-slate-50 border-b border-slate-200 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Mode Switch */}
            <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg self-start">
              <button
                type="button"
                onClick={() => {
                  setMode('rent');
                  setRecipientScope('unpaid');
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === 'rent'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Rent Collection Reminder
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('meeting');
                  setRecipientScope('all');
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === 'meeting'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Meeting Notice
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={propertyFilter}
                onChange={(e) => setPropertyFilter(e.target.value)}
                aria-label="Filter recipients by property"
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="all">All Properties ({state.owners.length})</option>
                {state.properties.map((p) => {
                  const cnt = state.owners.filter((o) => o.propertyId === p.id).length;
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} ({cnt})
                    </option>
                  );
                })}
              </select>

              {mode === 'rent' && (
                <select
                  value={recipientScope}
                  onChange={(e) =>
                    setRecipientScope(e.target.value as 'unpaid' | 'all')
                  }
                  aria-label="Recipient status filter"
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800"
                >
                  <option value="unpaid">Unpaid / Balance Due Only</option>
                  <option value="all">All Container Owners</option>
                </select>
              )}

              <button
                type="button"
                onClick={handleCopyBroadcastGroup}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
              >
                {copiedBroadcast ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedBroadcast ? 'Broadcast Copied' : 'Copy Group Broadcast'}
              </button>
            </div>
          </div>

          {mode === 'rent' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Closing Note (included in every WhatsApp reminder)
                </label>
                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-slate-600">Period</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {monthName} {selectedYear}
                </span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Meeting Date
                </label>
                <input
                  type="date"
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Time
                </label>
                <input
                  type="text"
                  value={meetingTime}
                  onChange={(e) => setMeetingTime(e.target.value)}
                  placeholder="10:00 AM"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Venue
                </label>
                <input
                  type="text"
                  value={meetingVenue}
                  onChange={(e) => setMeetingVenue(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Agenda
                </label>
                <input
                  type="text"
                  value={meetingAgenda}
                  onChange={(e) => setMeetingAgenda(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <strong className="text-slate-900">{ownerRows.length}</strong> recipient{ownerRows.length === 1 ? '' : 's'}
              <span aria-hidden="true">·</span>
              <strong className="text-slate-900">{withPhoneCount}</strong> ready with WhatsApp number
              <span aria-hidden="true">·</span>
              <strong className="text-[#15803D]">{sentCount}</strong> opened this session
            </span>
            <span className="text-[11px] text-slate-500">
              Tip: Add missing Kenyan phone numbers (e.g. 0712 345 678) inline below to save them permanently.
            </span>
          </div>
        </div>

        {/* Recipient List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {ownerRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Every container owner in this selection has settled {monthName} {selectedYear}. Switch filter to “All Container Owners” to send a meeting notice or general update.
            </div>
          ) : (
            ownerRows.map((row) => {
              const message = buildMessage(row);
              const waHref = row.waNumber
                ? `https://wa.me/${row.waNumber}?text=${encodeURIComponent(message)}`
                : undefined;
              const isSent = sentIds.has(row.owner.id);
              const isCopied = copiedId === row.owner.id;

              return (
                <div
                  key={row.owner.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-xs font-mono text-slate-400 tabular-nums">
                        #{row.owner.slotNumber}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {row.owner.name}
                      </span>
                      <span className="text-xs text-slate-500">
                        · {row.propertyName}
                      </span>
                      {isSent && (
                        <span className="text-[11px] font-semibold text-[#15803D]">
                          · Opened
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
                      {mode === 'rent' ? (
                        <>
                          <span className="text-slate-600">
                            Target: {formatKsh(row.expectedThisMonth)}
                          </span>
                          <span className="text-[#15803D]">
                            Paid: {formatKsh(row.paidThisMonth)}
                          </span>
                          <span
                            className={
                              row.dueThisMonth > 0
                                ? 'text-[#B91C1C] font-semibold'
                                : 'text-slate-500'
                            }
                          >
                            Due: {formatKsh(row.dueThisMonth)}
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-600 font-sans">
                          {row.owner.tenants.length > 0
                            ? `${row.owner.tenants.length} unit${row.owner.tenants.length === 1 ? '' : 's'}`
                            : 'Unit count unspecified'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Inline Phone Input */}
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        value={row.owner.phone}
                        onChange={(e) =>
                          onUpdateOwnerPhone(row.owner, e.target.value)
                        }
                        placeholder="07XX XXX XXX"
                        aria-label={`Phone for ${row.owner.name}`}
                        className="w-36 pl-8 pr-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyMessage(row.owner.id, message)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap"
                      title="Copy personalized message"
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {isCopied ? 'Copied' : 'Copy'}
                    </button>

                    {waHref ? (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          setSentIds((prev) => new Set(prev).add(row.owner.id))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-400 bg-slate-100 rounded-lg whitespace-nowrap cursor-not-allowed">
                        Add Phone
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
