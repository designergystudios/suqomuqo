import React, { useRef, useState } from 'react';
import { Check, Copy, Database, Download, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { AppState } from '../types';
import {
  DEFAULT_AGREEMENT_TERMS,
  DEFAULT_AGREEMENT_TITLE,
} from '../store/storage';
import { downloadFile } from '../utils/format';
import { SUPABASE_SCHEMA_SQL } from '../utils/supabaseSchema';

interface SettingsViewProps {
  state: AppState;
  onUpdateSettings: (
    patch: Partial<
      Pick<
        AppState,
        | 'companyName'
        | 'defaultPaybill'
        | 'defaultAccountNo'
        | 'agreementTitle'
        | 'agreementTerms'
      >
    >
  ) => void;
  onImportState: (nextState: AppState) => void;
  onResetState: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  onUpdateSettings,
  onImportState,
  onResetState,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [companyName, setCompanyName] = useState(state.companyName);
  const [defaultPaybill, setDefaultPaybill] = useState(state.defaultPaybill);
  const [defaultAccountNo, setDefaultAccountNo] = useState(state.defaultAccountNo);
  const [agreementTitle, setAgreementTitle] = useState(state.agreementTitle);
  const [terms, setTerms] = useState<string[]>([...state.agreementTerms]);
  const [feedback, setFeedback] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      companyName: companyName.trim() || 'Suqomuqo Enterprises Ltd',
      defaultPaybill: defaultPaybill.trim() || '222111',
      defaultAccountNo: defaultAccountNo.trim(),
      agreementTitle: agreementTitle.trim() || DEFAULT_AGREEMENT_TITLE,
      agreementTerms: terms.map((t) => t.trim()).filter(Boolean),
    });
    setFeedback('Settings and terms saved.');
    setTimeout(() => setFeedback(''), 3000);
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      setFeedback('Could not copy automatically — please download the .sql file.');
    }
  };

  const handleDownloadSql = () => {
    downloadFile('suqomuqo-supabase-schema.sql', SUPABASE_SCHEMA_SQL, 'text/sql;charset=utf-8;');
    setFeedback('Supabase SQL schema downloaded.');
    setTimeout(() => setFeedback(''), 3000);
  };

  const handleRestorePdfDefaults = () => {
    setAgreementTitle(DEFAULT_AGREEMENT_TITLE);
    setTerms([...DEFAULT_AGREEMENT_TERMS]);
  };

  const handleExportJson = () => {
    const json = JSON.stringify(state, null, 2);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(
      `suqomuqo-rent-backup-${stamp}.json`,
      json,
      'application/json'
    );
    setFeedback('Backup file downloaded.');
    setTimeout(() => setFeedback(''), 3000);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppState;
        if (!parsed || !Array.isArray(parsed.owners) || !Array.isArray(parsed.properties)) {
          setFeedback('Invalid backup file format.');
          return;
        }
        onImportState(parsed);
        setCompanyName(parsed.companyName || state.companyName);
        setDefaultPaybill(parsed.defaultPaybill || state.defaultPaybill);
        setDefaultAccountNo(parsed.defaultAccountNo || state.defaultAccountNo);
        setAgreementTitle(parsed.agreementTitle || DEFAULT_AGREEMENT_TITLE);
        setTerms(
          Array.isArray(parsed.agreementTerms) && parsed.agreementTerms.length > 0
            ? parsed.agreementTerms
            : DEFAULT_AGREEMENT_TERMS
        );
        setFeedback('Backup restored successfully.');
      } catch {
        setFeedback('Could not read JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Terms & Settings
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure company defaults, agreement clauses printed below every rent ledger, and data backups
        </p>
      </div>

      {feedback && (
        <div className="text-sm text-[#15803D] bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
          {feedback}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Company & M-Pesa Defaults</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Company / Landlord Name
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default M-Pesa Paybill
              </label>
              <input
                type="text"
                value={defaultPaybill}
                onChange={(e) => setDefaultPaybill(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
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
        </div>

        <div className="pt-5 border-t border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Agreement Terms & Conditions
              </h2>
              <p className="text-xs text-slate-500">
                Shown below every owner’s rent collection table and on printed PDF statements
              </p>
            </div>
            <button
              type="button"
              onClick={handleRestorePdfDefaults}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Document Defaults
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Agreement Heading
            </label>
            <input
              type="text"
              value={agreementTitle}
              onChange={(e) => setAgreementTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="space-y-2.5">
            {terms.map((term, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <span className="mt-2 text-xs font-mono text-slate-500 w-5 shrink-0 text-right">
                  {idx + 1}.
                </span>
                <input
                  type="text"
                  value={term}
                  onChange={(e) =>
                    setTerms((prev) =>
                      prev.map((item, i) => (i === idx ? e.target.value : item))
                    )
                  }
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setTerms((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-2 text-slate-400 hover:text-red-600 rounded-lg"
                  aria-label={`Delete clause ${idx + 1}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setTerms((prev) => [...prev, ''])}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534] hover:underline ml-7"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Clause
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            className="px-5 py-2 text-sm font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
          >
            Save Settings & Terms
          </button>
        </div>
      </form>

      {/* Supabase SQL Schema Export */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#166534]" />
              <h2 className="text-sm font-semibold text-slate-900">
                Supabase PostgreSQL Schema
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Ready-to-run SQL tables for Supabase (separated <code className="font-mono text-slate-700">properties</code>, <code className="font-mono text-slate-700">container_owners</code>, <code className="font-mono text-slate-700">tenants</code>, and owner-linked <code className="font-mono text-slate-700">rent_payments</code> with M-Pesa receipt codes). Paste into Supabase SQL Editor to initialize your database.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              {copiedSql ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedSql ? 'Copied SQL' : 'Copy SQL'}
            </button>
            <button
              type="button"
              onClick={handleDownloadSql}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#166534] hover:bg-[#14532D] rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download .sql
            </button>
          </div>
        </div>
        <pre className="max-h-56 overflow-auto text-[11px] leading-relaxed font-mono bg-slate-950 text-slate-200 p-4 rounded-lg border border-slate-800">
          {SUPABASE_SCHEMA_SQL}
        </pre>
      </div>

      {/* Backup & Restore */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Data Storage & Backups</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            All records save automatically to this browser. Download regular JSON backups so you can archive or move data to another computer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            Download Full Backup (JSON)
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
          >
            <Upload className="w-3.5 h-3.5" />
            Restore from Backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="ml-auto px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg"
            >
              Reset All Data
            </button>
          ) : (
            <div className="ml-auto flex items-center gap-2">
              <span className="text-xs text-red-700">Erase everything?</span>
              <button
                type="button"
                onClick={() => {
                  onResetState();
                  setConfirmReset(false);
                  setFeedback('App reset to initial document template.');
                }}
                className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
