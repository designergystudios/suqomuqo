import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AppState, ContainerOwner, Property, RentPayment } from '../types';
import {
  MONTH_NAMES,
  MONTH_SHORT,
  computeOwnerAllYearsSummary,
  computeOwnerYearLedger,
  formatKsh,
} from './format';

const PRIMARY_GREEN: [number, number, number] = [20, 83, 45]; // #14532D
const DARK_SLATE: [number, number, number] = [15, 23, 42]; // #0F172A
const MUTED_SLATE: [number, number, number] = [100, 116, 139]; // #64748B
const LIGHT_BG: [number, number, number] = [248, 250, 252]; // #F8FAFC
const BORDER_COLOR: [number, number, number] = [203, 213, 225]; // #CBD5E1
const RED_TEXT: [number, number, number] = [185, 28, 28]; // #B91C1C
const GREEN_TEXT: [number, number, number] = [21, 128, 61]; // #15803D

function getLastAutoTableY(doc: jsPDF, fallbackY: number): number {
  const extended = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return extended.lastAutoTable?.finalY ?? fallbackY;
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'report';
}

function addPageFooters(doc: jsPDF, companyName: string, footerNote: string): void {
  const pageCount = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const generatedStr = new Date().toLocaleDateString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.25);
    doc.line(14, pageH - 12, pageW - 14, pageH - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED_SLATE);
    doc.text(`${companyName} · ${footerNote}`, 14, pageH - 7.5);
    doc.text(`Generated ${generatedStr}  ·  Page ${i} of ${pageCount}`, pageW - 14, pageH - 7.5, {
      align: 'right',
    });
  }
}

const LANDLORD_SIGNATORY_NAME = 'William.R.McTough';

function renderOwnerStatementPages(
  doc: jsPDF,
  owner: ContainerOwner,
  property: Property | undefined,
  state: AppState,
  year: number,
  isFirstPageInDoc: boolean
): void {
  if (!isFirstPageInDoc) {
    doc.addPage('a4', 'portrait');
  }

  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const pageH = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 12;
  const contentW = pageW - marginX * 2; // 186mm
  const maxBodyBottomY = pageH - 49; // Reserve bottom 49mm strictly for signing block + footer

  const ledger = computeOwnerYearLedger(owner, year, state.payments);
  const allYears = computeOwnerAllYearsSummary(owner, state.availableYears, state.payments);
  const ownerReceiptsCount = Object.values(state.payments).filter(
    (p) =>
      p.ownerId === owner.id &&
      p.year === year &&
      (p.paidAmount > 0 || p.mpesaCode.trim() !== '')
  ).length;

  const agreementTitle = property?.customTermsTitle || state.agreementTitle;
  const agreementTerms =
    property?.customTerms && property.customTerms.length > 0
      ? property.customTerms
      : state.agreementTerms;

  // 1. Compact Header Band (20mm)
  doc.setFillColor(...PRIMARY_GREEN);
  doc.rect(0, 0, pageW, 20, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(state.companyName.toUpperCase(), marginX, 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(
    `${(property?.name || 'PROPERTY').toUpperCase()}  ·  ${year} RENT PAYMENT COLLECTION STATEMENT`,
    marginX,
    14.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text(`PAYBILL: ${owner.paybill || '—'}`, pageW - marginX, 8.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text(`ACCOUNT NO: ${owner.accountNo || '—'}`, pageW - marginX, 14.5, { align: 'right' });

  let y = 23.5;

  // 2. Compact Owner Details Box (~16mm)
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 14 },
    theme: 'grid',
    pageBreak: 'avoid',
    styles: {
      fontSize: 7.4,
      cellPadding: 1.5,
      textColor: DARK_SLATE,
      lineColor: BORDER_COLOR,
      lineWidth: 0.2,
    },
    body: [
      [
        { content: 'OWNER', styles: { fontStyle: 'bold', fillColor: LIGHT_BG, cellWidth: 24 } },
        { content: `${owner.name}  (Slot #${owner.slotNumber})`, styles: { fontStyle: 'bold' } },
        { content: 'UNITS', styles: { fontStyle: 'bold', fillColor: LIGHT_BG, cellWidth: 16 } },
        { content: owner.tenants.length > 0 ? `${owner.tenants.length}` : '—', styles: { cellWidth: 20, halign: 'center' } },
      ],
      [
        { content: 'TEL / PHONE', styles: { fontStyle: 'bold', fillColor: LIGHT_BG } },
        { content: owner.phone || 'Not recorded' },
        { content: 'STATUS', styles: { fontStyle: 'bold', fillColor: LIGHT_BG } },
        { content: owner.status, styles: { halign: 'center' } },
      ],
      [
        { content: 'PROPERTY', styles: { fontStyle: 'bold', fillColor: LIGHT_BG } },
        { content: `${property?.name || 'Property'} · ${owner.containerSize} · ${owner.billingCycle}` },
        { content: 'RATE / MO', styles: { fontStyle: 'bold', fillColor: LIGHT_BG } },
        { content: formatKsh(owner.monthlyRate), styles: { halign: 'right' } },
      ],
    ],
  });

  y = getLastAutoTableY(doc, y + 16) + 2.5;

  // 3. Compact 2-Column Tenants Grid (strictly capped height so even 10+ tenants stay on 1 page)
  if (owner.tenants.length > 0) {
    const MAX_TENANT_ROWS = 3; // Up to 6 tenants shown in 2 columns; overflow summarized inline
    const tenantLabels = owner.tenants.map((t, idx) => {
      const slot = t.unitLabel || `Tenant ${idx + 1}`;
      const nm = t.name?.trim() || 'Unnamed';
      const ph = t.phone?.trim() ? ` · ${t.phone.trim()}` : '';
      return `${slot}: ${nm}${ph}`;
    });
    const maxSlots = MAX_TENANT_ROWS * 2;
    const shown = tenantLabels.slice(0, maxSlots);
    const extraCount = tenantLabels.length - shown.length;
    const pairs: string[][] = [];
    for (let i = 0; i < shown.length; i += 2) {
      const left = shown[i];
      let right = shown[i + 1] || '';
      if (i + 2 >= shown.length && extraCount > 0) {
        right = right ? `${right}  (+${extraCount} more)` : `+${extraCount} more tenant(s)`;
      }
      pairs.push([left, right]);
    }

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX, bottom: 14 },
      theme: 'grid',
      pageBreak: 'avoid',
      styles: {
        fontSize: 6.5,
        cellPadding: 1.2,
        textColor: DARK_SLATE,
        lineColor: BORDER_COLOR,
        lineWidth: 0.2,
        overflow: 'ellipsize',
      },
      headStyles: {
        fillColor: LIGHT_BG,
        textColor: MUTED_SLATE,
        fontStyle: 'bold',
        fontSize: 6.3,
        cellPadding: 1.1,
      },
      head: [[`TENANT SLOTS (${owner.tenants.length})`, 'TENANT NAME & PHONE']],
      body: pairs,
    });
    y = getLastAutoTableY(doc, y + 10) + 2.8;
  }

  // 4. Compact KPI Summary Strip (11.5mm)
  const kpiGap = 2.5;
  const kpiW = (contentW - kpiGap * 3) / 4;
  const kpis = [
    { label: `${year} EXPECTED`, value: formatKsh(ledger.totalExpected), color: DARK_SLATE },
    { label: `${year} PAID`, value: formatKsh(ledger.totalPaid), color: GREEN_TEXT },
    {
      label: ledger.netBalance < 0 ? `${year} ADVANCE CR` : `${year} ARREARS`,
      value:
        ledger.netBalance < 0
          ? `+${formatKsh(Math.abs(ledger.netBalance))}`
          : formatKsh(ledger.totalArrears),
      color: ledger.totalArrears > 0 ? RED_TEXT : GREEN_TEXT,
    },
    {
      label: 'COLLECTION / RECEIPTS',
      value: `${ledger.collectionRate.toFixed(1)}% (${ownerReceiptsCount})`,
      color: DARK_SLATE,
    },
  ];

  kpis.forEach((k, idx) => {
    const x = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(...LIGHT_BG);
    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.2);
    doc.roundedRect(x, y, kpiW, 11.5, 1.2, 1.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(...MUTED_SLATE);
    doc.text(k.label, x + 2.6, y + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...k.color);
    doc.text(k.value, x + 2.6, y + 9.2);
  });

  y += 15;

  // 5. 12-Month Breakdown Table (with M-Pesa Receipt Code, Date Paid, Method & Notes embedded)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`Monthly Rent Breakdown & M-Pesa Receipts — ${year}`, marginX, y);
  y += 1.8;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 14 },
    theme: 'grid',
    pageBreak: 'avoid',
    styles: {
      fontSize: 6.7,
      cellPadding: 1.45,
      textColor: DARK_SLATE,
      lineColor: BORDER_COLOR,
      lineWidth: 0.2,
      overflow: 'ellipsize',
    },
    headStyles: {
      fillColor: PRIMARY_GREEN,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.4,
      cellPadding: 1.55,
    },
    alternateRowStyles: {
      fillColor: [250, 251, 252],
    },
    columnStyles: {
      0: { cellWidth: 20, fontStyle: 'bold' },
      1: { cellWidth: 9, halign: 'center' },
      2: { cellWidth: 20, halign: 'right' },
      3: { cellWidth: 20, halign: 'right' },
      4: { cellWidth: 21, halign: 'right' },
      5: { cellWidth: 27, font: 'courier', fontStyle: 'bold' },
      6: { cellWidth: 19, halign: 'center' },
      7: { cellWidth: 17, halign: 'center' },
      8: { cellWidth: 'auto' },
    },
    head: [['MONTH', 'QTR', 'EXPECTED', 'PAID', 'ARREARS', 'MPESA RECEIPT', 'DATE PAID', 'METHOD', 'NOTES']],
    body: ledger.rows.map((r) => [
      r.monthName,
      r.quarterId,
      formatKsh(r.expectedAmount),
      r.paidAmount > 0 ? formatKsh(r.paidAmount) : '—',
      r.arrears > 0
        ? formatKsh(r.arrears)
        : r.arrears < 0
        ? `+${formatKsh(Math.abs(r.arrears))} cr`
        : 'Ksh 0',
      r.mpesaCode || '—',
      r.paymentDate || '—',
      r.paidAmount > 0 || r.mpesaCode ? r.paymentMethod : '—',
      r.notes ? r.notes.slice(0, 32) : '',
    ]),
    foot: [[
      `TOTAL ${year}`,
      '',
      formatKsh(ledger.totalExpected),
      formatKsh(ledger.totalPaid),
      ledger.netBalance > 0
        ? formatKsh(ledger.netBalance)
        : ledger.netBalance < 0
        ? `+${formatKsh(Math.abs(ledger.netBalance))} cr`
        : 'Ksh 0',
      `${ownerReceiptsCount} receipt${ownerReceiptsCount === 1 ? '' : 's'}`,
      '',
      '',
      `${ledger.paidMonths} paid / ${ledger.unpaidMonths} unpaid`,
    ]],
    footStyles: {
      fillColor: [226, 232, 240],
      textColor: DARK_SLATE,
      fontStyle: 'bold',
      fontSize: 6.6,
      cellPadding: 1.5,
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const text = String(data.cell.raw ?? '');
        if (text.startsWith('+')) data.cell.styles.textColor = GREEN_TEXT;
        else if (text !== 'Ksh 0') data.cell.styles.textColor = RED_TEXT;
      }
      if (data.section === 'body' && data.column.index === 3) {
        const text = String(data.cell.raw ?? '');
        if (text !== '—') data.cell.styles.textColor = GREEN_TEXT;
      }
    },
  });

  y = getLastAutoTableY(doc, y + 66) + 3.8;

  // 6. Compact Horizontal Multi-Year Summary (all years fit in ~22mm height)
  const yearsShown = state.availableYears.slice(-6); // Cap to last 6 years for tidy single-page columns
  const yearSummaries = yearsShown.map((yr) => computeOwnerYearLedger(owner, yr, state.payments));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...DARK_SLATE);
  doc.text(
    `Backdated Multi-Year Summary (${yearsShown[0]} – ${yearsShown[yearsShown.length - 1]})`,
    marginX,
    y
  );
  y += 1.6;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 14 },
    theme: 'grid',
    pageBreak: 'avoid',
    styles: {
      fontSize: 6.4,
      cellPadding: 1.2,
      lineColor: BORDER_COLOR,
      lineWidth: 0.2,
      halign: 'right',
    },
    headStyles: {
      fillColor: LIGHT_BG,
      textColor: DARK_SLATE,
      fontStyle: 'bold',
      fontSize: 6.4,
      halign: 'right',
      cellPadding: 1.2,
    },
    columnStyles: {
      0: { halign: 'left', fontStyle: 'bold', fillColor: LIGHT_BG, cellWidth: 22 },
    },
    head: [['METRIC', ...yearsShown.map(String), 'ALL YEARS']],
    body: [
      ['Expected', ...yearSummaries.map((s) => formatKsh(s.totalExpected)), formatKsh(allYears.totalExpected)],
      [
        'Paid',
        ...yearSummaries.map((s) => formatKsh(s.totalPaid)),
        formatKsh(allYears.totalPaid),
      ],
      [
        'Arrears / Cr',
        ...yearSummaries.map((s) =>
          s.netBalance < 0 ? `+${formatKsh(Math.abs(s.netBalance))} cr` : formatKsh(s.totalArrears)
        ),
        allYears.netBalance < 0
          ? `+${formatKsh(Math.abs(allYears.netBalance))} cr`
          : formatKsh(allYears.totalArrears),
      ],
      [
        'Rate %',
        ...yearSummaries.map((s) => `${s.collectionRate.toFixed(1)}%`),
        `${allYears.collectionRate.toFixed(1)}%`,
      ],
    ],
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index === 0) {
        data.cell.styles.halign = 'left';
      }
      if (data.section === 'body' && data.row.index === 1 && data.column.index > 0) {
        data.cell.styles.textColor = GREEN_TEXT;
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  y = getLastAutoTableY(doc, y + 22) + 4;

  // 7. Compact Terms & Conditions (clamped strictly above signing block)
  doc.setDrawColor(...BORDER_COLOR);
  doc.setLineWidth(0.25);
  doc.line(marginX, y - 1.5, pageW - marginX, y - 1.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...DARK_SLATE);
  doc.text(agreementTitle, marginX, y + 2);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  for (let idx = 0; idx < agreementTerms.length; idx++) {
    const lines = doc.splitTextToSize(`${idx + 1}. ${agreementTerms[idx]}`, contentW);
    if (y + lines.length * 3.1 > maxBodyBottomY - 2) {
      break; // Guarantee terms never push the signing block onto page 2
    }
    doc.text(lines, marginX, y);
    y += lines.length * 3.1 + 0.5;
  }

  // 8. Fixed Bottom Signing Block (always on Page 1, crisp pen space)
  const sigLineY = Math.min(261, Math.max(y + 12, 250));
  const sigW = (contentW - 20) / 2;
  const rightX = marginX + sigW + 20;

  doc.setDrawColor(...DARK_SLATE);
  doc.setLineWidth(0.3);
  doc.line(marginX, sigLineY, marginX + sigW, sigLineY);
  doc.line(rightX, sigLineY, pageW - marginX, sigLineY);

  // Left: Landlord signing details
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`Landlord Signature / Date`, marginX, sigLineY + 3.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text(`Landlord's Name: ${LANDLORD_SIGNATORY_NAME}`, marginX, sigLineY + 8.5);
  doc.text(`Tel No: _______________________________`, marginX, sigLineY + 13.5);
  doc.setFontSize(6.5);
  doc.setTextColor(...MUTED_SLATE);
  doc.text(state.companyName, marginX, sigLineY + 18);

  // Right: Container Owner signing details
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`Container Owner Signature / Date`, rightX, sigLineY + 3.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text(`Owner's Name: ${owner.name}`, rightX, sigLineY + 8.5);
  doc.text(
    `Tel No: ${owner.phone?.trim() || '_______________________________'}`,
    rightX,
    sigLineY + 13.5
  );
  doc.setFontSize(6.5);
  doc.setTextColor(...MUTED_SLATE);
  doc.text(`${property?.name || 'Property'} · Slot #${owner.slotNumber}`, rightX, sigLineY + 18);
}

/**
 * Generates & downloads a single container owner's statement PDF — STRICTLY 1 A4 page —
 * with embedded M-Pesa receipts, multi-year summary, Terms & Conditions, and signing block.
 */
export function downloadOwnerLedgerPdf(
  owner: ContainerOwner,
  property: Property | undefined,
  state: AppState,
  year: number
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderOwnerStatementPages(doc, owner, property, state, year, true);
  addPageFooters(
    doc,
    state.companyName,
    `${property?.name || 'Property'} · ${owner.name} (${year})`
  );
  doc.save(`${slugify(owner.name)}-${year}-rent-statement.pdf`);
}

/**
 * Generates & downloads a combined PDF packet containing ALL selected container owners —
 * STRICTLY 1 single A4 page per owner (ready for duplex/single-sheet printing and filing).
 */
export function downloadAllOwnersBatchPdf(
  owners: ContainerOwner[],
  state: AppState,
  year: number,
  scopeLabel: string
): void {
  if (owners.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const propsById = new Map(state.properties.map((p) => [p.id, p]));

  owners.forEach((owner, index) => {
    renderOwnerStatementPages(
      doc,
      owner,
      propsById.get(owner.propertyId),
      state,
      year,
      index === 0
    );
  });

  addPageFooters(
    doc,
    state.companyName,
    `${scopeLabel} · ${owners.length} Owner Statements (${year})`
  );
  doc.save(`${slugify(scopeLabel)}-all-owner-statements-${year}.pdf`);
}

export interface MasterLedgerOptions {
  propertyId: string; // 'all' or specific property id
  year: number | 'all';
  monthIndex: number | 'all'; // 0..11 or 'all'
}

/**
 * Generates & downloads the comprehensive All Payments Master Ledger Report PDF
 * containing KPIs, monthly/yearly breakdown, per-owner summary, and all itemized payment receipts.
 */
export function downloadMasterLedgerPdf(
  state: AppState,
  options: MasterLedgerOptions
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageW - marginX * 2;

  const propsById = new Map(state.properties.map((p) => [p.id, p]));
  const selectedProp =
    options.propertyId === 'all' ? undefined : propsById.get(options.propertyId);
  const scopeTitle = selectedProp ? selectedProp.name : 'All Properties';
  const years = options.year === 'all' ? state.availableYears : [options.year];
  const months =
    options.monthIndex === 'all'
      ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
      : [options.monthIndex];

  const periodLabel =
    options.year === 'all'
      ? `All Years (${state.availableYears[0]}–${state.availableYears[state.availableYears.length - 1]})`
      : options.monthIndex === 'all'
      ? `Full Year ${options.year}`
      : `${MONTH_NAMES[options.monthIndex]} ${options.year}`;

  const owners = state.owners
    .filter((o) => options.propertyId === 'all' || o.propertyId === options.propertyId)
    .sort((a, b) => {
      if (a.propertyId !== b.propertyId) return a.propertyId.localeCompare(b.propertyId);
      return a.slotNumber - b.slotNumber;
    });
  const ownerIds = new Set(owners.map((o) => o.id));
  const ownersById = new Map(owners.map((o) => [o.id, o]));

  // Compute aggregates
  let grandExpected = 0;
  let grandPaid = 0;

  const periodBreakdownRows: (string | number)[][] = [];
  if (options.year === 'all') {
    years.forEach((yr) => {
      let exp = 0;
      let pd = 0;
      let rcpts = 0;
      owners.forEach((o) => {
        months.forEach((mIdx) => {
          const rec = state.payments[`${o.id}_${yr}_${mIdx}`];
          exp += rec && Number.isFinite(rec.expectedAmount) ? rec.expectedAmount : o.monthlyRate;
          pd += rec && Number.isFinite(rec.paidAmount) ? rec.paidAmount : 0;
          if (rec && (rec.paidAmount > 0 || rec.mpesaCode.trim() !== '')) rcpts += 1;
        });
      });
      grandExpected += exp;
      grandPaid += pd;
      const arr = Math.max(0, exp - pd);
      const pct = exp > 0 ? (pd / exp) * 100 : 0;
      periodBreakdownRows.push([
        String(yr),
        formatKsh(exp),
        formatKsh(pd),
        formatKsh(arr),
        `${pct.toFixed(1)}%`,
        String(rcpts),
      ]);
    });
  } else {
    const yr = options.year;
    months.forEach((mIdx) => {
      let exp = 0;
      let pd = 0;
      let rcpts = 0;
      owners.forEach((o) => {
        const rec = state.payments[`${o.id}_${yr}_${mIdx}`];
        exp += rec && Number.isFinite(rec.expectedAmount) ? rec.expectedAmount : o.monthlyRate;
        pd += rec && Number.isFinite(rec.paidAmount) ? rec.paidAmount : 0;
        if (rec && (rec.paidAmount > 0 || rec.mpesaCode.trim() !== '')) rcpts += 1;
      });
      grandExpected += exp;
      grandPaid += pd;
      const arr = Math.max(0, exp - pd);
      const pct = exp > 0 ? (pd / exp) * 100 : 0;
      periodBreakdownRows.push([
        MONTH_NAMES[mIdx],
        formatKsh(exp),
        formatKsh(pd),
        formatKsh(arr),
        `${pct.toFixed(1)}%`,
        String(rcpts),
      ]);
    });
  }

  const grandArrears = Math.max(0, grandExpected - grandPaid);
  const grandPct = grandExpected > 0 ? Math.min(100, (grandPaid / grandExpected) * 100) : 0;

  const itemizedReceipts = Object.values(state.payments)
    .filter(
      (p) =>
        ownerIds.has(p.ownerId) &&
        years.includes(p.year) &&
        months.includes(p.monthIndex) &&
        (p.paidAmount > 0 || p.mpesaCode.trim() !== '')
    )
    .sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      if (a.monthIndex !== b.monthIndex) return b.monthIndex - a.monthIndex;
      return (b.paymentDate || b.updatedAt).localeCompare(a.paymentDate || a.updatedAt);
    });

  // Top Header Band
  doc.setFillColor(...PRIMARY_GREEN);
  doc.rect(0, 0, pageW, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(state.companyName.toUpperCase(), marginX, 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `ALL PAYMENTS MASTER LEDGER REPORT  ·  ${scopeTitle.toUpperCase()}  ·  ${periodLabel.toUpperCase()}`,
    marginX,
    17
  );
  doc.text(`${owners.length} Container Owners`, pageW - marginX, 10.5, { align: 'right' });
  doc.text(`${itemizedReceipts.length} Payment Receipts`, pageW - marginX, 17, { align: 'right' });

  let y = 30;

  // KPI Boxes
  const kpiGap = 4;
  const kpiW = (contentW - kpiGap * 4) / 5;
  const kpis = [
    { label: 'TOTAL EXPECTED', value: formatKsh(grandExpected), color: DARK_SLATE },
    { label: 'TOTAL COLLECTED', value: formatKsh(grandPaid), color: GREEN_TEXT },
    { label: 'TOTAL ARREARS', value: formatKsh(grandArrears), color: grandArrears > 0 ? RED_TEXT : GREEN_TEXT },
    { label: 'COLLECTION RATE', value: `${grandPct.toFixed(1)}%`, color: DARK_SLATE },
    { label: 'RECEIPTS LOGGED', value: String(itemizedReceipts.length), color: DARK_SLATE },
  ];

  kpis.forEach((k, idx) => {
    const x = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(...LIGHT_BG);
    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, kpiW, 15, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...MUTED_SLATE);
    doc.text(k.label, x + 3.5, y + 5);
    doc.setFontSize(10.5);
    doc.setTextColor(...k.color);
    doc.text(k.value, x + 3.5, y + 11.5);
  });

  y += 21;

  // Section 1: Period Breakdown (Monthly or Yearly)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text(
    options.year === 'all' ? 'Yearly Payments Breakdown' : `Monthly Payments Breakdown (${options.year})`,
    marginX,
    y
  );
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 16 },
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2, lineColor: BORDER_COLOR, lineWidth: 0.2 },
    headStyles: { fillColor: PRIMARY_GREEN, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: LIGHT_BG },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right', textColor: GREEN_TEXT },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
    },
    head: [[options.year === 'all' ? 'YEAR' : 'MONTH', 'EXPECTED', 'COLLECTED', 'ARREARS', 'RATE %', 'RECEIPTS']],
    body: periodBreakdownRows,
    foot: [[
      'TOTAL',
      formatKsh(grandExpected),
      formatKsh(grandPaid),
      formatKsh(grandArrears),
      `${grandPct.toFixed(1)}%`,
      String(itemizedReceipts.length),
    ]],
    footStyles: { fillColor: [226, 232, 240], textColor: DARK_SLATE, fontStyle: 'bold' },
  });

  y = getLastAutoTableY(doc, y + 40) + 7;

  // Section 2: Per-Owner Summary Table
  if (y > pageH - 45) {
    doc.addPage('a4', 'landscape');
    y = 16;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`Container Owner Payments Summary (${scopeTitle} · ${periodLabel})`, marginX, y);
  y += 2.5;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 16 },
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 1.9, lineColor: BORDER_COLOR, lineWidth: 0.2 },
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: LIGHT_BG },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 14, halign: 'center' },
      5: { halign: 'right' },
      6: { halign: 'right', textColor: GREEN_TEXT },
      7: { halign: 'right' },
      8: { cellWidth: 16, halign: 'center' },
    },
    head: [['SLOT', 'OWNER NAME', 'PROPERTY', 'PHONE', 'UNITS', 'EXPECTED', 'PAID', 'ARREARS', 'RCPTS']],
    body: owners.map((o) => {
      const prop = propsById.get(o.propertyId);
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
      const arr = Math.max(0, exp - pd);
      return [
        `#${o.slotNumber}`,
        o.name,
        prop?.name || '—',
        o.phone || '—',
        o.tenants.length > 0 ? String(o.tenants.length) : '—',
        formatKsh(exp),
        formatKsh(pd),
        formatKsh(arr),
        String(rcpts),
      ];
    }),
  });

  y = getLastAutoTableY(doc, y + 40) + 7;

  // Section 3: Itemized All Payment Receipts Ledger
  if (y > pageH - 40) {
    doc.addPage('a4', 'landscape');
    y = 16;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`Itemized Payment Receipts Ledger (${itemizedReceipts.length} Entries)`, marginX, y);
  y += 2.5;

  if (itemizedReceipts.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...MUTED_SLATE);
    doc.text('No payment receipts have been logged for the selected filter period.', marginX, y + 4);
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX, bottom: 16 },
      theme: 'grid',
      styles: { fontSize: 7.4, cellPadding: 1.9, lineColor: BORDER_COLOR, lineWidth: 0.2 },
      headStyles: { fillColor: PRIMARY_GREEN, textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: LIGHT_BG },
      columnStyles: {
        0: { font: 'courier', fontStyle: 'bold' },
        6: { halign: 'right' },
        7: { halign: 'right', textColor: GREEN_TEXT, fontStyle: 'bold' },
      },
      head: [['MPESA RECEIPT', 'DATE PAID', 'CONTAINER OWNER', 'PROPERTY', 'PERIOD', 'METHOD', 'EXPECTED', 'PAID', 'NOTES']],
      body: itemizedReceipts.map((p) => {
        const owner = ownersById.get(p.ownerId);
        const prop = owner ? propsById.get(owner.propertyId) : undefined;
        return [
          p.mpesaCode || 'No Code',
          p.paymentDate || '—',
          owner?.name || 'Unknown',
          prop?.name || '—',
          `${MONTH_SHORT[p.monthIndex]} ${p.year}`,
          p.paymentMethod,
          formatKsh(p.expectedAmount),
          formatKsh(p.paidAmount),
          p.notes || '—',
        ];
      }),
      foot: [[
        'TOTAL',
        '',
        `${itemizedReceipts.length} receipts`,
        '',
        '',
        '',
        '',
        formatKsh(itemizedReceipts.reduce((s, r) => s + r.paidAmount, 0)),
        '',
      ]],
      footStyles: { fillColor: [226, 232, 240], textColor: DARK_SLATE, fontStyle: 'bold' },
    });
  }

  addPageFooters(
    doc,
    state.companyName,
    `Master Ledger Report · ${scopeTitle} · ${periodLabel}`
  );
  doc.save(`suqomuqo-master-ledger-${slugify(scopeTitle)}-${slugify(periodLabel)}.pdf`);
}
