import { AppState, ContainerOwner, Property, RentPayment, Tenant } from '../types';
import { supabase } from '../lib/supabase';
import {
  DEFAULT_AGREEMENT_TERMS,
  DEFAULT_AGREEMENT_TITLE,
  DEFAULT_YEARS,
} from './storage';

export type SyncStatus = 'local' | 'connecting' | 'syncing' | 'synced' | 'rest_only' | 'error';

export interface TableCheckResult {
  table: string;
  ok: boolean;
  count: number | null;
  error: string | null;
}

export interface SyncCounts {
  properties: number;
  owners: number;
  payments: number;
}

export interface SyncStatusInfo {
  status: SyncStatus;
  realtimeState: string;
  realtimeError: string | null;
  restOk: boolean | null;
  lastSyncedAt: string | null;
  errorMessage: string | null;
  isConfigured: boolean;
  remoteEmpty: boolean;
  counts: SyncCounts | null;
  diagnostics: TableCheckResult[] | null;
}

function formatSupabaseError(err: unknown): string {
  if (!err) return 'Unable to reach Supabase.';
  const obj = err as { code?: string; message?: string; details?: string; hint?: string };
  const msg = obj.message || '';
  if (obj.code === '42P01' || obj.code === 'PGRST205') {
    return 'Tables missing in Supabase — copy and run the SQL schema under Terms & Settings → SQL Editor.';
  }
  if (obj.code === 'PGRST204') {
    return `Column mismatch in Supabase schema cache: ${msg}${obj.hint ? ` (${obj.hint})` : ''}`;
  }
  if (obj.code === '42501') {
    return 'Permission denied by Row Level Security (RLS) — add policies or review table access in Supabase.';
  }
  if (obj.code === 'PGRST301' || /invalid api key|jwt/i.test(msg)) {
    return 'Invalid Supabase key — double-check VITE_SUPABASE_ANON_KEY (use the Project Settings → API anon/publishable key, not the service_role key).';
  }
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Could not reach Supabase URL — verify VITE_SUPABASE_URL starts with https:// and that your Supabase project is not paused.';
  }
  if (msg) {
    const extra = obj.details || obj.hint ? ` — ${obj.details || obj.hint}` : '';
    return `${obj.code ? `${msg} (${obj.code})` : msg}${extra}`;
  }
  return String(err);
}

/**
 * Fetches the full normalized dataset from Supabase and maps it into AppState.
 * Returns { state, isEmpty } so the caller knows whether to hydrate or offer initial push.
 */
export async function pullStateFromSupabase(
  fallbackState: AppState
): Promise<{ state: AppState | null; isEmpty: boolean; counts: SyncCounts | null; error: string | null }> {
  if (!supabase) {
    return { state: null, isEmpty: false, counts: null, error: null };
  }

  try {
    const [settingsRes, propsRes, ownersRes, tenantsRes, paymentsRes] =
      await Promise.all([
        supabase.from('company_settings').select('*').eq('id', 'default').maybeSingle(),
        supabase.from('properties').select('*').order('created_at', { ascending: true }),
        supabase
          .from('container_owners')
          .select('*')
          .order('slot_number', { ascending: true }),
        supabase.from('tenants').select('*'),
        supabase.from('rent_payments').select('*'),
      ]);

    const firstError =
      settingsRes.error ||
      propsRes.error ||
      ownersRes.error ||
      tenantsRes.error ||
      paymentsRes.error;

    if (firstError) {
      return {
        state: null,
        isEmpty: false,
        counts: null,
        error: formatSupabaseError(firstError),
      };
    }

    const remoteProps = propsRes.data || [];
    const remoteOwners = ownersRes.data || [];
    const remoteTenants = tenantsRes.data || [];
    const remotePayments = paymentsRes.data || [];
    const remoteSettings = settingsRes.data;

    const counts: SyncCounts = {
      properties: remoteProps.length,
      owners: remoteOwners.length,
      payments: remotePayments.length,
    };

    if (remoteProps.length === 0 && remoteOwners.length === 0) {
      return { state: null, isEmpty: true, counts, error: null };
    }

    // Group tenants by owner_id
    const tenantsByOwner = new Map<string, Tenant[]>();
    remoteTenants.forEach((row) => {
      const ownerId = String(row.owner_id);
      const list = tenantsByOwner.get(ownerId) || [];
      list.push({
        id: String(row.id),
        unitLabel: String(row.unit_label || 'Tenant'),
        name: String(row.name || ''),
        phone: String(row.phone || ''),
        businessType: String(row.business_type || ''),
        moveInDate: row.move_in_date ? String(row.move_in_date) : undefined,
      });
      tenantsByOwner.set(ownerId, list);
    });

    const properties: Property[] = remoteProps.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      code: String(row.code || ''),
      location: String(row.location || ''),
      defaultPaybill: String(row.default_paybill || ''),
      defaultAccountNo: String(row.default_account_no || ''),
      defaultMonthlyRate: Number(row.default_monthly_rate ?? 10000),
      billingCycle: row.billing_cycle === 'Monthly' ? 'Monthly' : 'Quarterly',
      defaultContainerSize: String(row.default_container_size || '40ft by 6ft container'),
      customTermsTitle: row.custom_terms_title ? String(row.custom_terms_title) : undefined,
      customTerms: Array.isArray(row.custom_terms)
        ? row.custom_terms.map(String)
        : undefined,
      notes: String(row.notes || ''),
      createdAt: String(row.created_at || new Date().toISOString()),
    }));

    const owners: ContainerOwner[] = remoteOwners.map((row) => ({
      id: String(row.id),
      slotNumber: Number(row.slot_number ?? 1),
      propertyId: String(row.property_id),
      name: String(row.name),
      phone: String(row.phone || ''),
      paybill: String(row.paybill || ''),
      accountNo: String(row.account_no || ''),
      monthlyRate: Number(row.monthly_rate ?? 10000),
      billingCycle: row.billing_cycle === 'Monthly' ? 'Monthly' : 'Quarterly',
      containerSize: String(row.container_size || '40ft by 6ft container'),
      status:
        row.status === 'Notice Given' || row.status === 'Inactive'
          ? row.status
          : 'Active',
      tenants: tenantsByOwner.get(String(row.id)) || [],
      notes: String(row.notes || ''),
      createdAt: String(row.created_at || new Date().toISOString()),
    }));

    const payments: Record<string, RentPayment> = {};
    remotePayments.forEach((row) => {
      const key = String(row.id);
      payments[key] = {
        key,
        ownerId: String(row.owner_id),
        year: Number(row.year),
        monthIndex: Number(row.month_index),
        expectedAmount: Number(row.expected_amount ?? 0),
        paidAmount: Number(row.paid_amount ?? 0),
        mpesaCode: String(row.mpesa_receipt_code || ''),
        paymentDate: row.payment_date ? String(row.payment_date) : '',
        paymentMethod:
          row.payment_method === 'Bank Transfer' ||
          row.payment_method === 'Cash' ||
          row.payment_method === 'Cheque'
            ? row.payment_method
            : 'M-Pesa',
        notes: String(row.notes || ''),
        updatedAt: String(row.updated_at || new Date().toISOString()),
      };
    });

    const years: number[] =
      remoteSettings && Array.isArray(remoteSettings.available_years) && remoteSettings.available_years.length > 0
        ? Array.from(new Set<number>(remoteSettings.available_years.map((y: unknown) => Number(y)))).sort((a, b) => a - b)
        : fallbackState.availableYears.length > 0
        ? fallbackState.availableYears
        : DEFAULT_YEARS;

    const merged: AppState = {
      version: 3,
      companyName: String(remoteSettings?.company_name || fallbackState.companyName),
      defaultPaybill: String(remoteSettings?.default_paybill ?? fallbackState.defaultPaybill),
      defaultAccountNo: fallbackState.defaultAccountNo,
      currency: String(remoteSettings?.currency || 'Ksh'),
      agreementTitle: String(remoteSettings?.agreement_title || DEFAULT_AGREEMENT_TITLE),
      agreementTerms:
        remoteSettings && Array.isArray(remoteSettings.agreement_terms) && remoteSettings.agreement_terms.length > 0
          ? remoteSettings.agreement_terms.map(String)
          : fallbackState.agreementTerms.length > 0
          ? fallbackState.agreementTerms
          : DEFAULT_AGREEMENT_TERMS,
      availableYears: years,
      properties,
      owners,
      payments,
      lastSavedAt: new Date().toISOString(),
    };

    return { state: merged, isEmpty: false, counts, error: null };
  } catch (err) {
    return {
      state: null,
      isEmpty: false,
      counts: null,
      error: formatSupabaseError(err),
    };
  }
}

export async function runSupabaseDiagnostics(): Promise<TableCheckResult[]> {
  if (!supabase) return [];
  const client = supabase;
  const tables = [
    'company_settings',
    'properties',
    'container_owners',
    'tenants',
    'rent_payments',
  ];

  const results = await Promise.all(
    tables.map(async (table): Promise<TableCheckResult> => {
      try {
        const { count, error } = await client
          .from(table)
          .select('*', { count: 'exact', head: true });
        if (error) {
          return {
            table,
            ok: false,
            count: null,
            error: formatSupabaseError(error),
          };
        }
        return {
          table,
          ok: true,
          count: count ?? 0,
          error: null,
        };
      } catch (err) {
        return {
          table,
          ok: false,
          count: null,
          error: formatSupabaseError(err),
        };
      }
    })
  );

  return results;
}

/**
 * Upserts the entire AppState snapshot to Supabase.
 * Used for explicit initial migration or full backup restore.
 */
export async function pushFullStateToSupabase(
  state: AppState
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };

  try {
    const settingsPayload = {
      id: 'default',
      company_name: state.companyName,
      default_paybill: state.defaultPaybill,
      currency: state.currency,
      agreement_title: state.agreementTitle,
      agreement_terms: state.agreementTerms,
      available_years: state.availableYears,
      updated_at: new Date().toISOString(),
    };

    const { error: settingsErr } = await supabase
      .from('company_settings')
      .upsert(settingsPayload);
    if (settingsErr) return { error: formatSupabaseError(settingsErr) };

    if (state.properties.length > 0) {
      const propPayload = state.properties.map((p) => ({
        id: p.id,
        name: p.name,
        code: p.code,
        location: p.location,
        default_paybill: p.defaultPaybill,
        default_account_no: p.defaultAccountNo,
        default_monthly_rate: p.defaultMonthlyRate,
        billing_cycle: p.billingCycle,
        default_container_size: p.defaultContainerSize,
        custom_terms_title: p.customTermsTitle || null,
        custom_terms: p.customTerms || null,
        notes: p.notes || '',
        created_at: p.createdAt,
      }));
      const { error } = await supabase.from('properties').upsert(propPayload);
      if (error) return { error: formatSupabaseError(error) };
    }

    if (state.owners.length > 0) {
      const ownerPayload = state.owners.map((o) => ({
        id: o.id,
        property_id: o.propertyId,
        slot_number: o.slotNumber,
        name: o.name,
        phone: o.phone,
        paybill: o.paybill,
        account_no: o.accountNo,
        monthly_rate: o.monthlyRate,
        billing_cycle: o.billingCycle,
        container_size: o.containerSize,
        status: o.status,
        notes: o.notes || '',
        created_at: o.createdAt,
      }));
      const { error } = await supabase.from('container_owners').upsert(ownerPayload);
      if (error) return { error: formatSupabaseError(error) };

      const tenantPayload = state.owners.flatMap((o) =>
        o.tenants.map((t) => ({
          id: t.id,
          owner_id: o.id,
          unit_label: t.unitLabel,
          name: t.name,
          phone: t.phone,
          business_type: t.businessType || '',
          move_in_date: t.moveInDate || null,
        }))
      );
      if (tenantPayload.length > 0) {
        const { error: tErr } = await supabase.from('tenants').upsert(tenantPayload);
        if (tErr) return { error: formatSupabaseError(tErr) };
      }
    }

    const paymentRows = Object.values(state.payments);
    if (paymentRows.length > 0) {
      const payPayload = paymentRows.map((p) => ({
        id: p.key,
        owner_id: p.ownerId,
        year: p.year,
        month_index: p.monthIndex,
        expected_amount: p.expectedAmount,
        paid_amount: p.paidAmount,
        mpesa_receipt_code: p.mpesaCode,
        payment_date: p.paymentDate || null,
        payment_method: p.paymentMethod,
        notes: p.notes || '',
        updated_at: p.updatedAt,
      }));
      const { error } = await supabase.from('rent_payments').upsert(payPayload);
      if (error) return { error: formatSupabaseError(error) };
    }

    return { error: null };
  } catch (err) {
    return { error: formatSupabaseError(err) };
  }
}

export async function syncOwnerToSupabase(owner: ContainerOwner): Promise<{ error: string | null }> {
  if (!supabase) return { error: null };
  try {
    const { error: oErr } = await supabase.from('container_owners').upsert({
      id: owner.id,
      property_id: owner.propertyId,
      slot_number: owner.slotNumber,
      name: owner.name,
      phone: owner.phone,
      paybill: owner.paybill,
      account_no: owner.accountNo,
      monthly_rate: owner.monthlyRate,
      billing_cycle: owner.billingCycle,
      container_size: owner.containerSize,
      status: owner.status,
      notes: owner.notes || '',
      created_at: owner.createdAt,
    });
    if (oErr) return { error: formatSupabaseError(oErr) };

    // Sync tenants list for this owner cleanly
    const keepIds = owner.tenants.map((t) => t.id);
    if (keepIds.length > 0) {
      const { error: upsertErr } = await supabase.from('tenants').upsert(
        owner.tenants.map((t) => ({
          id: t.id,
          owner_id: owner.id,
          unit_label: t.unitLabel,
          name: t.name,
          phone: t.phone,
          business_type: t.businessType || '',
          move_in_date: t.moveInDate || null,
        }))
      );
      if (upsertErr) return { error: formatSupabaseError(upsertErr) };

      const { data: existingRows } = await supabase
        .from('tenants')
        .select('id')
        .eq('owner_id', owner.id);
      const staleIds = (existingRows || [])
        .map((r) => String(r.id))
        .filter((id) => !keepIds.includes(id));
      if (staleIds.length > 0) {
        await supabase.from('tenants').delete().in('id', staleIds);
      }
    } else {
      await supabase.from('tenants').delete().eq('owner_id', owner.id);
    }

    return { error: null };
  } catch (err) {
    return { error: formatSupabaseError(err) };
  }
}

export async function deleteOwnerFromSupabase(ownerId: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: null };
  try {
    const { error } = await supabase.from('container_owners').delete().eq('id', ownerId);
    return { error: error ? formatSupabaseError(error) : null };
  } catch (err) {
    return { error: formatSupabaseError(err) };
  }
}

export async function syncPaymentsToSupabase(
  payments: RentPayment[],
  deletedKeys: string[] = []
): Promise<{ error: string | null }> {
  if (!supabase) return { error: null };
  try {
    if (deletedKeys.length > 0) {
      const { error: delErr } = await supabase
        .from('rent_payments')
        .delete()
        .in('id', deletedKeys);
      if (delErr) return { error: formatSupabaseError(delErr) };
    }
    if (payments.length > 0) {
      const { error } = await supabase.from('rent_payments').upsert(
        payments.map((p) => ({
          id: p.key,
          owner_id: p.ownerId,
          year: p.year,
          month_index: p.monthIndex,
          expected_amount: p.expectedAmount,
          paid_amount: p.paidAmount,
          mpesa_receipt_code: p.mpesaCode,
          payment_date: p.paymentDate || null,
          payment_method: p.paymentMethod,
          notes: p.notes || '',
          updated_at: p.updatedAt,
        }))
      );
      if (error) return { error: formatSupabaseError(error) };
    }
    return { error: null };
  } catch (err) {
    return { error: formatSupabaseError(err) };
  }
}

export async function syncPropertyToSupabase(property: Property): Promise<{ error: string | null }> {
  if (!supabase) return { error: null };
  try {
    const { error } = await supabase.from('properties').upsert({
      id: property.id,
      name: property.name,
      code: property.code,
      location: property.location,
      default_paybill: property.defaultPaybill,
      default_account_no: property.defaultAccountNo,
      default_monthly_rate: property.defaultMonthlyRate,
      billing_cycle: property.billingCycle,
      default_container_size: property.defaultContainerSize,
      custom_terms_title: property.customTermsTitle || null,
      custom_terms: property.customTerms || null,
      notes: property.notes || '',
      created_at: property.createdAt,
    });
    return { error: error ? formatSupabaseError(error) : null };
  } catch (err) {
    return { error: formatSupabaseError(err) };
  }
}

export async function deletePropertyFromSupabase(propertyId: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: null };
  try {
    const { error } = await supabase.from('properties').delete().eq('id', propertyId);
    return { error: error ? formatSupabaseError(error) : null };
  } catch (err) {
    return { error: formatSupabaseError(err) };
  }
}

export async function syncSettingsToSupabase(state: AppState): Promise<{ error: string | null }> {
  if (!supabase) return { error: null };
  try {
    const { error } = await supabase.from('company_settings').upsert({
      id: 'default',
      company_name: state.companyName,
      default_paybill: state.defaultPaybill,
      currency: state.currency,
      agreement_title: state.agreementTitle,
      agreement_terms: state.agreementTerms,
      available_years: state.availableYears,
      updated_at: new Date().toISOString(),
    });
    return { error: error ? formatSupabaseError(error) : null };
  } catch (err) {
    return { error: formatSupabaseError(err) };
  }
}
