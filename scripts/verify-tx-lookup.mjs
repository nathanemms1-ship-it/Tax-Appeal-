/**
 * verify-tx-lookup — Texas reservations finished from values looked up by hand
 * (9 Nov 2026). lib/tx/manualLookup.js, lib/kit/txPresale.js processTxLookup,
 * pages/api/admin-lookups.js, the cron wiring and the table.
 * Offline. Runs the REAL comp engine and protest builder over overlay rows.
 * Where a line says INJECTION, reintroducing that bug fails the assertion.
 */
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('./resolve-extensionless.mjs', import.meta.url);

const L = await import('../lib/tx/manualLookup.js');
const S = await import('../lib/tx/inSeason.js');
const { txPresaleOrder, txPresaleSellability, processTxLookup } = await import('../lib/kit/txPresale.js');
const { findComps, MIN_COMPS } = await import('../lib/tx/comps.js');
const { buildProtest } = await import('../lib/tx/protest.js');
const { KIT_STATUS } = await import('../lib/kit/dispatchKit.js');
const { PRESALE_STATUS } = await import('../lib/kit/presale.js');
const { txPacket, TX_OWNER } = await import('./kit/tx-fixture.mjs');

let pass = 0; const failures = [];
const t = (name, cond) => (cond ? pass++ : failures.push(name));
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const NOW = new Date('2027-04-25T00:00:00Z');

// ── 1. WHICH DISTRICTS ──────────────────────────────────────────────────────
t('the districts with no early file but a roll we hold are lookup districts', ['Denton', 'El Paso', 'Hidalgo', 'Brazoria', 'Bell', 'Hays', 'Nueces', 'Jefferson', 'Victoria', 'Angelina'].every((c) => S.isLookupDistrict(S.cadForCounty(c))));
t('a lookup district takes reservations; a district with a file is not a lookup district', S.canReserve(61) && !S.isLookupDistrict(101) && !S.isLookupDistrict(227));
// INJECTION: make Galveston (no roll held) a lookup district -> FAILS (no roll to pick comps from).
t('a district whose roll we do not hold is never a lookup district', !S.isLookupDistrict(84) && !S.canReserve(84));
const tm = S.reservationTiming(61, 2027);
t('the reservation copy says we look the values up, and keeps the cut-off promise', /look those up on the district's own website once notices go out/.test(tm.paragraph) && /If those values are not out by May 7, we refund you in full/.test(tm.paragraph) && !/data file/.test(tm.paragraph));

// ── 2. THE LIST STORED AT RESERVATION ───────────────────────────────────────
const SCREEN = txPacket({}, 2026);
const mk = (cadId, county) => txPresaleOrder({ packet: SCREEN, taxYear: 2027, screenYear: 2026, cadId, accountNumber: 'E0000001', county, owner: TX_OWNER, protestOwner: { firstName: 'Jane', lastName: 'Doe' } });
const o = mk(71, 'El Paso');
const accs = o.lookup?.accounts || [];
t('a lookup reservation stores the subject first, then every comp it was screened against', accs[0]?.role === 'subject' && accs[0]?.account === 'E0000001' && accs.filter((x) => x.role === 'comp').length === SCREEN.grid.comps.length && accs.every((x) => x.last && x.last.marketValue > 0));
t('a reservation where a file is published stores no list', !mk(101, 'Harris').lookup);
t('a lookup reservation is sold', txPresaleSellability(o, { now: new Date('2027-02-10T00:00:00Z') }).ok === true);
// INJECTION: drop the list check -> FAILS (an order nobody could finish).
t('...but never without its list', txPresaleSellability({ ...o, lookup: { accounts: [] } }, { now: new Date('2027-02-10T00:00:00Z') }).reason === 'no_lookup_list');

// ── 3. TYPING A VALUE ───────────────────────────────────────────────────────
const last = { marketValue: 300000, appraisedValue: 290000 };
t('a normal entry passes', L.validateEntry({ marketValue: 320000, appraisedValue: 310000 }, last).ok && L.validateEntry({ marketValue: 320000, appraisedValue: 310000 }, last).warnings.length === 0);
t('appraised above market is refused (the cap only lowers it)', !L.validateEntry({ marketValue: 300000, appraisedValue: 310000 }, last).ok);
t('blank or zero is refused', !L.validateEntry({ marketValue: '', appraisedValue: 1 }, last).ok);
// INJECTION: drop the ratio warning -> FAILS (a dropped digit would sail through).
t('a value far from last year warns (a dropped or extra digit)', L.validateEntry({ marketValue: 32000, appraisedValue: 32000 }, last).warnings.length === 1 && L.validateEntry({ marketValue: 3200000, appraisedValue: 3200000 }, last).warnings.length >= 1);
t('a capped home whose appraised value jumps over 10% warns (wrong year on the page)', L.validateEntry({ marketValue: 400000, appraisedValue: 340000 }, last).warnings.some((w) => /10%/.test(w)));
t('not found needs no values', L.validateEntry({ notFound: true }).ok);

// ── 4. PROGRESS ─────────────────────────────────────────────────────────────
const A = [{ account: 'S', role: 'subject' }, ...[1, 2, 3, 4, 5, 6].map((i) => ({ account: `C${i}`, role: 'comp' }))];
const E = (pairs) => new Map(pairs);
const val = { marketValue: 1, appraisedValue: 1 };
t('nothing entered: pending', L.lookupProgress(A, E([])).pending === 7 && !L.lookupProgress(A, E([])).complete);
const all = E(A.map((x) => [x.account, val]));
t('everything entered: complete', L.lookupProgress(A, all).complete);
t('one comp not found still completes with enough left', L.lookupProgress(A, E([...all, ['C6', { notFound: true }]])).complete && MIN_COMPS <= 5);
const fewer = E([['S', val], ...['C1', 'C2', 'C3'].map((c) => [c, val]), ...['C4', 'C5', 'C6'].map((c) => [c, { notFound: true }])]);
// INJECTION: complete on any count -> FAILS (a kit built on three comps).
t('too few comps left: stuck for a person, never complete', !L.lookupProgress(A, fewer).complete && L.lookupProgress(A, fewer).stuck);
t('subject not found: never complete', !L.lookupProgress(A, E([...all, ['S', { notFound: true }]])).complete);

// ── 5. THE OVERLAY ROW ──────────────────────────────────────────────────────
const lastRow = { cad_id: 71, tax_year: 2026, account_number: 'S', market_value: 300000, appraised_value: 280000, homestead_cap_loss: 20000, nhs_cap_loss: 0, land_value: 60000, improvement_value: 240000, has_homestead: true, living_area: 2000 };
const ov = L.overlayParcel(lastRow, { marketValue: 330000, appraisedValue: 308000 }, 2027);
t("the overlay carries this year's values and year, last year's facts", ov.tax_year === 2027 && ov.market_value === 330000 && ov.appraised_value === 308000 && ov.living_area === 2000 && ov.value_source === 'manual_lookup');
t('the gap between market and appraised is the homestead cap loss', ov.homestead_cap_loss === 22000 && ov.nhs_cap_loss === 0);
t('a non-homestead gap is the circuit-breaker cap', L.overlayParcel({ ...lastRow, has_homestead: false, homestead_cap_loss: 0 }, { marketValue: 330000, appraisedValue: 300000 }, 2027).nhs_cap_loss === 30000);
t('land share is kept (split scaled with market)', ov.land_value === 66000 && ov.improvement_value === 264000);
t('no values, no row', L.overlayParcel(lastRow, { notFound: true }, 2027) === null);

// ── 6. FINISHING AN ORDER: REAL COMP ENGINE, REAL PROTEST ───────────────────
const base = { cad_id: 71, tax_year: 2026, state_class_code: 'A1', neighborhood_code: 'H1234', abs_subdv_cd: 'S1', year_built: 1998, has_homestead: true, homestead_cap_loss: 0, nhs_cap_loss: 0, situs_city: 'EL PASO', situs_zip: '79907' };
const SUBJ = { ...base, account_number: 'E0000001', market_value: 300000, appraised_value: 300000, living_area: 2000, land_value: 40000, improvement_value: 260000, situs_street: '8023 MARBELLA CREEK AVE' };
const COMPS = [1, 2, 3, 4, 5, 6, 7].map((i) => ({ ...base, account_number: `C000000${i}`, market_value: 250000, appraised_value: 250000, living_area: 1960 + i * 10, land_value: 34000, improvement_value: 216000, situs_street: `${i} ELM ST` }));
const LIST = [{ account: SUBJ.account_number, role: 'subject' }, ...COMPS.map((c) => ({ account: c.account_number, role: 'comp' }))];
const order = { ...o, cadId: 71, lookup: { accounts: LIST } };
const ROW = { id: 'ord_l1', state_code: 'TX', payment_status: 'paid', dispute_status: 'awaiting_notice', customer_name: 'Jane Doe', customer_email: 'jane@example.com', kit_order: order };
function harness(entries) {
  const h = { updates: [], refunds: 0, dispatched: [], emails: [], alerts: [] };
  h.deps = {
    entries, findComps, buildProtest,
    loadLastYearRows: async (cad, accounts, year) => (cad === 71 && year === 2026 ? [SUBJ, ...COMPS].filter((r) => accounts.includes(r.account_number)) : []),
    sellability: () => ({ ok: true }),
    claim: async () => true,
    update: async (p) => { h.updates.push(p); return { error: null }; },
    refund: async () => { h.refunds++; return { id: 're_l1' }; },
    dispatch: async (row) => { h.dispatched.push(row); return { status: KIT_STATUS.MAILED }; },
    sendEmail: async (m) => { h.emails.push(m); },
    alertOps: async (s) => { h.alerts.push(s); },
    now: NOW,
  };
  return h;
}
const typed = (subj, comp) => new Map([[SUBJ.account_number, subj], ...COMPS.map((c) => [c.account_number, comp])]);

let h = harness(typed({ marketValue: 330000, appraisedValue: 330000 }, { marketValue: 270000, appraisedValue: 270000 }));
let r = await processTxLookup(ROW, h.deps);
const kit = h.dispatched[0]?.kit_order;
// INJECTION: build on last year's row instead of the overlay -> FAILS (the kit would print 2026 values).
t("still over-appraised on this year's typed values: kit built on THIS year's values and mailed", r.status === KIT_STATUS.MAILED && h.refunds === 0 && kit?.taxYear === 2027
  && kit.packet.grid.subject.appraisedValue === 330000 && kit.packet.grid.comps.length >= MIN_COMPS && kit.packet.grid.comps.every((c) => c.appraisedValue === 270000));

h = harness(typed({ marketValue: 330000, appraisedValue: 330000 }, { marketValue: 340000, appraisedValue: 340000 }));
r = await processTxLookup(ROW, h.deps);
t('the neighbours caught up: refunded in full, nothing mailed', r.status === PRESALE_STATUS.REFUNDED && h.refunds === 1 && h.dispatched.length === 0 && h.emails.length === 1);

h = harness(new Map([[SUBJ.account_number, { marketValue: 330000, appraisedValue: 330000 }]]));
r = await processTxLookup(ROW, h.deps);
// INJECTION: process before the list is complete -> FAILS.
t('homes still to look up: nothing happens yet', r.reason === 'lookup_pending' && h.updates.length === 0 && h.refunds === 0 && h.dispatched.length === 0);

// ── 7. WIRING ───────────────────────────────────────────────────────────────
const cron = read('pages/api/cron/notice-reminder.js');
t('the nightly pass finishes a lookup order once its list is complete, a loaded file still wins', /isLookupDistrict\(k\.cadId\)/.test(cron) && /!loadedRoll && isLookupDistrict/.test(cron) && /processTxLookup\(row, \{/.test(cron) && /txRollPlan\(row, loadedRoll \|\| !!lookup\?\.progress\.complete, now\)/.test(cron));
t('...and pages ops with how many homes are left', /homes still to look up/.test(cron));
const api = read('pages/api/admin-lookups.js');
t('the admin endpoint is behind the admin password', /if \(await requireAdmin\(req, res, 'admin-lookups'\)\) return;/.test(api));
// INJECTION: take last year's values from the request body -> FAILS.
t("the sanity check uses last year's values from the roll, never from the browser", /from\('tx_parcels'\)\.select\('market_value, appraised_value'\)/.test(api) && !/last: b\./.test(api));
t('warnings need a second click', /needsConfirm: true/.test(api) && /b\.confirm !== true/.test(api));
const sql = read('scripts/sql/tx_manual_values.sql');
t('the table keeps one row per home per year, refuses appraised above market, and is server-only', /primary key \(cad_id, tax_year, account_number\)/.test(sql) && /appraised_value <= market_value/.test(sql) && /enable row level security/.test(sql));
t('the admin page shows the queue', /<LookupQueue password=\{password\} \/>/.test(read('pages/admin.js')));

console.log(`verify-tx-lookup: ${pass} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  FAIL: ${f}`);
process.exit(failures.length ? 1 : 0);
