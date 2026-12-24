import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit2,
  FileDown,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { downloadOwnerLedgerPdf } from '../utils/pdfReports';
import { AppState, ContainerOwner, PaymentMethod, RentPayment } from '../types';
import {
  computeOwnerAllYearsSummary,
  computeOwnerYearLedger,
  downloadFile,
  escapeCsvCell,
  findDuplicateMpesaAcrossOwners,
  formatKsh,
  generateId,
  normalizeMpesaCode,
  paymentKey,
} from '../utils/format';
import { QuarterlyPaymentModal } from './QuarterlyPaymentModal';

interface LedgerViewProps {
  state: AppState;
  selectedOwnerId: string | null;
  selectedYear: number;
  scopedPropertyId?: string;
  onSelectOwner: (ownerId: string) => void;
  onSelectYear: (year: number) => void;
  onAddYear: (year: number) => void;
  onUpdateOwner: (owner: ContainerOwner) => void;
  onEditOwnerModal: (owner: ContainerOwner) => void;
  onUpsertPayment: (payment: RentPayment) => void;
  onBatchUpsertPayments: (payments: RentPayment[]) => void;
  onAddOwner: () => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  state,
  selectedOwnerId,
  selectedYear,
  scopedPropertyId,
  onSelectOwner,
  onSelectYear,
  onAddYear,
  onUpdateOwner,
  onEditOwnerModal,
  onUpsertPayment,
  onBatchUpsertPayments,
  onAddOwner,
}) => {
  const [showQuarterlyModal, setShowQuarterlyModal] = useState(false);

  const sortedOwners = useMemo(() => {
    return state.owners
      .filter((o) => (!scopedPropertyId ? true : o.propertyId === scopedPropertyId))
      .sort((a, b) => {
        if (a.propertyId !== b.propertyId) return a.propertyId.localeCompare(b.propertyId);
        return a.slotNumber - b.slotNumber;
      });
  }, [state.owners, scopedPropertyId]);

  const ownerIndex = Math.max(
    0,
    sortedOwners.findIndex((o) => o.id === selectedOwnerId)
  );
  const owner = sortedOwners[ownerIndex] || sortedOwners[0];

  const duplicateCodes = useMemo(
    () => findDuplicateMpesaAcrossOwners(state.payments),
    [state.payments]
  );

  if (!owner) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <h2 className="text-lg font-semibold text-slate-900">No Container Owners Yet</h2>
        <p className="text-sm text-slate-500 mt-1">
          Add your first container owner to open their rent payment ledger.
        </p>
        <button
          type="button"
          onClick={onAddOwner}
          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Add Container Owner
        </button>
      </div>
    );
  }

  const property = state.properties.find((p) => p.id === owner.propertyId);
  const ledger = computeOwnerYearLedger(owner, selectedYear, state.payments);
  const allYearsSummary = computeOwnerAllYearsSummary(
    owner,
    state.availableYears,
    state.payments
  );

  const agreementTitle =
    property?.customTermsTitle || state.agreementTitle;
  const agreementTerms =
    property?.customTerms && property.customTerms.length > 0
      ? property.customTerms
      : state.agreementTerms;

  const updateMonthField = (
    monthIndex: number,
    patch: Partial<
      Pick<
        RentPayment,
        'expectedAmount' | 'paidAmount' | 'mpesaCode' | 'paymentDate' | 'paymentMethod' | 'notes'
      >
    >
  ) => {
    const key = paymentKey(owner.id, selectedYear, monthIndex);
    const existing = state.payments[key];
    const next: RentPayment = {
      key,
      ownerId: owner.id,
      year: selectedYear,
      monthIndex,
      expectedAmount:
        patch.expectedAmount !== undefined
          ? Math.max(0, Number(patch.expectedAmount) || 0)
          : existing?.expectedAmount ?? owner.monthlyRate,
      paidAmount:
        patch.paidAmount !== undefined
          ? Math.max(0, Number(patch.paidAmount) || 0)
          : existing?.paidAmount ?? 0,
      mpesaCode:
        patch.mpesaCode !== undefined
          ? normalizeMpesaCode(patch.mpesaCode)
          : existing?.mpesaCode ?? '',
      paymentDate:
        patch.paymentDate !== undefined ? patch.paymentDate : existing?.paymentDate ?? '',
      paymentMethod:
        patch.paymentMethod !== undefined
          ? patch.paymentMethod
          : existing?.paymentMethod ?? 'M-Pesa',
      notes: patch.notes !== undefined ? patch.notes : existing?.notes ?? '',
      updatedAt: new Date().toISOString(),
    };
    onUpsertPayment(next);
  };

  const handleQuarterlyAllocate = (params: {
    quarterMonths: readonly number[];
    totalAmount: number;
    mpesaCode: string;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => {
    const perMonth = Math.floor(params.totalAmount / 3);
    const remainder = params.totalAmount - perMonth * 3;
    const now = new Date().toISOString();

    const batch: RentPayment[] = params.quarterMonths.map((monthIndex, idx) => {
      const key = paymentKey(owner.id, selectedYear, monthIndex);
      const existing = state.payments[key];
      const alloc = idx === 0 ? perMonth + remainder : perMonth;
      return {
        key,
        ownerId: owner.id,
        year: selectedYear,
        monthIndex,
        expectedAmount: existing?.expectedAmount ?? owner.monthlyRate,
        paidAmount: alloc,
        mpesaCode: params.mpesaCode,
        paymentDate: params.paymentDate,
        paymentMethod: params.paymentMethod,
        notes: params.notes,
        updatedAt: now,
      };
    });
    onBatchUpsertPayments(batch);
  };

  const handleInlineTenantChange = (
    tenantId: string,
    field: 'name' | 'phone' | 'unitLabel',
    value: string
  ) => {
    onUpdateOwner({
      ...owner,
      tenants: owner.tenants.map((t) =>
        t.id === tenantId ? { ...t, [field]: value } : t
      ),
    });
  };

  const handleAddTenantInline = () => {
    onUpdateOwner({
      ...owner,
      tenants: [
        ...owner.tenants,
        {
          id: generateId('tenant'),
          name: '',
          phone: '',
          unitLabel: `Tenant ${owner.tenants.length + 1}`,
          businessType: '',
        },
      ],
    });
  };

  const handleRemoveTenantInline = (tenantId: string) => {
    onUpdateOwner({
      ...owner,
      tenants: owner.tenants.filter((t) => t.id !== tenantId),
    });
  };

  const handleExportOwnerCsv = () => {
    const lines: string[] = [];
    lines.push([state.companyName].map(escapeCsvCell).join(','));
    lines.push(['PAYBILL', owner.paybill, 'ACCOUNT NO', owner.accountNo].map(escapeCsvCell).join(','));
    lines.push(['PROPERTY', property?.name || '', 'YEAR', selectedYear].map(escapeCsvCell).join(','));
    lines.push(['NAME OF CONTAINER OWNER', owner.name, 'TEL', owner.phone].map(escapeCsvCell).join(','));
    lines.push(['UNITS', owner.tenants.length, 'MONTHLY RATE', owner.monthlyRate].map(escapeCsvCell).join(','));
    owner.tenants.forEach((t, i) => {
      lines.push(
        [`TENANT ${i + 1}`, t.name, t.phone].map(escapeCsvCell).join(',')
      );
    });
    lines.push('');
    lines.push(
      ['MONTH', 'QUARTER', 'EXPECTED (KSH)', 'PAID AMOUNT (KSH)', 'ARREARS (KSH)', 'MPESA RECEIPT CODE', 'PAYMENT DATE', 'METHOD', 'NOTES']
        .map(escapeCsvCell)
        .join(',')
    );
    ledger.rows.forEach((r) => {
      lines.push(
        [
          r.monthName,
          r.quarterId,
          r.expectedAmount,
          r.paidAmount,
          r.arrears,
          r.mpesaCode,
          r.paymentDate,
          r.paymentMethod,
          r.notes,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    });
    lines.push(
      ['TOTAL', '', ledger.totalExpected, ledger.totalPaid, ledger.totalArrears, '', '', '', '']
        .map(escapeCsvCell)
        .join(',')
    );
    lines.push('');
    lines.push([agreementTitle].map(escapeCsvCell).join(','));
    agreementTerms.forEach((term, idx) => {
      lines.push([`${idx + 1}. ${term}`].map(escapeCsvCell).join(','));
    });

    const slug = owner.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadFile(
      `${slug}-${selectedYear}-rent-ledger.csv`,
      lines.join('\n'),
      'text/csv;charset=utf-8;'
    );
  };

  const handleAddPreviousYear = () => {
    const minYear = Math.min(...state.availableYears);
    onAddYear(minYear - 1);
  };

  const goPrevOwner = () => {
    const prev = (ownerIndex - 1 + sortedOwners.length) % sortedOwners.length;
    onSelectOwner(sortedOwners[prev].id);
  };

  const goNextOwner = () => {
    const next = (ownerIndex + 1) % sortedOwners.length;
    onSelectOwner(sortedOwners[next].id);
  };

  return (
    <div className="space-y-5">
      {/* Top Interactive Toolbar (Hidden on print) */}
      <div className="no-print flex flex-col gap-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={goPrevOwner}
              className="p-2 bg-white border border-slate-200 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              aria-label="Previous container owner"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <select
              value={owner.id}
              onChange={(e) => onSelectOwner(e.target.value)}
              aria-label="Select container owner"
              className="px-3 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg text-slate-900 min-w-[240px] max-w-[340px]"
            >
              {sortedOwners.map((o) => {
                const p = state.properties.find((pr) => pr.id === o.propertyId);
                return (
                  <option key={o.id} value={o.id}>
                    #{o.slotNumber} · {o.name} ({p?.name || 'Property'})
                  </option>
                );
              })}
            </select>

            <button
              type="button"
              onClick={goNextOwner}
              className="p-2 bg-white border border-slate-200 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              aria-label="Next container owner"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onEditOwnerModal(owner)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <Edit2 className="w-3.5 h-3.5" />
              Edit Owner
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowQuarterlyModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap"
            >
              Record Quarterly ({formatKsh(owner.monthlyRate * 3)})
            </button>
            <button
              type="button"
              onClick={handleExportOwnerCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => downloadOwnerLedgerPdf(owner, property, state, selectedYear)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-[#166534] text-white hover:bg-[#14532D] rounded-lg whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 rounded-lg whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
          </div>
        </div>

        {/* Backdated Year Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {state.availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => onSelectYear(yr)}
                className={`px-3.5 py-1.5 text-xs font-mono tabular-nums font-medium rounded-md transition-colors whitespace-nowrap ${
                  yr === selectedYear
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {yr}
              </button>
            ))}
            <button
              type="button"
              onClick={handleAddPreviousYear}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md whitespace-nowrap"
              title="Add earlier backdated year"
            >
              + Earlier Year
            </button>
          </div>

          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {selectedYear} Net:{' '}
            <span
              className={
                ledger.totalArrears > 0
                  ? 'text-[#B91C1C] font-semibold'
                  : 'text-[#15803D] font-semibold'
              }
            >
              {ledger.netBalance > 0
                ? `Arrears ${formatKsh(ledger.netBalance)}`
                : ledger.netBalance < 0
                ? `Advance ${formatKsh(Math.abs(ledger.netBalance))}`
                : 'Settled (Ksh 0)'}
            </span>
            {' · '}
            All Years ({state.availableYears[0]}–
            {state.availableYears[state.availableYears.length - 1]}):{' '}
            <span className="font-semibold text-slate-800">
              {formatKsh(allYearsSummary.totalArrears)} arrears
            </span>
          </div>
        </div>
      </div>

      {/* Main Statement Sheet (Faithfully mirrors the attached PDF on screen & in print!) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 print-container">
        {/* Document Header matching attached PDF */}
        <div className="text-center pb-5 border-b border-slate-300">
          <div className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            {state.companyName}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-sm font-mono tabular-nums font-semibold text-slate-900">
            <span>PAYBILL: {owner.paybill}</span>
            <span>ACCOUNT NO: {owner.accountNo}</span>
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            NAME: {owner.name}
          </div>
          <h1 className="mt-3 text-lg sm:text-xl font-bold tracking-tight text-slate-900 uppercase">
            {selectedYear} {property?.name || 'PROPERTY'} RENT PAYMENT COLLECTION
          </h1>
          <div className="mt-1 text-xs text-slate-500 no-print">
            {owner.containerSize} · {formatKsh(owner.monthlyRate)} / month ·{' '}
            {owner.billingCycle === 'Quarterly'
              ? `Quarterly advance (${formatKsh(owner.monthlyRate * 3)})`
              : 'Monthly billing'}{' '}
            · Status: {owner.status}
          </div>
        </div>

        {/* Owner & Variable Tenants Information Table (matching PDF page 1 grid) */}
        <div className="mt-5 border border-slate-300 rounded-lg overflow-hidden print-break-inside-avoid">
          <div className="grid grid-cols-1 sm:grid-cols-12 border-b border-slate-300 bg-slate-50/70">
            <div className="sm:col-span-8 px-4 py-2.5 sm:border-r border-slate-300 flex items-center gap-2 text-sm">
              <span className="font-semibold text-slate-700 whitespace-nowrap">
                NAME OF CONTAINER OWNER:
              </span>
              <span className="font-bold text-slate-900">{owner.name}</span>
            </div>
            <div className="sm:col-span-4 px-4 py-2.5 border-t sm:border-t-0 border-slate-300 flex items-center gap-2 text-sm">
              <span className="font-semibold text-slate-700 whitespace-nowrap">UNITS:</span>
              <span className="font-mono tabular-nums font-bold text-slate-900">
                {owner.tenants.length}
              </span>
              <span className="text-xs text-slate-500 ml-auto no-print">
                Slot #{owner.slotNumber}
              </span>
            </div>
          </div>

          <div className="px-4 py-2 border-b border-slate-300 flex items-center gap-3 text-sm">
            <label
              htmlFor="owner-tel-inline"
              className="font-semibold text-slate-700 whitespace-nowrap"
            >
              TEL:
            </label>
            <input
              id="owner-tel-inline"
              type="tel"
              value={owner.phone}
              onChange={(e) => onUpdateOwner({ ...owner, phone: e.target.value })}
              placeholder="Enter container owner phone number"
              className="flex-1 text-sm font-mono tabular-nums bg-transparent border-none py-0.5 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0"
            />
          </div>

          {/* Dynamic Tenants Rows */}
          <div className="divide-y divide-slate-200">
            {owner.tenants.length === 0 ? (
              <div className="px-4 py-3 text-xs text-slate-500">
                No tenants added under this owner yet.
              </div>
            ) : (
              owner.tenants.map((tenant, idx) => (
                <div
                  key={tenant.id}
                  className="px-4 py-2 flex flex-col sm:flex-row sm:items-center gap-2"
                >
                  <div className="w-40 shrink-0 flex items-center">
                    <span className="text-xs font-semibold text-slate-700 uppercase">
                      {tenant.unitLabel || `TENANT ${idx + 1}`} NAME & NUMBER
                    </span>
                  </div>
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={tenant.name}
                      onChange={(e) =>
                        handleInlineTenantChange(tenant.id, 'name', e.target.value)
                      }
                      placeholder={`Tenant ${idx + 1} full name`}
                      aria-label={`Tenant ${idx + 1} name`}
                      className="px-2.5 py-1 text-sm border border-transparent hover:border-slate-200 focus:border-[#166534] rounded bg-transparent text-slate-900 placeholder:text-slate-400"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="tel"
                        value={tenant.phone}
                        onChange={(e) =>
                          handleInlineTenantChange(tenant.id, 'phone', e.target.value)
                        }
                        placeholder="Phone number (e.g. 07XX XXX XXX)"
                        aria-label={`Tenant ${idx + 1} phone`}
                        className="flex-1 px-2.5 py-1 text-sm font-mono tabular-nums border border-transparent hover:border-slate-200 focus:border-[#166534] rounded bg-transparent text-slate-900 placeholder:text-slate-400"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveTenantInline(tenant.id)}
                        className="no-print p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors"
                        aria-label={`Remove tenant ${idx + 1}`}
                        title="Remove tenant slot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="no-print px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              All changes save automatically in your browser
            </span>
            <button
              type="button"
              onClick={handleAddTenantInline}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#166534] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Tenant Slot
            </button>
          </div>
        </div>

        {/* 12-Month Payment Collection Table (with M-Pesa Receipt Code column!) */}
        <div className="mt-6 overflow-x-auto border border-slate-300 rounded-lg">
          <table className="w-full text-sm print-table border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300 text-xs font-semibold text-slate-700 uppercase">
                <th className="text-left px-3 py-3 w-[130px] border-r border-slate-200">
                  Month
                </th>
                <th className="text-right px-3 py-3 w-[120px] border-r border-slate-200">
                  Expected (Ksh)
                </th>
                <th className="text-right px-3 py-3 w-[135px] border-r border-slate-200">
                  Paid Amount
                </th>
                <th className="text-right px-3 py-3 w-[125px] border-r border-slate-200">
                  Arrears
                </th>
                <th className="text-left px-3 py-3 min-w-[155px] border-r border-slate-200">
                  M-Pesa Receipt Code
                </th>
                <th className="text-left px-3 py-3 w-[135px] border-r border-slate-200">
                  Date Paid
                </th>
                <th className="text-left px-3 py-3 min-w-[130px] no-print">
                  Notes
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ledger.rows.map((row) => {
                const isQuarterStart = row.monthIndex % 3 === 0;
                const normalizedCode = normalizeMpesaCode(row.mpesaCode);
                const isDuplicateAcrossOwners =
                  normalizedCode && Boolean(duplicateCodes[normalizedCode]);

                return (
                  <tr
                    key={row.monthIndex}
                    className={`${
                      isQuarterStart && row.monthIndex > 0
                        ? 'border-t-2 border-t-slate-300'
                        : ''
                    } hover:bg-slate-50/80 transition-colors`}
                  >
                    <td className="px-3 py-2 border-r border-slate-200 whitespace-nowrap">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {row.monthName}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">
                          {row.quarterId}
                        </span>
                      </div>
                    </td>

                    <td className="px-2 py-1.5 border-r border-slate-200">
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={row.expectedAmount}
                        onChange={(e) =>
                          updateMonthField(row.monthIndex, {
                            expectedAmount: Number(e.target.value),
                          })
                        }
                        aria-label={`${row.monthName} expected rent`}
                        className="w-full text-right text-xs font-mono tabular-nums px-2 py-1.5 bg-transparent rounded border border-transparent hover:border-slate-200 focus:border-[#166534] text-slate-700"
                      />
                    </td>

                    <td className="px-2 py-1.5 border-r border-slate-200">
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={row.paidAmount === 0 && !row.hasRecord ? '' : row.paidAmount}
                        placeholder="0"
                        onChange={(e) =>
                          updateMonthField(row.monthIndex, {
                            paidAmount: e.target.value === '' ? 0 : Number(e.target.value),
                          })
                        }
                        aria-label={`${row.monthName} paid amount`}
                        className="w-full text-right text-xs font-mono tabular-nums font-medium px-2 py-1.5 bg-transparent rounded border border-transparent hover:border-slate-200 focus:border-[#166534] text-[#15803D] placeholder:text-slate-300"
                      />
                    </td>

                    <td
                      className={`px-3 py-2 border-r border-slate-200 text-right text-xs font-mono tabular-nums whitespace-nowrap ${
                        row.arrears > 0
                          ? 'text-[#B91C1C] font-medium'
                          : row.arrears < 0
                          ? 'text-[#15803D] font-medium'
                          : 'text-slate-500'
                      }`}
                    >
                      {row.arrears > 0
                        ? formatKsh(row.arrears)
                        : row.arrears < 0
                        ? `+${formatKsh(Math.abs(row.arrears))} cr`
                        : 'Ksh 0'}
                    </td>

                    <td className="px-2 py-1.5 border-r border-slate-200">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={row.mpesaCode}
                          placeholder="e.g. UBK4H8X9P2"
                          onChange={(e) =>
                            updateMonthField(row.monthIndex, {
                              mpesaCode: e.target.value,
                            })
                          }
                          aria-label={`${row.monthName} M-Pesa receipt code`}
                          className={`w-full text-xs font-mono uppercase px-2 py-1.5 bg-transparent rounded border ${
                            isDuplicateAcrossOwners
                              ? 'border-amber-400 bg-amber-50 text-amber-900'
                              : 'border-transparent hover:border-slate-200 focus:border-[#166534] text-slate-900'
                          } placeholder:text-slate-300 placeholder:normal-case`}
                        />
                        {isDuplicateAcrossOwners && (
                          <span
                            title="This M-Pesa code is also recorded under another container owner"
                            className="text-amber-600 shrink-0 no-print"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-2 py-1.5 border-r border-slate-200">
                      <input
                        type="date"
                        value={row.paymentDate}
                        onChange={(e) =>
                          updateMonthField(row.monthIndex, {
                            paymentDate: e.target.value,
                          })
                        }
                        aria-label={`${row.monthName} payment date`}
                        className="w-full text-xs font-mono tabular-nums px-1.5 py-1.5 bg-transparent rounded border border-transparent hover:border-slate-200 focus:border-[#166534] text-slate-700"
                      />
                    </td>

                    <td className="px-2 py-1.5 no-print">
                      <input
                        type="text"
                        value={row.notes}
                        placeholder="Note"
                        onChange={(e) =>
                          updateMonthField(row.monthIndex, { notes: e.target.value })
                        }
                        aria-label={`${row.monthName} notes`}
                        className="w-full text-xs px-2 py-1.5 bg-transparent rounded border border-transparent hover:border-slate-200 focus:border-[#166534] text-slate-700 placeholder:text-slate-300"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-300 text-xs font-semibold">
                <td className="px-3 py-3 border-r border-slate-200 text-slate-900">
                  TOTAL ({selectedYear})
                </td>
                <td className="px-3 py-3 border-r border-slate-200 text-right font-mono tabular-nums text-slate-900">
                  {formatKsh(ledger.totalExpected)}
                </td>
                <td className="px-3 py-3 border-r border-slate-200 text-right font-mono tabular-nums text-[#15803D]">
                  {formatKsh(ledger.totalPaid)}
                </td>
                <td
                  className={`px-3 py-3 border-r border-slate-200 text-right font-mono tabular-nums ${
                    ledger.totalArrears > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                  }`}
                >
                  {ledger.netBalance > 0
                    ? formatKsh(ledger.netBalance)
                    : ledger.netBalance < 0
                    ? `+${formatKsh(Math.abs(ledger.netBalance))} cr`
                    : 'Ksh 0'}
                </td>
                <td colSpan={3} className="px-3 py-3 text-slate-600 font-normal">
                  Collection rate: <span className="font-mono font-semibold tabular-nums">{ledger.collectionRate.toFixed(1)}%</span>
                  {' · '}
                  {ledger.paidMonths} paid, {ledger.partialMonths} partial, {ledger.unpaidMonths} unpaid
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Multi-Year Backdated Summary Strip */}
        <div className="mt-6 print-break-inside-avoid">
          <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wide mb-2.5">
            Multi-Year Backdated Balance ({state.availableYears[0]} –{' '}
            {state.availableYears[state.availableYears.length - 1]})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {state.availableYears.map((yr) => {
              const s = computeOwnerYearLedger(owner, yr, state.payments);
              const isSelected = yr === selectedYear;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => onSelectYear(yr)}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    isSelected
                      ? 'border-[#166534] bg-emerald-50/40'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                    {yr}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#15803D] mt-1">
                    Paid: {formatKsh(s.totalPaid)}
                  </div>
                  <div
                    className={`text-xs font-mono tabular-nums ${
                      s.totalArrears > 0 ? 'text-[#B91C1C]' : 'text-slate-500'
                    }`}
                  >
                    Arrears: {formatKsh(s.totalArrears)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Agreement Terms & Conditions (Verbatim section below ledger matching page 2 of PDF) */}
        <div className="mt-8 pt-6 border-t border-slate-300 print-break-inside-avoid">
          <h2 className="text-base font-bold text-slate-900 underline underline-offset-4">
            {agreementTitle}
          </h2>
          <ol className="mt-3 space-y-1.5 text-sm text-slate-800 list-decimal list-inside">
            {agreementTerms.map((term, idx) => (
              <li key={idx} className="leading-relaxed">
                {term}
              </li>
            ))}
          </ol>

          {/* Signature lines (clearly visible in print & clean at bottom on screen) */}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-8 pt-4">
            <div>
              <div className="border-b border-slate-400 h-8" />
              <div className="text-xs text-slate-600 mt-1.5 flex items-center justify-between">
                <span>Landlord ({state.companyName})</span>
                <span>Date</span>
              </div>
            </div>
            <div>
              <div className="border-b border-slate-400 h-8" />
              <div className="text-xs text-slate-600 mt-1.5 flex items-center justify-between">
                <span>Container Owner ({owner.name})</span>
                <span>Date</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <QuarterlyPaymentModal
        isOpen={showQuarterlyModal}
        onClose={() => setShowQuarterlyModal(false)}
        owner={owner}
        year={selectedYear}
        onAllocate={handleQuarterlyAllocate}
      />
    </div>
  );
};
