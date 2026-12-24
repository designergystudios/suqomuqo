export type BillingCycle = 'Quarterly' | 'Monthly';
export type OwnerStatus = 'Active' | 'Notice Given' | 'Inactive';
export type PaymentMethod = 'M-Pesa' | 'Bank Transfer' | 'Cash' | 'Cheque';

export interface Property {
  id: string;
  name: string;
  code: string;
  location: string;
  defaultPaybill: string;
  defaultAccountNo: string;
  defaultMonthlyRate: number;
  billingCycle: BillingCycle;
  defaultContainerSize: string;
  customTermsTitle?: string;
  customTerms?: string[];
  notes?: string;
  createdAt: string;
}

export interface Tenant {
  id: string;
  name: string;
  phone: string;
  unitLabel: string;
  businessType?: string;
  moveInDate?: string;
}

export interface ContainerOwner {
  id: string;
  slotNumber: number;
  propertyId: string;
  name: string;
  phone: string;
  paybill: string;
  accountNo: string;
  monthlyRate: number;
  billingCycle: BillingCycle;
  containerSize: string;
  status: OwnerStatus;
  tenants: Tenant[];
  notes?: string;
  noticeDate?: string;
  createdAt: string;
}

export interface RentPayment {
  key: string; // `${ownerId}_${year}_${monthIndex}`
  ownerId: string;
  year: number;
  monthIndex: number; // 0 = Jan, 11 = Dec
  expectedAmount: number;
  paidAmount: number;
  mpesaCode: string;
  paymentDate: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  notes?: string;
  updatedAt: string;
}

export interface AppState {
  version: number;
  companyName: string;
  defaultPaybill: string;
  defaultAccountNo: string;
  currency: string;
  agreementTitle: string;
  agreementTerms: string[];
  availableYears: number[];
  properties: Property[];
  owners: ContainerOwner[];
  payments: Record<string, RentPayment>;
  lastSavedAt: string;
}

export type ActiveView =
  | 'dashboard'
  | 'owners'
  | 'ledger'
  | 'properties'
  | 'receipts'
  | 'reports'
  | 'settings'
  | 'admin';
