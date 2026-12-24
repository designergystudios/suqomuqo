import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ContainerOwner, Property } from '../types';
import { generateId } from '../utils/format';
import { createBlankTenants, getNextSlotNumber } from '../store/storage';

interface BulkAddOwnersModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBulkAdd: (newOwners: ContainerOwner[]) => void;
  properties: Property[];
  owners: ContainerOwner[];
  defaultPropertyId?: string;
}

export const BulkAddOwnersModal: React.FC<BulkAddOwnersModalProps> = ({
  isOpen,
  onClose,
  onBulkAdd,
  properties,
  owners,
  defaultPropertyId,
}) => {
  const defaultProp =
    properties.find((p) => p.id === defaultPropertyId) || properties[0];

  const [mode, setMode] = useState<'paste' | 'slots'>('slots');
  const [propertyId, setPropertyId] = useState(defaultProp?.id || '');
  const [targetTotal, setTargetTotal] = useState(40);
  const [defaultUnits, setDefaultUnits] = useState(4);
  const [rawList, setRawList] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const selectedProp =
    properties.find((p) => p.id === propertyId) || properties[0];
  const existingInProperty = owners.filter((o) => o.propertyId === propertyId).length;
  const remainingSlots = Math.max(0, targetTotal - existingInProperty);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedProp) {
      setError('Select a property first.');
      return;
    }

    const now = new Date().toISOString();
    let nextSlot = getNextSlotNumber(owners, selectedProp.id);

    if (mode === 'slots') {
      if (remainingSlots === 0) {
        setError(`This property already has ${existingInProperty} container owners.`);
        return;
      }
      const created: ContainerOwner[] = Array.from({ length: remainingSlots }, () => {
        const slot = nextSlot++;
        return {
          id: generateId('owner'),
          slotNumber: slot,
          propertyId: selectedProp.id,
          name: `CONTAINER OWNER ${slot}`,
          phone: '',
          paybill: selectedProp.defaultPaybill,
          accountNo: selectedProp.defaultAccountNo,
          monthlyRate: selectedProp.defaultMonthlyRate,
          billingCycle: selectedProp.billingCycle,
          containerSize: selectedProp.defaultContainerSize,
          status: 'Active',
          tenants: createBlankTenants(defaultUnits),
          notes: 'Created as numbered slot — click Edit to enter owner name, phone, and tenants.',
          createdAt: now,
        };
      });
      onBulkAdd(created);
      onClose();
      return;
    }

    // Paste mode: each line = Name[, Phone[, Units[, AccountNo[, MonthlyRate]]]]
    const lines = rawList
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setError('Paste at least one container owner name.');
      return;
    }

    const created: ContainerOwner[] = lines.map((line) => {
      const parts = line.split(/[,\t]/).map((s) => s.trim());
      const name = (parts[0] || `OWNER ${nextSlot}`).toUpperCase();
      const phone = parts[1] || '';
      const parsedUnits = parts[2] ? parseInt(parts[2], 10) : defaultUnits;
      const unitCount = Number.isFinite(parsedUnits) && parsedUnits >= 0 ? Math.min(50, parsedUnits) : defaultUnits;
      const accountNo = parts[3] || selectedProp.defaultAccountNo;
      const parsedRate = parts[4] ? Number(parts[4]) : selectedProp.defaultMonthlyRate;
      const monthlyRate = Number.isFinite(parsedRate) && parsedRate >= 0 ? parsedRate : selectedProp.defaultMonthlyRate;

      return {
        id: generateId('owner'),
        slotNumber: nextSlot++,
        propertyId: selectedProp.id,
        name,
        phone,
        paybill: selectedProp.defaultPaybill,
        accountNo,
        monthlyRate,
        billingCycle: selectedProp.billingCycle,
        containerSize: selectedProp.defaultContainerSize,
        status: 'Active',
        tenants: createBlankTenants(unitCount),
        notes: '',
        createdAt: now,
      };
    });

    onBulkAdd(created);
    setRawList('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="bulk-modal-title" className="text-base font-semibold text-slate-900">
              Bulk Add Container Owners
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Quickly set up all 40 container owner records
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('slots')}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'slots'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Generate Numbered Slots
            </button>
            <button
              type="button"
              onClick={() => setMode('paste')}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'paste'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Paste Owner List
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Target Property
            </label>
            <select
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {mode === 'slots' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Total Target Owners
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={targetTotal}
                    onChange={(e) => setTargetTotal(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Default Tenant Slots
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={defaultUnits}
                    onChange={(e) => setDefaultUnits(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                Currently <strong>{existingInProperty}</strong> owner{existingInProperty === 1 ? '' : 's'} registered in {selectedProp?.name}. This will create{' '}
                <strong>{remainingSlots}</strong> editable slot{remainingSlots === 1 ? '' : 's'} so you can rename each owner and adjust their exact tenant count anytime.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  One owner per line (Name, Phone, Units, Account No)
                </label>
                <textarea
                  rows={7}
                  value={rawList}
                  onChange={(e) => setRawList(e.target.value)}
                  placeholder={`JANE OTIENO, 0712000111, 3, 028000037760\nPETER OCHIENG, 0722000222, 2\nMARY ACHIENG`}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg resize-y"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Default Tenant Slots (when Units omitted)
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={defaultUnits}
                  onChange={(e) => setDefaultUnits(Number(e.target.value))}
                  className="w-32 px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
            >
              {mode === 'slots' ? `Create ${remainingSlots} Slots` : 'Import Owners'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
