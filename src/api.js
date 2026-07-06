import 'dotenv/config';

const BASE_URL = 'https://graph.facebook.com';

function getVersion() {
  return process.env.META_API_VERSION || 'v21.0';
}

function getToken() {
  const token = process.env.META_ACCESS_TOKEN;
  if (!token || token === 'PASTE_YOUR_TOKEN_HERE') {
    console.error('ERROR: META_ACCESS_TOKEN no configurado en .env');
    process.exit(1);
  }
  return token;
}

/**
 * GET request to Meta Marketing API
 * @param {string} path  - e.g. '/me/adaccounts'
 * @param {Record<string,string>} params - query params (sin token)
 */
export async function apiGet(path, params = {}) {
  const url = new URL(`${BASE_URL}/${getVersion()}${path}`);
  url.searchParams.set('access_token', getToken());
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const res = await fetch(url.toString());
  const json = await res.json();

  if (json.error) {
    throw new Error(`Meta API Error [${json.error.code}]: ${json.error.message}`);
  }
  return json;
}

/**
 * POST request to Meta Marketing API
 * @param {string} path
 * @param {Record<string,string>} body
 */
export async function apiPost(path, body = {}) {
  const url = new URL(`${BASE_URL}/${getVersion()}${path}`);
  url.searchParams.set('access_token', getToken());

  const res = await fetch(url.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
  });
  const json = await res.json();

  if (json.error) {
    throw new Error(`Meta API Error [${json.error.code}]: ${json.error.message}`);
  }
  return json;
}

/**
 * Pagina automáticamente y devuelve todos los items de un endpoint con cursor-based pagination
 */
export async function apiGetAll(path, params = {}) {
  const items = [];
  let nextUrl = null;

  const firstUrl = new URL(`${BASE_URL}/${getVersion()}${path}`);
  firstUrl.searchParams.set('access_token', getToken());
  firstUrl.searchParams.set('limit', '500');
  for (const [k, v] of Object.entries(params)) {
    firstUrl.searchParams.set(k, v);
  }

  let currentUrl = firstUrl.toString();

  while (currentUrl) {
    const res = await fetch(currentUrl);
    const json = await res.json();

    if (json.error) {
      throw new Error(`Meta API Error [${json.error.code}]: ${json.error.message}`);
    }

    if (json.data) items.push(...json.data);
    nextUrl = json.paging?.next || null;
    currentUrl = nextUrl;
  }

  return items;
}
