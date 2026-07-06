import { apiGet, apiGetAll, apiPost } from './api.js';

// ─── ACCOUNTS ──────────────────────────────────────────────────────────────

export async function getAdAccounts() {
  const data = await apiGetAll('/me/adaccounts', {
    fields: 'id,name,account_status,currency,amount_spent,balance,timezone_name',
  });
  return data;
}

// ─── CAMPAIGNS ─────────────────────────────────────────────────────────────

export async function getCampaigns(accountId) {
  const id = normalizeAccountId(accountId);
  return apiGetAll(`/${id}/campaigns`, {
    fields: 'id,name,status,objective,daily_budget,lifetime_budget,start_time,stop_time',
  });
}

// ─── AD SETS ───────────────────────────────────────────────────────────────

export async function getAdSets(accountId) {
  const id = normalizeAccountId(accountId);
  return apiGetAll(`/${id}/adsets`, {
    fields: 'id,name,status,campaign_id,daily_budget,lifetime_budget,targeting,optimization_goal,billing_event',
  });
}

// ─── ADS ───────────────────────────────────────────────────────────────────

export async function getAds(accountId) {
  const id = normalizeAccountId(accountId);
  return apiGetAll(`/${id}/ads`, {
    fields: 'id,name,status,adset_id,campaign_id,creative{id,name}',
  });
}

// ─── INSIGHTS ──────────────────────────────────────────────────────────────

const INSIGHT_FIELDS = [
  'campaign_name',
  'campaign_id',
  'adset_name',
  'adset_id',
  'ad_name',
  'ad_id',
  'impressions',
  'clicks',
  'spend',
  'cpm',
  'ctr',
  'actions',
  'cost_per_action_type',
  'conversions',
  'conversion_values',
].join(',');

export async function getInsights(accountId, { level = 'campaign', datePreset = 'last_30d', breakdown } = {}) {
  const id = normalizeAccountId(accountId);
  const params = {
    fields: INSIGHT_FIELDS,
    level,
    date_preset: datePreset,
    limit: '500',
  };
  if (breakdown) params.breakdowns = breakdown;

  return apiGetAll(`/${id}/insights`, params);
}

// ─── PAUSE / ACTIVATE ──────────────────────────────────────────────────────

export async function pauseObject(objectId) {
  return apiPost(`/${objectId}`, { status: 'PAUSED' });
}

export async function activateObject(objectId) {
  return apiPost(`/${objectId}`, { status: 'ACTIVE' });
}

// ─── BUDGET ────────────────────────────────────────────────────────────────

/**
 * Cambia el presupuesto diario de una campaña o adset.
 * @param {string} objectId  - ID de campaña o adset
 * @param {number} amountCents - importe en centavos (p.ej. 1000 = $10.00)
 * @param {'daily'|'lifetime'} type
 */
export async function setBudget(objectId, amountCents, type = 'daily') {
  const field = type === 'lifetime' ? 'lifetime_budget' : 'daily_budget';
  return apiPost(`/${objectId}`, { [field]: String(amountCents) });
}

// ─── HELPERS ───────────────────────────────────────────────────────────────

function normalizeAccountId(id) {
  // Acepta "123456" o "act_123456"
  return String(id).startsWith('act_') ? id : `act_${id}`;
}

export function extractAction(actions = [], actionType) {
  const found = actions.find((a) => a.action_type === actionType);
  return found ? Number(found.value) : 0;
}

export function extractCPA(costPerAction = [], actionType) {
  const found = costPerAction.find((a) => a.action_type === actionType);
  return found ? Number(found.value) : null;
}
