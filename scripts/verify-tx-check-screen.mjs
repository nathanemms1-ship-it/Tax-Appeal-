#!/usr/bin/env node
/**
 * THE TEXAS SCREEN ON THE FREE CHECK, RENDERED. 29 Dec 2026.
 * A Texas address on /check crashed the page from 2 Nov to 29 Dec: the API answered,
 * the page had no Texas screen, and only the API was ever tested. This renders every
 * Texas answer, and pins the county decision for an address the geocoder cannot find.
 */
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
register('./resolve-extensionless.mjs', import.meta.url);
const require = createRequire(import.meta.url);
const React = require('react');
const { renderToString } = require('react-dom/server');
const { default: Result } = await import('../components/TexasCheckResult.js');
const { txCountyOffer } = await import('../lib/tx/countyOffer.js');
const { pickCounties } = await import('../lib/tx/parcels.js');

let pass = 0, fail = 0;
const t = (name, ok) => { if (ok) pass++; else { fail++; console.log(`  FAIL: ${name}`); } };
const strip = (h) => h.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'");
const show = (d) => { try { return strip(renderToString(React.createElement(Result, { d, address: 'x', onCounty() {}, onPick() {} }))); } catch (e) { return `THREW ${e.message}`; } };
const PRE = new Date('2026-12-29T18:00:00Z');
const OPEN = new Date('2027-02-10T18:00:00Z');
const parcel = { address: '1 A ST, HOUSTON', parcelId: '1', rollYear: 2026, situs: { street: '1 A ST', city: 'HOUSTON', zip: '77429' } };
const base = { found: true, state: 'TX', county: 'Harris', eligible: true, marketValue: 300000, appraisedValue: 290000, parcel, evidence: { hasCase: true, medianPerSqft: 140, subjectPerSqft: 160, requestedValue: 270000, compCount: 9 }, estimatedSaving: 400, estimateBasis: 'parcel', offer: txCountyOffer('Harris', { now: PRE }) };

const cases = {
  'worth protesting': [base, 'looks worth protesting'],
  'below the fee': [{ ...base, estimatedSaving: 40 }, 'worth the fee'],
  'no case': [{ ...base, evidence: { hasCase: false } }, 'have a case for this one yet'],
  capped: [{ ...base, eligible: false, isCapped: true, requiredReduction: 9, message: 'Capped.' }, 'lower your bill this year'],
  'bare parcel, nothing else': [{ found: true, state: 'TX', county: 'Harris', eligible: true }, 'looks worth protesting'],
  'no parcel': [{ found: false, state: 'TX', county: 'Harris', reason: 'no_parcel' }, 'find that address in Harris County'],
  ambiguous: [{ found: false, state: 'TX', county: 'Harris', reason: 'ambiguous', candidates: [{ full: '1 A ST, HOUSTON' }] }, 'Which one is yours?'],
  'not covered': [{ found: false, state: 'TX', county: 'Loving', reason: 'not_covered' }, 'serve Loving County yet'],
  'county unknown': [{ found: false, reason: 'county_unresolved', message: 'm' }, 'Which county is this home in?'],
  'county suggested': [{ found: false, reason: 'county_unresolved', suggestedCounties: ['Tarrant'], message: 'm' }, 'Yes, Tarrant County'],
  'lookup failed': [{ found: false, state: 'TX', reason: 'lookup_failed', message: 'm' }, 'reach the roll just now'],
};
for (const [name, [d, want]] of Object.entries(cases)) {
  const h = show(d);
  t(`${name}: renders "${want}"${h.startsWith('THREW') ? ` (${h})` : ''}`, h.replace(/\u2019/g, "'").includes(want));
  t(`${name}: says nothing about Florida`, !/Florida|TRIM|VAB|67 counties/.test(h));
}
t('before reservations open there is no buy link', !show(base).includes('/apply'));
t('once open, the button goes to the Texas funnel', show({ ...base, offer: txCountyOffer('Harris', { now: OPEN }) }).includes('/apply?state=TX'));
t('a home with no case never gets a buy link', !show({ ...base, evidence: { hasCase: false }, offer: txCountyOffer('Harris', { now: OPEN }) }).includes('/apply'));

const page = readFileSync(new URL('../pages/check.js', import.meta.url), 'utf8');
t('/check sends Texas answers to the Texas screen', /\{isTexas && \(\s*<TexasCheckResult/.test(page));
t('/check keeps Texas parcels out of the Florida result', /d && d\.found && !isTexas && \(/.test(page));

t('pickCounties is exported and an empty roll is not confident', pickCounties([], { typed: '303 Lelo Ln', place: 'Mansfield', zip5: '76063' }).confident === false);
const { normalizeAddr } = await import('../lib/dor/addressMatch.js');
const { coveredCadFromName: cad } = await import('../lib/tx/coverage.js');
const at = (street, city, zip, county) => ({ situs_street: street, situs_city: city, situs_zip: zip, cad_id: cad(county) });
const typed = normalizeAddr('303 Lelo Ln');
const lelo = at(typed, 'MANSFIELD', '76063', 'Tarrant');
const other = at(typed, 'HOUSTON', '77001', 'Harris');
let r = pickCounties([lelo, other], { typed, place: 'Mansfield', zip5: '76063' });
t('one county has the house and its ZIP agrees: use it', r.confident && r.counties.join() === 'Tarrant');
r = pickCounties([lelo, other], { typed, place: '', zip5: '' });
t('two counties and no ZIP or city: ask', !r.confident && r.counties.length === 2);
r = pickCounties([other], { typed, place: 'Mansfield', zip5: '76063' });
t('the only match has a ZIP from another part of the state: never suggest it', !r.confident && r.counties.length === 0);
r = pickCounties([{ ...lelo, situs_zip: null, situs_city: null }], { typed, place: '', zip5: '76063' });
t('the only match has no ZIP or city on the roll: ask, never assume', !r.confident && r.counties.join() === 'Tarrant');
console.log(`verify-tx-check-screen: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
