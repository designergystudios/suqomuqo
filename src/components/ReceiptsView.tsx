import React, { useMemo, useState } from 'react';
import { AlertTriangle, Download, Search } from 'lucide-react';
import { AppState } from '../types';
import {
  MONTH_SHORT,
  downloadFile,
  escapeCsvCell,
  findDuplicateMpesaAcrossOwners,
  formatKsh,
  normalizeMpesaCode,
} from '../utils/format';

interface ReceiptsViewProps {
  state: AppState;
  onOpenOwnerLedger: (ownerId: string, year: number) => void;
}

export const ReceiptsView: React.FC<ReceiptsViewProps> = ({
  state,
  onOpenOwnerLedger,
}) => {
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [propertyFilter, setPropertyFilter] = useState<string>('all');
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);

  const ownersById = useMemo(
    () => new Map(state.owners.map((o) => [o.id, o])),
    [state.owners]
  );
  const propsById = useMemo(
    () => new Map(state.properties.map((p) => [p.id, p])),
    [state.properties]
  );
  const duplicateCodes = useMemo(
    () => findDuplicateMpesaAcrossOwners(state.payments),
    [state.payments]
  );

  const entries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(state.payments)
      .filter((p) => p.paidAmount > 0 || p.mpesaCode.trim() !== '')
      .filter((p) => {
        const owner = ownersById.get(p.ownerId);
        if (!owner) return false;
        if (yearFilter !== 'all' && p.year !== Number(yearFilter)) return false;
        if (propertyFilter !== 'all' && owner.propertyId !== propertyFilter) return false;
        const code = normalizeMpesaCode(p.mpesaCode);
        if (onlyDuplicates && (!code || !duplicateCodes[code])) return false;
        if (!q) return true;
        return (
          p.mpesaCode.toLowerCase().includes(q) ||
          owner.name.toLowerCase().includes(q) ||
          owner.accountNo.toLowerCase().includes(q) ||
          (p.notes || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.paymentDate || b.updatedAt).localeCompare(a.paymentDate || a.updatedAt));
  }, [state.payments, ownersById, search, yearFilter, propertyFilter, onlyDuplicates, duplicateCodes]);

  const totalLogged = entries.reduce((sum, e) => sum + e.paidAmount, 0);
  const duplicateCount = Object.keys(duplicateCodes).length;

  const handleExportCsv = () => {
    const headers = [
      'M-Pesa Receipt Code',
      'Owner Name',
      'Property',
      'Month',
      'Year',
      'Paid Amount (Ksh)',
      'Expected (Ksh)',
      'Payment Date',
      'Method',
      'Duplicate Flag',
      'Notes',
    ];
    const rows = entries.map((e) => {
      const owner = ownersById.get(e.ownerId);
      const prop = owner ? propsById.get(owner.propertyId) : undefined;
      const code = normalizeMpesaCode(e.mpesaCode);
      const isDup = code && duplicateCodes[code] ? 'DUPLICATE ACROSS OWNERS' : '';
      return [
        e.mpesaCode,
        owner?.name || '',
        prop?.name || '',
        MONTH_SHORT[e.monthIndex],
        e.year,
        e.paidAmount,
        e.expectedAmount,
        e.paymentDate,
        e.paymentMethod,
        isDup,
        e.notes || '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    downloadFile('suqomuqo-mpesa-receipts.csv', csv, 'text/csv;charset=utf-8;');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            M-Pesa Receipt Log
          </h1>
          <p className="text-sm text-slate-500 mt-1 font-mono tabular-nums">
            {entries.length} entries · Total {formatKsh(totalLogged)}
            {duplicateCount > 0 ? ` · ${duplicateCount} duplicate code warning${duplicateCount === 1 ? '' : 's'}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          Export Receipts CSV
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search M-Pesa code (e.g. UBK4H8X9P2), owner name, or note..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={propertyFilter}
            onChange={(e) => setPropertyFilter(e.target.value)}
            aria-label="Filter by property"
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="all">All Properties</option>
            {state.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Filter by year"
            className="px-3 py-2 text-xs font-mono font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="all">All Years</option>
            {state.availableYears.map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyDuplicates((v) => !v)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              onlyDuplicates
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Duplicates Only ({duplicateCount})
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {entries.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800">No payment receipts found</p>
            <p className="text-xs text-slate-500 mt-1">
              Record monthly or quarterly payments inside any container owner’s rent ledger to populate this log.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="text-left px-4 py-3">M-Pesa Code</th>
                  <th className="text-left px-4 py-3">Container Owner</th>
                  <th className="text-left px-4 py-3">Property</th>
                  <th className="text-left px-4 py-3">Period</th>
                  <th className="text-left px-4 py-3">Date Paid</th>
                  <th className="text-right px-4 py-3">Amount</th>
                  <th className="text-left px-4 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => {
                  const owner = ownersById.get(entry.ownerId);
                  const prop = owner ? propsById.get(owner.propertyId) : undefined;
                  const code = normalizeMpesaCode(entry.mpesaCode);
                  const isDup = code && Boolean(duplicateCodes[code]);

                  return (
                    <tr
                      key={entry.key}
                      onClick={() => owner && onOpenOwnerLedger(owner.id, entry.year)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-slate-900">
                          {entry.mpesaCode || '—'}
                          {isDup && (
                            <span
                              className="inline-flex items-center gap-1 text-amber-700 font-sans font-medium"
                              title="Same code used on multiple owners"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Duplicate
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-900 font-medium">
                        {owner?.name || 'Unknown'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {prop?.name || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {MONTH_SHORT[entry.monthIndex]} {entry.year}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {entry.paymentDate || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold text-[#15803D] whitespace-nowrap">
                        {formatKsh(entry.paidAmount)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 truncate max-w-[200px]">
                        {entry.notes || entry.paymentMethod}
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
  );
};
