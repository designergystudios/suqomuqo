import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Download,
  Edit2,
  Plus,
  X,
} from 'lucide-react';
import {
  ContainerOwner,
  PaymentMethod,
  RentPayment,
} from '../types';
import {
  ASEMBO_FIVE_YEAR_SCHEDULE,
  ASEMBO_HIGHLIGHTED_DUE_DATE,
  ASEMBO_UNIQUE_DUE_DATES,
  AsemboDueSlot,
} from '../data/asemboHardwareSchedule';
import {
  MONTH_SHORT,
  downloadFile,
  escapeCsvCell,
  formatKsh,
  normalizeMpesaCode,
  paymentKey,
} from '../utils/format';

interface AsemboScheduleViewProps {
  owners: ContainerOwner[];
  payments: Record<string, RentPayment>;
  selectedOwnerId: string | null;
  onSelectOwner: (ownerId: string) => void;
  onInitializeMainOwner: () => ContainerOwner;
  onUpsertPayment: (payment: RentPayment) => void;
  onEditOwner: (owner: ContainerOwner) => void;
}

type ListFilter = 'all' | 'recorded' | 'pending';

export const AsemboScheduleView: React.FC<AsemboScheduleViewProps> = ({
  owners,
  payments,
  selectedOwnerId,
  onSelectOwner,
  onInitializeMainOwner,
  onUpsertPayment,
  onEditOwner,
}) => {
  const activeOwner =
    owners.find((o) => o.id === selectedOwnerId) || owners[0] || null;

  const [listFilter, setListFilter] = useState<ListFilter>('all');
  const [search, setSearch] = useState('');
  const [editingSlot, setEditingSlot] = useState<AsemboDueSlot | null>(null);
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [expectedAmountInput, setExpectedAmountInput] = useState('');
  const [mpesaCodeInput, setMpesaCodeInput] = useState('');
  const [paymentDateInput, setPaymentDateInput] = useState('');
  const [paymentMethodInput, setPaymentMethodInput] = useState<PaymentMethod>('M-Pesa');
  const [notesInput, setNotesInput] = useState('');

  const getSlotPayment = (slot: AsemboDueSlot): RentPayment | undefined => {
    if (!activeOwner) return undefined;
    return payments[paymentKey(activeOwner.id, slot.year, slot.monthIndex)];
  };

  const stats = useMemo(() => {
    let recordedCount = 0;
    let totalPaid = 0;
    let totalExpected = 0;
    ASEMBO_UNIQUE_DUE_DATES.forEach((slot) => {
      const rec = activeOwner
        ? payments[paymentKey(activeOwner.id, slot.year, slot.monthIndex)]
        : undefined;
      const expected =
        rec && Number.isFinite(rec.expectedAmount)
          ? rec.expectedAmount
          : activeOwner?.monthlyRate || 0;
      const paid = rec && Number.isFinite(rec.paidAmount) ? rec.paidAmount : 0;
      totalExpected += expected;
      totalPaid += paid;
      if (paid > 0 || (rec?.mpesaCode && rec.mpesaCode.trim() !== '')) {
        recordedCount += 1;
      }
    });
    return {
      totalMonths: ASEMBO_UNIQUE_DUE_DATES.length,
      recordedCount,
      pendingCount: ASEMBO_UNIQUE_DUE_DATES.length - recordedCount,
      totalPaid,
      totalExpected,
    };
  }, [activeOwner, payments]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ASEMBO_UNIQUE_DUE_DATES.filter((slot) => {
      const rec = activeOwner
        ? payments[paymentKey(activeOwner.id, slot.year, slot.monthIndex)]
        : undefined;
      const isRecorded = Boolean(
        rec && (rec.paidAmount > 0 || (rec.mpesaCode && rec.mpesaCode.trim() !== ''))
      );
      if (listFilter === 'recorded' && !isRecorded) return false;
      if (listFilter === 'pending' && isRecorded) return false;
      if (!q) return true;
      return (
        slot.label.toLowerCase().includes(q) ||
        slot.dueDate.includes(q) ||
        String(slot.year).includes(q) ||
        MONTH_SHORT[slot.monthIndex].toLowerCase().includes(q) ||
        slot.leaseYears.join(' ').toLowerCase().includes(q) ||
        (rec?.mpesaCode || '').toLowerCase().includes(q)
      );
    });
  }, [activeOwner, payments, listFilter, search]);

  const openEditor = (slot: AsemboDueSlot) => {
    const rec = getSlotPayment(slot);
    setEditingSlot(slot);
    setExpectedAmountInput(
      String(
        rec && Number.isFinite(rec.expectedAmount)
          ? rec.expectedAmount
          : activeOwner?.monthlyRate || 0
      )
    );
    setPaidAmountInput(rec && rec.paidAmount > 0 ? String(rec.paidAmount) : '');
    setMpesaCodeInput(rec?.mpesaCode || '');
    setPaymentDateInput(rec?.paymentDate || slot.dueDate);
    setPaymentMethodInput(rec?.paymentMethod || 'M-Pesa');
    setNotesInput(rec?.notes || '');
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot) return;
    const targetOwner = activeOwner || onInitializeMainOwner();
    const expectedNum = Math.max(0, Number(expectedAmountInput) || 0);
    const paidNum = Math.max(0, Number(paidAmountInput) || 0);
    const key = paymentKey(targetOwner.id, editingSlot.year, editingSlot.monthIndex);

    onUpsertPayment({
      key,
      ownerId: targetOwner.id,
      year: editingSlot.year,
      monthIndex: editingSlot.monthIndex,
      expectedAmount: expectedNum,
      paidAmount: paidNum,
      mpesaCode: normalizeMpesaCode(mpesaCodeInput),
      paymentDate: paymentDateInput || editingSlot.dueDate,
      paymentMethod: paymentMethodInput,
      notes: notesInput.trim(),
      updatedAt: new Date().toISOString(),
    });
    setEditingSlot(null);
  };

  const handleExportCsv = () => {
    const headers = [
      'Due Date',
      'Month Label',
      'Lease Year',
      'Expected (Ksh)',
      'Paid (Ksh)',
      'Balance (Ksh)',
      'M-Pesa Receipt Code',
      'Date Paid',
      'Payment Method',
      'Notes',
    ];
    const rows = ASEMBO_UNIQUE_DUE_DATES.map((slot) => {
      const rec = activeOwner
        ? payments[paymentKey(activeOwner.id, slot.year, slot.monthIndex)]
        : undefined;
      const expected =
        rec && Number.isFinite(rec.expectedAmount)
          ? rec.expectedAmount
          : activeOwner?.monthlyRate || 0;
      const paid = rec?.paidAmount || 0;
      return [
        slot.dueDate,
        slot.label,
        slot.leaseYears.join(' / '),
        expected,
        paid,
        expected - paid,
        rec?.mpesaCode || '',
        rec?.paymentDate || '',
        rec?.paymentMethod || '',
        rec?.notes || '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    downloadFile('asembo-hardware-5yr-schedule.csv', csv, 'text/csv;charset=utf-8;');
  };

  const renderMatrixCell = (slot: AsemboDueSlot) => {
    const rec = getSlotPayment(slot);
    const hasPaid = Boolean(rec && rec.paidAmount > 0);
    const hasCode = Boolean(rec && rec.mpesaCode && rec.mpesaCode.trim() !== '');
    const isHighlighted = slot.dueDate === ASEMBO_HIGHLIGHTED_DUE_DATE;

    return (
      <td
        key={`${slot.dueDate}-${slot.label}`}
        className={`border border-slate-200 p-0 align-top ${
          isHighlighted ? 'bg-amber-50' : hasPaid ? 'bg-emerald-50/60' : 'bg-white'
        }`}
      >
        <button
          type="button"
          onClick={() => openEditor(slot)}
          className="w-full h-full min-h-[54px] px-2.5 py-2 text-left hover:bg-slate-50/90 transition-colors flex flex-col justify-between gap-1"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold tracking-wide text-slate-800 whitespace-nowrap">
              {slot.label.replace('1ST', '')}
              1
              <sup
                className={
                  isHighlighted
                    ? 'bg-amber-300 text-slate-900 px-0.5 rounded-sm font-bold'
                    : ''
                }
              >
                ST
              </sup>
            </span>
            {hasPaid && (
              <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
            )}
          </div>
          {hasPaid || hasCode ? (
            <div className="space-y-0.5">
              <div className="text-[11px] font-mono tabular-nums font-semibold text-[#14532D]">
                {hasPaid ? formatKsh(rec!.paidAmount) : 'Receipt logged'}
              </div>
              {hasCode && (
                <div className="text-[10px] font-mono text-slate-600 truncate">
                  {rec!.mpesaCode}
                </div>
              )}
            </div>
          ) : (
            <div className="text-[10px] text-slate-400">Add payment</div>
          )}
        </button>
      </td>
    );
  };

  return (
    <div className="space-y-6">
      {/* Banner / Setup Notice */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#166534]">
            <CalendarDays className="w-3.5 h-3.5" />
            5-Year Rent Schedule (June 2021 – June 2026)
          </div>
          <p className="text-sm text-slate-700">
            Imported all <strong>61 monthly rent due dates</strong> (1st of every month across 5 lease years) from{' '}
            <span className="font-mono text-xs text-slate-900">ASEMBO_RENT4_117276ae.pdf</span>.{' '}
            <span className="text-slate-500">
              June 1, 2023 (3rd Year) is highlighted as shown on the document.
            </span>
          </p>
          <p className="text-xs text-slate-500">
            The attached sheet contained due dates only (no rent amounts or M-Pesa receipt codes), so click any month below to record its payment and receipt code.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {owners.length > 1 && (
            <select
              value={activeOwner?.id || ''}
              onChange={(e) => onSelectOwner(e.target.value)}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
              aria-label="Select Asembo Hardware account"
            >
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
          {!activeOwner ? (
            <button
              type="button"
              onClick={onInitializeMainOwner}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Initialize Asembo Account
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onEditOwner(activeOwner)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <Edit2 className="w-3.5 h-3.5" />
              Set Rate / Edit Account
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
        <div className="p-4">
          <div className="text-xs text-slate-500">Scheduled Due Dates</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {stats.totalMonths} months
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Payments Recorded</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-[#15803D] mt-1">
            {stats.recordedCount} / {stats.totalMonths}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Pending Months</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {stats.pendingCount}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">5-Year Total Paid</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-[#14532D] mt-1">
            {formatKsh(stats.totalPaid)}
          </div>
        </div>
      </div>

      {/* Exact 5-Year Matrix matching ASEMBO_RENT4_117276ae.pdf */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            5-Year Due-Date Matrix (June 2021 – June 2026)
          </h2>
          <span className="text-xs text-slate-500">
            Click any month to record rent & M-Pesa receipt
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white text-xs">
                {ASEMBO_FIVE_YEAR_SCHEDULE.map((col) => (
                  <th
                    key={col.heading}
                    className="border border-slate-700 px-3 py-2.5 text-left font-bold tracking-wide"
                  >
                    <div>{col.heading}</div>
                    <div className="font-mono font-normal text-slate-300 mt-0.5">
                      {col.startYear}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* June – December rows */}
              {Array.from({ length: 7 }, (_, rowIdx) => (
                <tr key={`first-${rowIdx}`}>
                  {ASEMBO_FIVE_YEAR_SCHEDULE.map((col) =>
                    renderMatrixCell(col.firstHalf[rowIdx])
                  )}
                </tr>
              ))}
              {/* Year Divider Row (2022–2026) */}
              <tr className="bg-slate-100">
                {ASEMBO_FIVE_YEAR_SCHEDULE.map((col) => (
                  <td
                    key={`divider-${col.endYear}`}
                    className="border border-slate-200 px-3 py-1.5 font-mono font-bold text-xs text-slate-900"
                  >
                    {col.endYear}
                  </td>
                ))}
              </tr>
              {/* January – June rows */}
              {Array.from({ length: 6 }, (_, rowIdx) => (
                <tr key={`second-${rowIdx}`}>
                  {ASEMBO_FIVE_YEAR_SCHEDULE.map((col) =>
                    renderMatrixCell(col.secondHalf[rowIdx])
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Chronological Payments List (61 unique due dates) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Asembo Hardware Payments List (June 2021 – June 2026)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Deduplicated chronological list of all 61 monthly due dates (overlapping June renewal dates counted once)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter month, year, or M-Pesa code…"
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white w-52"
            />
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-lg">
              {(
                [
                  { id: 'all', label: `All (${stats.totalMonths})` },
                  { id: 'recorded', label: `Recorded (${stats.recordedCount})` },
                  { id: 'pending', label: `Pending (${stats.pendingCount})` },
                ] as { id: ListFilter; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setListFilter(item.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    listFilter === item.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="text-left px-4 py-2.5 w-12">#</th>
                <th className="text-left px-4 py-2.5">Due Date</th>
                <th className="text-left px-4 py-2.5">Lease Year</th>
                <th className="text-right px-4 py-2.5">Expected</th>
                <th className="text-right px-4 py-2.5">Paid</th>
                <th className="text-left px-4 py-2.5">M-Pesa Receipt</th>
                <th className="text-left px-4 py-2.5">Date Paid</th>
                <th className="text-left px-4 py-2.5">Method</th>
                <th className="text-right px-4 py-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-xs text-slate-500">
                    No months match the current filter.
                  </td>
                </tr>
              ) : (
                filteredList.map((slot, idx) => {
                  const rec = activeOwner
                    ? payments[paymentKey(activeOwner.id, slot.year, slot.monthIndex)]
                    : undefined;
                  const expected =
                    rec && Number.isFinite(rec.expectedAmount)
                      ? rec.expectedAmount
                      : activeOwner?.monthlyRate || 0;
                  const paid = rec?.paidAmount || 0;
                  const isHighlighted = slot.dueDate === ASEMBO_HIGHLIGHTED_DUE_DATE;

                  return (
                    <tr
                      key={slot.dueDate}
                      className={
                        isHighlighted
                          ? 'bg-amber-50/70 hover:bg-amber-50'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="px-4 py-2.5 font-mono tabular-nums text-xs text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="font-medium text-xs text-slate-900">
                          {MONTH_SHORT[slot.monthIndex]} 1, {slot.year}
                          {isHighlighted && (
                            <span className="ml-2 text-[10px] font-semibold text-amber-900 bg-amber-200/80 px-1.5 py-0.5 rounded">
                              PDF Highlight
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {slot.dueDate}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                        {slot.leaseYears.join(' / ')}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {expected > 0 ? formatKsh(expected) : <span className="text-slate-400">Not set</span>}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap">
                        {paid > 0 ? (
                          <span className="text-[#15803D]">{formatKsh(paid)}</span>
                        ) : (
                          <span className="text-slate-400 font-normal">Pending</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-800 whitespace-nowrap">
                        {rec?.mpesaCode || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {rec?.paymentDate || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                        {paid > 0 || rec?.mpesaCode ? rec?.paymentMethod || 'M-Pesa' : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditor(slot)}
                          className="px-2.5 py-1 text-xs font-medium text-[#166534] bg-emerald-50 hover:bg-emerald-100 rounded-md"
                        >
                          {paid > 0 || rec?.mpesaCode ? 'Edit' : 'Record'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inline Payment Editor Modal */}
      {editingSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {MONTH_SHORT[editingSlot.monthIndex]} 1, {editingSlot.year} Payment
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Asembo Hardware · Due {editingSlot.dueDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSlot(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Expected (Ksh)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={expectedAmountInput}
                    onChange={(e) => setExpectedAmountInput(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Paid Amount (Ksh)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={paidAmountInput}
                    onChange={(e) => setPaidAmountInput(e.target.value)}
                    placeholder="Enter amount paid"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  M-Pesa Receipt Code
                </label>
                <input
                  type="text"
                  value={mpesaCodeInput}
                  onChange={(e) => setMpesaCodeInput(e.target.value.toUpperCase())}
                  placeholder="e.g. QJH48K2P9L"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    value={paymentDateInput}
                    onChange={(e) => setPaymentDateInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Method
                  </label>
                  <select
                    value={paymentMethodInput}
                    onChange={(e) => setPaymentMethodInput(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="M-Pesa">M-Pesa</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Optional reference or notes"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingSlot(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
                >
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
