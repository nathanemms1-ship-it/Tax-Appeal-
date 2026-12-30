/**
 * What a Georgia county page can say about its own tax rates. 29 Dec 2026.
 *
 * All 159 Georgia county pages carried the same 1,391 words, and Google left many of
 * them out of its index. These are the facts that differ: the county and school rates
 * from the Department of Revenue digest, what a lower value is worth at those rates,
 * and whether the homestead value is held by HB 581.
 *
 * ONLY county, school and independent-school rows. millage2025.js records that those
 * were read twice from the state's PDF and city, fire and special-district rows once,
 * so the single-read rows are not published.
 *
 * Build time only: the millage table is large. Call from getStaticProps.
 */
import { MILLAGE, MILLAGE_TAX_YEAR } from './millage2025.js';
import { HB581_STATUS, HB581_VERIFIED_FOR_TAX_YEAR } from './hb581.js';

export const EXAMPLE_REDUCTION = 25000;
const key = (n) => String(n || '').toUpperCase().replace(/\s+COUNTY$/, '').trim();
const pretty = (s) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

export function gaCountyRates(name) {
  const rows = MILLAGE[key(name)];
  if (!rows) return null;
  const rate = (d) => { const r = rows.find((x) => x[0] === d); return r ? Number(((r[1] || 0) + (r[2] || 0)).toFixed(3)) : null; };
  const uninc = rate('COUNTY UNINCORPORATED');
  const inc = rate('COUNTY INCORPORATED');
  const school = rate('SCHOOL');
  const lines = [];
  if (uninc !== null && inc !== null && uninc !== inc) {
    lines.push(['County, outside city limits', uninc], ['County, inside city limits', inc]);
  } else if (uninc !== null || inc !== null) lines.push(['County', uninc ?? inc]);
  if (school !== null) lines.push(['County schools', school]);
  for (const r of rows) {
    if (!r[0].startsWith('IND SCHOOL ')) continue;
    const city = pretty(r[0].slice(11).replace(/\s*\d+%/, '').trim());
    lines.push([`${city} city schools (instead of county schools)`, Number(((r[1] || 0) + (r[2] || 0)).toFixed(3))]);
  }
  if (!lines.length) return null;
  const countyRate = uninc ?? inc;
  const total = countyRate !== null && school !== null ? Number((countyRate + school).toFixed(3)) : null;
  const h = HB581_STATUS[key(name)];
  return {
    year: MILLAGE_TAX_YEAR,
    lines,
    total,
    exampleReduction: EXAMPLE_REDUCTION,
    exampleSaving: total === null ? null : Math.round((EXAMPLE_REDUCTION * 0.4 * total) / 1000),
    // `unverified` rows are what we assume for the arithmetic, not something we have confirmed.
    hb581: h && !h.unverified ? { year: HB581_VERIFIED_FOR_TAX_YEAR, county: h.county, school: h.school, note: h.localCap ? Object.values(h.localCap).filter((v, i, a) => a.indexOf(v) === i).join('. ') : null } : null,
  };
}
