import React, { useState } from 'react';
import { Building2, Edit2, Plus, Trash2, X } from 'lucide-react';
import { AppState, BillingCycle, Property } from '../types';
import { computeOwnerYearLedger, formatKsh, generateId } from '../utils/format';

interface PropertiesViewProps {
  state: AppState;
  selectedYear: number;
  onSaveProperty: (property: Property) => void;
  onDeleteProperty: (propertyId: string) => void;
  onAddOwnerToProperty: (propertyId: string) => void;
}

export const PropertiesView: React.FC<PropertiesViewProps> = ({
  state,
  selectedYear,
  onSaveProperty,
  onDeleteProperty,
  onAddOwnerToProperty,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Property | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [location, setLocation] = useState('');
  const [defaultPaybill, setDefaultPaybill] = useState(state.defaultPaybill);
  const [defaultAccountNo, setDefaultAccountNo] = useState(state.defaultAccountNo);
  const [defaultMonthlyRate, setDefaultMonthlyRate] = useState(10000);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('Quarterly');
  const [defaultContainerSize, setDefaultContainerSize] = useState('40ft by 6ft container');
  const [notes, setNotes] = useState('');
  const [customTermsText, setCustomTermsText] = useState('');
  const [error, setError] = useState('');

  const openAdd = () => {
    setEditing(null);
    setName('');
    setCode('');
    setLocation('');
    setDefaultPaybill(state.defaultPaybill);
    setDefaultAccountNo(state.defaultAccountNo);
    setDefaultMonthlyRate(10000);
    setBillingCycle('Quarterly');
    setDefaultContainerSize('40ft by 6ft container');
    setNotes('');
    setCustomTermsText('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (prop: Property) => {
    setEditing(prop);
    setName(prop.name);
    setCode(prop.code);
    setLocation(prop.location);
    setDefaultPaybill(prop.defaultPaybill);
    setDefaultAccountNo(prop.defaultAccountNo);
    setDefaultMonthlyRate(prop.defaultMonthlyRate);
    setBillingCycle(prop.billingCycle);
    setDefaultContainerSize(prop.defaultContainerSize);
    setNotes(prop.notes || '');
    setCustomTermsText(prop.customTerms ? prop.customTerms.join('\n') : '');
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Property name is required.');
      return;
    }
    const parsedTerms = customTermsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const prop: Property = {
      id: editing ? editing.id : generateId('prop'),
      name: name.trim(),
      code: (code.trim() || name.trim().slice(0, 6)).toUpperCase(),
      location: location.trim() || name.trim(),
      defaultPaybill: defaultPaybill.trim() || state.defaultPaybill,
      defaultAccountNo: defaultAccountNo.trim() || state.defaultAccountNo,
      defaultMonthlyRate: Math.max(0, Number(defaultMonthlyRate) || 0),
      billingCycle,
      defaultContainerSize: defaultContainerSize.trim() || 'Commercial unit',
      customTerms: parsedTerms.length > 0 ? parsedTerms : undefined,
      notes: notes.trim(),
      createdAt: editing ? editing.createdAt : new Date().toISOString(),
    };
    onSaveProperty(prop);
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Properties
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage RIAT Market, Asembo Hardware, and add future properties anytime
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Property
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {state.properties.map((prop) => {
          const propOwners = state.owners.filter((o) => o.propertyId === prop.id);
          const tenantCount = propOwners.reduce((sum, o) => sum + o.tenants.length, 0);
          const yearExpected = propOwners.reduce(
            (sum, o) => sum + computeOwnerYearLedger(o, selectedYear, state.payments).totalExpected,
            0
          );
          const yearPaid = propOwners.reduce(
            (sum, o) => sum + computeOwnerYearLedger(o, selectedYear, state.payments).totalPaid,
            0
          );
          const yearArrears = Math.max(0, yearExpected - yearPaid);

          return (
            <div
              key={prop.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-slate-400" />
                    <h2 className="text-base font-semibold text-slate-900">{prop.name}</h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                    {prop.defaultPaybill ? `Paybill ${prop.defaultPaybill} · ` : ''}
                    {prop.defaultAccountNo ? `Acct ${prop.defaultAccountNo} · ` : ''}
                    {prop.billingCycle}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(prop)}
                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                    aria-label={`Edit ${prop.name}`}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  {propOwners.length === 0 && state.properties.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteProperty(prop.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
                      aria-label={`Delete ${prop.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 mt-5 pt-4 border-t border-slate-100">
                <div>
                  <div className="text-[11px] text-slate-500">Owners / Tenants</div>
                  <div className="text-sm font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {propOwners.length} / {tenantCount}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">{selectedYear} Collected</div>
                  <div className="text-sm font-mono tabular-nums font-semibold text-[#15803D] mt-0.5">
                    {formatKsh(yearPaid)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">{selectedYear} Arrears</div>
                  <div
                    className={`text-sm font-mono tabular-nums font-semibold mt-0.5 ${
                      yearArrears > 0 ? 'text-[#B91C1C]' : 'text-slate-600'
                    }`}
                  >
                    {formatKsh(yearArrears)}
                  </div>
                </div>
              </div>

              <div className="mt-4 text-xs text-slate-600 flex-1">
                <span>Default rate: {formatKsh(prop.defaultMonthlyRate)}/mo</span>
                <span aria-hidden="true"> · </span>
                <span>{prop.defaultContainerSize}</span>
                {prop.customTerms && prop.customTerms.length > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-[#166534]">Custom terms set</span>
                  </>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-500 truncate pr-2">
                  {prop.notes || prop.location}
                </span>
                <button
                  type="button"
                  onClick={() => onAddOwnerToProperty(prop.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#166534] bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Owner
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Property Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Edit Property' : 'Add New Property'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4">
              {error && (
                <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Property Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Kisumu Plaza"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Code
                  </label>
                  <input
                    type="text"
                    placeholder="RIAT"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Default Paybill
                  </label>
                  <input
                    type="text"
                    value={defaultPaybill}
                    onChange={(e) => setDefaultPaybill(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Default Account No.
                  </label>
                  <input
                    type="text"
                    value={defaultAccountNo}
                    onChange={(e) => setDefaultAccountNo(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Default Monthly Rent (Ksh)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={defaultMonthlyRate}
                    onChange={(e) => setDefaultMonthlyRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Billing Cycle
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
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Default Unit Description
                </label>
                <input
                  type="text"
                  value={defaultContainerSize}
                  onChange={(e) => setDefaultContainerSize(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Custom Terms & Conditions (optional, one clause per line)
                </label>
                <textarea
                  rows={3}
                  value={customTermsText}
                  onChange={(e) => setCustomTermsText(e.target.value)}
                  placeholder="Leave blank to use Suqomuqo default agreement terms"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
                >
                  {editing ? 'Save Property' : 'Create Property'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
