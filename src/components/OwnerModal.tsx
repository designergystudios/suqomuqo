import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  BillingCycle,
  ContainerOwner,
  OwnerStatus,
  PaymentMethod,
  Property,
  RentPayment,
  Tenant,
} from '../types';
import {
  MONTH_SHORT,
  generateId,
  normalizeMpesaCode,
  paymentKey,
} from '../utils/format';
import { getNextSlotNumber } from '../store/storage';

interface OwnerReceiptDraft {
  id: string;
  year: number;
  monthIndex: number; // 0..11
  paidAmount: number;
  mpesaCode: string;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  notes: string;
}

interface OwnerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (owner: ContainerOwner, receipts: RentPayment[], deletedPaymentKeys: string[]) => void;
  properties: Property[];
  owners: ContainerOwner[];
  payments: Record<string, RentPayment>;
  availableYears: number[];
  editingOwner?: ContainerOwner | null;
  defaultPropertyId?: string;
}

export const OwnerModal: React.FC<OwnerModalProps> = ({
  isOpen,
  onClose,
  onSave,
  properties,
  owners,
  payments,
  availableYears,
  editingOwner,
  defaultPropertyId,
}) => {
  const fallbackProp =
    properties.find((p) => p.id === defaultPropertyId) || properties[0];

  const [propertyId, setPropertyId] = useState(fallbackProp?.id || '');
  const [slotNumber, setSlotNumber] = useState(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [paybill, setPaybill] = useState(fallbackProp?.defaultPaybill || '');
  const [accountNo, setAccountNo] = useState(fallbackProp?.defaultAccountNo || '');
  const [monthlyRate, setMonthlyRate] = useState(fallbackProp?.defaultMonthlyRate || 10000);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    fallbackProp?.billingCycle || 'Quarterly'
  );
  const [containerSize, setContainerSize] = useState(
    fallbackProp?.defaultContainerSize || '40ft by 6ft container'
  );
  const [status, setStatus] = useState<OwnerStatus>('Active');
  const [notes, setNotes] = useState('');
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [receipts, setReceipts] = useState<OwnerReceiptDraft[]>([]);
  const [initialPaymentKeys, setInitialPaymentKeys] = useState<string[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingOwner) {
      setPropertyId(editingOwner.propertyId);
      setSlotNumber(editingOwner.slotNumber);
      setName(editingOwner.name);
      setPhone(editingOwner.phone);
      setPaybill(editingOwner.paybill);
      setAccountNo(editingOwner.accountNo);
      setMonthlyRate(editingOwner.monthlyRate);
      setBillingCycle(editingOwner.billingCycle);
      setContainerSize(editingOwner.containerSize);
      setStatus(editingOwner.status);
      setNotes(editingOwner.notes || '');
      setTenants(editingOwner.tenants.map((t) => ({ ...t })));

      const existing = Object.values(payments)
        .filter(
          (p) =>
            p.ownerId === editingOwner.id &&
            (p.paidAmount > 0 || (p.mpesaCode && p.mpesaCode.trim() !== ''))
        )
        .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.monthIndex - a.monthIndex));

      setInitialPaymentKeys(existing.map((p) => p.key));
      setReceipts(
        existing.map((p) => ({
          id: p.key,
          year: p.year,
          monthIndex: p.monthIndex,
          paidAmount: p.paidAmount,
          mpesaCode: p.mpesaCode,
          paymentDate: p.paymentDate,
          paymentMethod: p.paymentMethod,
          notes: p.notes || '',
        }))
      );
    } else {
      const prop = properties.find((p) => p.id === defaultPropertyId) || properties[0];
      const pid = prop?.id || '';
      setPropertyId(pid);
      setSlotNumber(getNextSlotNumber(owners, pid));
      setName('');
      setPhone('');
      setPaybill(prop?.defaultPaybill || '');
      setAccountNo(prop?.defaultAccountNo || '');
      setMonthlyRate(prop?.defaultMonthlyRate || 10000);
      setBillingCycle(prop?.billingCycle || 'Quarterly');
      setContainerSize(prop?.defaultContainerSize || '40ft by 6ft container');
      setStatus('Active');
      setNotes('');
      setTenants([
        {
          id: generateId('tenant'),
          name: '',
          phone: '',
          unitLabel: 'Tenant 1',
          businessType: '',
        },
      ]);
      setInitialPaymentKeys([]);
      setReceipts([]);
    }
  }, [isOpen, editingOwner, defaultPropertyId, properties, owners, payments]);

  if (!isOpen) return null;

  const handlePropertyChange = (newPropId: string) => {
    setPropertyId(newPropId);
    const prop = properties.find((p) => p.id === newPropId);
    if (!editingOwner && prop) {
      setSlotNumber(getNextSlotNumber(owners, newPropId));
      setPaybill(prop.defaultPaybill);
      setAccountNo(prop.defaultAccountNo);
      setMonthlyRate(prop.defaultMonthlyRate);
      setBillingCycle(prop.billingCycle);
      setContainerSize(prop.defaultContainerSize);
    }
  };

  const addTenantRow = () => {
    setTenants((prev) => [
      ...prev,
      {
        id: generateId('tenant'),
        name: '',
        phone: '',
        unitLabel: `Tenant ${prev.length + 1}`,
        businessType: '',
      },
    ]);
  };

  const updateTenant = (id: string, field: keyof Tenant, value: string) => {
    setTenants((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: value } : t))
    );
  };

  const removeTenant = (id: string) => {
    setTenants((prev) => prev.filter((t) => t.id !== id));
  };

  const addReceiptRow = () => {
    const latestYear = availableYears[availableYears.length - 1] || 2026;
    setReceipts((prev) => [
      {
        id: generateId('rcpt'),
        year: latestYear,
        monthIndex: 0,
        paidAmount: Number(monthlyRate) || 10000,
        mpesaCode: '',
        paymentDate: '',
        paymentMethod: 'M-Pesa',
        notes: '',
      },
      ...prev,
    ]);
  };

  const updateReceipt = (
    id: string,
    field: keyof OwnerReceiptDraft,
    value: string | number
  ) => {
    setReceipts((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === 'mpesaCode') {
          return { ...r, mpesaCode: normalizeMpesaCode(String(value)) };
        }
        return { ...r, [field]: value };
      })
    );
  };

  const removeReceipt = (id: string) => {
    setReceipts((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Container owner name is required.');
      return;
    }
    if (!propertyId) {
      setError('Please select a property.');
      return;
    }
    const cleanRate = Number(monthlyRate);
    if (!Number.isFinite(cleanRate) || cleanRate < 0) {
      setError('Enter a valid monthly rent amount.');
      return;
    }

    const ownerId = editingOwner ? editingOwner.id : generateId('owner');
    const owner: ContainerOwner = {
      id: ownerId,
      slotNumber: Math.max(1, Math.floor(Number(slotNumber) || 1)),
      propertyId,
      name: trimmedName.toUpperCase(),
      phone: phone.trim(),
      paybill: paybill.trim(),
      accountNo: accountNo.trim(),
      monthlyRate: cleanRate,
      billingCycle,
      containerSize: containerSize.trim() || '40ft by 6ft container',
      status,
      tenants: tenants.map((t, idx) => ({
        ...t,
        unitLabel: t.unitLabel.trim() || `Tenant ${idx + 1}`,
        name: t.name.trim(),
        phone: t.phone.trim(),
        businessType: t.businessType?.trim() || '',
      })),
      notes: notes.trim(),
      createdAt: editingOwner ? editingOwner.createdAt : new Date().toISOString(),
    };

    const now = new Date().toISOString();
    const savedPayments: RentPayment[] = receipts
      .filter((r) => r.paidAmount > 0 || r.mpesaCode.trim() !== '')
      .map((r) => {
        const key = paymentKey(ownerId, Number(r.year), Number(r.monthIndex));
        const existing = payments[key];
        return {
          key,
          ownerId,
          year: Number(r.year),
          monthIndex: Number(r.monthIndex),
          expectedAmount: existing?.expectedAmount ?? cleanRate,
          paidAmount: Math.max(0, Number(r.paidAmount) || 0),
          mpesaCode: normalizeMpesaCode(r.mpesaCode),
          paymentDate: r.paymentDate || '',
          paymentMethod: r.paymentMethod || 'M-Pesa',
          notes: r.notes?.trim() || '',
          updatedAt: now,
        };
      });

    const keptKeys = new Set(savedPayments.map((p) => p.key));
    const deletedKeys = initialPaymentKeys.filter((k) => !keptKeys.has(k));

    onSave(owner, savedPayments, deletedKeys);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="owner-modal-title" className="text-base font-semibold text-slate-900">
              {editingOwner ? `Edit Owner Record — ${editingOwner.name}` : 'Add Container Owner'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Owner profile, Paybill/Account, variable tenants, and M-Pesa payment receipts in one record
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-6 flex-1">
          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {/* Property & Slot */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Property
              </label>
              <select
                value={propertyId}
                onChange={(e) => handlePropertyChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Container / Slot No.
              </label>
              <input
                type="number"
                min={1}
                value={slotNumber}
                onChange={(e) => setSlotNumber(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Container Owner Name
              </label>
              <input
                type="text"
                placeholder="e.g. ALOYS OGOSA"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Owner Telephone (TEL)
              </label>
              <input
                type="tel"
                placeholder="e.g. 0712 345 678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Payment Account */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                M-Pesa Paybill
              </label>
              <input
                type="text"
                placeholder="e.g. 222111"
                value={paybill}
                onChange={(e) => setPaybill(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Account No. (specific to this owner)
              </label>
              <input
                type="text"
                placeholder="e.g. 028000037760"
                value={accountNo}
                onChange={(e) => setAccountNo(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Terms */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Monthly Rent (Ksh)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={monthlyRate}
                onChange={(e) => setMonthlyRate(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Cycle
              </label>
              <select
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Quarterly">Quarterly (×3 Advance)</option>
                <option value="Monthly">Monthly</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as OwnerStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Active">Active</option>
                <option value="Notice Given">Notice Given (3 mo)</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Container / Unit Specification
            </label>
            <input
              type="text"
              placeholder="40ft by 6ft container"
              value={containerSize}
              onChange={(e) => setContainerSize(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {/* Tenants section */}
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Tenants ({tenants.length} {tenants.length === 1 ? 'Unit' : 'Units'})
                </h3>
                <p className="text-xs text-slate-500">
                  Add or remove rows to match this owner’s exact number of tenants
                </p>
              </div>
              <button
                type="button"
                onClick={addTenantRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Tenant
              </button>
            </div>

            {tenants.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-300 rounded-lg">
                No tenant units added yet. Click “Add Tenant” to record tenants under this owner.
              </div>
            ) : (
              <div className="space-y-2.5">
                {tenants.map((tenant, idx) => (
                  <div
                    key={tenant.id}
                    className="grid grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={tenant.unitLabel}
                      onChange={(e) => updateTenant(tenant.id, 'unitLabel', e.target.value)}
                      placeholder={`Tenant ${idx + 1}`}
                      aria-label={`Tenant label ${idx + 1}`}
                      className="col-span-3 sm:col-span-2 px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50"
                    />
                    <input
                      type="text"
                      value={tenant.name}
                      onChange={(e) => updateTenant(tenant.id, 'name', e.target.value)}
                      placeholder="Tenant full name"
                      aria-label={`Tenant name ${idx + 1}`}
                      className="col-span-5 sm:col-span-4 px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <input
                      type="tel"
                      value={tenant.phone}
                      onChange={(e) => updateTenant(tenant.id, 'phone', e.target.value)}
                      placeholder="Phone number"
                      aria-label={`Tenant phone ${idx + 1}`}
                      className="col-span-3 sm:col-span-3 px-2.5 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={tenant.businessType || ''}
                      onChange={(e) => updateTenant(tenant.id, 'businessType', e.target.value)}
                      placeholder="Stall / trade"
                      aria-label={`Tenant trade ${idx + 1}`}
                      className="hidden sm:block sm:col-span-2 px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => removeTenant(tenant.id)}
                      className="col-span-1 flex items-center justify-center p-2 text-slate-400 hover:text-red-600 rounded-lg transition-colors"
                      aria-label={`Remove tenant ${idx + 1}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* M-Pesa Payment Receipts directly inside the same Container Owner Record! */}
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  M-Pesa Payment Receipts ({receipts.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Recorded right inside this owner’s record and synced automatically with the Rent Ledger
                </p>
              </div>
              <button
                type="button"
                onClick={addReceiptRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Receipt
              </button>
            </div>

            {receipts.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-300 rounded-lg">
                No M-Pesa payment receipts saved yet. Click “Add Receipt” or enter them directly in the owner’s Rent Ledger.
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-[11px] font-medium text-slate-500 px-1">
                  <div className="col-span-2">Year</div>
                  <div className="col-span-2">Month</div>
                  <div className="col-span-2">Paid (Ksh)</div>
                  <div className="col-span-3">M-Pesa Code</div>
                  <div className="col-span-2">Date Paid</div>
                  <div className="col-span-1" />
                </div>
                {receipts.map((rcpt) => (
                  <div
                    key={rcpt.id}
                    className="grid grid-cols-12 gap-2 items-center"
                  >
                    <select
                      value={rcpt.year}
                      onChange={(e) => updateReceipt(rcpt.id, 'year', Number(e.target.value))}
                      aria-label="Receipt year"
                      className="col-span-4 sm:col-span-2 px-2 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg bg-white"
                    >
                      {availableYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>

                    <select
                      value={rcpt.monthIndex}
                      onChange={(e) =>
                        updateReceipt(rcpt.id, 'monthIndex', Number(e.target.value))
                      }
                      aria-label="Receipt month"
                      className="col-span-4 sm:col-span-2 px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {MONTH_SHORT.map((m, idx) => (
                        <option key={m} value={idx}>
                          {m}
                        </option>
                      ))}
                    </select>

                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={rcpt.paidAmount}
                      onChange={(e) =>
                        updateReceipt(rcpt.id, 'paidAmount', Number(e.target.value))
                      }
                      placeholder="10000"
                      aria-label="Receipt amount paid"
                      className="col-span-4 sm:col-span-2 px-2 py-2 text-xs font-mono tabular-nums text-right border border-slate-300 rounded-lg"
                    />

                    <input
                      type="text"
                      value={rcpt.mpesaCode}
                      onChange={(e) => updateReceipt(rcpt.id, 'mpesaCode', e.target.value)}
                      placeholder="UBK4H8X9P2"
                      aria-label="M-Pesa receipt code"
                      className="col-span-6 sm:col-span-3 px-2.5 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg"
                    />

                    <input
                      type="date"
                      value={rcpt.paymentDate}
                      onChange={(e) =>
                        updateReceipt(rcpt.id, 'paymentDate', e.target.value)
                      }
                      aria-label="Receipt payment date"
                      className="col-span-5 sm:col-span-2 px-2 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                    />

                    <button
                      type="button"
                      onClick={() => removeReceipt(rcpt.id)}
                      className="col-span-1 flex items-center justify-center p-2 text-slate-400 hover:text-red-600 rounded-lg transition-colors"
                      aria-label="Remove receipt"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Agreement date, special arrangements, or notice details..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors"
            >
              {editingOwner ? 'Save Owner Record' : 'Add Container Owner'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
