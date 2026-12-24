import { ContainerOwner, RentPayment } from '../types';

export const MONTH_NAMES = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
] as const;

export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const QUARTERS = [
  { id: 'Q1', label: 'Q1 (Jan – Mar)', months: [0, 1, 2] },
  { id: 'Q2', label: 'Q2 (Apr – Jun)', months: [3, 4, 5] },
  { id: 'Q3', label: 'Q3 (Jul – Sep)', months: [6, 7, 8] },
  { id: 'Q4', label: 'Q4 (Oct – Dec)', months: [9, 10, 11] },
] as const;

export function paymentKey(ownerId: string, year: number, monthIndex: number): string {
  return `${ownerId}_${year}_${monthIndex}`;
}

export function formatKsh(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `Ksh ${safe.toLocaleString('en-KE', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  })}`;
}

export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return safe.toLocaleString('en-KE', {
    maximumFractionDigits: 0,
  });
}

export function normalizeMpesaCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface MonthLedgerRow {
  monthIndex: number;
  monthName: string;
  quarterId: string;
  expectedAmount: number;
  paidAmount: number;
  arrears: number; // positive = owes, negative = advance/credit
  mpesaCode: string;
  paymentDate: string;
  paymentMethod: RentPayment['paymentMethod'];
  notes: string;
  hasRecord: boolean;
}

export interface YearSummary {
  year: number;
  totalExpected: number;
  totalPaid: number;
  totalArrears: number; // max(0, totalExpected - totalPaid)
  netBalance: number; // totalExpected - totalPaid (negative means advance credit)
  collectionRate: number; // 0..100
  paidMonths: number;
  partialMonths: number;
  unpaidMonths: number;
  rows: MonthLedgerRow[];
}

export function computeOwnerYearLedger(
  owner: ContainerOwner,
  year: number,
  payments: Record<string, RentPayment>
): YearSummary {
  let totalExpected = 0;
  let totalPaid = 0;
  let paidMonths = 0;
  let partialMonths = 0;
  let unpaidMonths = 0;

  const rows: MonthLedgerRow[] = MONTH_NAMES.map((monthName, monthIndex) => {
    const key = paymentKey(owner.id, year, monthIndex);
    const rec = payments[key];
    const expectedAmount =
      rec && Number.isFinite(rec.expectedAmount) ? rec.expectedAmount : owner.monthlyRate;
    const paidAmount = rec && Number.isFinite(rec.paidAmount) ? rec.paidAmount : 0;
    const arrears = expectedAmount - paidAmount;

    totalExpected += expectedAmount;
    totalPaid += paidAmount;

    if (paidAmount >= expectedAmount && expectedAmount > 0) {
      paidMonths += 1;
    } else if (paidAmount > 0) {
      partialMonths += 1;
    } else if (expectedAmount > 0) {
      unpaidMonths += 1;
    }

    const quarterId =
      monthIndex < 3 ? 'Q1' : monthIndex < 6 ? 'Q2' : monthIndex < 9 ? 'Q3' : 'Q4';

    return {
      monthIndex,
      monthName,
      quarterId,
      expectedAmount,
      paidAmount,
      arrears,
      mpesaCode: rec?.mpesaCode || '',
      paymentDate: rec?.paymentDate || '',
      paymentMethod: rec?.paymentMethod || 'M-Pesa',
      notes: rec?.notes || '',
      hasRecord: Boolean(rec),
    };
  });

  const netBalance = totalExpected - totalPaid;
  const totalArrears = Math.max(0, netBalance);
  const collectionRate = totalExpected > 0 ? Math.min(100, (totalPaid / totalExpected) * 100) : 0;

  return {
    year,
    totalExpected,
    totalPaid,
    totalArrears,
    netBalance,
    collectionRate,
    paidMonths,
    partialMonths,
    unpaidMonths,
    rows,
  };
}

export function computeOwnerAllYearsSummary(
  owner: ContainerOwner,
  years: number[],
  payments: Record<string, RentPayment>
) {
  let totalExpected = 0;
  let totalPaid = 0;
  for (const year of years) {
    const s = computeOwnerYearLedger(owner, year, payments);
    totalExpected += s.totalExpected;
    totalPaid += s.totalPaid;
  }
  const netBalance = totalExpected - totalPaid;
  return {
    totalExpected,
    totalPaid,
    totalArrears: Math.max(0, netBalance),
    netBalance,
    collectionRate: totalExpected > 0 ? Math.min(100, (totalPaid / totalExpected) * 100) : 0,
  };
}

/**
 * Returns a map of normalized M-Pesa receipt code -> list of owner IDs using that code.
 * Sharing a code across multiple months for the SAME owner is normal (quarterly advance).
 * Sharing the exact same code across DIFFERENT owners is flagged as a duplicate warning.
 */
export function findDuplicateMpesaAcrossOwners(
  payments: Record<string, RentPayment>
): Record<string, string[]> {
  const map: Record<string, Set<string>> = {};
  Object.values(payments).forEach((p) => {
    const code = normalizeMpesaCode(p.mpesaCode || '');
    if (!code) return;
    if (!map[code]) map[code] = new Set();
    map[code].add(p.ownerId);
  });

  const duplicates: Record<string, string[]> = {};
  Object.entries(map).forEach(([code, owners]) => {
    if (owners.size > 1) {
      duplicates[code] = Array.from(owners);
    }
  });
  return duplicates;
}

export function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
