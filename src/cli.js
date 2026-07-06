#!/usr/bin/env node
import 'dotenv/config';
import {
  getAdAccounts,
  getCampaigns,
  getAdSets,
  getAds,
  getInsights,
  pauseObject,
  activateObject,
  setBudget,
  extractAction,
} from './campaigns.js';
import { analyzeCountries } from './analyze-countries.js';
import { analyzeAds } from './analyze-ads.js';

// ─── HELPERS DE FORMATO ────────────────────────────────────────────────────

function padL(str, len) { return String(str).padStart(len); }
function padR(str, len) { return String(str).padEnd(len); }
function truncate(str, max) { return String(str).length > max ? String(str).slice(0, max - 2) + '..' : String(str); }
function fmtMoney(val) { return '$' + Number(val || 0).toFixed(2); }
function fmtNum(n) { return Number(n).toLocaleString('en-US'); }

const STATUS_ICON = { ACTIVE: '▶', PAUSED: '⏸', ARCHIVED: '▪', DELETED: '✗' };

// ─── COMANDOS ─────────────────────────────────────────────────────────────

async function cmdAccounts() {
  const accounts = await getAdAccounts();
  if (!accounts.length) { console.log('No se encontraron cuentas publicitarias.'); return; }

  console.log('\n' + '='.repeat(80));
  console.log('CUENTAS PUBLICITARIAS');
  console.log('='.repeat(80));
  console.log(padR('ID', 20) + padR('NOMBRE', 32) + padL('GASTADO', 12) + padR('  MONEDA', 8) + '  ESTADO');
  console.log('-'.repeat(80));

  for (const acc of accounts) {
    const statusCode = acc.account_status;
    const statusLabel = { 1: 'ACTIVE', 2: 'DISABLED', 3: 'UNSETTLED', 7: 'PENDING', 9: 'IN_GRACE', 100: 'TEMP_CLOSED', 101: 'CLOSED', 201: 'ANY_ACTIVE' }[statusCode] || statusCode;
    const spent = Number(acc.amount_spent || 0) / 100;
    console.log(
      padR(acc.id, 20) +
      padR(truncate(acc.name, 30), 32) +
      padL(fmtMoney(spent), 12) +
      padR('  ' + (acc.currency || ''), 8) +
      '  ' + statusLabel
    );
  }
  console.log('='.repeat(80));
  console.log(`\nTotal cuentas: ${accounts.length}`);
}

async function cmdCampaigns(accountId, datePreset = 'last_30d') {
  const [campaigns, insightsRaw] = await Promise.all([
    getCampaigns(accountId),
    getInsights(accountId, { level: 'campaign', datePreset }).catch(() => []),
  ]);

  // índice de insights por campaign_id
  const insightsMap = {};
  for (const row of insightsRaw) {
    insightsMap[row.campaign_id] = row;
  }

  console.log(`\n${'='.repeat(100)}`);
  console.log(`CAMPAÑAS — ${accountId} (${datePreset})`);
  console.log('='.repeat(100));
  console.log(
    padR('ST', 3) +
    padR('NOMBRE', 38) +
    padL('PRESUPUESTO', 13) +
    padL('GASTO', 10) +
    padL('COMPRAS', 9) +
    padL('CPA', 9) +
    '  ID'
  );
  console.log('-'.repeat(100));

  for (const c of campaigns) {
    const ins = insightsMap[c.id] || {};
    const budget = c.daily_budget
      ? fmtMoney(Number(c.daily_budget) / 100) + '/day'
      : c.lifetime_budget
      ? fmtMoney(Number(c.lifetime_budget) / 100) + '/life'
      : '-';
    const spend = Number(ins.spend || 0);
    const purchases = extractAction(ins.actions, 'purchase') ||
      extractAction(ins.actions, 'omni_purchase') ||
      extractAction(ins.actions, 'offsite_conversion.fb_pixel_purchase');
    const cpa = purchases > 0 ? spend / purchases : null;
    const icon = STATUS_ICON[c.status] || '?';

    console.log(
      padR(icon + ' ' + c.status[0], 3) +
      padR(truncate(c.name, 36), 38) +
      padL(budget, 13) +
      padL(fmtMoney(spend), 10) +
      padL(purchases > 0 ? purchases : '-', 9) +
      padL(cpa ? fmtMoney(cpa) : '-', 9) +
      '  ' + c.id
    );
  }
  console.log('='.repeat(100));
  console.log(`Total campañas: ${campaigns.length}`);
}

async function cmdAdSets(accountId, datePreset = 'last_30d') {
  const [adsets, insightsRaw] = await Promise.all([
    getAdSets(accountId),
    getInsights(accountId, { level: 'adset', datePreset }).catch(() => []),
  ]);

  const insightsMap = {};
  for (const row of insightsRaw) insightsMap[row.adset_id] = row;

  console.log(`\n${'='.repeat(110)}`);
  console.log(`AD SETS — ${accountId} (${datePreset})`);
  console.log('='.repeat(110));
  console.log(
    padR('ST', 3) +
    padR('NOMBRE', 40) +
    padL('BUDGET', 12) +
    padL('GASTO', 10) +
    padL('COMPRAS', 9) +
    padL('CPA', 9) +
    '  ID'
  );
  console.log('-'.repeat(110));

  for (const s of adsets) {
    const ins = insightsMap[s.id] || {};
    const budget = s.daily_budget
      ? fmtMoney(Number(s.daily_budget) / 100) + '/d'
      : s.lifetime_budget
      ? fmtMoney(Number(s.lifetime_budget) / 100) + '/L'
      : '-';
    const spend = Number(ins.spend || 0);
    const purchases = extractAction(ins.actions, 'purchase') ||
      extractAction(ins.actions, 'omni_purchase') ||
      extractAction(ins.actions, 'offsite_conversion.fb_pixel_purchase');
    const cpa = purchases > 0 ? spend / purchases : null;
    const icon = STATUS_ICON[s.status] || '?';

    console.log(
      padR(icon, 3) +
      padR(truncate(s.name, 38), 40) +
      padL(budget, 12) +
      padL(fmtMoney(spend), 10) +
      padL(purchases > 0 ? purchases : '-', 9) +
      padL(cpa ? fmtMoney(cpa) : '-', 9) +
      '  ' + s.id
    );
  }
  console.log('='.repeat(110));
  console.log(`Total ad sets: ${adsets.length}`);
}

async function cmdAds(accountId, datePreset = 'last_30d') {
  const [ads, insightsRaw] = await Promise.all([
    getAds(accountId),
    getInsights(accountId, { level: 'ad', datePreset }).catch(() => []),
  ]);

  const insightsMap = {};
  for (const row of insightsRaw) insightsMap[row.ad_id] = row;

  console.log(`\n${'='.repeat(110)}`);
  console.log(`ADS — ${accountId} (${datePreset})`);
  console.log('='.repeat(110));
  console.log(
    padR('ST', 3) +
    padR('NOMBRE', 40) +
    padL('GASTO', 10) +
    padL('COMPRAS', 9) +
    padL('CPA', 9) +
    padL('CTR%', 7) +
    '  ID'
  );
  console.log('-'.repeat(110));

  for (const ad of ads) {
    const ins = insightsMap[ad.id] || {};
    const spend = Number(ins.spend || 0);
    const impressions = Number(ins.impressions || 0);
    const clicks = Number(ins.clicks || 0);
    const purchases = extractAction(ins.actions, 'purchase') ||
      extractAction(ins.actions, 'omni_purchase') ||
      extractAction(ins.actions, 'offsite_conversion.fb_pixel_purchase');
    const cpa = purchases > 0 ? spend / purchases : null;
    const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
    const icon = STATUS_ICON[ad.status] || '?';

    console.log(
      padR(icon, 3) +
      padR(truncate(ad.name, 38), 40) +
      padL(fmtMoney(spend), 10) +
      padL(purchases > 0 ? purchases : '-', 9) +
      padL(cpa ? fmtMoney(cpa) : '-', 9) +
      padL(ctr.toFixed(2) + '%', 7) +
      '  ' + ad.id
    );
  }
  console.log('='.repeat(110));
  console.log(`Total ads: ${ads.length}`);
}

async function cmdInsights(accountId, datePreset = 'last_30d', level = 'campaign') {
  const rows = await getInsights(accountId, { level, datePreset });

  if (!rows.length) { console.log('Sin datos.'); return; }

  console.log(`\n${'='.repeat(110)}`);
  console.log(`INSIGHTS — ${level.toUpperCase()} — ${accountId} (${datePreset})`);
  console.log('='.repeat(110));
  console.log(
    padR('NOMBRE', 38) +
    padL('GASTO', 10) +
    padL('IMPS', 10) +
    padL('CLICKS', 8) +
    padL('CTR%', 7) +
    padL('CPM', 8) +
    padL('COMPRAS', 9) +
    padL('CPA', 9)
  );
  console.log('-'.repeat(110));

  for (const row of rows) {
    const name = row.ad_name || row.adset_name || row.campaign_name || '-';
    const spend = Number(row.spend || 0);
    const imps = Number(row.impressions || 0);
    const clicks = Number(row.clicks || 0);
    const ctr = imps > 0 ? (clicks / imps) * 100 : 0;
    const cpm = imps > 0 ? (spend / imps) * 1000 : 0;
    const purchases = extractAction(row.actions, 'purchase') ||
      extractAction(row.actions, 'omni_purchase') ||
      extractAction(row.actions, 'offsite_conversion.fb_pixel_purchase');
    const cpa = purchases > 0 ? spend / purchases : null;

    console.log(
      padR(truncate(name, 36), 38) +
      padL(fmtMoney(spend), 10) +
      padL(fmtNum(imps), 10) +
      padL(fmtNum(clicks), 8) +
      padL(ctr.toFixed(2) + '%', 7) +
      padL(fmtMoney(cpm), 8) +
      padL(purchases > 0 ? purchases : '-', 9) +
      padL(cpa ? fmtMoney(cpa) : '-', 9)
    );
  }
  console.log('='.repeat(110));
}

async function cmdPause(objectId) {
  const res = await pauseObject(objectId);
  console.log(`Pausado: ${objectId}`, res.success ? '✓' : JSON.stringify(res));
}

async function cmdActivate(objectId) {
  const res = await activateObject(objectId);
  console.log(`Activado: ${objectId}`, res.success ? '✓' : JSON.stringify(res));
}

async function cmdBudget(objectId, amount, type = 'daily') {
  if (!amount || isNaN(Number(amount))) {
    console.error('Uso: node src/cli.js budget <id> <monto_en_dolares> [daily|lifetime]');
    process.exit(1);
  }
  const cents = Math.round(Number(amount) * 100);
  const res = await setBudget(objectId, cents, type);
  console.log(`Presupuesto actualizado: ${objectId} → ${fmtMoney(Number(amount))}/${type}`, res.success ? '✓' : JSON.stringify(res));
}

// ─── ROUTER CLI ───────────────────────────────────────────────────────────

function printHelp() {
  console.log(`
Matias — Meta Ads Manager v1.0
================================
Uso: node src/cli.js <comando> [argumentos]

COMANDOS:
  accounts                                     Lista todas tus cuentas publicitarias
  campaigns  <account_id> [datePreset]         Campañas con métricas
  adsets     <account_id> [datePreset]         Ad Sets con métricas
  ads        <account_id> [datePreset]         Ads individuales con métricas
  insights   <account_id> [datePreset] [level] Insights crudos (campaign|adset|ad)
  pause      <object_id>                       Pausa campaña/adset/ad
  activate   <object_id>                       Activa campaña/adset/ad
  budget     <object_id> <monto> [daily|lifetime]  Cambia presupuesto

ANÁLISIS:
  analyze-countries <account_id> [datePreset]  Agrupa por país, CPA, ROAS
  analyze-ads       <account_id> [datePreset] [topN]  Top ads individuales

DATE PRESETS (default: last_30d):
  today | yesterday | last_7d | last_14d | last_30d | last_90d | this_month | last_month

EJEMPLOS:
  node src/cli.js accounts
  node src/cli.js campaigns act_123456 last_7d
  node src/cli.js pause 987654321
  node src/cli.js budget 987654321 50 daily
  node src/cli.js analyze-countries act_123456 last_30d
  node src/cli.js analyze-ads act_123456 last_7d 15
`);
}

async function main() {
  const [,, cmd, arg1, arg2, arg3] = process.argv;

  if (!cmd || cmd === 'help' || cmd === '--help') {
    printHelp();
    return;
  }

  try {
    switch (cmd) {
      case 'accounts':
        await cmdAccounts();
        break;
      case 'campaigns':
        if (!arg1) { console.error('Falta account_id'); process.exit(1); }
        await cmdCampaigns(arg1, arg2 || 'last_30d');
        break;
      case 'adsets':
        if (!arg1) { console.error('Falta account_id'); process.exit(1); }
        await cmdAdSets(arg1, arg2 || 'last_30d');
        break;
      case 'ads':
        if (!arg1) { console.error('Falta account_id'); process.exit(1); }
        await cmdAds(arg1, arg2 || 'last_30d');
        break;
      case 'insights':
        if (!arg1) { console.error('Falta account_id'); process.exit(1); }
        await cmdInsights(arg1, arg2 || 'last_30d', arg3 || 'campaign');
        break;
      case 'pause':
        if (!arg1) { console.error('Falta object_id'); process.exit(1); }
        await cmdPause(arg1);
        break;
      case 'activate':
        if (!arg1) { console.error('Falta object_id'); process.exit(1); }
        await cmdActivate(arg1);
        break;
      case 'budget':
        if (!arg1 || !arg2) { console.error('Falta object_id o monto'); process.exit(1); }
        await cmdBudget(arg1, arg2, arg3 || 'daily');
        break;
      case 'analyze-countries':
        if (!arg1) { console.error('Falta account_id'); process.exit(1); }
        await analyzeCountries(arg1, arg2 || 'last_30d');
        break;
      case 'analyze-ads':
        if (!arg1) { console.error('Falta account_id'); process.exit(1); }
        await analyzeAds(arg1, arg2 || 'last_30d', Number(arg3) || 10);
        break;
      default:
        console.error(`Comando desconocido: "${cmd}". Usa "node src/cli.js help" para ver los comandos.`);
        process.exit(1);
    }
  } catch (err) {
    console.error('\nERROR:', err.message);
    process.exit(1);
  }
}

main();
