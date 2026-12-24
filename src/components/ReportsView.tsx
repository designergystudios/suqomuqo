import React, { useMemo, useState } from 'react';
import {
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  Printer,
  Search,
} from 'lucide-react';
import { AppState } from '../types';
import {
  MONTH_NAMES,
  MONTH_SHORT,
  computeOwnerAllYearsSummary,
  computeOwnerYearLedger,
  downloadFile,
  escapeCsvCell,
  formatKsh,
} from '../utils/format';
import {
  downloadAllOwnersBatchPdf,
  downloadMasterLedgerPdf,
  downloadOwnerLedgerPdf,
} from '../utils/pdfReports';

interface ReportsViewProps {
  state: AppState;
  selectedYear: number;
  selectedOwnerId: string | null;
  onSelectYear: (year: number) => void;
  onSelectOwner: (ownerId: string) => void;
  onOpenOwnerLedger: (ownerId: string, year?: number) => void;
}

type ReportTab = 'master' | 'owner' | 'batch';

export const ReportsView: React.FC<ReportsViewProps> = ({
  state,
  selectedYear,
  selectedOwnerId,
  onSelectYear,
  onSelectOwner,
  onOpenOwnerLedger,
}) => {
  const [tab, setTab] = useState<ReportTab>('master');
  const [propertyFilter, setPropertyFilter] = useState<string>('all');
  const [yearScope, setYearScope] = useState<number | 'all'>(selectedYear);
  const [monthScope, setMonthScope] = useState<number | 'all'>('all');
  const [ownerSearch, setOwnerSearch] = useState('');
  const [selectedBatchIds, setSelectedBatchIds] = useState<Set<string>>(() => new Set());
  const [statusMsg, setStatusMsg] = useState('');

  const propsById = useMemo(
    () => new Map(state.properties.map((p) => [p.id, p])),
    [state.properties]
  );

  const scopedOwners = useMemo(() => {
    const q = ownerSearch.trim().toLowerCase();
    return state.owners
      .filter((o) => propertyFilter === 'all' || o.propertyId === propertyFilter)
      .filter((o) => {
        if (!q) return true;
        return (
          o.name.toLowerCase().includes(q) ||
          o.phone.toLowerCase().includes(q) ||
          String(o.slotNumber).includes(q)
        );
      })
      .sort((a, b) => {
        if (a.propertyId !== b.propertyId) return a.propertyId.localeCompare(b.propertyId);
        return a.slotNumber - b.slotNumber;
      });
  }, [state.owners, propertyFilter, ownerSearch]);

  const ownerIdsSet = useMemo(
    () => new Set(scopedOwners.map((o) => o.id)),
    [scopedOwners]
  );
  const ownersById = useMemo(
    () => new Map(state.owners.map((o) => [o.id, o])),
    [state.owners]
  );

  const years = useMemo(
    () => (yearScope === 'all' ? state.availableYears : [yearScope]),
    [yearScope, state.availableYears]
  );
  const months = useMemo(
    () =>
      monthScope === 'all'
        ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
        : [monthScope],
    [monthScope]
  );

  const masterStats = useMemo(() => {
    let totalExpected = 0;
    let totalPaid = 0;

    const periodRows =
      yearScope === 'all'
        ? years.map((yr) => {
            let exp = 0;
            let pd = 0;
            let rcpts = 0;
            scopedOwners.forEach((o) => {
              months.forEach((mIdx) => {
                const rec = state.payments[`${o.id}_${yr}_${mIdx}`];
                exp += rec && Number.isFinite(rec.expectedAmount) ? rec.expectedAmount : o.monthlyRate;
                pd += rec && Number.isFinite(rec.paidAmount) ? rec.paidAmount : 0;
                if (rec && (rec.paidAmount > 0 || rec.mpesaCode.trim() !== '')) rcpts += 1;
              });
            });
            totalExpected += exp;
            totalPaid += pd;
            return {
              label: String(yr),
              expected: exp,
              paid: pd,
              arrears: Math.max(0, exp - pd),
              pct: exp > 0 ? Math.min(100, (pd / exp) * 100) : 0,
              receipts: rcpts,
            };
          })
        : months.map((mIdx) => {
            const yr = yearScope;
            let exp = 0;
            let pd = 0;
            let rcpts = 0;
            scopedOwners.forEach((o) => {
              const rec = state.payments[`${o.id}_${yr}_${mIdx}`];
              exp += rec && Number.isFinite(rec.expectedAmount) ? rec.expectedAmount : o.monthlyRate;
              pd += rec && Number.isFinite(rec.paidAmount) ? rec.paidAmount : 0;
              if (rec && (rec.paidAmount > 0 || rec.mpesaCode.trim() !== '')) rcpts += 1;
            });
            totalExpected += exp;
            totalPaid += pd;
            return {
              label: MONTH_NAMES[mIdx],
              expected: exp,
              paid: pd,
              arrears: Math.max(0, exp - pd),
              pct: exp > 0 ? Math.min(100, (pd / exp) * 100) : 0,
              receipts: rcpts,
            };
          });

    const ownerSummaryRows = scopedOwners.map((o) => {
      let exp = 0;
      let pd = 0;
      let rcpts = 0;
      years.forEach((yr) => {
        months.forEach((mIdx) => {
          const rec = state.payments[`${o.id}_${yr}_${mIdx}`];
          exp += rec && Number.isFinite(rec.expectedAmount) ? rec.expectedAmount : o.monthlyRate;
          pd += rec && Number.isFinite(rec.paidAmount) ? rec.paidAmount : 0;
          if (rec && (rec.paidAmount > 0 || rec.mpesaCode.trim() !== '')) rcpts += 1;
        });
      });
      return {
        owner: o,
        expected: exp,
        paid: pd,
        arrears: Math.max(0, exp - pd),
        receipts: rcpts,
      };
    });

    const receipts = Object.values(state.payments)
      .filter(
        (p) =>
          ownerIdsSet.has(p.ownerId) &&
          years.includes(p.year) &&
          months.includes(p.monthIndex) &&
          (p.paidAmount > 0 || p.mpesaCode.trim() !== '')
      )
      .sort((a, b) => {
        if (a.year !== b.year) return b.year - a.year;
        if (a.monthIndex !== b.monthIndex) return b.monthIndex - a.monthIndex;
        return (b.paymentDate || b.updatedAt).localeCompare(a.paymentDate || a.updatedAt);
      });

    const totalArrears = Math.max(0, totalExpected - totalPaid);
    const pct = totalExpected > 0 ? Math.min(100, (totalPaid / totalExpected) * 100) : 0;

    return {
      totalExpected,
      totalPaid,
      totalArrears,
      pct,
      periodRows,
      ownerSummaryRows,
      receipts,
    };
  }, [scopedOwners, years, months, state.payments, ownerIdsSet, yearScope]);

  const activeOwner =
    ownersById.get(selectedOwnerId || '') || scopedOwners[0] || state.owners[0];
  const activeOwnerProperty = activeOwner
    ? propsById.get(activeOwner.propertyId)
    : undefined;
  const activeOwnerYearLedger = activeOwner
    ? computeOwnerYearLedger(activeOwner, selectedYear, state.payments)
    : null;
  const activeOwnerAllYears = activeOwner
    ? computeOwnerAllYearsSummary(activeOwner, state.availableYears, state.payments)
    : null;
  const activeOwnerReceipts = useMemo(() => {
    if (!activeOwner) return [];
    return Object.values(state.payments)
      .filter(
        (p) =>
          p.ownerId === activeOwner.id &&
          p.year === selectedYear &&
          (p.paidAmount > 0 || p.mpesaCode.trim() !== '')
      )
      .sort((a, b) => a.monthIndex - b.monthIndex);
  }, [activeOwner, selectedYear, state.payments]);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3500);
  };

  const handleDownloadMasterPdf = () => {
    downloadMasterLedgerPdf(state, {
      propertyId: propertyFilter,
      year: yearScope,
      monthIndex: monthScope,
    });
    flash('Master ledger PDF downloaded.');
  };

  const handleDownloadSingleOwnerPdf = (ownerId: string, yr: number) => {
    const owner = ownersById.get(ownerId);
    if (!owner) return;
    downloadOwnerLedgerPdf(owner, propsById.get(owner.propertyId), state, yr);
    flash(`Downloaded PDF statement for ${owner.name} (${yr}).`);
  };

  const riatOwners = useMemo(
    () =>
      state.owners
        .filter((o) => o.propertyId === 'prop-riat-market')
        .sort((a, b) => a.slotNumber - b.slotNumber),
    [state.owners]
  );

  const handleDownloadRiatPacket = () => {
    if (riatOwners.length === 0) return;
    const yr = yearScope === 'all' ? selectedYear : yearScope;
    downloadAllOwnersBatchPdf(riatOwners, state, yr, 'RIAT Market');
    flash(
      `Downloaded RIAT Market packet (${riatOwners.length} pages — 1 single page per container owner, ${yr}).`
    );
  };

  const handleDownloadAllBatchPdf = () => {
    const targetOwners =
      selectedBatchIds.size > 0
        ? scopedOwners.filter((o) => selectedBatchIds.has(o.id))
        : scopedOwners;
    if (targetOwners.length === 0) return;
    const scopeLabel =
      propertyFilter === 'all'
        ? 'All Properties'
        : propsById.get(propertyFilter)?.name || 'Property';
    const yr = yearScope === 'all' ? selectedYear : yearScope;
    downloadAllOwnersBatchPdf(targetOwners, state, yr, scopeLabel);
    flash(
      `Downloaded ${targetOwners.length}-page PDF packet (1 single page per owner, ${yr}).`
    );
  };

  const handleExportMasterCsv = () => {
    const headers = [
      'Receipt Code',
      'Date Paid',
      'Owner Name',
      'Property',
      'Month',
      'Year',
      'Method',
      'Expected (Ksh)',
      'Paid (Ksh)',
      'Notes',
    ];
    const rows = masterStats.receipts.map((p) => {
      const o = ownersById.get(p.ownerId);
      const pr = o ? propsById.get(o.propertyId) : undefined;
      return [
        p.mpesaCode,
        p.paymentDate,
        o?.name || '',
        pr?.name || '',
        MONTH_SHORT[p.monthIndex],
        p.year,
        p.paymentMethod,
        p.expectedAmount,
        p.paidAmount,
        p.notes || '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    downloadFile(
      `suqomuqo-ledger-report-${yearScope}.csv`,
      [headers.map(escapeCsvCell).join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8;'
    );
    flash('CSV ledger report exported.');
  };

  const toggleBatchId = (id: string) => {
    setSelectedBatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllBatch = () => {
    if (selectedBatchIds.size === scopedOwners.length && scopedOwners.length > 0) {
      setSelectedBatchIds(new Set());
    } else {
      setSelectedBatchIds(new Set(scopedOwners.map((o) => o.id)));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Ledger Reports & PDF Statements
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Generate downloadable PDF statements for all payments, yearly summaries, monthly breakdowns, and every container owner with receipts attached
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportMasterCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print View
          </button>
          <button
            type="button"
            onClick={handleDownloadMasterPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            Summary Ledger PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadRiatPacket}
            disabled={riatOwners.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg whitespace-nowrap disabled:opacity-50"
          >
            <FileDown className="w-4 h-4" />
            RIAT {riatOwners.length} Owner Contracts ({riatOwners.length} Pages)
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="no-print text-sm text-[#15803D] bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
          {statusMsg}
        </div>
      )}

      {/* Report Type Tabs */}
      <div className="no-print border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
        {(
          [
            { id: 'master', label: 'All Payments Report' },
            { id: 'owner', label: 'Owner Statement (Yearly / Monthly)' },
            { id: 'batch', label: `All Owners Contracts (${state.owners.length} Pages)` },
          ] as { id: ReportTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'border-[#166534] text-[#14532D]'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Filters Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <select
          value={propertyFilter}
          onChange={(e) => {
            setPropertyFilter(e.target.value);
            setSelectedBatchIds(new Set());
          }}
          aria-label="Filter report by property"
          className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
        >
          <option value="all">All Properties ({state.owners.length} owners)</option>
          {state.properties.map((p) => {
            const cnt = state.owners.filter((o) => o.propertyId === p.id).length;
            return (
              <option key={p.id} value={p.id}>
                {p.name} ({cnt} owners)
              </option>
            );
          })}
        </select>

        {tab === 'master' && (
          <>
            <select
              value={yearScope === 'all' ? 'all' : String(yearScope)}
              onChange={(e) =>
                setYearScope(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              aria-label="Filter report by year"
              className="px-3 py-2 text-xs font-mono font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="all">
                All Years ({state.availableYears[0]}–{state.availableYears[state.availableYears.length - 1]})
              </option>
              {state.availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  Year {yr}
                </option>
              ))}
            </select>

            <select
              value={monthScope === 'all' ? 'all' : String(monthScope)}
              onChange={(e) =>
                setMonthScope(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              aria-label="Filter report by month"
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="all">All 12 Months</option>
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={String(idx)}>
                  {m}
                </option>
              ))}
            </select>
          </>
        )}

        {(tab === 'owner' || tab === 'batch') && (
          <select
            value={selectedYear}
            onChange={(e) => onSelectYear(Number(e.target.value))}
            aria-label="Select statement year"
            className="px-3 py-2 text-xs font-mono font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
          >
            {state.availableYears.map((yr) => (
              <option key={yr} value={yr}>
                Statement Year {yr}
              </option>
            ))}
          </select>
        )}

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={ownerSearch}
            onChange={(e) => setOwnerSearch(e.target.value)}
            placeholder="Filter owners by name, slot #, or phone..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
          />
        </div>
      </div>

      {/* TAB 1: All Payments Master Report */}
      {tab === 'master' && (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
            <div className="p-5">
              <div className="text-xs text-slate-500">Expected Rent</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatKsh(masterStats.totalExpected)}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Total Collected</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
                {formatKsh(masterStats.totalPaid)}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Total Arrears</div>
              <div
                className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                  masterStats.totalArrears > 0 ? 'text-[#B91C1C]' : 'text-slate-900'
                }`}
              >
                {formatKsh(masterStats.totalArrears)}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Receipts Recorded</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {masterStats.receipts.length}
                <span className="text-xs font-normal text-slate-500 ml-2">
                  ({masterStats.pct.toFixed(1)}%)
                </span>
              </div>
            </div>
          </div>

          {/* Monthly / Yearly Breakdown Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                {yearScope === 'all'
                  ? 'Yearly Payments Breakdown'
                  : `Monthly Payments Breakdown (${yearScope})`}
              </h2>
              <button
                type="button"
                onClick={handleDownloadMasterPdf}
                className="text-xs font-semibold text-[#166534] hover:underline whitespace-nowrap"
              >
                Download PDF Report
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="text-left px-5 py-3">
                      {yearScope === 'all' ? 'Year' : 'Month'}
                    </th>
                    <th className="text-right px-4 py-3">Expected</th>
                    <th className="text-right px-4 py-3">Collected</th>
                    <th className="text-right px-4 py-3">Arrears</th>
                    <th className="text-right px-4 py-3">Achievement</th>
                    <th className="text-right px-5 py-3">Receipts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {masterStats.periodRows.map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-semibold text-slate-900 text-xs">
                        {row.label}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-700">
                        {formatKsh(row.expected)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold text-[#15803D]">
                        {formatKsh(row.paid)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums text-xs ${
                          row.arrears > 0 ? 'text-[#B91C1C]' : 'text-slate-500'
                        }`}
                      >
                        {formatKsh(row.arrears)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-700">
                        {row.pct.toFixed(1)}%
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-xs text-slate-700">
                        {row.receipts}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Per-Owner Summary with instant PDF button on every row */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Container Owner Payments Summary ({masterStats.ownerSummaryRows.length} owners)
              </h2>
              <button
                type="button"
                onClick={handleDownloadAllBatchPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#14532D] bg-emerald-50 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Download All {masterStats.ownerSummaryRows.length} Owner PDFs
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="text-left px-4 py-3 w-12">Slot</th>
                    <th className="text-left px-4 py-3">Container Owner</th>
                    <th className="text-left px-4 py-3">Property</th>
                    <th className="text-right px-4 py-3">Expected</th>
                    <th className="text-right px-4 py-3">Collected</th>
                    <th className="text-right px-4 py-3">Arrears</th>
                    <th className="text-right px-4 py-3">Receipts</th>
                    <th className="text-right px-4 py-3">Statement PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {masterStats.ownerSummaryRows.map(({ owner, expected, paid, arrears, receipts }) => {
                    const prop = propsById.get(owner.propertyId);
                    const pdfYr = yearScope === 'all' ? selectedYear : yearScope;
                    return (
                      <tr key={owner.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono tabular-nums text-xs text-slate-500">
                          #{owner.slotNumber}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {owner.name}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                          {prop?.name || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs text-slate-700">
                          {formatKsh(expected)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs font-semibold text-[#15803D]">
                          {formatKsh(paid)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono tabular-nums text-xs ${
                            arrears > 0 ? 'text-[#B91C1C]' : 'text-slate-500'
                          }`}
                        >
                          {formatKsh(arrears)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs text-slate-700">
                          {receipts}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDownloadSingleOwnerPdf(owner.id, pdfYr)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-md whitespace-nowrap"
                            >
                              <FileDown className="w-3 h-3" />
                              PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenOwnerLedger(owner.id, pdfYr)}
                              className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded"
                              title="Open Ledger"
                              aria-label={`Open ledger for ${owner.name}`}
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Itemized Payment Receipts Ledger */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">
                Itemized Payment Receipts ({masterStats.receipts.length})
              </h2>
            </div>
            {masterStats.receipts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No payment receipts recorded for the selected period.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="text-left px-4 py-3">M-Pesa Receipt</th>
                      <th className="text-left px-4 py-3">Date Paid</th>
                      <th className="text-left px-4 py-3">Container Owner</th>
                      <th className="text-left px-4 py-3">Property</th>
                      <th className="text-left px-4 py-3">Period</th>
                      <th className="text-right px-4 py-3">Amount Paid</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {masterStats.receipts.map((p) => {
                      const o = ownersById.get(p.ownerId);
                      const pr = o ? propsById.get(o.propertyId) : undefined;
                      return (
                        <tr key={p.key} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900">
                            {p.mpesaCode || 'No Code'}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-xs text-slate-600">
                            {p.paymentDate || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-sm font-medium text-slate-900">
                            {o?.name || 'Unknown'}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600">
                            {pr?.name || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-xs text-slate-700">
                            {MONTH_SHORT[p.monthIndex]} {p.year}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs font-bold text-[#15803D]">
                            {formatKsh(p.paidAmount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Single Container Owner Statement Preview + PDF Download */}
      {tab === 'owner' && activeOwner && activeOwnerYearLedger && activeOwnerAllYears && (
        <div className="space-y-5">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
            <select
              value={activeOwner.id}
              onChange={(e) => onSelectOwner(e.target.value)}
              aria-label="Choose container owner for statement"
              className="px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg text-slate-900 min-w-[260px]"
            >
              {scopedOwners.map((o) => {
                const p = propsById.get(o.propertyId);
                return (
                  <option key={o.id} value={o.id}>
                    #{o.slotNumber} · {o.name} ({p?.name || 'Property'})
                  </option>
                );
              })}
            </select>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenOwnerLedger(activeOwner.id, selectedYear)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
              >
                Edit Ledger
              </button>
              <button
                type="button"
                onClick={() => handleDownloadSingleOwnerPdf(activeOwner.id, selectedYear)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg whitespace-nowrap"
              >
                <FileDown className="w-4 h-4" />
                Download {activeOwner.name} PDF ({selectedYear})
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 print-container">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-300">
              <div>
                <div className="text-xs font-bold tracking-wider text-[#14532D] uppercase">
                  {state.companyName}
                </div>
                <h2 className="text-xl font-bold text-slate-900 mt-1">
                  {activeOwner.name} — {selectedYear} Rent Statement
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  {activeOwnerProperty?.name} · Slot #{activeOwner.slotNumber} · Paybill {activeOwner.paybill || '—'} · Acct {activeOwner.accountNo || '—'}
                </p>
              </div>
              <div className="text-left sm:text-right font-mono tabular-nums">
                <div className="text-xs text-slate-500">{selectedYear} Total Paid</div>
                <div className="text-2xl font-bold text-[#15803D]">
                  {formatKsh(activeOwnerYearLedger.totalPaid)}
                </div>
                <div
                  className={`text-xs font-semibold ${
                    activeOwnerYearLedger.totalArrears > 0 ? 'text-[#B91C1C]' : 'text-slate-500'
                  }`}
                >
                  Arrears: {formatKsh(activeOwnerYearLedger.totalArrears)}
                </div>
              </div>
            </div>

            {/* 12-Month Breakdown */}
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 font-semibold text-slate-700">
                    <th className="text-left px-3 py-2.5">Month</th>
                    <th className="text-center px-2 py-2.5">Qtr</th>
                    <th className="text-right px-3 py-2.5">Expected</th>
                    <th className="text-right px-3 py-2.5">Paid</th>
                    <th className="text-right px-3 py-2.5">Arrears</th>
                    <th className="text-left px-3 py-2.5">M-Pesa Receipt</th>
                    <th className="text-left px-3 py-2.5">Date Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeOwnerYearLedger.rows.map((r) => (
                    <tr key={r.monthIndex}>
                      <td className="px-3 py-2 font-semibold text-slate-900">{r.monthName}</td>
                      <td className="px-2 py-2 text-center font-mono text-slate-500">{r.quarterId}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{formatKsh(r.expectedAmount)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#15803D]">
                        {r.paidAmount > 0 ? formatKsh(r.paidAmount) : '—'}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-mono tabular-nums ${
                          r.arrears > 0 ? 'text-[#B91C1C]' : 'text-slate-500'
                        }`}
                      >
                        {r.arrears > 0 ? formatKsh(r.arrears) : r.arrears < 0 ? `+${formatKsh(Math.abs(r.arrears))} cr` : 'Ksh 0'}
                      </td>
                      <td className="px-3 py-2 font-mono uppercase text-slate-800">{r.mpesaCode || '—'}</td>
                      <td className="px-3 py-2 font-mono tabular-nums text-slate-600">{r.paymentDate || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Attached Receipts Preview */}
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2">
                Attached Payment Receipts ({activeOwnerReceipts.length})
              </h3>
              {activeOwnerReceipts.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No payment receipts recorded for {activeOwner.name} in {selectedYear} yet.
                </p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="text-left px-3 py-2">Receipt Code</th>
                        <th className="text-left px-3 py-2">Period</th>
                        <th className="text-left px-3 py-2">Date Paid</th>
                        <th className="text-left px-3 py-2">Method</th>
                        <th className="text-right px-3 py-2">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeOwnerReceipts.map((p) => (
                        <tr key={p.key}>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-900">{p.mpesaCode || 'No Code'}</td>
                          <td className="px-3 py-2 font-mono tabular-nums">{MONTH_SHORT[p.monthIndex]} {p.year}</td>
                          <td className="px-3 py-2 font-mono tabular-nums">{p.paymentDate || '—'}</td>
                          <td className="px-3 py-2">{p.paymentMethod}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#15803D]">{formatKsh(p.paidAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Multi-year Summary */}
            <div className="text-xs text-slate-600 font-mono tabular-nums pt-3 border-t border-slate-200">
              All Years ({state.availableYears[0]}–{state.availableYears[state.availableYears.length - 1]}): Expected {formatKsh(activeOwnerAllYears.totalExpected)} · Paid {formatKsh(activeOwnerAllYears.totalPaid)} · Arrears {formatKsh(activeOwnerAllYears.totalArrears)}
            </div>

            {/* Terms & Signing Block Preview */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 underline underline-offset-4">
                {activeOwnerProperty?.customTermsTitle || state.agreementTitle}
              </h3>
              <ol className="text-xs text-slate-700 space-y-1 list-decimal list-inside">
                {(activeOwnerProperty?.customTerms?.length
                  ? activeOwnerProperty.customTerms
                  : state.agreementTerms
                ).map((term, idx) => (
                  <li key={idx}>{term}</li>
                ))}
              </ol>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-10 text-xs text-slate-700">
                <div className="border-t border-slate-900 pt-2 space-y-1">
                  <div className="font-semibold text-slate-900">Landlord Signature / Date</div>
                  <div>Landlord’s Name: William.R.McTough</div>
                  <div>Tel No: _______________________________</div>
                  <div className="text-[11px] text-slate-500">{state.companyName}</div>
                </div>
                <div className="border-t border-slate-900 pt-2 space-y-1">
                  <div className="font-semibold text-slate-900">Container Owner Signature / Date</div>
                  <div>Owner’s Name: {activeOwner.name}</div>
                  <div>Tel No: {activeOwner.phone || '_______________________________'}</div>
                  <div className="text-[11px] text-slate-500">
                    {activeOwnerProperty?.name || 'Property'} · Slot #{activeOwner.slotNumber}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Batch All Owners PDF Packet */}
      {tab === 'batch' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Download Owner Contracts & Statements Packet ({selectedYear})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Strictly <strong>1 single A4 page per container owner</strong> — each page includes tenants, 12-month breakdown, M-Pesa receipts, Terms & Conditions summary, and Landlord (<strong>William.R.McTough</strong>) + Owner signing space ready for printing and filing.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {riatOwners.length > 0 && propertyFilter !== 'prop-riat-market' && (
                <button
                  type="button"
                  onClick={handleDownloadRiatPacket}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-bold text-[#14532D] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4" />
                  RIAT Market ({riatOwners.length} Pages)
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadAllBatchPdf}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg whitespace-nowrap"
              >
                <FileDown className="w-4 h-4" />
                Download{' '}
                {selectedBatchIds.size > 0
                  ? `${selectedBatchIds.size} Selected (${selectedBatchIds.size} Pages)`
                  : `All ${scopedOwners.length} (${scopedOwners.length} Pages)`}
              </button>
            </div>
          </div>

          <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={
                  scopedOwners.length > 0 &&
                  selectedBatchIds.size === scopedOwners.length
                }
                onChange={toggleAllBatch}
                className="rounded border-slate-300"
              />
              Select all {scopedOwners.length} displayed owners
            </label>
            <span className="text-slate-500">
              {selectedBatchIds.size === 0
                ? 'None checked — button downloads all displayed owners'
                : `${selectedBatchIds.size} selected`}
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {scopedOwners.map((owner) => {
              const prop = propsById.get(owner.propertyId);
              const ys = computeOwnerYearLedger(owner, selectedYear, state.payments);
              const rcptCount = Object.values(state.payments).filter(
                (p) =>
                  p.ownerId === owner.id &&
                  p.year === selectedYear &&
                  (p.paidAmount > 0 || p.mpesaCode.trim() !== '')
              ).length;

              return (
                <div
                  key={owner.id}
                  className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <label className="flex items-center gap-3 min-w-0 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={selectedBatchIds.has(owner.id)}
                      onChange={() => toggleBatchId(owner.id)}
                      className="rounded border-slate-300 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        #{owner.slotNumber} · {owner.name}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {prop?.name || ''} · Paid: {formatKsh(ys.totalPaid)} · Arrears: {formatKsh(ys.totalArrears)} · {rcptCount} receipt{rcptCount === 1 ? '' : 's'}
                      </div>
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleDownloadSingleOwnerPdf(owner.id, selectedYear)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#14532D] bg-emerald-50 hover:bg-emerald-100 rounded-lg whitespace-nowrap shrink-0"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Single PDF
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
