/**
 * lib/tx/manualLookup.js — finishing a Texas reservation from values our staff
 * look up by hand. 9 Nov 2026.
 *
 * Nathan, 7 Nov 2026: in a district that publishes no bulk file before the
 * protest deadline, "we will just preform the lookup by hand". Everything else
 * about the reservation is unchanged (lib/kit/txPresale.js):
 *
 *   reservation  the check runs on LAST year's roll, as everywhere. The homes it
 *                compared against are stored on the order: the subject first,
 *                then its comps (lookupAccounts).
 *   April        once notices are out, the district's own property search shows
 *                this year's values. /admin lists every home still to look up;
 *                staff type its market and appraised value, or mark it not found
 *                (pages/api/admin-lookups.js, table tx_manual_values). A home
 *                entered once serves every order that compares against it.
 *   complete     subject entered and at least MIN_COMPS comps entered, nothing
 *                left pending (lookupProgress). The nightly pass then rebuilds
 *                the protest on overlay rows: last year's roll row with this
 *                year's values (overlayParcel). Case -> kit; no case -> refund.
 *   cut-off      unchanged: refund plus the filled-in form.
 *
 * Why last year's row and not just the two numbers: the comp engine also needs
 * living area, age, class, neighbourhood and land share, which do not change
 * between notices and which the property page does not always show. The land
 * and improvement split is scaled with the market value, so land share is last
 * year's. That is the one approximation, and it only feeds comp similarity,
 * never the value we ask for.
 *
 * Measured, 8 Nov 2026 (Dallas 2025 -> 2026 rolls, 2,000 homesteads): 84% of
 * reservations made on last year's values were still a case on this year's.
 */
import { MIN_COMPS } from './comps.js';

export const LOOKUP = Object.freeze({ PENDING: 'pending', ENTERED: 'entered', NOT_FOUND: 'not_found' });

/** The homes to look up for one reservation: the subject, then its comps. From the screening packet. */
export function lookupAccounts(packet, subjectAccount) {
  const g = packet?.grid || findGrid(packet);
  const subject = String(subjectAccount || g?.subject?.accountNumber || '').trim();
  const out = subject ? [{ account: subject, role: 'subject', address: g?.subject?.address || packet?.form50132?.propertyAddress || null, last: lastOf(g?.subject) }] : [];
  for (const c of g?.comps || []) {
    const a = String(c?.accountNumber || '').trim();
    if (!a || a === subject || out.some((x) => x.account === a)) continue;
    out.push({ account: a, role: 'comp', address: c.address || null, last: lastOf(c) });
  }
  return out;
}

function lastOf(x) {
  if (!x) return null;
  return { marketValue: num(x.marketValue), appraisedValue: num(x.appraisedValue), livingArea: num(x.livingArea), yearBuilt: num(x.yearBuilt) };
}

// The equity grid sits under different keys in older packets; find it by shape.
function findGrid(packet) {
  if (!packet || typeof packet !== 'object') return null;
  for (const v of Object.values(packet)) {
    if (v && typeof v === 'object' && v.subject && Array.isArray(v.comps)) return v;
  }
  return null;
}

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * Check one typed entry before it is saved. Hard errors refuse; warnings are
 * shown to the person typing and need a second click, because a fat finger on a
 * comp moves every customer who shares it.
 */
export function validateEntry(entry, last = null) {
  if (entry?.notFound === true) return { ok: true, errors: [], warnings: [] };
  const m = num(entry?.marketValue), a = num(entry?.appraisedValue);
  const errors = [], warnings = [];
  if (!(m > 0)) errors.push('Market value must be a number above 0.');
  if (!(a > 0)) errors.push('Appraised value must be a number above 0.');
  if (m > 0 && a > 0 && a > m) errors.push('Appraised value cannot be above market value (the cap only lowers it).');
  if (m > 100_000_000) errors.push('Market value is over $100 million: check the digits.');
  const lm = num(last?.marketValue);
  if (!errors.length && lm > 0) {
    const r = m / lm;
    if (r < 0.6 || r > 1.6) warnings.push(`Market value is ${Math.round(r * 100)}% of last year's ($${lm.toLocaleString('en-US')}). Check it is the right home and the right year.`);
  }
  const la = num(last?.appraisedValue);
  // A homestead's appraised value can rise at most 10% a year (§ 23.23).
  if (!errors.length && la > 0 && a > la * 1.105 && m > a) warnings.push(`Appraised value rose more than 10% on a capped home ($${la.toLocaleString('en-US')} last year). Check the year shown on the page.`);
  return { ok: errors.length === 0, errors, warnings };
}

/** Where one reservation stands. entries: Map(account -> { marketValue, appraisedValue, notFound }). */
export function lookupProgress(accounts, entries) {
  const get = (acc) => entries.get(acc) || null;
  let entered = 0, notFound = 0, pending = 0, compsEntered = 0;
  let subject = LOOKUP.PENDING;
  for (const x of accounts || []) {
    const e = get(x.account);
    const st = !e ? LOOKUP.PENDING : e.notFound ? LOOKUP.NOT_FOUND : LOOKUP.ENTERED;
    if (st === LOOKUP.ENTERED) entered++; else if (st === LOOKUP.NOT_FOUND) notFound++; else pending++;
    if (x.role === 'subject') subject = st;
    else if (st === LOOKUP.ENTERED) compsEntered++;
  }
  const complete = subject === LOOKUP.ENTERED && pending === 0 && compsEntered >= MIN_COMPS;
  // Everything is in but too few comps survived: a person decides (re-pick, or refund).
  const stuck = pending === 0 && !complete;
  return { total: (accounts || []).length, entered, notFound, pending, compsEntered, subject, complete, stuck };
}

/**
 * This year's record for one home: last year's roll row with the typed values.
 * The difference between market and appraised is the cap loss: the homestead
 * cap on a homestead, the circuit-breaker cap otherwise.
 */
export function overlayParcel(lastYearRow, entry, taxYear) {
  if (!lastYearRow || !entry || entry.notFound) return null;
  const m = num(entry.marketValue), a = num(entry.appraisedValue);
  if (!(m > 0) || !(a > 0)) return null;
  const oldM = num(lastYearRow.market_value);
  const scale = oldM > 0 ? m / oldM : null;
  const land = num(lastYearRow.land_value), imp = num(lastYearRow.improvement_value);
  const loss = Math.max(0, m - a);
  const hs = lastYearRow.has_homestead === true || lastYearRow.has_homestead === 'true' || num(lastYearRow.homestead_cap_loss) > 0;
  return {
    ...lastYearRow,
    tax_year: Number(taxYear),
    market_value: m,
    appraised_value: a,
    homestead_cap_loss: hs ? loss : 0,
    nhs_cap_loss: hs ? 0 : loss,
    land_value: scale && land !== null ? Math.round(land * scale) : land,
    improvement_value: scale && imp !== null ? Math.round(imp * scale) : imp,
    value_source: 'manual_lookup',
  };
}

/**
 * The fetcher the comp engine runs on: only the looked-up comps, as overlay rows,
 * whatever stratum it asks for. The engine still applies its own similarity
 * bands, so a comp that no longer fits drops out exactly as it would on a roll.
 */
export function overlayFetcher(compRows) {
  return async (subject) => compRows.filter((r) => r && r.account_number !== subject.account_number && r.state_class_code === subject.state_class_code);
}

export default { LOOKUP, lookupAccounts, validateEntry, lookupProgress, overlayParcel, overlayFetcher };
