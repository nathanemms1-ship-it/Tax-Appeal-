#!/usr/bin/env node
/**
 * Checks for scripts/tx/load-webprop.mjs, the loader for the "web export"
 * roll format (Parker, Midland, Hood). Pure functions only: no files, no DB.
 * Each guard is also run against a broken copy of the input to prove it fires.
 */
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
register(pathToFileURL(new URL('./resolve-extensionless.mjs', import.meta.url).pathname));
const { situsStreet, subdivisionOf, toParcel, COLS, LIVING_CODES } = await import('./tx/load-webprop.mjs');

let pass = 0, fail = 0;
const ok = (name, cond) => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name}`); } };

console.log('situs');
ok('"ADAMS LN ~ 1721 ~" reads as "1721 ADAMS LN"', situsStreet('ADAMS LN ~ 1721 ~') === '1721 ADAMS LN');
ok('a unit is kept', situsStreet('MAIN ST ~ 10 ~ 4B') === '10 MAIN ST UNIT 4B');
ok('number 0 is dropped, street kept', situsStreet('FM 51 ~ 0 ~') === 'FM 51');
ok('"~ 0 ~" (no street) is no address', situsStreet('~ 0 ~') === null);
ok('blank is no address', situsStreet('') === null);

console.log('subdivision');
ok('first geo id segment is the subdivision', subdivisionOf('10025.001.020.00') === '10025');
ok('all-zero segment is NOT a subdivision (the Tarrant "0" lesson)', subdivisionOf('0000.001.020.00') === null);
ok('blank geo id is no subdivision', subdivisionOf('') === null);

const base = {
  webprop_id: 'R000000025', webprop_mkt: '513740', webprop_hscaploss: '51643', webprop_lndmkt: '188350',
  webprop_impmkt: '325390', webprop_acres: '2.780', webprop_ptdimp: 'A1', webprop_ptdlnd: 'A1',
  webprop_hscode: 'S', webprop_geoid: '10025.001.020.00', webprop_mapnum: 'N-10', webprop_situs: 'ADAMS LN ~ 1721 ~',
};
const bld = new Map([['R000000025', { area: 2715, yb: 2004 }]]);
const opts = { cadId: 184, taxYear: 2026, sourceFormat: 'WEBPROP' };

console.log('parcel (Parker R000000025, checked against the raw file)');
const r = toParcel(base, bld, opts);
ok('appraised = market - homestead cap loss (462,097)', r.appraised_value === 462097);
ok('cap loss carried (51,643)', r.homestead_cap_loss === 51643);
ok('no circuit-breaker field in this format -> null, not 0', r.nhs_cap_loss === null);
ok('living area 2,715 and year 2004 from the building segments', r.living_area === 2715 && r.year_built === 2004);
ok('neighborhood is null rather than invented', r.neighborhood_code === null);
ok('subdivision 10025 and map sheet N-10', r.abs_subdv_cd === '10025' && r.market_area_code === 'N-10');
ok('homestead code S counts as homestead', r.has_homestead === true);
ok('owner mailing city is not stored as the situs city', r.situs_city === null);
ok('every output column is in COLS', Object.keys(r).every((k) => COLS.includes(k)));

console.log('guards (each fires on a broken input)');
ok('commercial (F1) is excluded', toParcel({ ...base, webprop_ptdimp: 'F1', webprop_ptdlnd: 'F1' }, bld, opts).excluded === 'not_residential');
ok('commercial is kept with residentialOnly=false', !toParcel({ ...base, webprop_ptdimp: 'F1' }, bld, { ...opts, residentialOnly: false }).excluded);
ok('zero market value is excluded', toParcel({ ...base, webprop_mkt: '0' }, bld, opts).excluded === 'no_value');
ok('cap loss above market is excluded', toParcel({ ...base, webprop_hscaploss: '600000' }, bld, opts).excluded === 'cap_arithmetic_broken');
ok('missing account is excluded', toParcel({ ...base, webprop_id: '' }, bld, opts).excluded === 'no_account');
ok('no building -> living area null (not 0)', toParcel({ ...base, webprop_id: 'R9' }, bld, opts).living_area === null);
ok('no homestead code and no cap loss -> not homestead', toParcel({ ...base, webprop_hscode: '', webprop_hscaploss: '0' }, bld, opts).has_homestead === false);
ok('land state code used when improvement code is blank', toParcel({ ...base, webprop_ptdimp: '', webprop_ptdlnd: 'A1' }, bld, opts).state_class_code === 'A1');
ok('living codes are LA, LT, LS, SLA only (not garages or porches)', LIVING_CODES.has('LA') && LIVING_CODES.has('LT') && !LIVING_CODES.has('AG') && !LIVING_CODES.has('OP'));

console.log(`\nverify-tx-webprop: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
