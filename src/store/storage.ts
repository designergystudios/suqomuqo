import { AppState, ContainerOwner, Property } from '../types';
import {
  RIAT_MARKET_ACCOUNT_NO,
  RIAT_MARKET_PAYBILL,
  RIAT_MARKET_ROSTER,
} from '../data/riatMarketRoster';
import {
  ASEMBO_MAIN_OWNER_ID,
  ASEMBO_PROPERTY_ID,
} from '../data/asemboHardwareSchedule';
import { generateId } from '../utils/format';

export const STORAGE_KEY = 'suqomuqo_rent_manager_v1';

export const DEFAULT_AGREEMENT_TITLE =
  'Agreement Entered Between Landlord and Container Owner';

export const DEFAULT_AGREEMENT_TERMS: string[] = [
  'That the rented unit shall be a 40ft by 6ft container.',
  'That the rental amount shall be Ksh 10,000/- per month.',
  'That payment shall be quarterly at 10,000 × 3 = 30,000 paid in advance.',
  'The development is temporary and three months notice shall be given on termination of agreements.',
];

export const DEFAULT_YEARS = [2021, 2022, 2023, 2024, 2025, 2026];

export function createBlankTenants(count: number): ContainerOwner['tenants'] {
  const safe = Math.max(0, Math.min(50, Math.floor(count)));
  return Array.from({ length: safe }, (_, i) => ({
    id: generateId('tenant'),
    name: '',
    phone: '',
    unitLabel: `Tenant ${i + 1}`,
    businessType: '',
  }));
}

export function buildAsemboMainOwner(now = new Date().toISOString()): ContainerOwner {
  return {
    id: ASEMBO_MAIN_OWNER_ID,
    slotNumber: 1,
    propertyId: ASEMBO_PROPERTY_ID,
    name: 'Asembo Hardware',
    phone: '',
    paybill: '',
    accountNo: '',
    monthlyRate: 0,
    billingCycle: 'Monthly',
    containerSize: 'Commercial unit / shop',
    status: 'Active',
    tenants: [],
    notes:
      '5-year rent due-date schedule imported from ASEMBO_RENT4_117276ae.pdf (June 2021 – June 2026, due on the 1st of each month; June 1, 2023 highlighted). Set the monthly rent rate and log M-Pesa receipt codes per month.',
    createdAt: now,
  };
}

function buildRiatRosterOwners(now: string): ContainerOwner[] {
  return RIAT_MARKET_ROSTER.map((entry) => ({
    id: entry.id,
    slotNumber: entry.slotNumber,
    propertyId: 'prop-riat-market',
    name: entry.name,
    phone: '',
    paybill: RIAT_MARKET_PAYBILL,
    accountNo: RIAT_MARKET_ACCOUNT_NO,
    monthlyRate: 10000,
    billingCycle: 'Quarterly',
    containerSize: '40ft by 6ft container',
    status: 'Active',
    tenants:
      entry.units && entry.units > 0
        ? Array.from({ length: entry.units }, (_, i) => ({
            id: `${entry.id}-t${i + 1}`,
            name: '',
            phone: '',
            unitLabel: `Tenant ${i + 1}`,
            businessType: '',
          }))
        : [],
    notes: entry.note
      ? entry.note
      : entry.units
      ? `Imported from RIAT Market collection sheet (${entry.units} unit${entry.units === 1 ? '' : 's'}).`
      : 'Imported from RIAT Market collection sheet (unit count not specified — add tenant slots as needed).',
    createdAt: now,
  }));
}

export function createInitialState(): AppState {
  const now = new Date().toISOString();

  const properties: Property[] = [
    {
      id: 'prop-riat-market',
      name: 'RIAT Market',
      code: 'RIAT',
      location: 'RIAT Market',
      defaultPaybill: RIAT_MARKET_PAYBILL,
      defaultAccountNo: RIAT_MARKET_ACCOUNT_NO,
      defaultMonthlyRate: 10000,
      billingCycle: 'Quarterly',
      defaultContainerSize: '40ft by 6ft container',
      customTermsTitle: DEFAULT_AGREEMENT_TITLE,
      customTerms: [...DEFAULT_AGREEMENT_TERMS],
      notes: '40 container owners imported from RIAT Market Rent Payment Collections sheet.',
      createdAt: now,
    },
    {
      id: ASEMBO_PROPERTY_ID,
      name: 'Asembo Hardware',
      code: 'ASEMBO',
      location: 'Asembo',
      defaultPaybill: '',
      defaultAccountNo: '',
      defaultMonthlyRate: 0,
      billingCycle: 'Monthly',
      defaultContainerSize: 'Commercial unit / shop',
      notes:
        '5-year rent schedule (June 2021 – June 2026, due on the 1st of every month) from ASEMBO_RENT4_117276ae.pdf.',
      createdAt: now,
    },
  ];

  return {
    version: 4,
    companyName: 'Suqomuqo Enterprises Ltd',
    defaultPaybill: RIAT_MARKET_PAYBILL,
    defaultAccountNo: '',
    currency: 'Ksh',
    agreementTitle: DEFAULT_AGREEMENT_TITLE,
    agreementTerms: DEFAULT_AGREEMENT_TERMS,
    availableYears: DEFAULT_YEARS,
    properties,
    owners: [...buildRiatRosterOwners(now), buildAsemboMainOwner(now)],
    payments: {},
    lastSavedAt: now,
  };
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || !Array.isArray(parsed.properties) || !Array.isArray(parsed.owners)) {
      return createInitialState();
    }
    const years =
      Array.isArray(parsed.availableYears) && parsed.availableYears.length > 0
        ? Array.from(new Set([...parsed.availableYears, ...DEFAULT_YEARS])).sort((a, b) => a - b)
        : DEFAULT_YEARS;

    const prevVersion = typeof parsed.version === 'number' ? parsed.version : 1;
    const now = new Date().toISOString();

    let nextProperties = parsed.properties.map((p) => {
      if (p.id === ASEMBO_PROPERTY_ID && prevVersion < 2 && p.defaultAccountNo === '028000037760') {
        return { ...p, defaultAccountNo: '' };
      }
      if (p.id === ASEMBO_PROPERTY_ID && prevVersion < 4) {
        return {
          ...p,
          notes:
            '5-year rent schedule (June 2021 – June 2026, due on the 1st of every month) from ASEMBO_RENT4_117276ae.pdf.',
        };
      }
      if (p.id === 'prop-riat-market' && prevVersion < 3) {
        return {
          ...p,
          defaultPaybill: p.defaultPaybill || RIAT_MARKET_PAYBILL,
          defaultAccountNo: p.defaultAccountNo || RIAT_MARKET_ACCOUNT_NO,
          notes: '40 container owners imported from RIAT Market Rent Payment Collections sheet.',
        };
      }
      return p;
    });

    let nextOwners: ContainerOwner[] = [...parsed.owners];

    // Migrate v1/v2 -> v3: populate all 40 RIAT Market container owners from DOCUMENT2C_22bcf7cb.pdf
    // without overwriting existing payments, tenants, or custom owner edits.
    if (prevVersion < 3) {
      const hasRiat = nextProperties.some((p) => p.id === 'prop-riat-market');
      if (hasRiat) {
        const existingByKey = new Map<string, ContainerOwner>();
        nextOwners.forEach((o) => {
          if (o.propertyId === 'prop-riat-market') {
            existingByKey.set(o.id, o);
            existingByKey.set(o.name.trim().toUpperCase(), o);
          }
        });

        const seedList = buildRiatRosterOwners(now);
        const mergedRiat: ContainerOwner[] = [];
        const usedExistingIds = new Set<string>();

        seedList.forEach((seed) => {
          const match =
            existingByKey.get(seed.id) ||
            existingByKey.get(seed.name.trim().toUpperCase());
          if (match && !usedExistingIds.has(match.id)) {
            usedExistingIds.add(match.id);
            mergedRiat.push({
              ...match,
              slotNumber: seed.slotNumber,
              paybill: match.paybill || RIAT_MARKET_PAYBILL,
              accountNo: match.accountNo || RIAT_MARKET_ACCOUNT_NO,
            });
          } else {
            mergedRiat.push(seed);
          }
        });

        // Keep any additional user-added RIAT Market owners not in the 40-person PDF list
        const extraRiat = nextOwners.filter(
          (o) => o.propertyId === 'prop-riat-market' && !usedExistingIds.has(o.id)
        );
        const otherPropertyOwners = nextOwners.filter(
          (o) => o.propertyId !== 'prop-riat-market'
        );

        nextOwners = [...mergedRiat, ...extraRiat, ...otherPropertyOwners];
      }
    }

    // Migrate < v4: seed the blank Asembo Hardware premises record if Asembo Hardware currently has no owners.
    if (prevVersion < 4) {
      const hasAsemboProp = nextProperties.some((p) => p.id === ASEMBO_PROPERTY_ID);
      const hasAsemboOwner = nextOwners.some((o) => o.propertyId === ASEMBO_PROPERTY_ID);
      if (hasAsemboProp && !hasAsemboOwner) {
        nextOwners = [...nextOwners, buildAsemboMainOwner(now)];
      }
    }

    return {
      version: 4,
      companyName: parsed.companyName || 'Suqomuqo Enterprises Ltd',
      defaultPaybill: parsed.defaultPaybill || RIAT_MARKET_PAYBILL,
      defaultAccountNo:
        prevVersion < 2 && parsed.defaultAccountNo === '028000037760'
          ? ''
          : parsed.defaultAccountNo || '',
      currency: parsed.currency || 'Ksh',
      agreementTitle: parsed.agreementTitle || DEFAULT_AGREEMENT_TITLE,
      agreementTerms:
        Array.isArray(parsed.agreementTerms) && parsed.agreementTerms.length > 0
          ? parsed.agreementTerms
          : DEFAULT_AGREEMENT_TERMS,
      availableYears: years,
      properties: nextProperties,
      owners: nextOwners,
      payments: parsed.payments && typeof parsed.payments === 'object' ? parsed.payments : {},
      lastSavedAt: parsed.lastSavedAt || now,
    };
  } catch {
    return createInitialState();
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to persist state to localStorage:', err);
  }
}

export function getNextSlotNumber(owners: ContainerOwner[], propertyId: string): number {
  const maxSlot = owners
    .filter((o) => o.propertyId === propertyId)
    .reduce((max, o) => Math.max(max, o.slotNumber || 0), 0);
  return maxSlot + 1;
}
