/**
 * THE FREE SAVINGS CHECK — "can an appeal actually lower your tax bill?"
 *
 * ============================================================================
 * WHY THIS IS THE MOST IMPORTANT ENDPOINT IN THE PRODUCT
 * ============================================================================
 * Roughly 42% of Florida residential parcels cannot benefit from an appeal at
 * all. Their assessed value is capped so far below market by Save Our Homes
 * (Fla. Stat. § 193.155) that reducing the market value changes nothing — the
 * cap is already doing the work. Measured across the 13 largest counties, which
 * is where this ratio was derived — the roll now covers all 67 counties and
 * 8,410,126 residential parcels, so this split should be recomputed statewide
 * before it is quoted as a Florida-wide figure again:
 *
 *   5,155,929 residential parcels
 *   3,013,018 where an appeal can produce real savings   (58.4%)
 *   1,995,000 where it cannot
 *
 * Competitors charge those two million households anyway, because finding out
 * requires per-parcel just AND assessed values, which no commercial API returns.
 * We hold the county roll, so we can answer it for free, instantly, and say no.
 *
 * That refusal is the product, not a cost of doing business. It is the only
 * claim in this market that can be checked by the person hearing it — against
 * their own TRIM notice — which is what makes it worth more than any assertion
 * we could make about ourselves.
 *
 * ============================================================================
 * FACT vs OPINION
 * ============================================================================
 * The response deliberately separates these and the UI must not merge them:
 *
 *   parcel.*                  county roll figures. Facts. State them flatly.
 *   savings.breakEvenStatement arithmetic on those figures. Also a fact.
 *   savings.scenarios          projections. Estimates. Must read as estimates.
 *
 * Dollar figures additionally carry `millageIsEstimated`, because the real
 * per-district rates are not loaded yet and a flat 18 mills can be off by ±30%.
 * Good enough to decide whether to file; NOT good enough to quote to a customer
 * as though it were computed for them.
 *
 * ============================================================================
 * NO AUTHENTICATION, NO PAYMENT, NO VENDOR CALLS
 * ============================================================================
 * This is deliberately free and public. It costs an indexed query against our
 * own database — no metered API, no per-lookup cost — so there is no commercial
 * reason to gate it, and gating it would destroy the thing that makes it work.
 */

import { enforceRateLimit } from '../../lib/rateLimit';
import { LIMITS, cap } from '../../lib/inputLimits';
import { lookupAndQualify } from '../../lib/dor/parcels';
import { DEFAULT_MILLAGE } from '../../lib/dor/qualify';
import { isFloridaZip, LOADED_COUNTY_NAMES, LOADED_COUNTIES } from '../../lib/dor/coverage';
// Texas routing. See the ROUTING block below — findParcel needs a cadId and the
// Census geocoder is what supplies it, via the county name.
import { coveredCadFromName, isCovered, isTexasZip, LOADED_CADS } from '../../lib/tx/coverage';
import { resolveCounty } from './resolve-county';
import { txLookupAndQualify, txOutcomeFor } from '../../lib/tx/lookup';
import { countiesForStreet } from '../../lib/tx/parcels';
import { txCountyOffer } from '../../lib/tx/countyOffer';
import { seasonDates } from '../../lib/season';
import { getFilingWindowStatus } from '../../lib/filingWindows';
import { recordCheckOutcome } from '../../lib/recordCheck';
/**
 * SERVER-SIDE ONLY, AND THAT IS THE POINT. canFileInFlCounty reads the 67-entry
 * VAB address table and the fee table. Importing either into pages/check.js would
 * ship every VAB street address, phone note and source URL to the browser to
 * display one boolean — see the header of lib/serviceCoverage.js.
 */
import { canFileInFlCounty } from '../../lib/serviceCoverage';
import { isFlCountySupported } from '../../lib/flVabAddresses';

/**
 * ============================================================================
 * EVERY BRANCH BELOW RECORDS ITS OUTCOME. THAT IS NEW, AND HERE IS WHY.
 * ============================================================================
 * Until 21 Aug 2026 this endpoint -- described in its own header as the most
 * important in the product -- wrote nothing on any path. It answered, and the
 * answer evaporated.
 *
 * What that cost: the header above says roughly 39% of Florida residential
 * parcels cannot benefit from an appeal at all. Nobody could say whether that
 * was what visitors were actually hitting, because the only trace a refused
 * homeowner could leave was an email address they chose to type afterwards --
 * and all-time that had happened zero times. site_visits records the first page
 * of a visitor's day and nothing after it, so /check -> /apply drop-off was not
 * measured either. The whole span between "arrived" and "started checkout" was
 * dark, and /check became the Google Ads final URL on 21 Aug -- so that dark
 * span is now exactly where the money lands.
 *
 * WHAT IS RECORDED IS THE SHAPE OF THE ANSWER, NOT WHO ASKED: the date, which
 * outcome, which page ran the check, the county, and how far below the cap the
 * parcel sat. No address, no ZIP, no email, no IP, no parcel ID, no just value,
 * and no digest of any of them. See scripts/sql/check_events.sql -- the refusal
 * to store a visitor key there is deliberate and load-bearing, and it is why
 * repeat checks count as repeat checks.
 *
 * RECORDING MUST NEVER CHANGE THE ANSWER. recordCheckOutcome throws nothing,
 * caps its own latency, and abandons the row rather than delay a response.
 */

/** County NAME for the log, never the DOR number. See lib/recordCheck.js. */
function countyName(parcel) {
  const no = Number(parcel?.coNo);
  return Number.isFinite(no) ? LOADED_COUNTIES[no] || null : null;
}

/**
 * GEORGIA HAS NO ROLL WE CAN CHECK AGAINST, so this page cannot give a verdict.
 * What it can give is the date, and from that date the link that starts the kit.
 * Computed, because "your season is closed" was a literal here and would have been
 * false from the day Georgia reservations open. 29 Dec 2026.
 */
function georgiaAnswer(county, now = new Date()) {
  const s = seasonDates('GA', now);
  const open = !!s.preOrder && now.getTime() >= s.preOrder.getTime();
  const where = county ? `${county} County, Georgia` : 'Georgia';
  return open
    ? { applyHref: '/apply?state=GA', message: `Your home is in ${where}. Georgia checks run in our kit form: we ask for the value on your assessment notice, compare it with recent sales of similar homes, and tell you whether an appeal would lower your bill before you pay.` }
    : { opensOn: s.preOrderText, message: `Your home is in ${where}. Georgia reservations open ${s.preOrderText}. Your deadline will be 45 days from the date printed on your assessment notice, so nothing is due yet. Leave your email and we'll write the day reservations open.` };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Generous, because this costs us nothing per call and the whole point is that
  // people use it. Bounded only so it cannot be turned into a bulk extraction
  // tool for the parcel database, which took real work to assemble.
  if (await enforceRateLimit(req, res, 'check', 30, 60)) return;
  if (await enforceRateLimit(req, res, 'check', 300, 3600)) return;

  const b = req.body || {};
  const street = cap(b.street, LIMITS.address);
  const zip = cap(b.zip, 20);
  const city = cap(b.city, 120);

  /**
   * WHICH PAGE ASKED. 'check' | 'apply' | anything else -> 'unknown'.
   *
   * pages/apply.js runs this same endpoint again at the property step, for
   * somebody who has already cleared the gate on /check. Without this field the
   * two are indistinguishable and the top-of-funnel refusal rate is diluted by
   * re-checks from people who were never going to be refused -- which would
   * understate the exact number check_events was built to measure.
   *
   * Sanitised in lib/recordCheck.js rather than trusted here: it arrives in a
   * request body, so it is a value a caller controls.
   */
  const source = b.source;

  /**
   * STREET ALONE IS ENOUGH.
   *
   * This was `!street || (!zip && !city)`, and the client was changed to make ZIP
   * optional without changing it — so the form let you submit and the server sent
   * back "Street address and either ZIP or city are required." The two halves have
   * to agree, and this is the half that decides.
   *
   * ZIP became optional because it stopped being a filter: lib/dor/parcels.js now
   * treats it as a hint that narrows and never excludes, after an exact-match ZIP
   * filter was found returning "we have no record" for a parcel we hold. Requiring
   * a value we no longer depend on only blocks people.
   *
   * WHAT WE GIVE UP, STATED PLAINLY. The out-of-state branch below keys off the
   * ZIP, so a zipless query can no longer be answered "your state's window is
   * closed" before touching the database — it falls through to the roll, misses,
   * and gets the ordinary not-found copy. That is a worse answer for a Texan on a
   * page headed "Covering all 67 Florida counties", and a better one for every
   * Floridian who does not know which ZIP their county wrote down. Given who this
   * page is advertised to, that is the right way round.
   */
  if (!street) {
    // Recorded because a spike here means the FORM is broken, not the market.
    // The client and server disagreed about whether ZIP was required once
    // already, and the symptom was a button that appeared dead -- invisible from
    // this side, and it would have been visible from this side with this row.
    await recordCheckOutcome({ outcome: 'bad_input', source });
    return res.status(400).json({ error: 'Enter a street address to check.' });
  }

  try {
    // OUTSIDE FLORIDA — a coverage gap, not a missing property.
    //
    // Answered before touching the database, because the honest message is
    // different in kind: we hold a tax roll, just not theirs. Telling a Texas
    // homeowner we have no record of their property reads as "your house does
    // not exist", which is both wrong and the fastest way to lose a lead we
    // could have captured.
    /**
     * ========================================================================
     * ROUTING. THE ZIP IS A FAST PATH, NOT THE ANSWER.
     * ========================================================================
     * This branch used to be the whole of it: `if (zip && !isFloridaZip(zip))`.
     * The ZIP is optional, so a Texan who omitted it fell straight past here,
     * missed the Florida roll, and was told we have no record of their
     * property. Measured on check_events, 21 Aug - 7 Sept: 114 of ~468 checks
     * retrieved ZERO rows, which is what an address that is not on the Florida
     * roll looks like.
     *
     * A Florida ZIP still short-circuits with no network call, so the common
     * case is exactly as fast as it was. Everything else asks the Census
     * geocoder, which is authoritative, free, and already cached for 180 days
     * by pages/api/resolve-county.js.
     */
    let txCad = null;
    let txCounty = null;

    /**
     * ========================================================================
     * THE COUNTY THE CUSTOMER TOLD US, WHEN THE GEOCODER COULD NOT.
     * ========================================================================
     * Added 2 Oct 2026. Nathan: "we should ask the customer to list the county
     * when we cant determine so we can try and search again."
     *
     * The design always said this. pages/api/resolve-county.js: "If all three
     * fail the caller shows the customer a county picker rather than
     * proceeding on a guess." This caller never did, and what it did instead
     * was worse than nothing -- see the county_unresolved branch below.
     *
     * VALIDATED, NOT TRUSTED. It is a body field, so it goes through
     * coveredCadFromName, which only resolves names we actually hold a roll
     * for. An unknown or malformed county yields no cad and falls through to
     * the same unresolved answer, so this can widen nothing.
     */
    const askedCounty = cap(b.county, 120);
    const askedCad = askedCounty ? coveredCadFromName(askedCounty) : null;

    // `place` is scoped to the block below; these are the facts the answer after
    // it needs: did we fail to place this address confidently, and if the ZIP
    // centroid offered a county, which one, so we can ask rather than hunt.
    let couldNotPlace = false;
    let suggestedCounty = null;
    let suggestedCounties = [];
    const saysTexas = String(b.state || '').toUpperCase() === 'TX' || isTexasZip(zip)
      || /\b(TX|Texas)\b/i.test(`${street || ''} ${city || ''}`);

    if (!(zip && isFloridaZip(zip))) {
      let place = null;
      /*
        OUR OWN ROLL FIRST, FOR AN ADDRESS THAT SAYS IT IS IN TEXAS. 29 Dec 2026.
        A house found on exactly one roll, with its ZIP or city agreeing, is better
        evidence than a geocoder and answers in well under a second. Anything less
        certain goes to the geocoder as before, and is only ever OFFERED below.
      */
      let onRoll = null;
      if (saysTexas && !askedCad) {
        onRoll = await countiesForStreet(street, { city, zip });
        if (onRoll.confident) place = { found: true, state: 'TX', county: onRoll.counties[0], source: 'roll' };
      }
      if (!place) try {
        place = await resolveCounty({ street, city, zip });
      } catch (e) {
        // A geocoder outage must not become "your house does not exist". Fall
        // through to the Florida roll, which is what happened before this
        // branch existed and is the honest degradation.
        console.error('[check] county resolution failed:', e.message);
      }

      // The customer's answer stands in for a geocoder that could not place the
      // address -- never over one that could. A resolved county is evidence; a
      // typed one is a claim, and the claim only matters where evidence is
      // absent. findParcel still has to match the address on that district's
      // roll, so a wrong guess produces a miss rather than a wrong parcel.
      // `place.state` is the test, not `place.county`: a zip-centroid match HAS
      // a county and no state, and is exactly the case the customer was asked
      // to confirm. Their answer supersedes it. Only a confident, state-bearing
      // address match outranks what the owner told us.
      if (askedCad && !(place && place.found && place.county && place.state)) {
        place = { found: true, state: 'TX', county: askedCounty, source: 'customer' };
      }

      if (place && place.found && place.state === 'TX') {
        txCounty = place.county;
        txCad = coveredCadFromName(place.county);

        /**
         * A Texas address in a district we have not loaded. NOT `no_parcel` —
         * we never asked a roll, because we hold none for it. Naming the county
         * is deliberate: it is what tells us which district to load next.
         */
        /**
         * A TEXAS DISTRICT WE DO HOLD — and the window is shut until April.
         *
         * Not a savings check. FILING_WINDOWS.TX opens 1 April and pre-orders
         * open 1 February; today nothing can be filed, so running a verdict and
         * quoting a saving would be selling against a deadline that does not
         * exist yet. The honest answer is the date, plus the one genuinely
         * reassuring fact we have: we already hold their county's roll.
         *
         * When the window opens this branch becomes the Texas lookup —
         * findParcel({ street, cadId: txCad, zip }) into lib/tx/qualify.js. The
         * cadId that made that possible is resolved above, which was the whole
         * blocker.
         */
        if (txCad && isCovered(txCad)) {
          /**
           * THE ANSWER, THEN THE DATE — not the date instead of the answer.
           *
           * The first version of this branch returned only "the window opens
           * 1 April, leave your email". It never ran the lookup, so a Texan
           * learned nothing about their own property and we learned nothing
           * about whether they were sellable.
           *
           * The verdict does not depend on the window. § 23.23 cap loss is
           * published on the roll, so whether a protest CAN move this bill is
           * arithmetic we can do today. What the window governs is when they
           * may file, and that is stated alongside rather than instead.
           *
           * This is also the model in TX_Model_Decided: the check runs on the
           * prior year's certified roll, orders queue, and dispatch re-runs
           * against current-year values before mailing.
           */
          const w = getFilingWindowStatus('TX', null, { strict: true });
          const opens = w && w.openDate
            ? new Date(w.openDate).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
            : null;

          /**
           * `withComps` RUNS THE EVIDENCE LADDER HERE, AT STEP 1. Added 1 Oct.
           *
           * Without it this screen quoted a district-rate estimate: 2.9x low on
           * a house with a strong case, and a fabricated $441 a year on one
           * whose comparables produce nothing to ask for. Timed against
           * production it costs nothing measurable -- see the note in
           * lib/tx/lookup.js. The verdict a visitor reads is now about their
           * house rather than about their county.
           */
          const tx = await txLookupAndQualify(
            { street, cadId: txCad, zip },
            {
              issues: Array.isArray(b.issues) ? b.issues : [],
              costOverrides: b.costOverrides || {},
              withComps: true,
            },
          );

          // `outcome` is the shared funnel label; `reason` stays the Texas one,
          // because it selects the copy. See TX_REASON_TO_OUTCOME.
          //
          // `outcomeOverride` is set only by the evidence pass, for a parcel the
          // cap test passes and the comparables do not. Recording that as
          // `no_cap_differential` would bank it as a sellable lead when it is a
          // house we are about to talk someone out of filing on.
          const outcome = tx.found
            ? (tx.outcomeOverride ? txOutcomeFor(tx.outcomeOverride) : tx.outcome)
            : tx.reason;
          await recordCheckOutcome({ outcome, source, county: tx.county || txCounty });

          return res.status(200).json({
            ...tx,
            state: 'TX',
            county: tx.county || txCounty,
            // What we may promise in this county today, from the same rule the county pages use.
            offer: txCountyOffer(tx.county || txCounty),
            /**
             * The window travels with the verdict so the page never has to ask
             * a second question to know what the visitor may do next. Closed is
             * the normal state for Texas for ten months of the year, and a
             * verdict with no date attached would read as "file now".
             */
            filingWindow: {
              isOpen: !!(w && w.isOpen),
              opensOn: opens,
              rollYear: tx.parcel?.rollYear || null,
            },
          });
        }

        if (!txCad || !isCovered(txCad)) {
          await recordCheckOutcome({ outcome: 'not_covered', source, county: txCounty });
          return res.status(200).json({
            found: false,
            reason: 'not_covered',
            state: 'TX',
            county: txCounty,
            offer: txCountyOffer(txCounty),
            message: `We do not yet hold the appraisal roll for ${txCounty} County, Texas, so we cannot check this property. Tell us your email and we will let you know the moment we do.`,
          });
        }
      } else if (!place || !place.found || !place.county) {
        // Placed nowhere. Not the same as placed outside coverage -- see the
        // county_unresolved answer below, which this flag reaches.
        couldNotPlace = true;
        // The geocoder missed. If a roll we hold has this house, offer that county.
        if (!onRoll) onRoll = await countiesForStreet(street, { city, zip });
        suggestedCounties = onRoll.counties.slice(0, 4);
        suggestedCounty = suggestedCounties.length === 1 ? suggestedCounties[0] : null;
      } else if (place.found && place.county && !place.state) {
        /**
         * A ZIP-CENTROID MATCH. WE HAVE A COUNTY AND WE MUST NOT ACT ON IT ALONE.
         * ====================================================================
         * This is the branch 10312 Barron Dr, Aubrey 76227 needed and did not
         * have. resolveCounty DOES answer for it:
         *
         *     { found: true, county: 'Denton', source: 'zip-centroid',
         *       confidence: 'zip' }
         *
         * Correct, too. But the centroid path deliberately returns no `state`,
         * and the Texas branch above tests `place.state === 'TX'`, so the whole
         * answer was discarded and the address fell to the ZIP branch, which
         * reads a non-Florida ZIP as a foreign state. A Denton homeowner was
         * told their state's filing window is closed. We had the right county
         * in hand at the time.
         *
         * NOT fixed by letting a centroid stand in for an address match.
         * resolve-county.js is explicit: "It resolves the CENTROID of the ZIP,
         * not the property... some straddle a line, and county drives the
         * filing fee, the cheque payee and which government office receives the
         * petition. So the caller must have the customer CONFIRM a zip-centroid
         * result rather than accept it silently."
         *
         * This caller is the one that never did. So: carry the county forward
         * as a SUGGESTION, and ask. The owner confirms in one tap instead of
         * searching a list, and a straddled ZIP is caught by the person who
         * actually knows the answer.
         */
        couldNotPlace = true;
        suggestedCounty = place.county;
      } else if (place && place.found && place.state && place.state !== 'FL') {
        // A state we know we are not selling in today. Same answer the ZIP
        // branch gave, now reached without needing the visitor to type a ZIP.
        await recordCheckOutcome({ outcome: 'outside_coverage', source });
        return res.status(200).json({
          found: false,
          reason: 'outside_coverage',
          state: place.state,
          county: place.county,
          ...(place.state === 'GA' ? georgiaAnswer(place.county) : {
            message: 'Your state\'s season is closed right now, so we can\'t sell a kit today. Tell us your state and we\'ll email you the day reservations open, with time to spare before the deadline.',
          }),
        });
      }
    }

    /**
     * ==========================================================================
     * WE COULD NOT PLACE IT. ASK, DO NOT GUESS, AND DO NOT INVENT A REFUSAL.
     * ==========================================================================
     * Added 2 Oct 2026, from 10312 Barron Dr, Aubrey 76227 -- a real parcel on a
     * Denton roll we hold in full, 299,329 rows. The answer it got was:
     *
     *     reason:  outside_coverage
     *     message: "Your state's filing window is closed right now..."
     *
     * Both false. We cover Texas, we hold Denton, and nothing about that
     * address's state was ever established -- the geocoder simply missed, and
     * the ZIP branch below reads a non-Florida ZIP as a foreign state. A
     * homeowner in a county we serve was told we do not serve them, with no way
     * forward. That is the worst class of answer this endpoint can give: wrong,
     * confident, and terminal.
     *
     * Nathan, 2 Oct: "we are going to run into many properties that determining
     * the county is going to be difficult we will have to fall back on the
     * customer to tell us, then we can proceed and hopefully find the address
     * on the correct roll."
     *
     * So this is a first-class path, not an edge case. The customer knows their
     * county; the geocoder is the one guessing. `b.county` above feeds straight
     * back into coveredCadFromName and the roll search runs again.
     *
     * THE COUNTY LIST IS NOT SENT. The client already imports
     * LOADED_COUNTY_NAMES from lib/tx/coverage, and shipping a second copy in a
     * response body is two lists that have to agree -- the drift this codebase
     * keeps paying for.
     *
     * THE WAITLIST PATH SURVIVES. If they are genuinely outside coverage, none
     * of the offered counties is theirs, and the screen still takes their state
     * and their email. We lose no lead by asking first.
     */
    /*
      WHO GETS ASKED FOR A TEXAS COUNTY. 29 Dec 2026. This asked everyone the
      geocoder missed, Floridians and Georgians included. Now: a Georgia ZIP gets
      Georgia's answer, and an address with no ZIP and nothing Texan about it goes
      on to the Florida roll, which is what it always did before 2 Oct.
    */
    if (couldNotPlace && !askedCad && !saysTexas && !suggestedCounty && !suggestedCounties.length
        && (/^(30|31|39[89])/.test(String(zip || '')) || /\b(GA|Georgia)\b/i.test(`${street} ${city || ''}`))) {
      await recordCheckOutcome({ outcome: 'outside_coverage', source });
      return res.status(200).json({ found: false, reason: 'outside_coverage', state: 'GA', county: null, ...georgiaAnswer(null) });
    }
    const askForCounty = saysTexas || !!suggestedCounty || suggestedCounties.length > 0 || !!zip;
    if (couldNotPlace && !askedCad && askForCounty) {
      await recordCheckOutcome({ outcome: 'county_unresolved', source, county: suggestedCounty });
      return res.status(200).json({
        found: false,
        reason: 'county_unresolved',
        needsCounty: true,
        // Present when the ZIP centroid produced one. The screen pre-selects it
        // and asks for a confirmation rather than making the owner search.
        suggestedCounty,
        suggestedCounties,
        message: suggestedCounties.length
          ? 'We found this street address on the roll for '
            + `${suggestedCounties.map((c) => `${c} County`).join(' and ')}. Confirm the county and we will check it.`
          : suggestedCounty
          ? `This address looks like it is in ${suggestedCounty} County, but we worked that out `
            + 'from the ZIP code rather than the street, and some ZIPs cross a county line. '
            + 'Confirm the county and we will search that district\'s roll.'
          : 'We could not work out which county this address is in. That is usually a '
            + 'rural route, a new subdivision, or a city that crosses a county line — not a '
            + 'problem with your property. Tell us the county and we will search that '
            + 'district\'s roll directly.',
      });
    }

    if (zip && !isFloridaZip(zip)) {
      // No county: this branch answers before touching the roll, on the ZIP
      // alone. Counting these as refusals would blend "we cannot help you" into
      // "we do not cover your state" -- different problems, different fixes.
      // check_events groups it under no_answer for that reason.
      await recordCheckOutcome({ outcome: 'outside_coverage', source });
      return res.status(200).json({
        found: false,
        reason: 'outside_coverage',
        // WHAT THIS SAYS, AND WHY IT MATTERS.
        //
        // "We only cover Florida so far" reads as "we are not ready" — an
        // admission that the product is unfinished, to someone who arrived
        // wanting to buy. The true and more useful statement is about THEIR
        // deadline: every state we serve outside Florida has a filing window that
        // is currently closed, so there is nothing they could file today even
        // with a finished product in front of them.
        //
        // Same outcome, same email capture, and the reason given is a fact about
        // their county rather than a shortcoming of ours.
        message: 'Your state\'s season is closed right now, so we can\'t sell a kit today. Tell us your state and we\'ll email you the day reservations open, with time to spare before the deadline.',
      });
    }

    // Defect LABELS, not dollars. lib/dor/parcels.js prices them server-side
    // against this parcel and hands the total to qualify() as cureDollars. Empty
    // on the first visit — the owner has not been asked yet — so the first answer
    // is comps-only, exactly as before.
    const result = await lookupAndQualify(
      { street, zip, city },
      { issues: Array.isArray(b.issues) ? b.issues : [], costOverrides: b.costOverrides || {} }
    );

    if (!result.found) {
      /**
       * 'no_parcel' or 'ambiguous', from lib/dor/parcels.js.
       *
       * Worth separating in the panel: no_parcel is a coverage or data problem
       * we can fix by loading a roll, and ambiguous is a UI problem -- the
       * address matched several parcels and the visitor has to pick. A rising
       * ambiguous count is people being asked a question they may not answer,
       * which looks identical to disinterest from every other angle.
       */
      /*
        COUNTY AND NEAR-MISS COUNT ON A MISS. 26 Aug 2026.

        These rows were written with neither, so the 26 Aug reading -- 7 near
        misses and 9 ambiguous in one day -- could be counted and not investigated:
        every one came back `county: null`, because this call did not pass one.

        `no_parcel` still records null, correctly: nothing was retrieved, so there
        is nothing to read a county off. The other two carry the county the ROLL
        gave for the rows it returned. Diagnostic only; it never reaches a petition.

        nearMisses is the size of the rejected candidate set. "Our matcher turned
        down 1 row" and "our matcher turned down 40" are different bugs and were
        being recorded as the same row.
      */
      await recordCheckOutcome({
        outcome: result.reason || 'no_parcel',
        source,
        county: result.county || null,
        nearMisses: result.nearMisses,
      });
      return res.status(200).json({
        found: false,
        // Inside Florida but no parcel. Could be a county we have not loaded, or
        // genuine new construction. We cannot tell which without the county, and
        // the county comes from a geocoder we are not calling here — so the
        // message covers both rather than asserting either.
        reason: result.reason,
        candidates: result.candidates || null,
        message: result.message,
        coveredCounties: result.reason === 'no_parcel' ? LOADED_COUNTY_NAMES : undefined,
      });
    }

    const { parcel, savings } = result;

    /**
     * THE ROW THIS WHOLE TABLE WAS BUILT FOR.
     *
     * savings.reason is the finding: 'cap_absorbs_everything' is the Save Our
     * Homes wall, 'saving_below_cost' is the appeal that wins and still leaves
     * the owner out of pocket, 'needs_condition_case' is the one that is NOT a
     * refusal and must not be counted as one, and 'clearable' /
     * 'no_cap_differential' are the sellable population.
     *
     * requiredCutPct is stored because it separates two refused populations that
     * look identical in a count: one sitting 8% below the cap, who a soft market
     * rescues and who are worth holding an email address for, and one sitting
     * 60% below, who never become customers under any conditions. That
     * distinction is the difference between a waitlist and a dead list.
     */
    await recordCheckOutcome({
      outcome: savings.reason,
      source,
      county: countyName(parcel),
      requiredCutPct: savings.requiredCutPct,
    });

    return res.status(200).json({
      found: true,
      parcel,

      eligible: savings.eligible,
      // NOT eligible, but NOT a refusal either: comparable sales alone fall short
      // while a documented cost to cure would clear the cap. 688,497 Florida homes
      // sit in this band. The UI must route these to the condition step rather
      // than dead-ending them. See lib/dor/qualify.js, 7 Aug 2026.
      rescuable: savings.rescuable === true,
      // The question, kept apart from the finding so the UI can emphasise it.
      conditionPrompt: savings.conditionPrompt || null,
      confidence: savings.confidence || null,
      reason: savings.reason,

      // FACTS — arithmetic on the county's own published roll. The homeowner can
      // check every one of these against their TRIM notice, which is precisely
      // why we lead with them.
      facts: {
        justValue: parcel.justValue,
        cappedAt: savings.breakEven,
        differential: savings.differential,
        requiredReductionPct: savings.requiredCutPct != null
          ? Math.round(savings.requiredCutPct * 1000) / 10
          : null,
        statement: savings.breakEvenStatement,
      },

      // ESTIMATES — must be presented as estimates. See millageIsEstimated.
      estimates: savings.scenarios
        ? {
            conservative: savings.scenarios.conservative?.dollarsSaved ?? null,
            likely: savings.scenarios.likely?.dollarsSaved ?? null,
            optimistic: savings.scenarios.optimistic?.dollarsSaved ?? null,
            // What reduction each figure assumes, so the screen can say "at a 15%
            // reduction" instead of an adjective. A saving with no stated
            // assumption behind it is a number the customer cannot check.
            pcts: savings.scenarioPcts || null,
            millageIsEstimated: true,
            millageUsed: DEFAULT_MILLAGE,
          }
        : null,

      // Present when we are declining. Shown verbatim — it is the most valuable
      // thing on the page for the ~42% who cannot win.
      message: savings.message || null,
      // Present on long-odds cases we WILL take. Must appear before checkout so
      // nobody is surprised by the shape of what they bought.
      disclosure: savings.disclosure || null,

      /**
       * ========================================================================
       * CAN WE ACTUALLY FILE IN THIS COUNTY? ANSWERED HERE, SERVER-SIDE.
       * ========================================================================
       * Added 23 Aug 2026. Until today /check said "an appeal could lower your
       * bill", showed a gold "Get started" button, and only three screens later —
       * after the customer had picked their defects and priced them — did
       * applyResolvedCounty discover this was one of the 8 counties with no
       * confirmed VAB mailing address, or one of the 3 whose fee is still a guess.
       * The refusal was correct and it was in the wrong place.
       *
       * ANSWERED HERE RATHER THAN ON THE PAGE because canFileInFlCounty() reads
       * lib/flVabAddresses.js, and importing that into a component ships all 67 VAB
       * street addresses, phone notes and source URLs into the browser bundle to
       * render one boolean. lib/serviceCoverage.js carries a header saying so.
       *
       * NOT A MONEY GATE. /api/checkout and /api/send-letter both re-test these two
       * conditions, and they are the ones that can stop a card being charged or a
       * cheque being cut. This exists so the customer is told before they do the
       * work — not instead of those.
       *
       * `countyBlockedReason` separates the two refusals because they are different
       * promises: an unconfirmed address is waiting on a phone call, an unconfirmed
       * fee is waiting on a county board meeting. cron/notify-waitlist re-tests both
       * daily and writes to these people only while there is still time to file.
       *
       * null means the county could not be derived from the parcel, and the page
       * must assert nothing either way — the funnel still resolves it later.
       */
      // What the owner's documented repairs contributed, as used. Null on the
      // first pass, when nobody has been asked yet.
      cure: result.cure || null,

      county: countyName(parcel) || null,
      countyFilable: countyName(parcel) ? canFileInFlCounty(countyName(parcel)) : null,
      countyBlockedReason: (() => {
        const c = countyName(parcel);
        if (!c || canFileInFlCounty(c)) return null;
        return isFlCountySupported(c) ? 'fee' : 'address';
      })(),

      checkedAt: new Date().toISOString(),
    });

  } catch (err) {
    console.error('[check] error:', err);
    /**
     * A 500 is a funnel outcome too, and the one most likely to be mistaken for
     * disinterest. Somebody whose lookup threw sees a generic error and leaves;
     * from every other vantage point that is indistinguishable from a visitor
     * who typed nothing. This is also not hypothetical here -- generate-dr486.js
     * once carried a model ID the account may not have had, which would have
     * 500'd the Florida funnel at lookup 100% of the time with no counter
     * anywhere that would have shown it.
     *
     * Wrapped rather than awaited bare: if the handler is already failing, a
     * failure inside the recorder must not replace a 500 with an unhandled
     * rejection.
     */
    try { await recordCheckOutcome({ outcome: 'error', source }); } catch { /* never mask the original */ }
    return res.status(500).json({ error: 'Internal server error' });
  }
}
