/**
 * Exact 5-year monthly rent due-date schedule transcribed from ASEMBO_RENT4_117276ae.pdf.
 *
 * Note: The source PDF lists monthly due dates (1st of each month) from June 2021 through June 2026
 * across 5 lease years. No tenant names, rent amounts, or M-Pesa receipt codes appear in the PDF,
 * so zero payment amounts or receipt codes are fabricated.
 */

export const ASEMBO_PROPERTY_ID = 'prop-asembo-hardware';
export const ASEMBO_MAIN_OWNER_ID = 'owner-asembo-hardware-main';
export const ASEMBO_HIGHLIGHTED_DUE_DATE = '2023-06-01'; // "ST" highlighted yellow in 3rd Year (2023)

export interface AsemboDueSlot {
  /** Calendar year (e.g. 2021) */
  year: number;
  /** 0-indexed month (0 = Jan, 5 = Jun, 11 = Dec) */
  monthIndex: number;
  /** Exact label as printed on the PDF (e.g. "JUNE 1ST") */
  label: string;
  /** ISO date YYYY-MM-01 */
  dueDate: string;
  /** Highlighted in yellow in the source PDF */
  highlighted?: boolean;
}

export interface AsemboLeaseYearColumn {
  leaseYearIndex: number;
  heading: string;
  startYear: number;
  endYear: number;
  /** June–December of startYear */
  firstHalf: AsemboDueSlot[];
  /** January–June of endYear */
  secondHalf: AsemboDueSlot[];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function makeSlot(year: number, monthIndex: number, label: string): AsemboDueSlot {
  const dueDate = `${year}-${pad2(monthIndex + 1)}-01`;
  return {
    year,
    monthIndex,
    label,
    dueDate,
    highlighted: dueDate === ASEMBO_HIGHLIGHTED_DUE_DATE,
  };
}

const FIRST_HALF_MONTHS: { monthIndex: number; label: string }[] = [
  { monthIndex: 5, label: 'JUNE 1ST' },
  { monthIndex: 6, label: 'JULY 1ST' },
  { monthIndex: 7, label: 'AUGUST 1ST' },
  { monthIndex: 8, label: 'SEPTEMBER 1ST' },
  { monthIndex: 9, label: 'OCTOBER 1ST' },
  { monthIndex: 10, label: 'NOVEMBER 1ST' },
  { monthIndex: 11, label: 'DECEMBER 1ST' },
];

const SECOND_HALF_MONTHS: { monthIndex: number; label: string }[] = [
  { monthIndex: 0, label: 'JANUARY 1ST' },
  { monthIndex: 1, label: 'FEBRUARY 1ST' },
  { monthIndex: 2, label: 'MARCH 1ST' },
  { monthIndex: 3, label: 'APRIL 1ST' },
  { monthIndex: 4, label: 'MAY 1ST' },
  { monthIndex: 5, label: 'JUNE 1ST' },
];

const ORDINALS = ['1ST', '2ND', '3RD', '4TH', '5TH'] as const;

export const ASEMBO_FIVE_YEAR_SCHEDULE: AsemboLeaseYearColumn[] = ORDINALS.map(
  (ordinal, idx) => {
    const startYear = 2021 + idx;
    const endYear = startYear + 1;
    return {
      leaseYearIndex: idx + 1,
      heading: `${ordinal} YEAR`,
      startYear,
      endYear,
      firstHalf: FIRST_HALF_MONTHS.map((m) => makeSlot(startYear, m.monthIndex, m.label)),
      secondHalf: SECOND_HALF_MONTHS.map((m) => makeSlot(endYear, m.monthIndex, m.label)),
    };
  }
);

/**
 * Deduplicated chronological list of all 61 unique monthly due dates
 * from June 1, 2021 through June 1, 2026 (overlapping June renewal dates counted once).
 */
export const ASEMBO_UNIQUE_DUE_DATES: (AsemboDueSlot & { leaseYears: string[] })[] = (() => {
  const byDate = new Map<string, AsemboDueSlot & { leaseYears: string[] }>();
  ASEMBO_FIVE_YEAR_SCHEDULE.forEach((col) => {
    [...col.firstHalf, ...col.secondHalf].forEach((slot) => {
      const existing = byDate.get(slot.dueDate);
      if (existing) {
        if (!existing.leaseYears.includes(col.heading)) {
          existing.leaseYears.push(col.heading);
        }
      } else {
        byDate.set(slot.dueDate, {
          ...slot,
          leaseYears: [col.heading],
        });
      }
    });
  });
  return Array.from(byDate.values()).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
})();
