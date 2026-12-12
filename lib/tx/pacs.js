/**
 * ============================================================================
 * PACS APPRAISAL EXPORT — record parsing
 * ============================================================================
 * Harris Govern PACS (formerly True Automation) is the CAMA system behind
 * roughly two-thirds of Texas appraisal districts. Its export is a set of
 * fixed-width text files with a versioned, published layout, so ONE parser
 * covers Travis, Tarrant, Bexar, Denton, Nueces, Bell, Hays, Cameron, Jefferson,
 * Brazoria, Galveston, Kaufman, Wichita, Taylor, Grayson, Angelina, Guadalupe,
 * Johnson, Victoria and a long tail of smaller districts.
 *
 * Offsets below were extracted from "Appraisal Export Layout - 8.0.34.xlsx" and
 * then VERIFIED AGAINST REAL BYTES from the Nueces 2026 certified export — not
 * taken on trust from the spreadsheet. That distinction mattered: Nueces
 * publishes the 8.0.33 layout on its own website while shipping 8.0.34 data, and
 * building against the published document would have been one version wrong
 * across 9,714 columns.
 *
 * ============================================================================
 * THE NAMING TRAP — READ THIS BEFORE TOUCHING ANY VALUE FIELD
 * ============================================================================
 * PACS and the Texas Tax Code use the word "appraised" for OPPOSITE things.
 *
 *   Tax Code § 1.04 :  market value -> appraised value (AFTER cap) -> assessed
 *   PACS export     :  appraised_val (BEFORE cap)      -> assessed_val (AFTER)
 *
 * So the district's `appraised_val` is our MARKET figure, and its `assessed_val`
 * is the Tax Code's APPRAISED value — the number § 41.43(b)(3) compares. Mapping
 * these by name would invert the qualification gate silently and sell protests to
 * exactly the homeowners who cannot benefit.
 *
 * Translation happens HERE, once. Everything downstream speaks Tax Code.
 *
 * ============================================================================
 * THE ARITHMETIC INVARIANT
 * ============================================================================
 *   assessed_val = appraised_val - ten_percent_cap - nhs_cap_loss
 *
 * Verified true for 19,198 of 19,198 category-A records in the Nueces 2026 roll.
 * 555 rows initially looked wrong and every one was explained by nhs_cap_loss.
 *
 * This is not trivia — it is a free self-check on the offsets. If a district's
 * file parses but the invariant fails, the offsets are wrong for that file and
 * the loader must refuse rather than write plausible nonsense into the table.
 */

/** Field positions are 1-indexed and inclusive, exactly as the layout states. */
const F = (start, end) => ({ start: start - 1, end });

export const APPRAISAL_INFO = {
  recordLength: 9714,
  /**
   * 8.0.33 RECORDS ARE 9,922 BYTES, NOT 9,714 — AND EVERY FIELD BELOW IS STILL
   * AT THE SAME OFFSET.
   *
   * Tarrant's export is layout 8.0.33 and every one of its 1,404,499 rows was
   * counted "ragged" against the 8.0.34 length. It parsed correctly anyway,
   * because the two layouts are byte-identical up to 9,372 and 8.0.33 only
   * carves names out of regions 8.0.34 leaves as `filler` (ownership_pct,
   * mineral_lease_id) before running 208 bytes longer.
   *
   * A ragged counter that reports 100% on a healthy file is worse than none:
   * the next district with genuinely misaligned records reports 100% too, and
   * nobody looks. Hence a set of known-good lengths rather than one number.
   */
  recordLengths: new Set([9714, 9922]),
  /** Owner's share of the property, 8.0.33 only. See OWNER ROWS in load.mjs. */
  ownership_pct:      F(4022, 4027),
  prop_id:            F(1, 12),
  prop_type_cd:       F(13, 17),      // R = real, P = business personal, MN = mineral
  prop_val_yr:        F(18, 22),
  sup_num:            F(23, 34),
  geo_id:             F(547, 596),
  situs_street_prefx: F(1040, 1049),
  situs_street:       F(1050, 1099),
  situs_street_sufx:  F(1100, 1109),
  situs_city:         F(1110, 1139),
  situs_zip:          F(1140, 1149),
  legal_acreage:      F(1660, 1675),
  abs_subdv_cd:       F(1676, 1685),
  hood_cd:            F(1686, 1695),  // THE comp-selection key. See selectComps.
  land_hstd_val:      F(1796, 1810),
  land_non_hstd_val:  F(1811, 1825),
  imprv_hstd_val:     F(1826, 1840),
  imprv_non_hstd_val: F(1841, 1855),
  appraised_val:      F(1916, 1930),  // PACS name. This is our MARKET value.
  ten_percent_cap:    F(1931, 1945),  // § 23.23 homestead cap adjustment
  hs_exempt:          F(2609, 2609),  // 'T' = the property has the homestead exemption
  assessed_val:       F(1946, 1960),  // PACS name. This is Tax Code APPRAISED.
  arb_protest_flag:   F(1981, 1981),
  imprv_state_cd:     F(2732, 2741),
  land_state_cd:      F(2742, 2751),
  market_value:       F(4214, 4227),
  situs_num:          F(4460, 4474),
  nhs_cap_loss:       F(9068, 9082),  // § 23.231 circuit breaker. Expires 31 Dec 2026.
};

export const IMPROVEMENT_DETAIL = {
  recordLength: 622,
  prop_id:       F(1, 12),
  prop_val_yr:   F(13, 16),
  imprv_det_type_cd: F(41, 50),
  imprv_det_type_desc: F(51, 75),
  imprv_det_class_cd: F(76, 85),
  yr_built:      F(86, 89),
  imprv_det_area: F(94, 108),
};

export const LAND_DETAIL = {
  recordLength: 199,
  prop_id:          F(1, 12),
  prop_val_yr:      F(13, 16),
  state_cd:         F(64, 68),
  land_seg_homesite: F(69, 69),
  size_acres:       F(70, 83),
  size_square_feet: F(84, 97),
};

export const HEADER = {
  run_datetime:   F(1, 16),
  description:    F(17, 56),
  appraisal_year: F(57, 60),
  pacs_version:   F(165, 174),
  export_version: F(175, 184),
};

/**
 * Improvement-detail type codes that ARE living area.
 *
 * From the Nueces roll, the most common codes are MA (MAIN AREA, 9,360),
 * CPO (COVERED PORCH), STG (STORAGE), CPAT (COVERED PATIO), AG (ATTACHED
 * GARAGE), CP (CARPORT), MA2 (MAIN AREA SECOND FLOOR).
 *
 * Only the MAIN AREA codes count. A porch, a garage and a storage shed are
 * improvements with area, and none of them is living space — summing them all
 * would inflate a 1,800 sq ft house to 2,600 and then compare it against
 * neighbours measured the same wrong way. The error partly cancels, which is
 * worse than if it did not: it produces a comp set that looks reasonable and is
 * quietly measuring the wrong thing.
 *
 * Districts name these codes themselves, so this list is a starting set and the
 * loader reports any unmatched code that carries significant area.
 */
/**
 * Which improvement segments count as LIVING AREA.
 *
 * ============================================================================
 * MATCH ON THE DESCRIPTION, NOT THE CODE. The codes are district-specific.
 * ============================================================================
 * The first version of this used a code list, which worked for Nueces and then
 * failed completely on the second district tried. Real codes for the same
 * concept, from five counties:
 *
 *   Nueces     MA   "MAIN AREA"          MA2 "MAIN AREA SECOND FLOOR"
 *   Taylor     MA   "MAIN AREA"
 *   Wichita    LV   "LIVING AREA"        (and MA "Main Area", mixed case, for some)
 *   Kaufman    LA   "LIVING AREA"
 *   Jefferson  HSE  "HOUSE"              SEC "SECOND STORY"
 *
 * A code list tuned on one county silently produced ZERO living area for 42,249
 * of 42,249 Wichita parcels. Nothing errored. The loader's "no living area on
 * file: 100.0%" line is the only reason it surfaced — which is exactly why that
 * line exists, and why it prints on every run rather than only on failure.
 *
 * Descriptions are free text set by each district, so this is still not perfect.
 * It is merely far better than codes, and the loader reports every unmatched
 * description carrying real area so new phrasings surface loudly instead of
 * quietly becoming zeroes.
 *
 * EXCLUDE IS CHECKED FIRST AND DELIBERATELY. Kaufman has "COMMERCIAL MAIN";
 * a pool house is not living space; an attached garage has area and is not a
 * room. When the two patterns disagree, the safe answer is to leave the area
 * out — undercounting a comp's size is recoverable, silently inflating every
 * house by its garage is not.
 */
/**
 * UNCONDITIONED SPACE IS NOT LIVING AREA, WHATEVER ELSE THE DESCRIPTION SAYS.
 * Added 7 Sept 2026 so that ADDITION (below) cannot sweep in El Paso's
 * M- "ADDITION (NO HEAT OR AIR)", which the district itself values at $62.45/sqft
 * against $97.37 for MAIN AREA. Exclude is tested first, so this wins.
 * Only "NO HEAT" is observed in a real file; UNHEATED and UNFINISHED are the same
 * concept in other wording and exclusion is the safe direction.
 */
// 'ENCLOSED ROOM' is Tarrant's, and it has to be excluded BY NAME because the
// bare word ENCLOSED is an INCLUDE below: El Paso's ME "ENCLOSED" is 101% of
// main area and genuinely is living space, while Tarrant's "Enclosed Room" is
// 40% and is not. Same word, opposite meaning, so the two-word phrase is the
// only thing that separates them. This was counting 1,109 Tarrant segments as
// living area before the district's own $/sqft was checked.
//
// 'OUTDOOR' is Jefferson's, added 20 Sept 2026 for the same reason. Its
// OLA "OUTDOOR LIVING AREA" (733 segments, avg 155 sqft) matches the
// 'LIVING AREA' include below word for word and has been counted as living
// space since that pattern was written. A covered outdoor slab is not a room.
// Nothing legitimate is lost: the only other OUTDOOR descriptions in any
// export held are Kaufman's OUTDOOR KITCHEN and OUTDOOR FIREPLACE.
//
// 'DET. BONUS' is El Paso's, and it is the SECOND case of the same word meaning
// opposite things in two districts. Denton's BR "Bonus Room" is $128.40/sqft,
// 109% of its own main area, and is living space. El Paso's BR "DET. BONUS ROOM"
// is $28.10/sqft, 28% of its own main area, and is a casita in the yard. The
// phrase 'BONUS ROO' below would have swept 1,217 El Paso segments across 1,117
// properties into living area, 92 of which currently have no living area at all,
// so this exclude is what makes that include safe.
// Only the detached form is excluded. El Paso abbreviates it 'DET.'; every other
// export held spells 'DETACHED' out and uses it for garages, carports and
// storage, which the GARAGE / CARPORT / STORAGE excludes already catch. Denton's
// DL "Detached Living" ($95.47, 81% of main) is deliberately NOT caught: the
// word 'detached' is not the discriminator, the district's own rate is.
// 'HVAC' and 'SOLAR' are Travis's, added 3 Oct 2026. Its 095 "HVAC RESIDENTIAL"
// (345,106 segments, avg 2,165 sqft, $2.00/sqft) and 411 "SOLAR DEVICES
// RESIDENTIAL" (24,647) both match '\bRESID' below. HVAC carries the conditioned
// area of the whole house, so counting it alongside the floors double-counts every
// home; before this exclude it was the ONLY thing giving Travis any living area.
// Neither is a room in any district.
// 'SKIRT' is Montgomery's, added 3 Oct 2026. SM4 "Skirting/mh" (8,751
// segments, avg 346 sqft, $1.33/sqft against $15.27 for MAMH1 Mobile Home
// Single) matched '\bMH\b' and was adding the skirting round a mobile home to
// its living area - about a third on top of a single-wide. Skirting is a trim
// panel, not a room, in any district.
// 'BOAT' and 'APPENDAGE', added 3 Oct 2026. Guadalupe's BH "BOAT HOUSE"
// (1,346 segments) matched '\bHOUSE\b'; Grayson's MH "MOBILE HOME APPENDAGES"
// (12,463 segments, $9.74/sqft against $39.06 for its LVM living area) matched
// 'MOBILE HOME' and the MH code - they are the porches and decks bolted to a
// mobile home. Checked against every export held: no BOAT or APPENDAGE
// segment anywhere else was being counted, so nothing already loaded moves.
// 'OFP' is Brazoria's, added 4 Oct 2026. SM7 "OFP DWELLING TYPE (MH)" (6,294
// segments, $5.57/sqft against $11.00 for MAMH1) is an open frame porch on a
// mobile home and matched '\bMH\b'. OFP is the open-frame-porch abbreviation in
// every district that uses it; no OFP segment was counted anywhere else.
// GREEN / WELL / PUMP HOUSE, added 4 Oct 2026. '\bHOUSE\b' below matched
// outbuildings written as two words: Hays WEHS "Well House 10% Of Base", PUMP
// HOUSE, GREEN HOUSE; and greenhouses already loaded - Cameron GH1-3 "GREEN
// HOUSE 1" (146 segments), Guadalupe GRN "GREEN HOUSE RESIDENTIAL" (66), Brazoria
// GH1-3 (258). Every one-word GREENHOUSE was already excluded. GUEST HOUSE stays
// living (name governs, as for LIVING QUARTERS).
// 'COVER' is Angelina's, added 4 Oct 2026: SM8/SM9 "WOOD MH COVER" / "METAL MH
// COVER" (243 segments, avg ~1,250 sqft, $1.54-$2.32/sqft) are roofs over a
// mobile home and matched '\bMH\b'. Every other COVER description held
// (Tarrant Boat Dock Cover, Nueces KENNEL COVER) was already uncounted.
const LIVING_EXCLUDE = /\bCOVER\b|\b(?:GREEN|WELL|PUMP) ?HOUSE\b|\bHVAC\b|SOLAR|SKIRT|\bBOAT\b|APPENDAGE|\bOFP\b|DET\..*BONUS|DETACHED BONUS|\bOUTDOOR\b|ENCLOSED ROOM|NO HEAT|UNHEATED|UNFINISHED|GARAGE|CARPORT|\bPORCH\b|PATIO|STORAGE|UTILITY|OUT ?BUILDING|OUTBLDG|CANOPY|\bDECK\b|BALCONY|CONCRETE|ASPHALT|PAVING|\bPAV|POOL|SHED|BARN|FENCE|COMMERCIAL|OFFICE|WAREHOUSE|GREENHOUSE|CARPT|AWNING|\bSLAB\b/i;

const LIVING_INCLUDE = new RegExp([
  'MAIN AREA', 'LIVING AREA',
  // TRUNCATION. The description field is char(25) and districts overflow it, so
  // "2nd structure/living quarters" arrives as "2nd structure/living quar".
  // Matching on whole words at the END of a description is therefore unsafe;
  // match the stem. Wichita cost 295 parcels to this alone.
  'LIVING QUAR',
  // ADDITIONS AND ENCLOSED ROOMS ARE LIVING SPACE, AND THE DISTRICT SAYS SO.
  // Added 7 Sept 2026 from imprv_det_val / imprv_det_area across five districts.
  // Value per square foot is the district's own statement of what a segment is:
  //
  //   El Paso   MA  MAIN AREA               $97.37   <- the reference
  //             ME  ENCLOSED                $98.77   101% of main  -> living
  //             M+  ADDITION                $92.55    95% of main  -> living
  //             ME- ENCLOSED                $70.73    73%          -> living
  //             M-  ADDITION (NO HEAT/AIR)  $62.45   blocked above -> not
  //             G   GARAGE                  $55.73    57%          -> not
  //             O   OPEN PORCH              $25.04    26%          -> not
  //   Kaufman   LA  LIVING AREA             $99.43
  //             ADNA Addition, Average      $76.14    77% of main  -> living
  //
  // 62,385 El Paso properties (~21%) carry one, averaging 579 sqft against a
  // ~1,900 sqft main area. Every one of them ALSO has a main-area segment, so
  // this was never a zeroing bug — it was a 30% size understatement on a fifth
  // of the county, which biases the subject and the comps in opposite directions.
  //
  // SAFE ACROSS DISTRICTS BECAUSE EXCLUDE IS TESTED FIRST. Jefferson's
  // ENP "ENCLOSED PORCH/PATIO" ($18.73) and Wichita's PEP "ENCLOSED PORCH"
  // ($35.51) are genuinely not living space, and both are caught by the existing
  // PORCH / PATIO excludes before these patterns are ever reached. Verified
  // against Nueces, Jefferson, Kaufman, Taylor and Wichita exports, not just the
  // district that prompted the change.
  'ADDITION', 'ENCLOSED',
  // DENTON, added 20 Sept 2026. Same measurement, the district's own numbers
  // (imprv_det_val / imprv_det_area, segments >400 sqft):
  //
  //   MA  Main Area                 $117.91   <- the reference, avg 1,902 sqft
  //   BR  Bonus Room                $128.40   109% of main  -> living
  //   MA2 Second Floor              $115.77    98%          -> living already
  //   BH  Bath House / Pool House   $109.70    93%          -> not, see below
  //   DL  Detached Living            $95.47    81%          -> living
  //   AA  Attached Addition          $80.28    68%          -> living already
  //   EG  Enclosed Garage            $64.36    55%          -> not
  //   AG  Attached Garage            $51.57    44%          -> not
  //
  // BR is 48,355 segments on a 381,106-row export and NOTHING caught it: the
  // code is not in LIVING_AREA_CODES and 'Bonus Room' matches no pattern here.
  // Denton values it higher per square foot than its own main area.
  //
  // Matched on the stem 'BONUS ROO' for the char(25) truncation reason given
  // above. Wichita's AGBR "ATTACHED GARAGE/BONUS ROO" is the one description
  // in any export where that stem is NOT living area ($21.50, 6 segments), and
  // GARAGE excludes it before this line is reached.
  'BONUS ROO',
  // '\bLIVING\b' catches DL "Detached Living", which 'LIVING AREA' and
  // 'LIVING QUAR' both miss. Leaving it out understates living area, which
  // inflates the subject's $/sqft and biases towards filing a weak case — the
  // direction the Tarrant block below warns about. Every LIVING description in
  // the seven exports held was measured before widening this: the only one that
  // is not living space is Jefferson's OUTDOOR LIVING AREA, now excluded above.
  '\\bLIVING\\b',
  // ABBREVIATION. Wichita writes the dwelling as "1.5 STORY LV" and "2 STORY LV"
  // — LV for living — under codes LV15, LV20 and LVS. 5,583 parcels, every one
  // of them a house, none matching a spelled-out pattern.
  '\\bLV\\b', '\\bLIV\\b',
  '\\bDWELLING\\b', '\\bRESIDENCE\\b', '\\bRESID',
  'MOBILE HOME', 'MANUFACTURED HOME', '\\bMH\\b',
  // Liberty, 4 Oct 2026: RM1 "STANDARD M HOME" ($23.63, 13,534 segments),
  // RM2 "DOUBLE-WIDE M HOME", RM3 "TRIPLE-WIDE M HOME" - the mobile home itself.
  '\\bM HOME\\b',
  'SECOND STORY', 'SECOND FLOOR', 'UPPER STORY', 'UPPER FLOOR', '2ND STORY',
  '\\bHOUSE\\b', '\\bMAIN\\b',
  // TRAVIS, added 3 Oct 2026. It names the dwelling by storey and nothing else
  // matched it. District's own rate (imprv_det_val / imprv_det_area, >200 sqft):
  //
  //   1ST  1st Floor     $107.80   <- the reference, 438,314 segments
  //   2ND  2nd Floor     $111.05   103%   177,043 segments
  //   3RD  3rd Floor     $163.93   152%     7,816
  //   1/2  Half Floor     $63.94    59%     3,888 -> living: a storey of the house
  //                                                by name; leaving it out
  //                                                understates, the wrong way
  //   041  GARAGE ATT 1ST F  $30.99         -> GARAGE excludes first
  //   011  PORCH OPEN 1ST F  $24.33         -> PORCH excludes first
  '\\b(1ST|2ND|3RD|4TH) FLOOR\\b', '\\bHALF FLOOR\\b',
  // VICTORIA, added 4 Oct 2026. The dwelling is described by storey count and
  // nothing else: MA_1 "1 STORY" ($80.81, 25,270 segments - the main house in
  // most of the county), MA_1.5 "1 1/2 STORY" ($78.71), MA_2 "2 STORY" ($90.04),
  // against MA "MAIN AREA" at $41.75. ANCHORED to the whole description so
  // "1 STORY FRAME ADDITION" / "COMMERCIAL 2ND STORY" are decided elsewhere.
  '^\\d[\\d ./]*\\s+STORY$',
].join('|'), 'i');

/**
 * Fallback for the rare district that ships a blank description.
 *
 * A CODE HERE MATCHES IN EVERY DISTRICT, INCLUDING ONES WHOSE EXPORT WE HAVE
 * NEVER SEEN, so only codes that can mean nothing else belong here. Denton's
 * BR is a bonus room valued above its own main area; Nueces's BR is a BOAT
 * RAMP. Same two letters, and only the description separates them, which is
 * why BR is matched as 'BONUS ROO' in LIVING_INCLUDE above and is deliberately
 * absent from this set. scripts/verify-tx-pacs.mjs asserts it stays absent.
 */
export const LIVING_AREA_CODES = new Set([
  'MA', 'MA2', 'MA3', 'LV', 'LVS', 'LA', 'HSE', 'SEC', 'MH', 'LQ', 'DWL', 'RES',

  // TARRANT, added 9 Sept 2026. Its dwelling code is RESMAIN, and NOTHING above
  // caught it — 99.1% of 1.4M parcels loaded with no living area at all. Note
  // why the description rule missed it too: LIVING_INCLUDE carries '\bMAIN\b',
  // but "ResMain" has no word boundary before "Main", so it never matched.
  //
  // The other two are the same call the El Paso block below documents, made on
  // Tarrant's own numbers (imprv_det_val / imprv_det_area, segments >200 sqft):
  //
  //   ResMain     ResMain            $86.23   <- the reference, avg 1,406 sqft
  //   ResAddn     ResAddn            $92.19   107% of main  -> living
  //   ResConvGar  ResConvGar         $76.19    88%          -> living
  //   ResS        Studio             $63.38    73%          -> LEFT OUT, see below
  //   ResER       Enclosed Room      $34.41    40%          -> not
  //   ResEP       Enclosed Porch     $30.28    35%          -> not (PORCH excluded)
  //   ResDG       Detached Garage    $32.41    38%          -> not
  //   ResG        Garage             $32.03    37%          -> not
  //
  // ResS "Studio" (4,376 segments) is deliberately NOT here. At 73% it sits
  // exactly where El Paso's ME- ENCLOSED was included, but a "studio" may be a
  // detached art studio rather than living quarters and the name does not say.
  // Leaving it out UNDERSTATES living area, which inflates the subject's $/sqft
  // and biases towards filing — the wrong direction. Worth resolving by checking
  // whether ResS ever appears on a parcel with no ResMain segment.
  //
  // DENTON'S BH "Bath House / Pool House" (580 segments) is the same open
  // question in another district: 93% of main area by Denton's own valuation,
  // but POOL excludes it and that exclude is load-bearing elsewhere (Wichita's
  // RCAB "CABANA - POOL HOUSE" is 74%). 580 segments on 381,106 rows, in the
  // understating direction, so it is logged rather than changed.
  'RESMAIN', 'RESADDN', 'RESCONVGAR',

  // POTTER-RANDALL, added 12 Dec 2026. Its dwelling code is BAS "BASE", the
  // Marshall & Swift name for a home's main living area. Without it 91.9% of
  // Potter and 89.2% of Randall parcels loaded with no living area (43,810 BAS
  // segments over 400 sqft in Potter alone). Matched on the CODE only: the bare
  // word "BASE" as a description is too generic to put in LIVING_INCLUDE.
  'BAS',
]);

/**
 * @returns true if this improvement-detail segment is living space.
 */
export function isLivingArea(typeCode, description) {
  const d = (description || '').trim();
  const c = (typeCode || '').trim().toUpperCase();

  // Exclude always wins. A description that says GARAGE is a garage no matter
  // what its code looks like.
  if (d && LIVING_EXCLUDE.test(d)) return false;
  if (d && LIVING_INCLUDE.test(d)) return true;

  // Code as a SECOND signal, not merely a fallback for a blank description.
  // Districts number their variants — LV15, LV20, MA2, MA3 — so compare on the
  // alphabetic stem. This was originally only consulted when the description was
  // empty, which meant a description that simply used unfamiliar wording fell
  // through to "not living area" and silently zeroed the parcel's size.
  // '.' too: Victoria writes MA1.5 with no description, whose stem is MA.
  const stem = c.replace(/[0-9.]+$/, '');
  return LIVING_AREA_CODES.has(c) || LIVING_AREA_CODES.has(stem);
}

/** Comptroller State Property Classification: category A is single-family. */
export function stateCategory(code) {
  const c = (code || '').trim().toUpperCase();
  return c ? c[0] : null;
}

const slice = (line, f) => line.slice(f.start, f.end);

/** Homestead from the hs_exempt flag; the value-bucket rule only when the flag is blank. */
function hsFlag(line) {
  const f = (slice(line, APPRAISAL_INFO.hs_exempt) || '').trim().toUpperCase();
  if (f === 'T') return true;
  if (f === 'F') return false;
  return ((num(line, APPRAISAL_INFO.land_hstd_val) ?? 0) + (num(line, APPRAISAL_INFO.imprv_hstd_val) ?? 0)) > 0;
}
export const text = (line, f) => slice(line, f).trim() || null;

/** Fixed-width numerics are space- or zero-padded; empty means null, not 0. */
export function num(line, f) {
  const raw = slice(line, f).trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function flag(line, f) {
  const v = slice(line, f).trim().toUpperCase();
  if (v === 'T' || v === 'Y') return true;
  if (v === 'F' || v === 'N') return false;
  return null;
}

/**
 * Parse one APPRAISAL_INFO record into Tax Code vocabulary.
 * Returns null for records this product does not serve.
 */
export function parseProperty(line, { residentialOnly = true } = {}) {
  if (line.length < APPRAISAL_INFO.recordLength - 1) return null;

  const propType = text(line, APPRAISAL_INFO.prop_type_cd);
  if (propType !== 'R') return { __excluded: 'not_real_property' };

  // State code lives on the improvement, or on the land for vacant parcels.
  const stateCd = text(line, APPRAISAL_INFO.imprv_state_cd)
               || text(line, APPRAISAL_INFO.land_state_cd);

  // RESIDENTIAL-ONLY IS A COMPLIANCE BOUNDARY, NOT A PREFERENCE.
  // Occ. Code § 1152.002(a)(8) exempts us from TDLR registration only while
  // services are limited to "farms, ranches, or single-family residences". One
  // commercial account voids the exemption for the entire business, so the
  // filter belongs in the pipeline and not only in the funnel.
  //
  // Category A is the Comptroller's own "SINGLE FAMILY RESIDENCE" class — the
  // Nueces code file labels A1 through A6 that way in its own words, which is a
  // far better line to draw than a hand-picked list of subcodes.
  if (residentialOnly && stateCategory(stateCd) !== 'A') {
    return { __excluded: 'not_residential' };
  }

  const marketFromPacsAppraised = num(line, APPRAISAL_INFO.appraised_val);
  const cappedAppraised         = num(line, APPRAISAL_INFO.assessed_val);
  const homesteadCap            = num(line, APPRAISAL_INFO.ten_percent_cap) ?? 0;
  const nhsCap                  = num(line, APPRAISAL_INFO.nhs_cap_loss) ?? 0;

  const situs = [
    text(line, APPRAISAL_INFO.situs_num),
    text(line, APPRAISAL_INFO.situs_street_prefx),
    text(line, APPRAISAL_INFO.situs_street),
    text(line, APPRAISAL_INFO.situs_street_sufx),
  ].filter(Boolean).join(' ') || null;

  return {
    account_number: text(line, APPRAISAL_INFO.prop_id),
    tax_year:       num(line, APPRAISAL_INFO.prop_val_yr),
    geo_id:         text(line, APPRAISAL_INFO.geo_id),

    // Tax Code vocabulary from here down. See the header note.
    market_value:      num(line, APPRAISAL_INFO.market_value) ?? marketFromPacsAppraised,
    appraised_value:   cappedAppraised,
    homestead_cap_loss: homesteadCap,
    nhs_cap_loss:      nhsCap,

    land_value: (num(line, APPRAISAL_INFO.land_hstd_val) ?? 0)
              + (num(line, APPRAISAL_INFO.land_non_hstd_val) ?? 0),
    improvement_value: (num(line, APPRAISAL_INFO.imprv_hstd_val) ?? 0)
                     + (num(line, APPRAISAL_INFO.imprv_non_hstd_val) ?? 0),

    // A homestead exemption is what makes § 23.23 apply. The export's own
    // hs_exempt flag ('T'/'F', col 2609) says so directly. 12 Dec 2026: the
    // old rule (a non-zero homestead value bucket) marked 99% of Ellis, Potter
    // and Randall homes as homesteads, because those districts put all
    // residential value in the "homestead" buckets. The bucket rule is kept only
    // as the fallback for a file whose flag column is blank.
    has_homestead: hsFlag(line),

    neighborhood_code: text(line, APPRAISAL_INFO.hood_cd),
    abs_subdv_cd:      text(line, APPRAISAL_INFO.abs_subdv_cd),
    state_class_code:  stateCd,
    land_size_acres:   num(line, APPRAISAL_INFO.legal_acreage),

    situs_street: situs,
    situs_city:   text(line, APPRAISAL_INFO.situs_city),
    situs_zip:    (text(line, APPRAISAL_INFO.situs_zip) || '').slice(0, 5) || null,

    arb_protest_flag: flag(line, APPRAISAL_INFO.arb_protest_flag),

    // Carried only so the loader can assert the invariant. Not stored.
    __pacs_appraised: marketFromPacsAppraised,
  };
}

/**
 * The invariant. Returns null when it holds, or a description when it does not.
 * A file that parses but fails this has wrong offsets, and wrong offsets that
 * produce plausible numbers are the most dangerous outcome available here.
 */
export function checkInvariant(p) {
  if (p.__pacs_appraised == null || p.appraised_value == null) return null;
  const expected = p.__pacs_appraised - p.homestead_cap_loss - p.nhs_cap_loss;
  if (expected !== p.appraised_value) {
    return `appraised(${p.__pacs_appraised}) - hs_cap(${p.homestead_cap_loss})`
         + ` - nhs_cap(${p.nhs_cap_loss}) = ${expected}, but assessed = ${p.appraised_value}`;
  }
  return null;
}

/**
 * How much a protest must move market value before the tax bill changes at all.
 * Zero means every dollar of reduction reaches the bill; a large number means
 * the customer should be refused.
 */
export function requiredReduction(p) {
  return (p.homestead_cap_loss ?? 0) + (p.nhs_cap_loss ?? 0);
}

/**
 * Lot size, from APPRAISAL_LAND_DETAIL rather than the property record.
 *
 * APPRAISAL_INFO.legal_acreage reads 0.0000 for every platted subdivision lot —
 * those parcels are described by lot and block, not by acreage — so using it
 * alone gives a land size of zero for most suburban housing, which is precisely
 * the housing we serve. The land detail file carries real square footage per
 * segment; a parcel can have several, so they sum.
 */
export function accumulateLand(acc, line) {
  const id = text(line, LAND_DETAIL.prop_id);
  if (!id) return acc;
  const cur = acc.get(id) || { land_size_sqft: 0, land_size_acres: 0 };
  cur.land_size_sqft += num(line, LAND_DETAIL.size_square_feet) ?? 0;
  cur.land_size_acres += num(line, LAND_DETAIL.size_acres) ?? 0;
  acc.set(id, cur);
  return acc;
}
