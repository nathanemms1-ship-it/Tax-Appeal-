#!/usr/bin/env node
/**
 * Convert a "web export" roll (export_webprop / export_webbld family) into a
 * Postgres-COPY-ready CSV with the same columns as scripts/tx/load.mjs.
 *
 *   node scripts/tx/load-webprop.mjs --dir tx-data/Parker/x --cad 184 \
 *        --county Parker --out tx-data/Parker/parker_parcels.csv
 *
 * WHO USES THIS FORMAT: Parker (2026 certified, sent 7 Dec 2026 in answer to a
 * Public Information Act request), Midland and Hood (their free "2026 web
 * file"). Same vendor family, so one loader.
 *
 * FILES (comma-delimited, header row, no text qualifier):
 *   export_webprop.txt  one row per account: values, legal description, geo id,
 *                       homestead code and cap loss, Comptroller state codes
 *   export_webbld.txt   one row per building segment: code, sqft, year built
 *
 * FIELD MAPPING (checked on Parker's file, 5 sample homestead accounts by hand)
 *   webprop_mkt        -> market_value        (= lndmkt + impmkt (+ ag/min/per))
 *   webprop_hscaploss  -> homestead_cap_loss  (§ 23.23)
 *   market - hscaploss -> appraised_value     (the export carries no separate
 *                         § 23.231 circuit-breaker loss; nhs_cap_loss is null)
 *   webprop_lndmkt / webprop_impmkt -> land_value / improvement_value
 *   webprop_ptdimp (else ptdlnd)    -> state_class_code (A1, A2 ...)
 *   webprop_hscode non-empty        -> has_homestead (H, S, DVH, D ...)
 *   geo id first segment            -> abs_subdv_cd  ("10025.001.020.00" -> "10025").
 *        The format has NO neighborhood code, so the comp engine's subdivision
 *        tier (lib/tx/comps.js, strength 'strong') is the first stratum.
 *        neighborhood_code stays null rather than being invented.
 *   webprop_mapnum     -> market_area_code (map sheet; the engine's 'weak' tier)
 *   webprop_desc "Subd: NAME" -> kept only for the report, not stored
 *   situs "STREET ~ NUMBER ~ UNIT" -> "NUMBER STREET"
 *   living_area  = sum of LA, LT, LS, SLA segments (living area, 2nd story,
 *                  1.5 story, sub-living); year_built = earliest LA/LT year.
 *   quality_class: not in the format -> null.
 *
 * GUARDS: a row whose market value is missing, or whose cap loss exceeds its
 * market value, is excluded; more than 1% of residential rows doing that
 * refuses the whole file, as the other loaders do.
 */

import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
};
const has = (n) => process.argv.includes(`--${n}`);

export const LIVING_CODES = new Set(['LA', 'LT', 'LS', 'SLA']);

export const COLS = [
  'cad_id', 'account_number', 'tax_year',
  'market_value', 'appraised_value', 'homestead_cap_loss', 'nhs_cap_loss',
  'land_value', 'improvement_value',
  'living_area', 'year_built', 'quality_class',
  'land_size_acres', 'land_size_sqft',
  'neighborhood_code', 'abs_subdv_cd', 'market_area_code', 'state_class_code',
  'situs_street', 'situs_city', 'situs_zip',
  'has_homestead', 'arb_protest_flag',
  'source_format',
];

const clean = (v) => { const s = (v ?? '').trim(); return s === '' || s.toUpperCase() === 'NULL' ? null : s; };
const num = (v) => { const s = clean(v); if (s === null) return null; const n = Number(s.replace(/,/g, '')); return Number.isFinite(n) ? n : null; };
const csvCell = (v) => (v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'true' : 'false') : `"${String(v).replace(/"/g, '""')}"`);

/** "ADAMS LN ~ 1721 ~" -> "1721 ADAMS LN"; "~ 0 ~" -> null. */
export function situsStreet(raw) {
  const s = clean(raw);
  if (!s) return null;
  const [street, number, unit] = s.split('~').map((x) => (x || '').trim());
  const n = number && number !== '0' ? number : '';
  const out = [n, street, unit ? `UNIT ${unit}` : ''].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return street ? out : null;
}

/** "10025.001.020.00" -> "10025". Blank or all-zero -> null (Tarrant lesson: '0' is not a subdivision). */
export function subdivisionOf(geoid) {
  const p = (clean(geoid) || '').split('.')[0].trim();
  return p && !/^0+$/.test(p) ? p : null;
}

/** One webprop row (+ its living area / year built) -> the tx_parcels row, or {excluded: reason}. */
export function toParcel(p, bld, { cadId, taxYear, sourceFormat, residentialOnly = true }) {
  const cls = (clean(p.webprop_ptdimp) || clean(p.webprop_ptdlnd) || '').toUpperCase();
  if (residentialOnly && cls[0] !== 'A') return { excluded: 'not_residential' };
  const id = clean(p.webprop_id);
  if (!id) return { excluded: 'no_account' };
  const market = num(p.webprop_mkt);
  if (!(market > 0)) return { excluded: 'no_value' };
  const hs = num(p.webprop_hscaploss) ?? 0;
  if (hs < 0 || hs > market) return { excluded: 'cap_arithmetic_broken' };
  const acres = num(p.webprop_acres);
  const b = bld.get(id) || {};
  return {
    cad_id: cadId, account_number: id, tax_year: taxYear,
    market_value: market, appraised_value: market - hs, homestead_cap_loss: hs, nhs_cap_loss: null,
    land_value: num(p.webprop_lndmkt), improvement_value: num(p.webprop_impmkt),
    living_area: b.area > 0 ? b.area : null, year_built: b.yb > 1800 ? b.yb : null, quality_class: null,
    land_size_acres: acres > 0 ? acres : null, land_size_sqft: acres > 0 ? Math.round(acres * 43560) : null,
    neighborhood_code: null, abs_subdv_cd: subdivisionOf(p.webprop_geoid), market_area_code: clean(p.webprop_mapnum),
    state_class_code: cls || null,
    situs_street: situsStreet(p.webprop_situs), situs_city: null, situs_zip: null, // city/zip in this file are the OWNER's mailing address
    has_homestead: !!clean(p.webprop_hscode) || hs > 0, arb_protest_flag: null,
    source_format: sourceFormat,
  };
}

async function* csvRows(path) {
  const rl = createInterface({ input: createReadStream(path, { encoding: 'latin1' }), crlfDelay: Infinity });
  let h = null;
  for await (const line of rl) {
    if (!line) continue;
    const c = line.split(','); // the format declares no text qualifier; commas inside fields are not escaped
    if (!h) { h = c.map((x) => x.trim()); continue; }
    if (c.length > h.length) {
      // a comma inside the free-text legal description shifts the columns: rejoin desc (index of webprop_desc)
      const d = h.indexOf('webprop_desc');
      if (d > -1) { const extra = c.length - h.length; c.splice(d, extra + 1, c.slice(d, d + extra + 1).join(',')); }
    }
    yield Object.fromEntries(h.map((k, i) => [k, c[i]]));
  }
}

async function main() {
  const dir = arg('dir');
  const cadId = Number(arg('cad'));
  const county = arg('county', '?');
  const outPath = arg('out');
  const taxYear = Number(arg('year', '2026'));
  const sourceFormat = arg('format', 'WEBPROP');
  if (!dir || !cadId || !outPath) { console.error('usage: --dir <folder> --cad <id> --county <name> --out <csv> [--year 2026] [--all]'); process.exit(2); }
  const propPath = join(dir, 'export_webprop.txt'), bldPath = join(dir, 'export_webbld.txt');
  for (const f of [propPath, bldPath]) if (!existsSync(f)) { console.error(`✗ missing ${f}`); process.exit(1); }

  const bld = new Map();
  for await (const b of csvRows(bldPath)) {
    const code = (clean(b.webbld_code) || '').toUpperCase();
    if (!LIVING_CODES.has(code)) continue;
    const id = clean(b.webbld_id); if (!id) continue;
    const e = bld.get(id) || { area: 0, yb: null };
    e.area += num(b.webbld_sqft) || 0;
    const y = num(b.webbld_constyr);
    if (y > 1800 && (e.yb === null || y < e.yb)) e.yb = y;
    bld.set(id, e);
  }
  console.log(`  buildings         ${bld.size.toLocaleString()} accounts with living-area segments`);

  const out = createWriteStream(outPath);
  out.write(COLS.join(',') + '\n');
  const excluded = new Map(); const bump = (w) => excluded.set(w, (excluded.get(w) || 0) + 1);
  const seen = new Set();
  let read = 0, written = 0, capped = 0, noArea = 0, noSubdv = 0, homestead = 0;
  for await (const p of csvRows(propPath)) {
    read++;
    const r = toParcel(p, bld, { cadId, taxYear, sourceFormat, residentialOnly: !has('all') });
    if (r.excluded) { bump(r.excluded); continue; }
    if (seen.has(r.account_number)) { bump('repeated_account'); continue; }
    seen.add(r.account_number);
    if (r.homestead_cap_loss > 0) capped++;
    if (!r.living_area) noArea++;
    if (!r.abs_subdv_cd) noSubdv++;
    if (r.has_homestead) homestead++;
    out.write(COLS.map((k) => csvCell(r[k])).join(',') + '\n');
    written++;
  }
  await new Promise((res) => out.end(res));
  const pct = (n, d) => (d ? (n * 100 / d).toFixed(1) : '0.0');
  console.log(`\n${dir} -> ${outPath}   (${county}, cad_id ${cadId}, ${taxYear})`);
  console.log(`  read      ${read.toLocaleString()}\n  written   ${written.toLocaleString()}`);
  for (const [w, n] of [...excluded].sort((a, b) => b[1] - a[1])) console.log(`  excluded  ${n.toLocaleString().padStart(9)}  ${w}`);
  console.log(`\n  homestead              ${homestead.toLocaleString().padStart(8)}  ${pct(homestead, written)}%`);
  console.log(`  homestead capped §23.23 ${capped.toLocaleString().padStart(7)}  ${pct(capped, written)}%`);
  console.log(`  no living area on file  ${noArea.toLocaleString().padStart(7)}  ${pct(noArea, written)}%`);
  console.log(`  no subdivision code     ${noSubdv.toLocaleString().padStart(7)}  ${pct(noSubdv, written)}%`);
  const broken = excluded.get('cap_arithmetic_broken') || 0;
  if (written && broken / (written + broken) > 0.01) { console.error('✗ more than 1% break the cap arithmetic - refusing.'); process.exit(1); }
  if (!written) { console.error('✗ nothing written.'); process.exit(1); }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
