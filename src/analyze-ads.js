import { getInsights, extractAction } from './campaigns.js';

/**
 * Analiza ads individuales: top performers por compras y por CPA.
 * Uso: node src/analyze-ads.js <account_id> [datePreset] [topN]
 */

const PURCHASE_TYPES = ['purchase', 'omni_purchase', 'offsite_conversion.fb_pixel_purchase'];

function findPurchases(actions = []) {
  for (const t of PURCHASE_TYPES) {
    const val = extractAction(actions, t);
    if (val > 0) return val;
  }
  return 0;
}

function findRevenue(conversionValues = []) {
  for (const t of PURCHASE_TYPES) {
    const entry = conversionValues?.find((a) => a.action_type === t);
    if (entry) return Number(entry.value);
  }
  return 0;
}

function findClicks(actions = []) {
  return extractAction(actions, 'link_click') || extractAction(actions, 'click');
}

export async function analyzeAds(accountId, datePreset = 'last_30d', topN = 10) {
  console.log(`\nFetching ad-level insights: ${datePreset} ...\n`);

  const rows = await getInsights(accountId, {
    level: 'ad',
    datePreset,
  });

  if (!rows.length) {
    console.log('No hay datos para este periodo.');
    return;
  }

  const ads = rows.map((row) => {
    const spend = Number(row.spend || 0);
    const purchases = findPurchases(row.actions);
    const revenue = findRevenue(row.conversion_values);
    const impressions = Number(row.impressions || 0);
    const clicks = Number(row.clicks || 0);
    return {
      id: row.ad_id,
      name: row.ad_name || '(sin nombre)',
      campaign: row.campaign_name || '',
      adset: row.adset_name || '',
      status: row.status || '',
      spend,
      purchases,
      revenue,
      impressions,
      clicks,
      cpa: purchases > 0 ? spend / purchases : Infinity,
      roas: spend > 0 ? revenue / spend : 0,
      ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
      cpm: impressions > 0 ? (spend / impressions) * 1000 : 0,
    };
  });

  // Top por compras
  const topByPurchases = [...ads]
    .filter((a) => a.purchases > 0)
    .sort((a, b) => b.purchases - a.purchases)
    .slice(0, topN);

  // Top por CPA (solo ads con compras)
  const topByCPA = [...ads]
    .filter((a) => a.purchases > 0)
    .sort((a, b) => a.cpa - b.cpa)
    .slice(0, topN);

  // Ads con más gasto sin conversiones (money pit)
  const moneyPit = [...ads]
    .filter((a) => a.purchases === 0 && a.spend > 0)
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 5);

  printSection('TOP ADS POR COMPRAS', topByPurchases, 'purchases');
  printSection('TOP ADS POR CPA (mejor primero)', topByCPA, 'cpa');
  if (moneyPit.length) printSection('ADS CON GASTO SIN COMPRAS', moneyPit, 'spend');

  return { topByPurchases, topByCPA, moneyPit };
}

function printSection(title, ads, sortKey) {
  console.log('\n' + '='.repeat(100));
  console.log(title);
  console.log('='.repeat(100));
  console.log(
    padR('AD NAME', 40) +
      padL('COMPRAS', 9) +
      padL('GASTO', 10) +
      padL('CPA', 9) +
      padL('ROAS', 7) +
      padL('CTR%', 7) +
      padL('CPM', 8)
  );
  console.log('-'.repeat(100));

  for (const ad of ads) {
    console.log(
      padR(truncate(ad.name, 38), 40) +
        padL(ad.purchases > 0 ? ad.purchases.toString() : '-', 9) +
        padL('$' + ad.spend.toFixed(2), 10) +
        padL(ad.purchases > 0 ? '$' + ad.cpa.toFixed(2) : '-', 9) +
        padL(ad.roas > 0 ? ad.roas.toFixed(2) + 'x' : '-', 7) +
        padL(ad.ctr.toFixed(2) + '%', 7) +
        padL('$' + ad.cpm.toFixed(2), 8)
    );
    console.log('  ' + truncate(ad.campaign, 50) + ' › ' + truncate(ad.adset, 40));
    console.log('  ID: ' + ad.id);
    console.log();
  }
}

function padL(str, len) { return String(str).padStart(len); }
function padR(str, len) { return String(str).padEnd(len); }
function truncate(str, max) { return str.length > max ? str.slice(0, max - 2) + '..' : str; }

// CLI directo
if (process.argv[1].endsWith('analyze-ads.js')) {
  const accountId = process.argv[2];
  const datePreset = process.argv[3] || 'last_30d';
  const topN = Number(process.argv[4]) || 10;
  if (!accountId) {
    console.error('Uso: node src/analyze-ads.js <account_id> [last_7d|last_30d|last_90d] [topN]');
    process.exit(1);
  }
  analyzeAds(accountId, datePreset, topN).catch(console.error);
}
