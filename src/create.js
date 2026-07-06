import { apiPost, apiGet } from './api.js';

// ─── CREAR CAMPAÑA ─────────────────────────────────────────────────────────

export async function createCampaign(accountId, { name, objective = 'OUTCOME_TRAFFIC', status = 'PAUSED' }) {
  const id = normalizeAccountId(accountId);
  const res = await apiPost(`/${id}/campaigns`, {
    name,
    objective,
    status,
    special_ad_categories: '[]',
    is_adset_budget_sharing_enabled: 'false',
  });
  return res;
}

// ─── CREAR AD SET ──────────────────────────────────────────────────────────

export async function createAdSet(accountId, {
  name,
  campaignId,
  dailyBudgetCents,
  optimizationGoal = 'LINK_CLICKS',
  billingEvent = 'IMPRESSIONS',
  targeting,
  status = 'PAUSED',
  startTime,
}) {
  const id = normalizeAccountId(accountId);
  // Asegura que targeting_automation esté presente (requerido por Meta v21)
  const finalTargeting = {
    ...targeting,
    targeting_automation: targeting.targeting_automation ?? { advantage_audience: 0 },
  };

  const body = {
    name,
    campaign_id: campaignId,
    daily_budget: String(dailyBudgetCents),
    optimization_goal: optimizationGoal,
    billing_event: billingEvent,
    targeting: JSON.stringify(finalTargeting),
    bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
    status,
  };
  if (startTime) body.start_time = startTime;
  return apiPost(`/${id}/adsets`, body);
}

// ─── CREAR CREATIVE ────────────────────────────────────────────────────────

export async function createAdCreative(accountId, {
  name,
  pageId,
  imageHash,
  imageUrl,
  message,
  headline,
  description,
  linkUrl,
  callToAction = 'SEND_MESSAGE',
}) {
  const id = normalizeAccountId(accountId);

  const linkData = {
    link: linkUrl,
    message,
    name: headline,
    description: description || '',
    call_to_action: JSON.stringify({ type: callToAction, value: { link: linkUrl } }),
  };
  if (imageHash) linkData.image_hash = imageHash;
  if (imageUrl && !imageHash) linkData.picture = imageUrl;

  const objectStorySpec = {
    page_id: pageId,
    link_data: linkData,
  };

  return apiPost(`/${id}/adcreatives`, {
    name,
    object_story_spec: JSON.stringify(objectStorySpec),
  });
}

// ─── SUBIR IMAGEN (desde URL pública) ─────────────────────────────────────

export async function uploadImageFromUrl(accountId, imageUrl) {
  const id = normalizeAccountId(accountId);
  const res = await apiPost(`/${id}/adimages`, { url: imageUrl });
  // Retorna { images: { <filename>: { hash, url } } }
  const images = res.images || {};
  const first = Object.values(images)[0];
  return first?.hash || null;
}

// ─── CREAR AD ─────────────────────────────────────────────────────────────

export async function createAd(accountId, { name, adsetId, creativeId, status = 'PAUSED' }) {
  const id = normalizeAccountId(accountId);
  return apiPost(`/${id}/ads`, {
    name,
    adset_id: adsetId,
    creative: JSON.stringify({ creative_id: creativeId }),
    status,
  });
}

// ─── HELPER ───────────────────────────────────────────────────────────────

function normalizeAccountId(id) {
  return String(id).startsWith('act_') ? id : `act_${id}`;
}
