import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Edit2,
  FileDown,
  FileSpreadsheet,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import {
  downloadAllOwnersBatchPdf,
  downloadMasterLedgerPdf,
  downloadOwnerLedgerPdf,
} from '../utils/pdfReports';
import { AppState, ContainerOwner, Property, RentPayment } from '../types';
import {
  MONTH_SHORT,
  computeOwnerYearLedger,
  findDuplicateMpesaAcrossOwners,
  formatKsh,
  normalizeMpesaCode,
} from '../utils/format';
import { LedgerView } from './LedgerView';
import { AsemboScheduleView } from './AsemboScheduleView';
import { ASEMBO_PROPERTY_ID } from '../data/asemboHardwareSchedule';

interface PropertyWorkspaceViewProps {
  property: Property;
  state: AppState;
  selectedYear: number;
  selectedOwnerId: string | null;
  onSelectYear: (year: number) => void;
  onSelectOwner: (ownerId: string) => void;
  onAddYear: (year: number) => void;
  onAddOwner: (propertyId: string) => void;
  onEditOwner: (owner: ContainerOwner) => void;
  onDeleteOwner: (ownerId: string) => void;
  onUpdateOwner: (owner: ContainerOwner) => void;
  onBulkAdd: (propertyId: string) => void;
  onUpsertPayment: (payment: RentPayment) => void;
  onBatchUpsertPayments: (payments: RentPayment[]) => void;
  onOpenPropertiesManager: () => void;
  onInitializeAsemboOwner?: () => ContainerOwner;
}

type PropertyTab = 'schedule' | 'owners' | 'ledger' | 'receipts' | 'terms';

export const PropertyWorkspaceView: React.FC<PropertyWorkspaceViewProps> = ({
  property,
  state,
  selectedYear,
  selectedOwnerId,
  onSelectYear,
  onSelectOwner,
  onAddYear,
  onAddOwner,
  onEditOwner,
  onDeleteOwner,
  onUpdateOwner,
  onBulkAdd,
  onUpsertPayment,
  onBatchUpsertPayments,
  onOpenPropertiesManager,
  onInitializeAsemboOwner,
}) => {
  const isAsembo = property.id === ASEMBO_PROPERTY_ID;
  const [activeTab, setActiveTab] = useState<PropertyTab>(isAsembo ? 'schedule' : 'owners');
  const [search, setSearch] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(property.id === ASEMBO_PROPERTY_ID ? 'schedule' : 'owners');
    setSearch('');
  }, [property.id]);

  const propertyOwners = useMemo(() => {
    return state.owners
      .filter((o) => o.propertyId === property.id)
      .sort((a, b) => a.slotNumber - b.slotNumber);
  }, [state.owners, property.id]);

  const ownerIdsSet = useMemo(
    () => new Set(propertyOwners.map((o) => o.id)),
    [propertyOwners]
  );

  const ownersById = useMemo(
    () => new Map(propertyOwners.map((o) => [o.id, o])),
    [propertyOwners]
  );

  const filteredOwners = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return propertyOwners;
    return propertyOwners.filter((o) => {
      const inOwner =
        o.name.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        o.accountNo.toLowerCase().includes(q) ||
        String(o.slotNumber).includes(q);
      const inTenants = o.tenants.some(
        (t) =>
          t.name.toLowerCase().includes(q) || t.phone.toLowerCase().includes(q)
      );
      return inOwner || inTenants;
    });
  }, [propertyOwners, search]);

  const propertyTotals = useMemo(() => {
    let expected = 0;
    let paid = 0;
    let tenants = 0;
    propertyOwners.forEach((o) => {
      const s = computeOwnerYearLedger(o, selectedYear, state.payments);
      expected += s.totalExpected;
      paid += s.totalPaid;
      tenants += o.tenants.length;
    });
    const arrears = Math.max(0, expected - paid);
    const rate = expected > 0 ? Math.min(100, (paid / expected) * 100) : 0;
    return { expected, paid, arrears, tenants, rate };
  }, [propertyOwners, selectedYear, state.payments]);

  const propertyReceipts = useMemo(() => {
    return Object.values(state.payments)
      .filter(
        (p) =>
          ownerIdsSet.has(p.ownerId) &&
          (p.paidAmount > 0 || p.mpesaCode.trim() !== '')
      )
      .sort((a, b) =>
        (b.paymentDate || b.updatedAt).localeCompare(a.paymentDate || a.updatedAt)
      );
  }, [state.payments, ownerIdsSet]);

  const duplicateCodes = useMemo(
    () => findDuplicateMpesaAcrossOwners(state.payments),
    [state.payments]
  );

  const activeLedgerOwnerId =
    selectedOwnerId && ownerIdsSet.has(selectedOwnerId)
      ? selectedOwnerId
      : propertyOwners[0]?.id || null;

  const agreementTitle = property.customTermsTitle || state.agreementTitle;
  const agreementTerms =
    property.customTerms && property.customTerms.length > 0
      ? property.customTerms
      : state.agreementTerms;

  return (
    <div className="space-y-6">
      {/* Property Header */}
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Building2 className="w-3.5 h-3.5" />
            <span>{state.companyName}</span>
            <span aria-hidden="true">·</span>
            <span>{property.location || property.code}</span>
            {property.defaultPaybill && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Paybill {property.defaultPaybill}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-1">
            {property.name}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {propertyOwners.length} container owner{propertyOwners.length === 1 ? '' : 's'} · {propertyTotals.tenants} tenant unit{propertyTotals.tenants === 1 ? '' : 's'} · {property.billingCycle} billing ({formatKsh(property.defaultMonthlyRate)}/mo default)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
            {Array.from(
              new Set(
                isAsembo
                  ? [2021, 2022, ...state.availableYears]
                  : state.availableYears
              )
            )
              .sort((a, b) => a - b)
              .map((yr) => (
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

          <button
            type="button"
            onClick={() =>
              downloadMasterLedgerPdf(state, {
                propertyId: property.id,
                year: selectedYear,
                monthIndex: 'all',
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            Ledger PDF
          </button>

          {propertyOwners.length > 0 && (
            <button
              type="button"
              onClick={() =>
                downloadAllOwnersBatchPdf(
                  propertyOwners,
                  state,
                  selectedYear,
                  property.name
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#14532D] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
              title={`Download ${propertyOwners.length} strictly 1-page owner statements/contracts with terms & signing space`}
            >
              <FileDown className="w-3.5 h-3.5" />
              All {propertyOwners.length} Owner Contracts ({propertyOwners.length}p)
            </button>
          )}

          <button
            type="button"
            onClick={() => onBulkAdd(property.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5" />
            Bulk Add
          </button>

          <button
            type="button"
            onClick={() => onAddOwner(property.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Owner
          </button>
        </div>
      </div>

      {/* Property-Specific KPI Strip */}
      <div className="no-print grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">
            {selectedYear} Expected
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {formatKsh(propertyTotals.expected)}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">
            {selectedYear} Collected
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-[#15803D] mt-1">
            {formatKsh(propertyTotals.paid)}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">
            {selectedYear} Arrears
          </div>
          <div
            className={`text-xl font-semibold font-mono tabular-nums mt-1 ${
              propertyTotals.arrears > 0 ? 'text-[#B91C1C]' : 'text-slate-900'
            }`}
          >
            {formatKsh(propertyTotals.arrears)}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">
            Collection Rate
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {propertyTotals.rate.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Property Workspace Tabs */}
      <div className="no-print border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
        {(
          [
            ...(isAsembo
              ? [{ id: 'schedule' as PropertyTab, label: '5-Year Schedule (2021–2026)' }]
              : []),
            { id: 'owners' as PropertyTab, label: `Owners (${propertyOwners.length})` },
            { id: 'ledger' as PropertyTab, label: 'Rent Ledger' },
            { id: 'receipts' as PropertyTab, label: `M-Pesa Receipts (${propertyReceipts.length})` },
            { id: 'terms' as PropertyTab, label: 'Terms & Details' },
          ] as { id: PropertyTab; label: string }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#166534] text-[#14532D]'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 0 (Asembo Hardware): 5-Year Schedule & Payment List */}
      {isAsembo && activeTab === 'schedule' && (
        <AsemboScheduleView
          owners={propertyOwners}
          payments={state.payments}
          selectedOwnerId={activeLedgerOwnerId}
          onSelectOwner={onSelectOwner}
          onInitializeMainOwner={() => {
            if (onInitializeAsemboOwner) {
              return onInitializeAsemboOwner();
            }
            onAddOwner(property.id);
            return propertyOwners[0];
          }}
          onUpsertPayment={onUpsertPayment}
          onEditOwner={onEditOwner}
        />
      )}

      {/* Tab 1: Owners strictly for THIS property */}
      {activeTab === 'owners' && (
        <div className="space-y-4">
          {propertyOwners.length > 0 && (
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${property.name} owners, tenants, or M-Pesa acct...`}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              />
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {propertyOwners.length === 0 ? (
              <div className="p-12 text-center">
                <h3 className="text-base font-semibold text-slate-900">
                  No owners in {property.name} yet
                </h3>
                <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                  {property.name} is completely separate from other properties. Add container owners or tenant records here to track rent and M-Pesa receipts for {property.name}.
                </p>
                <div className="mt-5 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onBulkAdd(property.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    <Users className="w-3.5 h-3.5" />
                    Bulk Add Slots
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddOwner(property.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add First Owner
                  </button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="text-left px-4 py-3 w-14">Slot</th>
                      <th className="text-left px-4 py-3">Container Owner</th>
                      <th className="text-right px-4 py-3">Tenants</th>
                      <th className="text-right px-4 py-3">Receipts</th>
                      <th className="text-right px-4 py-3">Rate / Mo</th>
                      <th className="text-right px-4 py-3">{selectedYear} Paid</th>
                      <th className="text-right px-4 py-3">{selectedYear} Arrears</th>
                      <th className="text-right px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOwners.map((owner) => {
                      const ys = computeOwnerYearLedger(
                        owner,
                        selectedYear,
                        state.payments
                      );
                      const ownerReceiptsCount = Object.values(state.payments).filter(
                        (p) =>
                          p.ownerId === owner.id &&
                          (p.paidAmount > 0 || p.mpesaCode.trim() !== '')
                      ).length;

                      return (
                        <tr key={owner.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500">
                            #{owner.slotNumber}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectOwner(owner.id);
                                setActiveTab('ledger');
                              }}
                              className="text-left group"
                            >
                              <div className="font-medium text-slate-900 group-hover:text-[#166534]">
                                {owner.name}
                              </div>
                              <div className="text-xs text-slate-500 font-mono tabular-nums">
                                {owner.phone || 'No tel'} · Acct {owner.accountNo || 'Not set'}
                              </div>
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {owner.tenants.length > 0
                              ? `${owner.tenants.length} unit${owner.tenants.length === 1 ? '' : 's'}`
                              : <span className="text-slate-400">—</span>}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-700">
                            {ownerReceiptsCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-700">
                            {formatKsh(owner.monthlyRate)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-medium text-[#15803D]">
                            {formatKsh(ys.totalPaid)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono tabular-nums text-xs font-medium ${
                              ys.totalArrears > 0 ? 'text-[#B91C1C]' : 'text-slate-500'
                            }`}
                          >
                            {formatKsh(ys.totalArrears)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  downloadOwnerLedgerPdf(
                                    owner,
                                    property,
                                    state,
                                    selectedYear
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                                title={`Download ${owner.name} PDF statement`}
                                aria-label={`Download PDF statement for ${owner.name}`}
                              >
                                <FileDown className="w-3.5 h-3.5" />
                                PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectOwner(owner.id);
                                  setActiveTab('ledger');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#166534] bg-emerald-50 hover:bg-emerald-100 rounded-md"
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                                Ledger
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditOwner(owner)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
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
                                    className="px-2 py-1 text-[11px] font-medium text-white bg-red-600 hover:bg-red-700 rounded"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteId(null)}
                                    className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 rounded"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteId(owner.id)}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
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
      )}

      {/* Tab 2: Rent Ledger scoped strictly to THIS property's owners */}
      {activeTab === 'ledger' && (
        <LedgerView
          state={state}
          selectedOwnerId={activeLedgerOwnerId}
          selectedYear={selectedYear}
          scopedPropertyId={property.id}
          onSelectOwner={onSelectOwner}
          onSelectYear={onSelectYear}
          onAddYear={onAddYear}
          onUpdateOwner={onUpdateOwner}
          onEditOwnerModal={onEditOwner}
          onUpsertPayment={onUpsertPayment}
          onBatchUpsertPayments={onBatchUpsertPayments}
          onAddOwner={() => onAddOwner(property.id)}
        />
      )}

      {/* Tab 3: M-Pesa Receipts strictly for THIS property */}
      {activeTab === 'receipts' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {propertyReceipts.length === 0 ? (
            <div className="p-10 text-center">
              <ReceiptText className="w-6 h-6 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-800">
                No M-Pesa receipts logged for {property.name} yet
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Open any owner record or Rent Ledger in {property.name} to add M-Pesa payment receipt codes.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="text-left px-4 py-3">M-Pesa Code</th>
                    <th className="text-left px-4 py-3">Container Owner</th>
                    <th className="text-left px-4 py-3">Period</th>
                    <th className="text-left px-4 py-3">Date Paid</th>
                    <th className="text-right px-4 py-3">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {propertyReceipts.map((r) => {
                    const owner = ownersById.get(r.ownerId);
                    const code = normalizeMpesaCode(r.mpesaCode);
                    const isDup = code && Boolean(duplicateCodes[code]);
                    return (
                      <tr
                        key={r.key}
                        onClick={() => {
                          if (owner) {
                            onSelectOwner(owner.id);
                            onSelectYear(r.year);
                            setActiveTab('ledger');
                          }
                        }}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                          {r.mpesaCode || '—'}{' '}
                          {isDup && (
                            <span className="text-amber-700 font-sans font-medium">
                              (Duplicate)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-900 font-medium">
                          {owner?.name || 'Unknown'}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono tabular-nums text-slate-600">
                          {MONTH_SHORT[r.monthIndex]} {r.year}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono tabular-nums text-slate-600">
                          {r.paymentDate || '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-xs font-semibold text-[#15803D]">
                          {formatKsh(r.paidAmount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Property Terms & Details */}
      {activeTab === 'terms' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {property.name} — Defaults & Agreement Terms
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                These defaults apply only to new owners added under {property.name}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPropertiesManager}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
            >
              Edit Property Settings
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-slate-200 text-sm">
            <div>
              <div className="text-xs text-slate-500">Default Paybill</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {property.defaultPaybill || 'Not set'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Default Account</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {property.defaultAccountNo || 'Per owner'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Default Rate</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {formatKsh(property.defaultMonthlyRate)}/mo
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Billing Cycle</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {property.billingCycle}
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900 underline underline-offset-4">
              {agreementTitle}
            </h3>
            <ol className="mt-3 space-y-1.5 text-sm text-slate-800 list-decimal list-inside">
              {agreementTerms.map((term, idx) => (
                <li key={idx}>{term}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
};
