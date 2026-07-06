import { getInsights, extractAction } from './campaigns.js';

/**
 * Agrupa gasto e historial por país, calcula CPA, ordena de mejor a peor.
 * Uso: node src/analyze-countries.js <account_id> [datePreset]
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

export async function analyzeCountries(accountId, datePreset = 'last_30d') {
  console.log(`\nFetching country breakdown for last period: ${datePreset} ...\n`);

  const rows = await getInsights(accountId, {
    level: 'account',
    datePreset,
    breakdown: 'country',
  });

  if (!rows.length) {
    console.log('No hay datos para este periodo.');
    return;
  }

  // Agrupar por país
  const byCountry = {};
  for (const row of rows) {
    const country = row.country || 'UNKNOWN';
    if (!byCountry[country]) {
      byCountry[country] = { country, spend: 0, purchases: 0, revenue: 0, impressions: 0, clicks: 0 };
    }
    const c = byCountry[country];
    c.spend += Number(row.spend || 0);
    c.impressions += Number(row.impressions || 0);
    c.clicks += Number(row.clicks || 0);
    c.purchases += findPurchases(row.actions);
    c.revenue += findRevenue(row.conversion_values);
  }

  // Calcular CPA y ROAS
  const countries = Object.values(byCountry).map((c) => ({
    ...c,
    cpa: c.purchases > 0 ? c.spend / c.purchases : Infinity,
    roas: c.spend > 0 ? c.revenue / c.spend : 0,
    ctr: c.impressions > 0 ? (c.clicks / c.impressions) * 100 : 0,
  }));

  // Ordenar: los que tienen compras primero (por CPA asc), luego sin compras por gasto desc
  countries.sort((a, b) => {
    if (a.purchases > 0 && b.purchases > 0) return a.cpa - b.cpa;
    if (a.purchases > 0) return -1;
    if (b.purchases > 0) return 1;
    return b.spend - a.spend;
  });

  printCountryTable(countries);
  return countries;
}

function printCountryTable(countries) {
  const total = countries.reduce(
    (acc, c) => {
      acc.spend += c.spend;
      acc.purchases += c.purchases;
      acc.revenue += c.revenue;
      acc.impressions += c.impressions;
      acc.clicks += c.clicks;
      return acc;
    },
    { spend: 0, purchases: 0, revenue: 0, impressions: 0, clicks: 0 }
  );

  console.log('='.repeat(90));
  console.log('ANALISIS POR PAIS');
  console.log('='.repeat(90));
  console.log(
    padR('PAIS', 6) +
      padL('GASTO', 10) +
      padL('COMPRAS', 9) +
      padL('CPA', 9) +
      padL('REVENUE', 11) +
      padL('ROAS', 7) +
      padL('CTR%', 7) +
      padL('IMP', 10)
  );
  console.log('-'.repeat(90));

  for (const c of countries) {
    const rank = c.purchases > 0 ? getRank(c.cpa, countries) : '';
    console.log(
      padR(c.country + ' ' + rank, 8) +
        padL('$' + c.spend.toFixed(2), 10) +
        padL(c.purchases.toString(), 9) +
        padL(c.purchases > 0 ? '$' + c.cpa.toFixed(2) : '-', 9) +
        padL(c.revenue > 0 ? '$' + c.revenue.toFixed(2) : '-', 11) +
        padL(c.roas > 0 ? c.roas.toFixed(2) + 'x' : '-', 7) +
        padL(c.ctr.toFixed(2) + '%', 7) +
        padL(fmtNum(c.impressions), 10)
    );
  }

  console.log('='.repeat(90));
  const totalCPA = total.purchases > 0 ? total.spend / total.purchases : 0;
  const totalROAS = total.spend > 0 ? total.revenue / total.spend : 0;
  const totalCTR = total.impressions > 0 ? (total.clicks / total.impressions) * 100 : 0;
  console.log(
    padR('TOTAL', 8) +
      padL('$' + total.spend.toFixed(2), 10) +
      padL(total.purchases.toString(), 9) +
      padL(totalCPA > 0 ? '$' + totalCPA.toFixed(2) : '-', 9) +
      padL(total.revenue > 0 ? '$' + total.revenue.toFixed(2) : '-', 11) +
      padL(totalROAS > 0 ? totalROAS.toFixed(2) + 'x' : '-', 7) +
      padL(totalCTR.toFixed(2) + '%', 7) +
      padL(fmtNum(total.impressions), 10)
  );
  console.log('='.repeat(90));
}

function getRank(cpa, all) {
  const withPurchases = all.filter((c) => c.purchases > 0).sort((a, b) => a.cpa - b.cpa);
  const idx = withPurchases.findIndex((c) => c.cpa === cpa);
  if (idx === 0) return '★★★';
  if (idx === 1) return '★★';
  if (idx === 2) return '★';
  return '';
}

function padL(str, len) { return String(str).padStart(len); }
function padR(str, len) { return String(str).padEnd(len); }
function fmtNum(n) { return Number(n).toLocaleString('en-US'); }

// CLI directo
if (process.argv[1].endsWith('analyze-countries.js')) {
  const accountId = process.argv[2];
  const datePreset = process.argv[3] || 'last_30d';
  if (!accountId) {
    console.error('Uso: node src/analyze-countries.js <account_id> [last_7d|last_30d|last_90d]');
    process.exit(1);
  }
  analyzeCountries(accountId, datePreset).catch(console.error);
}
