import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit2,
  FileDown,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import {
  downloadAllOwnersBatchPdf,
  downloadMasterLedgerPdf,
  downloadOwnerLedgerPdf,
} from '../utils/pdfReports';
import { AppState, ContainerOwner } from '../types';
import {
  computeOwnerAllYearsSummary,
  computeOwnerYearLedger,
  downloadFile,
  escapeCsvCell,
  formatKsh,
} from '../utils/format';

interface OwnersViewProps {
  state: AppState;
  selectedYear: number;
  onSelectYear: (year: number) => void;
  onOpenLedger: (ownerId: string) => void;
  onAddOwner: (propertyId?: string) => void;
  onEditOwner: (owner: ContainerOwner) => void;
  onDeleteOwner: (ownerId: string) => void;
  onBulkAdd: (propertyId?: string) => void;
}

export const OwnersView: React.FC<OwnersViewProps> = ({
  state,
  selectedYear,
  onSelectYear,
  onOpenLedger,
  onAddOwner,
  onEditOwner,
  onDeleteOwner,
  onBulkAdd,
}) => {
  const [search, setSearch] = useState('');
  const [propertyFilter, setPropertyFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const propsById = useMemo(
    () => new Map(state.properties.map((p) => [p.id, p])),
    [state.properties]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.owners
      .filter((o) => {
        if (propertyFilter !== 'all' && o.propertyId !== propertyFilter) return false;
        if (statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (!q) return true;
        const inOwner =
          o.name.toLowerCase().includes(q) ||
          o.phone.toLowerCase().includes(q) ||
          o.accountNo.toLowerCase().includes(q) ||
          String(o.slotNumber).includes(q);
        const inTenants = o.tenants.some(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.phone.toLowerCase().includes(q)
        );
        return inOwner || inTenants;
      })
      .sort((a, b) => {
        if (a.propertyId !== b.propertyId) return a.propertyId.localeCompare(b.propertyId);
        return a.slotNumber - b.slotNumber;
      });
  }, [state.owners, search, propertyFilter, statusFilter]);

  const handleExportCsv = () => {
    const headers = [
      'Slot',
      'Property',
      'Owner Name',
      'Owner Phone',
      'Paybill',
      'Account No',
      'Units/Tenants',
      'Tenant Details',
      'Monthly Rate (Ksh)',
      'Billing Cycle',
      'Status',
      `${selectedYear} Expected`,
      `${selectedYear} Paid`,
      `${selectedYear} Arrears`,
      `All Years (${state.availableYears[0]}-${state.availableYears[state.availableYears.length - 1]}) Arrears`,
    ];

    const rows = filtered.map((o) => {
      const prop = propsById.get(o.propertyId);
      const ys = computeOwnerYearLedger(o, selectedYear, state.payments);
      const as = computeOwnerAllYearsSummary(o, state.availableYears, state.payments);
      const tenantText = o.tenants
        .map((t) => `${t.unitLabel}: ${t.name || '—'} ${t.phone || ''}`.trim())
        .join(' | ');
      return [
        o.slotNumber,
        prop?.name || '',
        o.name,
        o.phone,
        o.paybill,
        o.accountNo,
        o.tenants.length,
        tenantText,
        o.monthlyRate,
        o.billingCycle,
        o.status,
        ys.totalExpected,
        ys.totalPaid,
        ys.totalArrears,
        as.totalArrears,
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    downloadFile(
      `suqomuqo-container-owners-${selectedYear}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Container Owners
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {filtered.length} shown of {state.owners.length} registered · Track owners, variable tenant counts, and arrears
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const label =
                propertyFilter === 'all'
                  ? 'All Properties'
                  : propsById.get(propertyFilter)?.name || 'Property';
              downloadAllOwnersBatchPdf(filtered, state, selectedYear, label);
            }}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5" />
            All Owner Contracts ({filtered.length} Pages)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadMasterLedgerPdf(state, {
                propertyId: propertyFilter,
                year: selectedYear,
                monthIndex: 'all',
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            Summary PDF
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => onBulkAdd(propertyFilter !== 'all' ? propertyFilter : undefined)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5" />
            Bulk Add
          </button>
          <button
            type="button"
            onClick={() => onAddOwner(propertyFilter !== 'all' ? propertyFilter : undefined)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Owner
          </button>
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search owner name, tenant name, phone, slot #, or account no..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white transition-colors"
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Notice Given">Notice Given</option>
            <option value="Inactive">Inactive</option>
          </select>

          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
            {state.availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => onSelectYear(yr)}
                className={`px-2.5 py-1.5 text-xs font-mono tabular-nums font-medium rounded-md transition-colors whitespace-nowrap ${
                  yr === selectedYear
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800">No container owners found</p>
            <p className="text-xs text-slate-500 mt-1">
              Try adjusting your search or add a new container owner to this property.
            </p>
            <button
              type="button"
              onClick={() => onAddOwner(propertyFilter !== 'all' ? propertyFilter : undefined)}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Container Owner
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="text-left px-4 py-3 w-14">Slot</th>
                  <th className="text-left px-4 py-3">Container Owner</th>
                  <th className="text-left px-4 py-3">Property</th>
                  <th className="text-right px-4 py-3">Tenants</th>
                  <th className="text-right px-4 py-3">Rate / Mo</th>
                  <th className="text-right px-4 py-3">{selectedYear} Paid</th>
                  <th className="text-right px-4 py-3">{selectedYear} Arrears</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((owner) => {
                  const prop = propsById.get(owner.propertyId);
                  const ys = computeOwnerYearLedger(owner, selectedYear, state.payments);
                  const namedTenants = owner.tenants.filter((t) => t.name.trim()).length;

                  return (
                    <tr key={owner.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500">
                        #{owner.slotNumber}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenLedger(owner.id)}
                          className="text-left group"
                        >
                          <div className="font-medium text-slate-900 group-hover:text-[#166534] transition-colors">
                            {owner.name}
                          </div>
                          <div className="text-xs text-slate-500 font-mono tabular-nums">
                            {owner.phone || 'No tel'} · Acct {owner.accountNo || 'Not set'}
                          </div>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                        {prop?.name || 'Unassigned'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {owner.tenants.length > 0 ? (
                          <>
                            {owner.tenants.length} unit{owner.tenants.length === 1 ? '' : 's'}
                            <div className="text-[11px] text-slate-400">
                              {namedTenants} named
                            </div>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatKsh(owner.monthlyRate)}
                        <div className="text-[11px] text-slate-400">{owner.billingCycle}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-medium text-[#15803D] whitespace-nowrap">
                        {formatKsh(ys.totalPaid)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums text-xs font-medium whitespace-nowrap ${
                          ys.totalArrears > 0 ? 'text-[#B91C1C]' : 'text-slate-500'
                        }`}
                      >
                        {formatKsh(ys.totalArrears)}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            owner.status === 'Active'
                              ? 'text-[#15803D] font-medium'
                              : owner.status === 'Notice Given'
                              ? 'text-[#B45309] font-medium'
                              : 'text-slate-500'
                          }
                        >
                          {owner.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              downloadOwnerLedgerPdf(owner, prop, state, selectedYear)
                            }
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                            title={`Download ${owner.name} PDF statement`}
                            aria-label={`Download PDF statement for ${owner.name}`}
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenLedger(owner.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#166534] bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            Ledger
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditOwner(owner)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            aria-label={`Edit ${owner.name}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {pendingDeleteId === owner.id ? (
                            <div className="inline-flex items-center gap-1 ml-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteOwner(owner.id);
                                  setPendingDeleteId(null);
                                }}
                                className="px-2 py-1 text-[11px] font-medium text-white bg-red-600 hover:bg-red-700 rounded transition-colors"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(null)}
                                className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 rounded transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(owner.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                              aria-label={`Delete ${owner.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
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
