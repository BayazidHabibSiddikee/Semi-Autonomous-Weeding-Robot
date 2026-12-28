const PROVIDERS = new Set(['adsense', 'gam', 'admob']);

/** Read RFC 4180-style CSV, including quoted commas, newlines and escaped quotes. */
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cell = '', quoted = false, afterQuote = false;
  const pushCell = () => { row.push(cell); cell = ''; afterQuote = false; };
  const pushRow = () => { pushCell(); if (row.some(v => v !== '')) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') { quoted = false; afterQuote = true; }
      else cell += c;
    } else if (c === '"' && cell === '' && !afterQuote) quoted = true;
    else if (c === ',') pushCell();
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; pushRow(); }
    else {
      if (afterQuote || c === '"') throw new Error('Invalid CSV quoting.');
      cell += c;
    }
  }
  if (quoted) throw new Error('Unclosed CSV quote.');
  if (cell || row.length || afterQuote) pushRow();
  return rows;
}

function records(text, required) {
  const [header, ...rows] = parseCsv(text);
  if (!header || new Set(header).size !== header.length || required.some(key => !header.includes(key))) {
    throw new Error('Missing or duplicate CSV columns. Required: ' + required.join(', '));
  }
  return rows.map((row, i) => {
    if (row.length !== header.length) throw new Error('CSV row ' + (i + 2) + ' has the wrong number of columns.');
    return Object.fromEntries(header.map((key, n) => [key, row[n].trim()]));
  });
}
function day(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value))
      || new Date(value).toISOString().slice(0, 10) !== value) throw new Error('Invalid date: ' + value);
  return value;
}
function currency(value) {
  if (!/^[A-Z]{3}$/.test(value)) throw new Error('Use a three-letter currency code: ' + value);
  return value;
}
function count(value, optional = false) {
  if (optional && value === '') return null;
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error('Invalid count: ' + value);
  return Number(value);
}
function micros(value) {
  if (!/^\d+(\.\d{1,6})?$/.test(value)) throw new Error('Invalid amount: ' + value);
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, '0'));
}
function unique(seen, key) {
  if (seen.has(key)) throw new Error('Duplicate reporting row: ' + key);
  seen.add(key);
}
export function readAdRows(text) {
  const seen = new Set();
  return records(text, ['date','provider','placement','currency','requests','matchedRequests','impressions','clicks','estimatedEarnings']).map(r => {
    const date = day(r.date), code = currency(r.currency);
    if (!PROVIDERS.has(r.provider) || !r.placement) throw new Error('Invalid provider or empty placement.');
    unique(seen, [date,r.provider,r.placement,code].join('|'));
    const requests = count(r.requests, true), matchedRequests = count(r.matchedRequests, true);
    if (requests !== null && matchedRequests !== null && matchedRequests > requests) throw new Error('Matched requests exceed requests.');
    return { date, provider:r.provider, placement:r.placement, currency:code, requests, matchedRequests,
      impressions:count(r.impressions), clicks:count(r.clicks), earnings:micros(r.estimatedEarnings) };
  });
}
export function readCostRows(text) {
  const seen = new Set();
  return records(text, ['date','category','currency','amount']).map(r => {
    const date = day(r.date), code = currency(r.currency);
    if (!r.category) throw new Error('Empty cost category.');
    unique(seen, [date,r.category,code].join('|'));
    return { date, category:r.category, currency:code, amount:micros(r.amount) };
  });
}
const money = n => (n / 1000000n).toString() + '.' + (n % 1000000n).toString().padStart(6, '0');
function summarize(rows) {
  let earnings = 0n, impressions = 0, clicks = 0, requests = 0, matched = 0;
  let requestCoverage = true, matchCoverage = true;
  for (const r of rows) {
    earnings += r.earnings; impressions += r.impressions; clicks += r.clicks;
    if (r.requests === null) requestCoverage = false; else requests += r.requests;
    if (r.matchedRequests === null) matchCoverage = false; else matched += r.matchedRequests;
  }
  return { estimatedEarnings: money(earnings), impressions, clicks,
    requests:requestCoverage ? requests : null, matchedRequests:matchCoverage ? matched : null,
    estimatedEcpm: impressions ? (Number(earnings) / 1e6 * 1000 / impressions).toFixed(4) : null,
    fillRate: requestCoverage && matchCoverage && requests ? (matched / requests * 100).toFixed(2) + '%' : null };
}
export function revenueReport(ads, costs = []) {
  if (!ads.length) throw new Error('No ad rows to report.');
  const currencies = [...new Set([...ads.map(r => r.currency), ...costs.map(r => r.currency)])].sort();
  return currencies.map(code => {
    const rows = ads.filter(r => r.currency === code);
    const expenses = costs.filter(r => r.currency === code);
    const cost = expenses.reduce((sum,r) => sum + r.amount, 0n);
    const earnings = rows.reduce((sum,r) => sum + r.earnings, 0n);
    const difference = earnings - cost;
    return { currency:code, period: [...rows,...expenses].map(r => r.date).sort().filter((_,i,a) => i === 0 || i === a.length - 1),
      total: rows.length ? summarize(rows) : null,
      providers: [...new Set(rows.map(r => r.provider))].sort().map(provider => ({
        provider, ...summarize(rows.filter(r => r.provider === provider)),
      })),
      recordedCosts: expenses.length ? money(cost) : null,
      estimatedEarningsLessRecordedCosts: rows.length && expenses.length ? (difference < 0n ? '-' : '') + money(difference < 0n ? -difference : difference) : null,
    };
  });
}

export { records, day, currency, micros };
