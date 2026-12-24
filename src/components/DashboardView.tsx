import React, { useMemo } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  ExternalLink,
  MessageSquare,
  Plus,
  Users,
} from 'lucide-react';
import { AppState, ActiveView } from '../types';
import {
  MONTH_NAMES,
  MONTH_SHORT,
  computeOwnerYearLedger,
  formatKsh,
} from '../utils/format';
import {
  ReminderMode,
  formatKenyanWhatsAppNumber,
} from './WhatsAppRemindersModal';

interface DashboardViewProps {
  state: AppState;
  selectedYear: number;
  selectedMonthIndex: number;
  onSelectYear: (year: number) => void;
  onSelectMonth: (monthIndex: number) => void;
  onNavigate: (view: ActiveView) => void;
  onOpenPropertyWorkspace: (propertyId: string) => void;
  onOpenOwnerLedger: (ownerId: string) => void;
  onOpenAddOwner: (propertyId?: string) => void;
  onOpenBulkAdd: (propertyId?: string) => void;
  onOpenWhatsApp: (options?: { propertyId?: string; mode?: ReminderMode }) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  selectedYear,
  selectedMonthIndex,
  onSelectYear,
  onSelectMonth,
  onNavigate,
  onOpenPropertyWorkspace,
  onOpenOwnerLedger,
  onOpenAddOwner,
  onOpenBulkAdd,
  onOpenWhatsApp,
}) => {
  const years = state.availableYears;
  const activeMonthName = MONTH_NAMES[selectedMonthIndex];
  const activeMonthShort = MONTH_SHORT[selectedMonthIndex];

  const totalOwners = state.owners.length;
  const totalTenants = state.owners.reduce((sum, o) => sum + o.tenants.length, 0);

  // Calculate current month vs target AND 12-month trend
  const analytics = useMemo(() => {
    const monthlySeries = MONTH_SHORT.map((label, mIdx) => {
      let target = 0;
      let collected = 0;
      let paidOwners = 0;
      let partialOwners = 0;
      let unpaidOwners = 0;

      state.owners.forEach((owner) => {
        const key = `${owner.id}_${selectedYear}_${mIdx}`;
        const rec = state.payments[key];
        const expected =
          rec && Number.isFinite(rec.expectedAmount)
            ? rec.expectedAmount
            : owner.monthlyRate;
        const paid =
          rec && Number.isFinite(rec.paidAmount) ? rec.paidAmount : 0;

        target += expected;
        collected += paid;
        if (paid >= expected && expected > 0) paidOwners += 1;
        else if (paid > 0) partialOwners += 1;
        else if (expected > 0) unpaidOwners += 1;
      });

      const gap = Math.max(0, target - collected);
      const pct = target > 0 ? Math.min(100, (collected / target) * 100) : 0;

      return {
        monthIndex: mIdx,
        label,
        target,
        collected,
        gap,
        pct,
        paidOwners,
        partialOwners,
        unpaidOwners,
      };
    });

    const yearTarget = monthlySeries.reduce((s, m) => s + m.target, 0);
    const yearCollected = monthlySeries.reduce((s, m) => s + m.collected, 0);
    const yearGap = Math.max(0, yearTarget - yearCollected);
    const maxBarValue = Math.max(
      1,
      ...monthlySeries.map((m) => Math.max(m.target, m.collected))
    );

    const propertyStats = state.properties.map((prop) => {
      const propOwners = state.owners.filter((o) => o.propertyId === prop.id);
      let monthTarget = 0;
      let monthCollected = 0;
      let monthPaidOwners = 0;
      let yearPropTarget = 0;
      let yearPropCollected = 0;
      let tenants = 0;

      propOwners.forEach((owner) => {
        tenants += owner.tenants.length;
        const ys = computeOwnerYearLedger(owner, selectedYear, state.payments);
        yearPropTarget += ys.totalExpected;
        yearPropCollected += ys.totalPaid;
        const mRow = ys.rows[selectedMonthIndex];
        monthTarget += mRow.expectedAmount;
        monthCollected += mRow.paidAmount;
        if (mRow.paidAmount >= mRow.expectedAmount && mRow.expectedAmount > 0) {
          monthPaidOwners += 1;
        }
      });

      const monthGap = Math.max(0, monthTarget - monthCollected);
      const monthPct =
        monthTarget > 0 ? Math.min(100, (monthCollected / monthTarget) * 100) : 0;

      return {
        property: prop,
        ownerCount: propOwners.length,
        tenants,
        monthTarget,
        monthCollected,
        monthGap,
        monthPct,
        monthPaidOwners,
        yearPropTarget,
        yearPropCollected,
      };
    });

    // Owners still owing for the focused month
    const unpaidRows = state.owners
      .map((owner) => {
        const ys = computeOwnerYearLedger(owner, selectedYear, state.payments);
        const mRow = ys.rows[selectedMonthIndex];
        const balance = Math.max(0, mRow.expectedAmount - mRow.paidAmount);
        return {
          owner,
          expected: mRow.expectedAmount,
          paid: mRow.paidAmount,
          balance,
          yearArrears: ys.totalArrears,
        };
      })
      .filter((r) => r.balance > 0)
      .sort((a, b) => b.balance - a.balance || a.owner.slotNumber - b.owner.slotNumber);

    return {
      monthlySeries,
      activeMonth: monthlySeries[selectedMonthIndex],
      yearTarget,
      yearCollected,
      yearGap,
      maxBarValue,
      propertyStats,
      unpaidRows,
    };
  }, [state.owners, state.payments, state.properties, selectedYear, selectedMonthIndex]);

  const propsById = useMemo(
    () => new Map(state.properties.map((p) => [p.id, p])),
    [state.properties]
  );

  const ownersById = useMemo(
    () => new Map(state.owners.map((o) => [o.id, o])),
    [state.owners]
  );

  const recentPayments = useMemo(() => {
    return Object.values(state.payments)
      .filter((p) => p.paidAmount > 0 || p.mpesaCode.trim() !== '')
      .sort((a, b) => (b.paymentDate || b.updatedAt).localeCompare(a.paymentDate || a.updatedAt))
      .slice(0, 6);
  }, [state.payments]);

  const active = analytics.activeMonth;
  const yearPct =
    analytics.yearTarget > 0
      ? Math.min(100, (analytics.yearCollected / analytics.yearTarget) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Bold Prominent Company Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A2E1A] via-[#114226] to-[#0F172A] text-white p-6 sm:p-8 lg:p-10 shadow-sm">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <div className="relative flex flex-col xl:flex-row xl:items-end justify-between gap-6">
          <div className="max-w-3xl">
            <div className="text-xs font-semibold tracking-[0.18em] text-emerald-300 uppercase">
              Rent Collection & Property Management
            </div>
            <h1 className="mt-2 text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.08] text-white text-balance">
              {state.companyName}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-200 max-w-2xl">
              {state.properties.map((p) => p.name).join(' · ')} — {totalOwners} container holder{totalOwners === 1 ? '' : 's'} · {totalTenants} tenant unit{totalTenants === 1 ? '' : 's'} · M-Pesa Paybill {state.defaultPaybill}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenWhatsApp({ mode: 'meeting', propertyId: 'all' })}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap"
            >
              <CalendarClock className="w-4 h-4" />
              Meeting Notice
            </button>
            <button
              type="button"
              onClick={() => onOpenWhatsApp({ mode: 'rent', propertyId: 'all' })}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#0A2E1A] bg-emerald-300 hover:bg-emerald-200 rounded-xl transition-colors whitespace-nowrap shadow-sm"
            >
              <MessageSquare className="w-4 h-4" />
              Send WhatsApp Rent Reminders
            </button>
          </div>
        </div>
      </section>

      {/* Active Month & Year Focus Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          {MONTH_SHORT.map((m, idx) => {
            const isSelected = idx === selectedMonthIndex;
            const s = analytics.monthlySeries[idx];
            return (
              <button
                key={m}
                type="button"
                onClick={() => onSelectMonth(idx)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex flex-col items-center ${
                  isSelected
                    ? 'bg-[#0F172A] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>{m}</span>
                <span
                  className={`text-[10px] font-mono tabular-nums mt-0.5 ${
                    isSelected
                      ? 'text-emerald-300'
                      : s.pct >= 100
                      ? 'text-[#15803D]'
                      : s.pct > 0
                      ? 'text-amber-700'
                      : 'text-slate-400'
                  }`}
                >
                  {s.pct.toFixed(0)}%
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto shrink-0">
          {years.map((yr) => (
            <button
              key={yr}
              type="button"
              onClick={() => onSelectYear(yr)}
              className={`px-3 py-1.5 text-xs font-mono tabular-nums font-semibold rounded-md transition-colors whitespace-nowrap ${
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

      {/* HERO FOCUS: Current Monthly Payments vs Targets */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Dominant Monthly Target Scorecard */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                {activeMonthName} {selectedYear} — Payments vs Target
              </span>
              <span className="text-sm font-mono tabular-nums font-bold text-[#14532D]">
                {active.pct.toFixed(1)}%
              </span>
            </div>

            <div className="mt-4">
              <div className="text-xs font-medium text-slate-500">
                Collected in {activeMonthShort} {selectedYear}
              </div>
              <div className="text-4xl sm:text-[42px] font-bold font-mono tabular-nums tracking-tight text-[#14532D] leading-tight mt-1">
                {formatKsh(active.collected)}
              </div>
              <div className="text-sm text-slate-600 mt-1 font-mono tabular-nums">
                of <strong className="text-slate-900">{formatKsh(active.target)}</strong> monthly target
              </div>
            </div>

            {/* Bold Progress Bar */}
            <div className="mt-6">
              <div className="w-full h-5 bg-slate-100 rounded-lg overflow-hidden border border-slate-200">
                <div
                  className="h-full bg-gradient-to-r from-[#14532D] to-[#22C55E] transition-all duration-300"
                  style={{ width: `${active.pct}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-slate-600">
                  {active.paidOwners} paid · {active.partialOwners} partial · {active.unpaidOwners} unpaid
                </span>
                <span
                  className={
                    active.gap > 0
                      ? 'font-bold text-[#B91C1C]'
                      : 'font-bold text-[#15803D]'
                  }
                >
                  {active.gap > 0 ? `Gap: ${formatKsh(active.gap)}` : 'Target Met'}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-3 gap-4">
            <div>
              <div className="text-[11px] font-medium text-slate-500">
                Remaining Gap
              </div>
              <div
                className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                  active.gap > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                }`}
              >
                {formatKsh(active.gap)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">
                {selectedYear} Full Year
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {formatKsh(analytics.yearCollected)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">
                Year Target %
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {yearPct.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>

        {/* 12-Month Payments vs Target Chart */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Monthly Payments vs Target ({selectedYear})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any month bar to focus its collection progress and balance reminders
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-[#166534]" aria-hidden="true" />
                Collected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-slate-200 border border-slate-300" aria-hidden="true" />
                Target
              </span>
            </div>
          </div>

          <div className="flex items-end gap-2 sm:gap-3 h-[220px] pt-6 border-b border-slate-200">
            {analytics.monthlySeries.map((m) => {
              const targetHeightPct = Math.max(
                4,
                (m.target / analytics.maxBarValue) * 100
              );
              const collectedHeightPct =
                m.target > 0
                  ? Math.min(100, (m.collected / m.target) * 100)
                  : 0;
              const isSelected = m.monthIndex === selectedMonthIndex;

              return (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => onSelectMonth(m.monthIndex)}
                  title={`${m.label} ${selectedYear}: Collected ${formatKsh(m.collected)} / Target ${formatKsh(m.target)} (${m.pct.toFixed(1)}%)`}
                  className="flex-1 h-full flex flex-col items-center justify-end group focus-visible:outline-offset-4"
                >
                  <span
                    className={`text-[10px] font-mono tabular-nums mb-1.5 font-semibold transition-colors ${
                      isSelected
                        ? 'text-[#14532D]'
                        : 'text-slate-400 group-hover:text-slate-700'
                    }`}
                  >
                    {m.pct > 0 ? `${Math.round(m.pct)}%` : '0%'}
                  </span>
                  <div
                    className={`relative w-full max-w-[38px] rounded-t-md overflow-hidden border transition-colors ${
                      isSelected
                        ? 'bg-slate-200 border-[#0F172A]'
                        : 'bg-slate-100 border-slate-200 group-hover:bg-slate-200'
                    }`}
                    style={{ height: `${targetHeightPct}%` }}
                  >
                    <div
                      className={`absolute bottom-0 inset-x-0 transition-all duration-300 ${
                        isSelected ? 'bg-[#166534]' : 'bg-[#22C55E]/85 group-hover:bg-[#166534]'
                      }`}
                      style={{ height: `${collectedHeightPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 pt-2">
            {analytics.monthlySeries.map((m) => {
              const isSelected = m.monthIndex === selectedMonthIndex;
              return (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => onSelectMonth(m.monthIndex)}
                  className={`flex-1 text-center text-[11px] font-semibold transition-colors ${
                    isSelected
                      ? 'text-[#0F172A] underline underline-offset-4'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Separated Property Target Cards */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-slate-900">
            Properties — {activeMonthShort} {selectedYear} Target Breakdown
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('properties')}
            className="text-xs font-semibold text-[#166534] hover:underline whitespace-nowrap"
          >
            Manage Properties
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {analytics.propertyStats.map((row) => (
            <div
              key={row.property.id}
              className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#166534]" />
                    <h3 className="text-lg font-bold text-slate-900">
                      {row.property.name}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {row.ownerCount} owner{row.ownerCount === 1 ? '' : 's'} · {row.tenants} tenant unit{row.tenants === 1 ? '' : 's'} · {row.property.billingCycle}
                    {row.property.defaultPaybill ? ` · Paybill ${row.property.defaultPaybill}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPropertyWorkspace(row.property.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Open
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="mt-5 flex items-baseline justify-between gap-3">
                <div>
                  <span className="text-2xl font-bold font-mono tabular-nums text-[#14532D]">
                    {formatKsh(row.monthCollected)}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500 ml-2">
                    / {formatKsh(row.monthTarget)} target
                  </span>
                </div>
                <span className="text-sm font-mono tabular-nums font-bold text-slate-900">
                  {row.monthPct.toFixed(0)}%
                </span>
              </div>

              <div className="mt-2.5 w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#166534] rounded-full transition-all duration-300"
                  style={{ width: `${row.monthPct}%` }}
                />
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  {row.monthPaidOwners}/{row.ownerCount} paid · Gap:{' '}
                  <strong className={row.monthGap > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'}>
                    {formatKsh(row.monthGap)}
                  </strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenWhatsApp({ propertyId: row.property.id, mode: 'rent' })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#14532D] bg-emerald-50 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Remind
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAddOwner(row.property.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Owner
                  </button>
                  {row.ownerCount < 5 && (
                    <button
                      type="button"
                      onClick={() => onOpenBulkAdd(row.property.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg whitespace-nowrap"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Bulk
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Row: Action Needed (Unpaid Owners) + Recent M-Pesa Receipts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Collections for Selected Month */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Pending {activeMonthShort} {selectedYear} Balances ({analytics.unpaidRows.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Quick-message container holders on WhatsApp or open their ledger
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenWhatsApp({ mode: 'rent', propertyId: 'all' })}
              className="text-xs font-semibold text-[#166534] hover:underline whitespace-nowrap"
            >
              Remind All
            </button>
          </div>

          {analytics.unpaidRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#15803D] font-medium">
              All container owners have met their {activeMonthName} {selectedYear} target.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {analytics.unpaidRows.slice(0, 7).map((row) => {
                const prop = propsById.get(row.owner.propertyId);
                const waNum = formatKenyanWhatsAppNumber(row.owner.phone);
                const quickText = `Hello ${row.owner.name}, friendly rent reminder from *${state.companyName.toUpperCase()}* (${prop?.name || ''}). Your ${activeMonthName} ${selectedYear} balance is *${formatKsh(row.balance)}*.${row.owner.paybill ? ` Paybill: ${row.owner.paybill}` : ''}${row.owner.accountNo ? ` Account: ${row.owner.accountNo}` : ''}. Thank you.`;
                return (
                  <div
                    key={row.owner.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenOwnerLedger(row.owner.id)}
                      className="min-w-0 text-left group"
                    >
                      <div className="text-sm font-semibold text-slate-900 truncate group-hover:text-[#166534]">
                        #{row.owner.slotNumber} · {row.owner.name}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {prop?.name || ''} · Due: <span className="text-[#B91C1C] font-semibold">{formatKsh(row.balance)}</span>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {waNum ? (
                        <a
                          href={`https://wa.me/${waNum}?text=${encodeURIComponent(quickText)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg whitespace-nowrap"
                        >
                          <ExternalLink className="w-3 h-3" />
                          WhatsApp
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenWhatsApp({ propertyId: row.owner.propertyId, mode: 'rent' })}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                        >
                          Add Tel
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenOwnerLedger(row.owner.id)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-white rounded-lg whitespace-nowrap"
                      >
                        Ledger
                      </button>
                    </div>
                  </div>
                );
              })}
              {analytics.unpaidRows.length > 7 && (
                <div className="px-5 py-3 bg-slate-50 text-center">
                  <button
                    type="button"
                    onClick={() => onOpenWhatsApp({ mode: 'rent', propertyId: 'all' })}
                    className="text-xs font-semibold text-[#166534] hover:underline"
                  >
                    View all {analytics.unpaidRows.length} pending owners in WhatsApp Reminders
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Recent M-Pesa Payment Receipts */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Recent M-Pesa Payment Receipts
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Latest confirmed collections across all properties
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('receipts')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#166534] hover:underline whitespace-nowrap"
            >
              All Receipts
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {recentPayments.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-700">No payments logged yet.</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Click any owner on the left or open <strong>RIAT Market</strong> to enter monthly payments and M-Pesa receipt codes.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentPayments.map((p) => {
                const owner = ownersById.get(p.ownerId);
                const prop = owner ? propsById.get(owner.propertyId) : undefined;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => owner && onOpenOwnerLedger(owner.id)}
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {owner?.name || 'Unknown Owner'}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          · {prop?.name || ''}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {p.mpesaCode || 'No Code'} · {MONTH_SHORT[p.monthIndex]} {p.year}
                        {p.paymentDate ? ` · ${p.paymentDate}` : ''}
                      </div>
                    </div>
                    <div className="text-sm font-mono tabular-nums font-bold text-[#15803D] shrink-0">
                      {formatKsh(p.paidAmount)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
