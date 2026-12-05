// lib/filingWindows.js
//
// Single source of truth for state/county property-tax filing-window dates.
// Imported by pages/apply.js (customer-facing gate), pages/api/cron/notify-waitlist.js
// (waitlist notifications), and pages/api/cron/process-queued-orders.js (pre-order
// fulfillment). Before this file existed, apply.js and notify-waitlist.js each had
// their own copy and had already drifted (FL open date Aug 11 vs Aug 15, and AR/AL
// were missing entirely from the cron's copy). Change dates in exactly one place.

/**
 * ============================================================================
 * STATES WHOSE DEADLINE MOVES OFF A WEEKEND, AND THE STATUTE THAT MOVES IT.
 * ============================================================================
 * Added 2 Oct 2026, found auditing the Texas season before it opens.
 *
 * TEXAS. Tax Code § 1.06, "Effect of Weekend, Holiday, or Office Closure"
 * (amended by Acts 2025, 89th Leg., Ch. 119 (H.B. 1392), eff. 1 Jan 2026):
 *
 *     "An act is timely if: (1) the last day for the performance of the act
 *      is: (A) a Saturday, Sunday, or legal state or national holiday; ...
 *      and (2) the act is performed on the next regular business day."
 *
 * The table below says `hardDay: 15`, flat, with no weekend arithmetic
 * anywhere in this file. That is correct for 2026, when 15 May was a Friday.
 *
 *   >>> 15 MAY 2027 IS A SATURDAY. The real deadline is MONDAY 17 MAY 2027.
 *
 * 2027 is the first Texas season we sell into. Shutting the window on the
 * Saturday costs the last two days of the season -- the highest-intent hours
 * there are, because everyone who files late files against the deadline -- and
 * it also prints a date to customers that is not the date the law gives them.
 * Both CADs we can read say so themselves: HCAD, "unless it falls on a weekend
 * or holiday, in which case the deadline would be the next business day";
 * Tarrant, "postponed to the next business day."
 *
 * ONLY TEXAS IS LISTED. Georgia and Florida very likely have an equivalent
 * rule -- O.C.G.A. § 1-3-1(d)(3) is the obvious candidate for GA -- but
 * neither has been read and verified, and silently extending two other states'
 * deadlines on an assumption is precisely the class of error this change
 * exists to remove. Verify, then add the state here.
 *
 * STATE HOLIDAYS ARE NOT MODELLED, deliberately. § 1.06 also moves off a legal
 * state or national holiday, but the only one near any deadline in this table
 * is a Monday that could follow a Sunday deadline, and the one-day shift below
 * already lands on the Tuesday in that case only if the holiday is modelled.
 * Not modelling it means we can close ONE day early in a rare year, never
 * late. Erring early is the safe direction for a filing deadline; erring late
 * files a protest the board can refuse as untimely.
 */
export const WEEKEND_SHIFT_STATES = Object.freeze({
  TX: 'Tex. Tax Code § 1.06',
});

/**
 * The statutory deadline, moved off a Saturday or Sunday where the state's own
 * law moves it. Monday-to-Friday dates are returned untouched, so this is a
 * no-op in every year but the ones that need it.
 */
export function observedDeadline(stateCode, date) {
  if (!date || !WEEKEND_SHIFT_STATES[stateCode]) return date;
  const day = date.getDay();          // 0 Sun, 6 Sat
  if (day !== 0 && day !== 6) return date;
  const moved = new Date(date);
  moved.setDate(moved.getDate() + (day === 6 ? 2 : 1));
  return moved;
}

export const FILING_WINDOWS = {
  TX: { openMonth: 4, openDay: 1, closeMonth: 5, closeDay: 31, hardMonth: 5, hardDay: 15, minDays: 3, receiptRequired: false },
  /*
   * GEORGIA CLOSES ON EACH OWNER'S NOTICE, NOT ON A COUNTY TABLE (5 Dec 2026).
   *
   * The deadline in Georgia is 45 days from the date printed on each owner's
   * notice (O.C.G.A. § 48-5-311(e)(2)). Until today the county rows below also
   * carried a close date, and those were ESTIMATES that closed the funnel ahead
   * of the real deadlines: Gwinnett 15 June and DeKalb 1 June here, while Cobb's
   * 2026 notices went out 23 May (deadline 7 July) and Fulton's 2026 deadline was
   * 1 August. That would have stopped selling in Georgia's busiest weeks.
   *
   * Every Georgia kit is already gated on its OWN notice date: gaQuote ->
   * lib/kit/delivery.js (mailed kit to 10 days out, PDF to 2 days out, then
   * closed) and gaKit refuses a notice whose 45 days have run. So the state
   * window only answers "is Georgia in season", and it stays open until
   * 15 September, after the latest notices any county mailed in 2026. The
   * county rows keep their OPEN dates (when that county's notices usually
   * arrive), and no longer close anything.
   */
  GA: {
    openMonth: 4, openDay: 1, closeMonth: 9, closeDay: 15, hardMonth: 9, hardDay: 15, minDays: 3, receiptRequired: false,
    countyWindows: {
      "Fulton":   { openMonth: 5, openDay: 1 },
      "Cobb":     { openMonth: 5, openDay: 15 },
      "Gwinnett": { openMonth: 4, openDay: 1 },
      "DeKalb":   { openMonth: 4, openDay: 1 },
      "Cherokee": { openMonth: 4, openDay: 15 },
      "Forsyth":  { openMonth: 4, openDay: 15 },
      "Hall":     { openMonth: 4, openDay: 15 },
      "Henry":    { openMonth: 5, openDay: 1 },
      "Chatham":  { openMonth: 5, openDay: 1 },
      "Richmond": { openMonth: 4, openDay: 15 },
      "Columbia": { openMonth: 4, openDay: 15 },
      "Clayton":  { openMonth: 5, openDay: 1 },
      "Muscogee": { openMonth: 4, openDay: 15 },
      "Bibb":     { openMonth: 4, openDay: 15 },
      "Houston":  { openMonth: 4, openDay: 15 },
      "Douglas":  { openMonth: 5, openDay: 1 },
      "Coweta":   { openMonth: 5, openDay: 1 },
      "Fayette":  { openMonth: 5, openDay: 1 },
      "Paulding": { openMonth: 5, openDay: 1 },
      "Lowndes":  { openMonth: 4, openDay: 15 },
      "Bartow":   { openMonth: 5, openDay: 1 },
      "Clarke":   { openMonth: 4, openDay: 15 },
      "Jackson":  { openMonth: 4, openDay: 15 },
      "Walton":   { openMonth: 5, openDay: 1 },
      "Newton":   { openMonth: 5, openDay: 1 },
      "Rockdale": { openMonth: 5, openDay: 1 },
    },
  },
  AR: { openMonth: 6, openDay: 1, closeMonth: 8, closeDay: 10, hardMonth: 8, hardDay: 17, minDays: 7, receiptRequired: false },
  // FL open date moved Aug 11 -> Aug 24.
  //
  // The 2026 VAB petition deadline is confirmed as Sept 18 for Miami-Dade and
  // Orange. The statutory window is 25 days FROM the TRIM notice mailing, so
  // working back from Sept 18 puts TRIM mailing at ~Aug 24. Opening on Aug 11
  // meant we mailed petitions for ~13 days against assessments the county had not
  // yet noticed — premature filings that get returned, using the PRIOR year's
  // assessed value from BatchData, while the customer believed they were filed.
  //
  // This does NOT cost selling days: PRE_ORDER_DAYS (60) means orders still sell
  // from late June. They queue and dispatch on Aug 24 instead of Aug 11.
  // minDays raised 10 -> 12 on 6 Aug 2026, after a live Lob cheque reported its own
  // Expected Delivery Date Range as SEVEN TO FOURTEEN DAYS from creation. At 10, the
  // last dispatch was 8 Sept; at Lob's upper bound that petition arrives 22 Sept,
  // four days past a deadline Florida satisfies by physical RECEIPT — dismissed as
  // untimely, no recourse, no refund path.
  //
  // 12 gives 14 filing days (24 Aug - 6 Sept) and still leaves Lob's worst case two
  // days late, which is why the per-piece delivery check in pages/api/send-letter.js
  // exists: a static buffer is a guess, and Lob hands us its actual estimate for
  // every single cheque. Nathan's call, informed: 14 selling days.
  FL: { openMonth: 8, openDay: 24, closeMonth: 9, closeDay: 18, hardMonth: 9, hardDay: 18, minDays: 12, receiptRequired: true },
  AL: { openMonth: 4, openDay: 1, closeMonth: 8, closeDay: 17, hardMonth: 8, hardDay: 17, minDays: 7, receiptRequired: false },
};

// How many days before a window opens we start accepting "reserve your spot"
// pre-orders. Nathan's call (July 2026): 60 days — short enough that comps/
// assessed-value data won't go stale, long enough to smooth lead capture
// ahead of each state's season.
export const PRE_ORDER_DAYS = 60;

/**
 * ============================================================================
 * DOES THE FIRST STEP OF THE FUNNEL REFUSE THIS ADDRESS OUTRIGHT?
 * ============================================================================
 * Lives here rather than inline in pages/apply.js because it is a decision, not
 * a render, and a decision inside a 4,600-line React page cannot be tested.
 *
 * The rule it replaces read:
 *
 *   if (countyName && ws && !ws.canFile && !ws.canPreOrder) { onClosedWindow(); }
 *
 * `countyName` is there for a real reason — 24 Aug 2026, a Census 403 on a
 * Broward address produced a null county, strict mode fell back to the EARLIEST
 * Florida deadline, and the homeowner hit a terminal "deadline is in 9 days"
 * screen that was false about their county. In Florida and Georgia the county
 * IS the date, so an unresolved county is not grounds for refusal.
 *
 * But pages/apply.js only resolves a county for GA and FL. For Texas countyName
 * is ALWAYS null, so the condition could never be true and no Texas address was
 * ever gated — found 10 Sept 2026 by typing a Mansfield address into the live
 * funnel, out of season, and landing on the property-condition step.
 *
 * Texas has ONE STATEWIDE WINDOW. getFilingWindowStatus('TX', null) returns the
 * same answer as 'TX','Tarrant' and as 'TX','Nosuchcounty'. A null county there
 * is not a missing fact, so it is not a reason to wave anyone through.
 */
/**
 * ============================================================================
 * WALKTHROUGH FLAG — OPENS THE FUNNEL FOR ONE COUNTY, NEVER THE PAYMENT GATE.
 * ============================================================================
 * Added 30 Sept 2026 so the Texas funnel can be walked end to end against a
 * district we actually hold, out of season, without taking anyone's money.
 *
 *   NEXT_PUBLIC_TEST_WALKTHROUGH_COUNTY=TX:Denton
 *
 * WHAT IT DOES: sets `testWalkthrough` on the status for that ONE (state,
 * county) pair, and windowBlocksEntry honours it. That is the whole change.
 *
 * WHAT IT DELIBERATELY DOES NOT DO: it never sets canFile or canPreOrder.
 * pages/api/checkout.js refuses unless `canFile || canPreOrder`, so the payment
 * gate keeps returning 409 FILING_WINDOW_CLOSED with no change to that file at
 * all. Leave this flag set forever and nobody can still be charged — which is
 * the property that makes it safe to ship at all, because SALES_ENABLED is
 * already 'true' in production and the filing window is the ONLY thing standing
 * between a Texas visitor and a live card charge.
 *
 * It also does not touch any date arithmetic. openDate, hardDeadline and
 * lastOrderDate stay exactly what the statute says, so nothing the customer is
 * shown becomes false.
 *
 * WHY NEXT_PUBLIC_: pages/apply.js calls getFilingWindowStatus in the BROWSER.
 * A server-only name is undefined there and the flag would silently do nothing.
 * Being public costs nothing since it grants nothing.
 *
 * A COUNTY IS REQUIRED, AND THAT IS LOAD-BEARING. Several callers ask about a
 * state with a null county and rely on the statewide answer — pages/api/check.js
 * line 242 does exactly that to tell a Texas visitor when the season opens. A
 * null county must never match, so the comparison demands a non-empty county.
 *
 * FAILS CLOSED: unset, empty, malformed, wrong separator, or a county that does
 * not match -> no flag, ordinary behaviour.
 */
function parseWalkthrough() {
  const raw = (process.env.NEXT_PUBLIC_TEST_WALKTHROUGH_COUNTY || '').trim();
  if (!raw) return null;
  const [st, ...rest] = raw.split(':');
  const state = (st || '').trim().toUpperCase();
  const county = rest.join(':').trim().replace(/ County$/i, '');
  if (!state || !county) return null;
  return { state, county: county.toLowerCase() };
}

/**
 * The STATE the walkthrough flag names, or null.
 *
 * isWalkthroughCounty needs a county, and pages/apply.js does not have one for
 * Texas at the point it asks — it resolves the county only for GA and FL,
 * because Texas has a single statewide window and never needed it. That left the
 * flag unable to fire at the one call site it exists for: countyName was null,
 * a null county deliberately never matches, so entry stayed blocked.
 *
 * This lets that call site ask "do I need to go and get a county first?" before
 * it has one, WITHOUT widening what actually matches. The null-county rule in
 * isWalkthroughCounty is unchanged and still protects pages/api/check.js:242.
 */
export function walkthroughState() {
  const w = parseWalkthrough();
  return w ? w.state : null;
}

/** True only for the exact (state, county) pair named by the flag. */
export function isWalkthroughCounty(stateCode, countyName) {
  const w = parseWalkthrough();
  if (!w) return false;
  const sc = String(stateCode || '').trim().toUpperCase();
  const cn = String(countyName || '').trim().replace(/ County$/i, '').toLowerCase();
  if (!sc || !cn) return false;   // a null county is the statewide question, never this
  return sc === w.state && cn === w.county;
}

export function windowBlocksEntry(stateCode, countyName, ws) {
  if (!ws) return false;
  // Selling is live, or pre-orders are. Not a refusal either way.
  if (ws.canFile || ws.canPreOrder) return false;
  // The season is open: the kit's own deadline rule decides the last days (see canSell).
  if (ws.isOpen) return false;

  // The walkthrough flag, for one named county. See parseWalkthrough above for
  // why this cannot reach the payment gate.
  if (ws.testWalkthrough) return false;

  /**
   * WINDOW OPEN, BUT TOO CLOSE TO THE DEADLINE TO PROMISE DELIVERY.
   *
   * This is the ONE case where the county still matters, and it is the 24 Aug
   * defect: in Florida and Georgia the county IS the date, strict mode falls
   * back to the earliest deadline in the state, and a Census 403 on a Broward
   * address produced a terminal "your deadline is in 9 days" that was false
   * about their county. An unresolved county is not grounds for that refusal.
   *
   * Texas has one statewide deadline, so there is nothing left to establish.
   */
  if (ws.isOpen && ws.tooClose) {
    return String(stateCode || '').trim().toUpperCase() === 'TX' ? true : !!countyName;
  }

  /**
   * OFF SEASON. Everyone, every state, no county required.
   *
   * The next season's opening and pre-order dates are STATE-level facts —
   * getFilingWindowStatus('TX', null) returns the same answer as 'TX','Tarrant'
   * and as 'TX','Nosuchcounty'. So there is no fact left to establish and no
   * reason to wave anyone deeper into a funnel that cannot sell them anything.
   */
  return true;
}

/**
 * ============================================================================
 * FLORIDA HAS NO STATEWIDE DEADLINE. IT NEVER DID.
 * ============================================================================
 * Added 13 Aug 2026 after sweeping all 67 Property Appraiser and Clerk sites.
 *
 * Fla. Stat. s.194.011(3)(d): a VAB petition is due on or before the 25th day
 * FOLLOWING THE MAILING of that county's TRIM notice. Every Property Appraiser
 * mails on its own schedule, so every county has its own deadline. The Sept 18
 * this file carried was never Florida's date — it is Miami-Dade's and Orange's,
 * and it became the whole state's by assumption.
 *
 * It is also close to the LATEST date in the state, which is what made the
 * assumption dangerous rather than merely wrong. Of the seventeen counties whose
 * 2026 date could be established, thirteen close EARLIER, clustered 5-14 Sept:
 *
 *   Hillsborough  7 Sept   <- Tampa. Eleven days earlier than we believed.
 *   Osceola       8 Sept
 *   Pinellas     11 Sept   <- ~1M people
 *   Polk         11 Sept
 *
 * WHY THIS TABLE IS KEYED ON THE TRIM MAILING DATE AND NOT THE DEADLINE.
 * Four counties publish both (Osceola, Pinellas, Polk, Clay) and in all four
 * deadline = mailing + 25 to the day. So the mailing date is the only number we
 * need, it is the one a Property Appraiser announces anyway, and deriving the
 * rest means the statute does the arithmetic instead of a person. `deadline` is
 * accepted for the counties that publish the deadline and not the mailing date.
 *
 * EVERY ENTRY IS 2026 AND THAT IS LOAD-BEARING. Roughly fifty counties still
 * showed no 2026 date on 13 Aug, and several were serving OLD years as current --
 * Calhoun and Okeechobee showing 2024 deadlines, Okaloosa and Charlotte showing
 * 2020 TRIM announcements. A stale page is not an absence of evidence, it is
 * evidence about a different year. Never carry one of those forward.
 */
export const PETITION_DAYS_AFTER_TRIM = 25;
/**
 * The year every FL_COUNTY_DATES entry was published for. The Florida kit
 * (lib/kit/flQuote.js) uses a county's table date for a tax year ONLY when it
 * equals this, so a 2026 date can never be printed as a 2027 deadline. When
 * the table is refreshed for a new season, change this with it.
 */
export const FL_COUNTY_DATES_YEAR = 2026;

export const FL_COUNTY_DATES = {
  // TRIM mailing date published by the county -> deadline derived as +25 days.
  // CORRECTED 19 Aug 2026, 11 Aug -> 17 Aug (deadline 5 Sept -> 11 Sept).
  // We held 11 Aug from sjcpa.gov/2026dates/, which says TRIM mails "on or about
  // August 11" — a PRE-SEASON ESTIMATE that was never updated. Two firmer St. Johns
  // sources disagree: sjcpa.gov/trim/ says "2026 TRIM Notices will be mailed on
  // August 17, 2026", and the Clerk (authoritative for the deadline) publishes
  // "September 11, 2026, the petition filing deadline date". 17 Aug + 25 = 11 Sept
  // exactly, so the two reconcile. AN "ON OR ABOUT" DATE IS NOT A DATE — it drove
  // FL_UNKNOWN_COUNTY_DEADLINE for a fortnight and cost this county six days.
  "St. Johns":    { trim: [8, 17], note: "sjcpa.gov/trim/ firm date; Clerk publishes 11 Sept deadline, +25 reconciles" },
  "Hillsborough": { trim: [8, 13], note: "PA press release 7 Aug 2026" },
  "Collier":      { trim: [8, 17], note: "collierappraiser.com TRIM page + Clerk's 11 Sept deadline; +25 exactly. Confirmed 18 Aug 2026" },
  "Volusia":      { trim: [8, 17], note: "volusia.org statutory notice published 4 Aug 2026; 11 Sept. Receipt required" },
  "Leon":         { trim: [8, 17], note: "vab.leonclerk.com/AxiaWeb2026 + leonpa.gov news 17 Aug 2026; 11 Sept. NOTE cvweb.leonclerk.com serves 2024" },
  "Hardee":       { trim: [8, 14], note: "hardeeclerk.com publishes BOTH; 8 Sept 4:00pm confirms +25 exactly" },
  "Osceola":      { trim: [8, 14], note: "osceolaclerk.com publishes BOTH; 8 Sept confirms +25 exactly" },
  "Citrus":       { trim: [8, 14], note: "citruspa.org 2026 news item" },
  "Putnam":       { trim: [8, 14], note: "pa.putnam-fl.com" },
  "Pinellas":     { trim: [8, 17], note: "publishes BOTH; 11 Sept 5:00pm, confirmed on the Clerk portal AND the PA calendar" },
  "Polk":         { trim: [8, 17], note: "polkflpa.gov publishes BOTH; 11 Sept confirms +25" },
  "Seminole":     { trim: [8, 17], note: "scpafl.org" },
  "Palm Beach":   { trim: [8, 20], note: "pbcpao.gov tax roll news" },
  "Clay":         { trim: [8, 24], note: "publishes BOTH; 18 Sept confirms +25" },

  // Deadline published, mailing date not.
  //
  // The twelve entries added 19 Aug 2026 came from a sweep of every county Clerk
  // and Property Appraiser site, run because 46 counties were sitting on the
  // fallback and therefore closing on 24 August — the day sales open. Each is the
  // county's OWN published 2026 date. Nothing here is derived from a neighbouring
  // county, a news article, or a back-calculation from another figure.
  "Indian River": { deadline: [9, 4],  note: "vab.indian-river.org/Axia2026/. Was 'EARLIEST IN THE STATE' until Okaloosa's 2 Sept was found on 20 Aug — see FL_UNKNOWN_COUNTY_DEADLINE, which Okaloosa now sets. Postmarks not sufficient. Portal ROOT still defaults to 2025; use the /Axia2026/ path" },
  "Duval":        { deadline: [9, 8],  note: "vab.coj.net/Axia2026/. The PA page prints 'September 8th, 2025' — A TYPO; the portal, the PA banner, and 14 Aug +25 all give 2026. Receipt only, postmark rejected" },
  "Escambia":     { deadline: [9, 8],  note: "escambiaclerk.com/264/, notice dated 10 Aug 2026. Receipt only" },
  "Martin":       { deadline: [9, 8],  note: "martinclerk.com/188/ and vab.martinclerk.com/axiaweb2026/" },
  "Bay":          { deadline: [9, 8],  note: "baycoclerk.com. 'postmarked on or received after the deadline will be considered late'" },
  "Gulf":         { deadline: [9, 8],  note: "gulfclerk.com, 5:00pm ET. Corroborated by 2026 hearing dates on the same page" },
  "Lee":          { deadline: [9, 11], note: "leepa.org LIVE 2026 TRIM notice, verified on two parcels. THE CLERK'S OWN DATES PAGE STILL SERVES 2025 — do not use it" },
  "Sarasota":     { deadline: [9, 11], note: "sarasotaclerk.com. NOTE the operative Local Admin Procedures are still the 2025 revision" },
  "Nassau":       { deadline: [9, 11], note: "axia.nassauclerk.com, Clerk's own portal with a live countdown. Supersedes the Chamber article this table refused" },
  "Highlands":    { deadline: [9, 14], note: "highlandsclerkfl.gov. 4:30pm HARD CUT. Receipt; 'postmarked by the 25th day is not sufficient'" },
  "Charlotte":    { deadline: [9, 15], note: "webapps.charlotteclerk.com/VAB2026/. Same page corrects the fee to $50 — see flCountyFees.js" },
  "Calhoun":      { deadline: [9, 15], note: "calhounclerk.com. ONE STALE LINE on the same page says 16 Sept — confirm by phone (850) 674-4545 before relying on the extra day" },
  "Manatee":      { deadline: [9, 11], note: "manateepao.gov/vab" },
  "St. Lucie":    { deadline: [9, 11], note: "AxiaWeb2026 portal - the 2026 in the URL is the point" },
  "Orange":       { deadline: [9, 18], note: "occompt.com; re-confirmed 19 Aug 2026 — 'The 2026 petition filing deadline is Friday, September 18, 2026'" },
  "Broward":      { deadline: [9, 18], note: "broward.org VAB. NOTE bcpa.net still shows 17 Sept 2025 - the PA page is stale, the VAB page is not" },
  "Miami-Dade":   { deadline: [9, 18], note: "the original source of the statewide assumption; correct for this county" },

  // ==========================================================================
  // ADDED 20 Aug 2026 — read off the counties' OWN 2026 TRIM NOTICES, not their
  // web pages.
  // ==========================================================================
  // The 19 Aug sweep worked county web pages and left 30 counties undated. This
  // pass changed technique and got seven more in an afternoon.
  //
  // THE TECHNIQUE, because it is the reusable part: most Florida Property
  // Appraisers serve the individual taxpayer's TRIM notice as a per-parcel
  // document from their own domain, and the petition deadline is PRINTED ON IT.
  // That document is authoritative in a way the county's marketing pages are not
  // — it is the thing the taxpayer is told to rely on, it carries the tax year in
  // its header, and it cannot be stale without the county having mailed a stale
  // notice. Every date below was confirmed on at least TWO unrelated parcels.
  //
  // It also beats the pages outright. Brevard's Clerk portal says only "September
  // 2026" with no day; its TRIM notice says 9/14/2026. Alachua's VAB portal is
  // still headed "Tax Year 2025"; its TRIM notice says 14 September 2026.
  //
  // Useful URL shapes found: bcpao.us/docs/trim/<parcel> (Brevard),
  // pdf.acpafl.org/2026/<propID>.pdf (Alachua), parcelview.srcpa.gov/trims/<parcel>
  // (Santa Rosa). qPublic counties hide it behind a per-parcel SAS link that
  // expires — regenerate from the parcel page, do not bookmark it.
  //
  // ⚠️ OKALOOSA IS THE EARLIEST DATE IN THE STATE AND IT LOWERED THE FALLBACK.
  // 2 September beats Indian River's 4th. See FL_UNKNOWN_COUNTY_DEADLINE below —
  // the build guard in scripts/verify-fl-data.mjs refuses the build otherwise, and
  // it was right to. Okaloosa's own last order day is 21 Aug, already past, so
  // confirming it does not win a county: it stops us mailing into a closed one.
  "Okaloosa":     { deadline: [9, 2],  note: "PA TRIM notice via qPublic, 3 parcels across 2 townships, 'must be filed ON OR BEFORE 9/2/2026'. EARLIEST IN THE STATE — sets FL_UNKNOWN_COUNTY_DEADLINE. Implies a ~8 Aug mailing, unusually early; 2026 hearing dates on the same document rule out a stale year. The PA news page still serves a 2020 TRIM announcement — do not use it" },
  "Flagler":      { deadline: [9, 8],  note: "PA TRIM notice via qPublic, 2 parcels, 'must be filed ON OR BEFORE 9-8-2026'. Clerk counter closes 4:30pm, not 5:00" },
  "Brevard":      { deadline: [9, 14], note: "bcpao.us/docs/trim/, 2 parcels, 'Petitions must be filed on or before 9/14/2026'. The Clerk's own Axia2026 portal says only 'September 2026' with no day — the TRIM notice is the source. FEE CONFLICT: Clerk page says $50, that portal still says $15; see flCountyFees.js" },
  "Pasco":        { deadline: [9, 14], note: "search.pascopa.com 2026 TRIM, 2 parcels, mailing line 'REAL-ESTATE 8/19/2026', deadline field 9/14/2026. Clerk page confirms '5:00 p.m.' and warns POSTMARKED PETITIONS ARE UNTIMELY" },
  "Marion":       { deadline: [9, 14], note: "the Clerk's own 2026 Axia portal: 'does not allow petitions to be filed beyond the statutory deadline of September 14, 2026'. PA site pa.marion.fl.us is robots-disallowed, so no TRIM corroboration — the filing gate itself is the source" },
  "Alachua":      { deadline: [9, 14], note: "pdf.acpafl.org/2026/<propID>.pdf, 3 parcels, 'must be filed on or before September 14, 2026 5:00pm'. The Clerk's vab.alachuaclerk.org is STALE — headed 'Tax Year 2025' and quotes 15 Sept 2025" },
  "Lake":         { deadline: [9, 15], note: "PA's published '2026 Tax Roll Calendar': TRIM mails AUG 21, 'SEPT 15 VAB DEADLINE ... (25 Days from the mailing of the TRIM)'. WEAKEST OF THIS BATCH — a planning calendar, not a printed notice, because Lake had not mailed 2026 TRIM yet. Its per-parcel PDFs at lakecopropappr.com/trimnotices/<altkey>.pdf still served the 2025 notice on 20 Aug. RE-CHECK one after 21 Aug to settle it" },

  // HELD BACK ON PURPOSE, both found 20 Aug:
  //   Santa Rosa 14 Sept — the DATE is solid (parcelview.srcpa.gov/trims/, 2
  //     parcels, 'ON OR BEFORE 09-14-2026'). The FEE is not. The Clerk publishes no
  //     fee at all and the only figure anywhere is $15, in an undated paragraph on
  //     the PA's site — which is the OLD s. 194.013(1) cap, superseded by Ch.
  //     2025-208. Adding the date without the fee means selling into a county where
  //     we would likely mail a cheque $35 short, and Florida is satisfied by
  //     receipt: the owner finds out afterwards with no way to refile. This is the
  //     Charlotte pattern exactly (see flCountyFees.js), and Charlotte was only
  //     caught by a phone call. CALL (850) 983-1928, THEN ADD.
  //   Bradford 11 Sept — the Clerk still labels its own schedule "a tentative
  //     schedule ... based on historical practice", and the 25 Aug organisational
  //     meeting that settles it has not happened. Its PA independently gives a firm
  //     17 Aug mailing, and 17 + 25 = 11 Sept exactly, so the date is very likely
  //     right — but this file's standing rule is that a date the county itself calls
  //     tentative is not a date. RE-CHECK 26 AUG.

  // DELIBERATELY ABSENT, though we have numbers for them. Each is sourced from
  // something that is not the county itself, and this table decides whether we
  // mail. They fall back with everyone else until an official page or a phone
  // call confirms them:
  //   Bradford 11 Sept - TENTATIVE by the Clerk's own label: "a tentative schedule
  //                      ... based on historical practice", to be settled at the
  //                      25 Aug organisational meeting. RE-CHECK 26 AUG.
  //   Brevard          - the Clerk's 2026 portal says only "September 2026". Its
  //                      historical mailing window is 21-24 Aug, so this should
  //                      surface within days. Worth a DAILY check: Brevard is a
  //                      top-ten county and has the cheapest fee of the ten ($15).
  //
  // Resolved and promoted into the table above on 19 Aug: Nassau (Clerk portal,
  // no longer the Chamber article) and Collier (the PA's own TRIM page).
};

/**
 * What a Florida county with no confirmed 2026 date gets. Nathan's call, 13 Aug:
 * conservative.
 *
 * 5 Sept is the EARLIEST date anywhere in the table — St. Johns, whose Property
 * Appraiser says TRIM mails "on or about 11 August". Set optimistically, this
 * constant sells and mails into counties that have already closed, and Florida is
 * satisfied by physical RECEIPT: the owner finds out afterwards, with no way to
 * refile. Set conservatively it costs revenue and harms nobody.
 *
 * ============================================================================
 * READ THIS BEFORE RAISING IT — THE COST IS NOT SMALL
 * ============================================================================
 * With minDays 12, a county on this fallback stops accepting orders on 24 Aug —
 * the same day Florida sales open. In practice **an undated county is not
 * sellable this season at all.** That is 52 of 67 counties as this ships.
 *
 * It was set to 7 Sept first, on the belief that Hillsborough was the earliest
 * date we held. The build check below caught St. Johns at 5 Sept and refused the
 * build. Two days, and it would have shipped as "conservative" while being
 * optimistic for one real county. That check is the only reason this constant is
 * right, and it is why the invariant is expressed as "not later than any date we
 * have verified" rather than as a literal.
 *
 * WHY THIS IS AFFORDABLE ANYWAY: the fifteen dated counties include **seven of
 * Florida's ten largest** — Miami-Dade, Broward, Palm Beach, Hillsborough,
 * Orange, Pinellas and Polk — plus Seminole, Manatee, St. Lucie, Osceola, Clay,
 * St. Johns, Citrus and Putnam. The undated 52 are overwhelmingly small counties.
 *
 * THE THREE CALLS THAT BUY THE MOST BACK, all top-ten and all undated:
 *   Duval    — their VAB page says the 2026 date is "TBD"
 *   Lee
 *   Brevard
 *
 * RAISE THIS BY CONFIRMING COUNTIES, NOT BY EDITING THIS LINE. The TRIM re-sweep
 * is scheduled for 22 Aug, two days before sales open, and about fifty counties
 * mail TRIM in the second half of August — most of these should carry a real date
 * before the window opens.
 */
// LOWERED 19 Aug 2026, 5 Sept -> 4 Sept. Indian River publishes 4 September, and the
// build check below is what forced this: the invariant is "not later than any date we
// have verified", and Indian River is now verified.
//
// READ WHAT THAT MEANS. The fallback was justified in this file as "the EARLIEST date
// anywhere in the table" and was therefore believed to be conservative. It was not.
// It was only conservative with respect to the counties we had already checked — and
// the risk lives entirely in the ones we had not. An Indian River order taken on
// 24 August would have been mailed believing it had the full 12 days of lead when it
// had 11. Nothing was sold, so nothing was lost, but the guard was proving a property
// about the wrong set.
//
// CONSEQUENCE, STATED PLAINLY: 4 Sept minus minDays 12 is 23 August, which is BEFORE
// sales open on the 24th. An undated Florida county is therefore not sellable at all
// this season. That is the honest number. At 5 Sept it looked like one day of runway,
// which was never real — it was one day of selling against a date nobody had checked.
//
// RAISE THIS BY CONFIRMING COUNTIES, NOT BY EDITING THIS LINE. The 19 Aug sweep took
// the dated set from 15 counties to 31; the remaining 30 are a phone list, not a
// constant to be tuned.
//
// LOWERED AGAIN 20 Aug 2026, 4 Sept -> 2 Sept. Okaloosa publishes 2 September, read
// off its own 2026 TRIM notice on three parcels. The guard in verify-fl-data.mjs
// refused the build the moment Okaloosa was added, which is the third time that check
// has caught this constant being optimistic — 7 Sept, then 5 Sept, now 4 Sept.
//
// THE PATTERN IS WORTH NAMING. Every time, the fallback was set to the earliest date
// among counties we had CHECKED, and every time the next county we checked was
// earlier. The invariant is sound; the intuition behind picking the number is not.
// Assume the next confirmation lowers it again, and let the guard be the thing that
// decides — never the comment above it.
//
// CONSEQUENCE: 2 Sept minus minDays 12 is 21 August, which is now in the PAST. An
// undated Florida county is not merely unsellable this season, it is unsellable
// retroactively — there was never a day on which we could have taken that order. The
// five counties still dark after the 20 Aug sweep (Sumter, Hernando, Monroe, Walton,
// Columbia) are a phone list for 2027, not a target for this season.
export const FL_UNKNOWN_COUNTY_DEADLINE = [9, 2];

/**
 * The Florida deadline for one county, as a Date in `year`.
 * Order of preference: published deadline, then TRIM + 25, then the fallback.
 */
export function flPetitionDeadline(countyName, year) {
  const clean = String(countyName || '').replace(/\s+County$/i, '').trim();
  const entry = Object.entries(FL_COUNTY_DATES)
    .find(([k]) => k.toLowerCase() === clean.toLowerCase())?.[1];

  if (entry?.deadline) return new Date(year, entry.deadline[0] - 1, entry.deadline[1]);
  if (entry?.trim) {
    const d = new Date(year, entry.trim[0] - 1, entry.trim[1]);
    d.setDate(d.getDate() + PETITION_DAYS_AFTER_TRIM);
    return d;
  }
  return new Date(year, FL_UNKNOWN_COUNTY_DEADLINE[0] - 1, FL_UNKNOWN_COUNTY_DEADLINE[1]);
}

/** True when this county's date is real rather than the fallback. */
/**
 * WHEN THIS COUNTY MAILED ITS TRIM NOTICE — i.e. when it can actually be sold.
 *
 * Returns null for any county not in FL_COUNTY_DATES, and callers MUST treat null as
 * "use the statewide date". That is not defensive style, it is the whole safety
 * property: deriving a mail date from FL_UNKNOWN_COUNTY_DEADLINE would put it at
 * 8 August, which is in the past, which would throw open all 29 counties this file
 * deliberately keeps shut.
 *
 * For counties published as a deadline rather than a mailing date, the mailing date
 * is the deadline minus PETITION_DAYS_AFTER_TRIM — the same statutory 25 days
 * flPetitionDeadline uses in the other direction, so the two can never disagree.
 */
export function flTrimMailDate(countyName, year) {
  const clean = String(countyName || '').replace(/\s+County$/i, '').trim();
  const entry = Object.entries(FL_COUNTY_DATES)
    .find(([k]) => k.toLowerCase() === clean.toLowerCase())?.[1];
  if (!entry) return null;

  if (entry.trim) return new Date(year, entry.trim[0] - 1, entry.trim[1]);
  if (entry.deadline) {
    const d = new Date(year, entry.deadline[0] - 1, entry.deadline[1]);
    d.setDate(d.getDate() - PETITION_DAYS_AFTER_TRIM);
    return d;
  }
  return null;
}

export function flCountyDateIsKnown(countyName) {
  const clean = String(countyName || '').replace(/\s+County$/i, '').trim();
  return Object.keys(FL_COUNTY_DATES).some((k) => k.toLowerCase() === clean.toLowerCase());
}

/**
 * ============================================================================
 * WHAT, IF ANYTHING, THE HOMEPAGE STRIP SHOULD ANNOUNCE
 * ============================================================================
 * Added 3 Oct 2026. Nathan: "Florida is closed, why do we have this banner?"
 *
 * Because the strip was never asking. pages/index.js carried its own copy of
 * the season, as a hardcoded date and a two-branch conditional:
 *
 *     const trimDate = new Date('2026-08-15');
 *     const days = Math.ceil((trimDate - today) / 86400000);
 *     if (days > 0) return <>TRIM notices arrive in {days} days...</>;
 *     return <>TRIM notices are arriving now -- you have 25 days...</>;
 *
 * There is no third branch. Once 15 Aug 2026 passed, the fallback became
 * permanent: the homepage told every visitor they had 25 days to file a
 * Florida VAB petition, every day, and would have gone on saying it through
 * 2027 and 2028. Florida's window actually closed on 18 Sept. It had been
 * false for fifteen days when he caught it, and it was the single most
 * prominent sentence on the site.
 *
 * Same root cause as the palette, the fonts and the logo: a value with no
 * single home gets retyped, and the copy drifts away from the fact. The dates
 * were already right here in FILING_WINDOWS; the banner just had its own.
 *
 * Worth noting /florida and /orlando got this right -- they have the third
 * branch and `return null` when the window is shut. Only the homepage lied,
 * which is also the page with the most traffic.
 *
 * TWO DIFFERENT QUESTIONS, and the strip wants the second one:
 *   stateSaleStatus(st).selling  -- do we offer this state as a product?
 *   getFilingWindowStatus(st)    -- can anyone file in it TODAY?
 * TX is `selling: true` and `canFile: false` right now. Asking the first and
 * printing a deadline is roughly how this bug happened.
 *
 * Returns { kind, states, date, days } where kind is:
 *   'open'     -- at least one window is open; `date` is the soonest deadline
 *   'preorder' -- none open, but pre-orders are live (PRE_ORDER_DAYS = 60)
 *   'closed'   -- nothing open, nothing reservable; `date` is the next opening
 * `states` is always sorted soonest-first, so the strip never has to guess
 * which state to name.
 */
export function homeAnnouncement(codes) {
  /*
    `codes` IS REQUIRED, and it is the states we SELL -- pass sellingStates().

    Not defaulted, for two reasons. Alabama opens on the same April date as
    Texas and Georgia, so a default of "every state with a window" would have
    put "Alabama" in the strip while /alabama is still gated behind
    SERVING_FROM and shows no price; the gate and the announcement have to
    agree, and a default that is wrong in production is a trap, not a
    convenience.

    And this file deliberately imports nothing. Reaching into stateService for
    the default meant `import ... from './stateService'`, extensionless, which
    Next resolves and bare `node` does not -- the same break that took out
    every CLI script in this repo on 7 Sept via comps.js. A required argument
    costs one word at the call site and keeps both problems away.
  */
  if (!Array.isArray(codes) || !codes.length) {
    throw new Error('homeAnnouncement(codes): pass the states you sell, e.g. sellingStates()');
  }
  const rows = codes
    .map((code) => ({ code, w: getFilingWindowStatus(code, null) }))
    .filter((r) => r.w);

  const byDays = (k) => (a, b) => a.w[k] - b.w[k];
  const day = 86400000;
  const daysTo = (iso) => Math.max(0, Math.ceil((new Date(iso) - Date.now()) / day));

  const open = rows.filter((r) => r.w.canFile).sort(byDays('daysUntilHard'));
  if (open.length) {
    return { kind: 'open', states: open.map((r) => r.code),
             date: open[0].w.hardDeadline, days: open[0].w.daysUntilHard };
  }

  const pre = rows.filter((r) => r.w.canPreOrder).sort(byDays('daysUntilOpen'));
  if (pre.length) {
    return { kind: 'preorder', states: pre.map((r) => r.code),
             date: pre[0].w.openDate, days: pre[0].w.daysUntilOpen };
  }

  const next = rows.slice().sort(byDays('daysUntilOpen'));
  if (!next.length) return { kind: 'closed', states: [], date: null, days: null };
  // Everything that opens on the SAME soonest date gets named, so "Texas and
  // Georgia" does not silently become "Texas" because TX sorted first.
  const soonest = next[0].w.daysUntilOpen;
  const together = next.filter((r) => r.w.daysUntilOpen === soonest);
  return { kind: 'closed', states: together.map((r) => r.code),
           date: next[0].w.openDate, days: daysTo(next[0].w.openDate) };
}

export function getFilingWindowStatus(stateCode, countyName, { strict = false } = {}) {
  const fw = FILING_WINDOWS[stateCode];
  if (!fw) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const year = today.getFullYear();

  let openMonth = fw.openMonth, openDay = fw.openDay, closeMonth = fw.closeMonth, closeDay = fw.closeDay;
  let hardMonth = fw.hardMonth, hardDay = fw.hardDay;

  if (stateCode === "GA" && countyName && fw.countyWindows) {
    // Only the OPEN date is per county (when its notices usually arrive). The
    // close stays statewide: each order is gated on its own notice date
    // (lib/kit/delivery.js), never on a guessed county deadline. See the note
    // at FILING_WINDOWS.GA.
    const countyClean = countyName.replace(/ County$/i, "").trim();
    const cw = Object.entries(fw.countyWindows).find(([k]) => k.toLowerCase() === countyClean.toLowerCase())?.[1];
    if (cw) { openMonth = cw.openMonth; openDay = cw.openDay; }
  }


  let openDate = new Date(year, openMonth - 1, openDay);
  let closeDate = new Date(year, closeMonth - 1, closeDay);
  // § 1.06 and its equivalents. See WEEKEND_SHIFT_STATES above: a no-op unless
  // the statutory date lands on a Saturday or Sunday in a state that moves it.
  let hardDeadline = observedDeadline(stateCode, new Date(year, hardMonth - 1, hardDay));

  // FLORIDA IS PER-COUNTY, DERIVED, NOT TABULATED. See the long note above
  // FL_COUNTY_DATES. The open date is NOT moved — that stays statewide at 24 Aug,
  // which is published on 131 city pages and 6 metro pages and is build-checked.
  // Only the cliff moves, because only the cliff can hurt a customer.
  //
  // WITH NO COUNTY the behaviour depends on why you are asking, which is what
  // `strict` selects.
  //
  //   strict: false (default) — keep the statewide date. apply.js:256 calls this at
  //     the top of the funnel before the property is known, and that call only drives
  //     "N days left" copy.
  //
  //   strict: true — use the unknown-county fallback, the EARLIEST date we are willing
  //     to stand behind. Every caller that gates money passes this.
  //
  // The previous version of this comment asked callers to "pass the county" and left
  // it at that. Two of them did not, and the omission was invisible because the code
  // silently returned the most generous date in the state:
  //
  //   lib/fulfillOrder.js:287  getFilingWindowStatus(stateCode)      — the mail gate
  //   pages/apply.js:824       county resolved for GA only           — the sale gate
  //
  // A Hillsborough order bought on 1 Sept was measured against 18 Sept — Miami-Dade's
  // date — when that county closes on the 7th. Florida is satisfied by physical
  // RECEIPT, so the petition mailed, arrived late, and the owner lost the year on an
  // order they had paid for. An asked-nicely convention is not a safety property;
  // `strict` makes the conservative answer the one you get by asking wrongly, and
  // scripts/verify-fl-data.mjs now fails the build if a money-gating caller drops it.
  if (stateCode === "FL" && (countyName || strict)) {
    // flPetitionDeadline() returns FL_UNKNOWN_COUNTY_DEADLINE for a blank or
    // unrecognised county, so the strict-with-no-county path needs no special case.
    hardDeadline = flPetitionDeadline(countyName, year);
    closeDate = hardDeadline;

    /**
     * ========================================================================
     * THE OPEN DATE MOVES TOO, NOW. Nathan's call, 21 Aug 2026.
     * ========================================================================
     * The comment above used to end "the open date is NOT moved — that stays
     * statewide at 24 Aug". The reasoning for 24 Aug is a few lines up at the FL
     * entry, and it is worth quoting because it is no longer true:
     *
     *   "working back from Sept 18 puts TRIM mailing at ~Aug 24. Opening on Aug 11
     *    meant we mailed petitions ... against assessments the county had not yet
     *    noticed — premature filings that get returned, using the PRIOR year's
     *    assessed value from BatchData"
     *
     * Two things about that. It works back from SEPT 18 — Miami-Dade's deadline,
     * applied to all 67 counties, which is the same statewide assumption this file
     * has since corrected everywhere else. And the data failure it describes,
     * prior-year values from BatchData, was fixed by the move to the DOR roll:
     * lib/dor/parcels.js pins ROLL_YEAR = 2026.
     *
     * What actually gates a county is when ITS OWN TRIM notice mailed. After that
     * date the owner is holding the notice, the values are the ones being appealed,
     * and s. 194.011(3)(d) allows filing any time "on or before the 25th day
     * following" — earlier is expressly permitted, which is why every county's own
     * page phrases the date as "no later than".
     *
     * Measured on 21 Aug 2026: 100 county-selling-days recovered across 38 dated
     * counties, and 34 of them become sellable three days before the statewide date
     * would have allowed. Indian River goes from ZERO sellable days to three — its
     * last order day is 23 Aug, which under the statewide rule fell before selling
     * opened at all.
     *
     * ONLY FOR COUNTIES WE HAVE ACTUALLY DATED. flTrimMailDate returns null for
     * anything not in FL_COUNTY_DATES, and that null is load-bearing: the fallback
     * deadline of 2 Sept implies a mailing date of 8 August, which is in the past,
     * so deriving one would fling open all 29 counties this file works hard to keep
     * shut. Unknown county keeps the statewide 24 Aug and stays closed.
     */
    const trimMailed = flTrimMailDate(countyName, year);
    if (trimMailed) openDate = trimMailed;
  }

  if (today > closeDate) {
    openDate = new Date(year + 1, openMonth - 1, openDay);
    closeDate = new Date(year + 1, closeMonth - 1, closeDay);
    hardDeadline = new Date(year + 1, hardMonth - 1, hardDay);
    // Same condition as the current-year branch above. If these two ever disagree,
    // a strict caller gets the conservative date this season and the generous one
    // the moment the season rolls over — which is the harder bug to find.
    if (stateCode === "FL" && (countyName || strict)) {
      hardDeadline = flPetitionDeadline(countyName, year + 1);
      closeDate = hardDeadline;
    }
  }

  // Georgia reservations open statewide, 60 days before 1 April (31 January),
  // as every Georgia page and email promises. Measured from a county's own
  // later open date (Fulton, Cobb, Henry: May), the biggest counties would not
  // have taken a reservation until March. A Georgia reservation waits for the
  // owner's notice anyway (lib/kit/presale.js), so the county's notice month
  // has nothing to do with when it can be reserved. 5 Dec 2026.
  const preOrderBase = stateCode === "GA"
    ? new Date(openDate.getFullYear(), fw.openMonth - 1, fw.openDay)
    : openDate;
  const preOrderOpenDate = new Date(preOrderBase);
  preOrderOpenDate.setDate(preOrderOpenDate.getDate() - PRE_ORDER_DAYS);

  const isOpen = today >= openDate && today <= closeDate;
  const daysUntilOpen = !isOpen ? Math.ceil((openDate - today) / (1000 * 60 * 60 * 24)) : 0;
  const daysUntilClose = isOpen ? Math.ceil((closeDate - today) / (1000 * 60 * 60 * 24)) : 0;
  const daysUntilHard = isOpen ? Math.ceil((hardDeadline - today) / (1000 * 60 * 60 * 24)) : 0;
  const tooClose = isOpen && daysUntilHard < fw.minDays;
  const canFile = isOpen && !tooClose;

  /**
   * Pre-order window: PRE_ORDER_DAYS before openDate, through closeDate.
   *
   * THE OLD COMMENT HERE SAID "not subject to `tooClose` — a pre-order taken now
   * files the moment the window opens, long before any deadline risk." That
   * assumption was false for 31 of 67 Florida counties on 20 Aug 2026.
   *
   * A pre-order cannot be mailed before the window opens. So its earliest possible
   * ARRIVAL is openDate + minDays — 5 September this year. Every county whose
   * deadline falls before that could take the money and never file:
   *
   *   Okaloosa      2 Sept, earliest arrival 5 Sept
   *   Indian River  4 Sept, earliest arrival 5 Sept
   *   ...plus all 29 undated counties, which fall back to 2 Sept
   *
   * And it fails SILENTLY AND COMPLETELY. checkout.js accepts on
   * `canFile || canPreOrder`, the order queues, and cron/process-queued-orders only
   * dispatches when `canFile` — which for these counties never becomes true, because
   * by the time the window opens they are already inside minDays. The customer pays,
   * the order sits in the queue forever, and they miss their deadline believing it
   * was handled. There is no worse outcome available in this system.
   *
   * `preOrderViable` is the missing question: if we filed on the first legal day,
   * would it still get there? When the answer is no, do not sell.
   */
  const preOrderArrival = new Date(openDate);
  preOrderArrival.setDate(preOrderArrival.getDate() + fw.minDays);
  const preOrderViable = preOrderArrival <= hardDeadline;
  const canPreOrder = preOrderViable && !isOpen && today >= preOrderOpenDate && today <= closeDate;
  const daysUntilPreOrder = !canPreOrder && !isOpen ? Math.ceil((preOrderOpenDate - today) / (1000 * 60 * 60 * 24)) : 0;

  /**
   * THE LAST DAY AN ORDER CAN BE TAKEN, returned rather than left to be re-derived.
   *
   * `hardDeadline` is the county's filing deadline. It is NOT the date a customer
   * cares about, and quoting it to them is a way to lose their money: Florida is
   * satisfied by physical RECEIPT, so the cheque and petition need `minDays` of
   * travel before it. The deadline minus minDays is the real last order day, and it
   * is up to twelve days earlier.
   *
   * Every caller that wants to say "you have N days left" needs this number, and
   * every caller deriving it independently is a chance to get minDays wrong — which
   * has already happened once in this file's history, at 10 days instead of 12.
   * Computed once, here, from the same constant `tooClose` uses.
   */
  const lastOrderDate = new Date(hardDeadline);
  lastOrderDate.setDate(lastOrderDate.getDate() - fw.minDays);
  const daysUntilLastOrder = Math.ceil((lastOrderDate - today) / (1000 * 60 * 60 * 24));

  const isFirstDay = today.getTime() === openDate.getTime();
  const urgency = !isOpen ? "closed" : daysUntilClose <= 7 ? "critical" : daysUntilClose <= 14 ? "urgent" : daysUntilClose <= 30 ? "warning" : "normal";

  return {
    isOpen, canFile, canPreOrder, isFirstDay,
    // CAN WE SELL TODAY (19 Oct 2026). Every state we sell is a kit state, and a
    // kit decides its own last days from the customer's REAL deadline
    // (lib/kit/delivery.js: mail, then a PDF to the last 2-3 days, then closed).
    // canFile stops minDays before the statewide or table date, which shut the
    // Florida funnel 12 days out while the kit still sells a PDF until 3 days
    // out: the last-days PDF Nathan asked for (14 Oct) could never be reached.
    // The window decides the season; the kit decides the last days.
    canSell: isOpen || canPreOrder,
    daysUntilOpen, daysUntilPreOrder, daysUntilClose, daysUntilHard,
    tooClose, urgency, receiptRequired: fw.receiptRequired,
    // hardDeadline is returned so callers can compare a REAL delivery estimate
    // against it. send-letter.js checks Lob's per-piece expected_delivery_date
    // rather than trusting minDays to have been set generously enough.
    openDate, closeDate, preOrderOpenDate, hardDeadline,
    // See above. `lastOrderDate` is what a customer should ever be shown as their
    // cut-off; `hardDeadline` is the county's date and is always later.
    lastOrderDate, daysUntilLastOrder, minDays: fw.minDays,
    // Present and true ONLY for the county named by
    // NEXT_PUBLIC_TEST_WALKTHROUGH_COUNTY. Never affects canFile/canPreOrder.
    testWalkthrough: isWalkthroughCounty(stateCode, countyName),
  };
}
