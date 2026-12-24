import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ContainerOwner, PaymentMethod } from '../types';
import { QUARTERS, formatKsh, normalizeMpesaCode } from '../utils/format';

interface QuarterlyPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  owner: ContainerOwner;
  year: number;
  onAllocate: (params: {
    quarterMonths: readonly number[];
    totalAmount: number;
    mpesaCode: string;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => void;
}

export const QuarterlyPaymentModal: React.FC<QuarterlyPaymentModalProps> = ({
  isOpen,
  onClose,
  owner,
  year,
  onAllocate,
}) => {
  const defaultQuarterTotal = owner.monthlyRate * 3;
  const [quarterId, setQuarterId] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4'>('Q1');
  const [totalAmount, setTotalAmount] = useState(defaultQuarterTotal);
  const [mpesaCode, setMpesaCode] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => {
    const today = new Date();
    const y = year;
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('M-Pesa');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setTotalAmount(owner.monthlyRate * 3);
    setMpesaCode('');
    setNotes('');
    setError('');
    setPaymentMethod('M-Pesa');
  }, [isOpen, owner.monthlyRate, year]);

  if (!isOpen) return null;

  const selectedQuarter = QUARTERS.find((q) => q.id === quarterId) || QUARTERS[0];
  const monthlyPreview = Math.floor((Number(totalAmount) || 0) / 3);
  const remainder = (Number(totalAmount) || 0) - monthlyPreview * 3;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(totalAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter a payment amount greater than zero.');
      return;
    }
    if (paymentMethod === 'M-Pesa' && !mpesaCode.trim()) {
      setError('Enter the M-Pesa payment receipt code.');
      return;
    }
    onAllocate({
      quarterMonths: selectedQuarter.months,
      totalAmount: amt,
      mpesaCode: normalizeMpesaCode(mpesaCode),
      paymentDate,
      paymentMethod,
      notes: notes.trim() || `${quarterId} advance payment`,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quarterly-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="quarterly-modal-title" className="text-base font-semibold text-slate-900">
              Record Quarterly Payment
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {owner.name} · {year}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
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

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Select Quarter
            </label>
            <div className="grid grid-cols-2 gap-2">
              {QUARTERS.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setQuarterId(q.id)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors text-left ${
                    quarterId === q.id
                      ? 'bg-[#166534] text-white border-[#166534]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Total Amount (Ksh)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                value={totalAmount}
                onChange={(e) => setTotalAmount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="M-Pesa">M-Pesa</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                M-Pesa Receipt Code
              </label>
              <input
                type="text"
                placeholder="e.g. UBK4H8X9P2"
                value={mpesaCode}
                onChange={(e) => setMpesaCode(normalizeMpesaCode(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Date
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Reference Note (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Paid via Paybill 222111"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 font-mono tabular-nums">
            Will allocate <strong>{formatKsh(monthlyPreview)}</strong>/mo across {selectedQuarter.label}
            {remainder > 0 ? ` (+${formatKsh(remainder)} on first month)` : ''}.
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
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
              Apply Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
