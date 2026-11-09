/**
 * OFFLINE VERIFICATION for the kit mailing path (Kit model, 10 Oct 2026):
 *   lib/kit/lobKit.js       one Lob letter to the CUSTOMER, idempotent
 *   lib/kit/dispatchKit.js  order row -> kit -> Lob -> row -> PDF email
 *   lib/fulfillOrder.js     a paid Georgia order goes to the kit, not to a county
 *
 * No network: Lob, Supabase and Resend are fakes that record what they were
 * asked to do. Where a line says INJECTION, reintroducing that bug makes the
 * named assertion fail.
 */
import { register } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
register('./resolve-extensionless.mjs', import.meta.url);

const { mailKit, lobRecipient, LobKitError, KIT_FROM } = await import('../lib/kit/lobKit.js');
const { dispatchKit, dispatchQueuedKits, KIT_STATUS, isKitState } = await import('../lib/kit/dispatchKit.js');
const { LOB_KIT_OPTIONS } = await import('../lib/kit/gaKit.js');
const { POSTAGE_RESTRICTIONS } = await import('../lib/appealAddresses.js');

let pass = 0; const failures = [];
const t = (name, cond) => (cond ? pass++ : failures.push(name));
const code = async (fn) => { try { await fn(); return 'ok'; } catch (e) { return e.code || `other: ${e.message}`; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const NOW = new Date('2027-05-20T00:00:00Z');

// ── fakes ───────────────────────────────────────────────────────────────────
function fakeLob(status = 200, body = null, { throwNetwork = false } = {}) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init, form: init.body });
    if (throwNetwork) throw new TypeError('fetch failed');
    const data = body ?? { id: `ltr_test_${calls.length}`, expected_delivery_date: '2027-05-26', url: 'https://lob/x.pdf' };
    return { ok: status >= 200 && status < 300, status, json: async () => data };
  };
  fn.calls = calls;
  return fn;
}
function fakeSupabase(rows = []) {
  const updates = [];
  return {
    updates,
    from() {
      const q = {
        _patch: null, _filters: {},
        update(p) { q._patch = p; return q; },
        select() { return q; },
        eq(k, v) {
          q._filters[k] = v;
          if (q._patch && k === 'id') { updates.push({ id: v, ...q._patch }); return Promise.resolve({ error: null }); }
          return q;
        },
        order() { return q; },
        limit() { return Promise.resolve({ data: rows.filter((r) => Object.entries(q._filters).every(([k, v]) => r[k] === v)), error: null }); },
      };
      return q;
    },
  };
}
function fakeResend({ fail = false } = {}) {
  const sent = [];
  return { sent, emails: { send: async (msg) => { if (fail) throw new Error('resend down'); sent.push(msg); return { id: 'em_1' }; } } };
}
const alerts = [];
const alertOps = async (title, body) => { alerts.push({ title, body }); };

// A Gwinnett (state-form county) order with a confirmed address, injected.
const SAMPLE = JSON.parse(read('scripts/kit/sample-order-GA.json'));
const GWINNETT_ROW = {
  addressee: "Gwinnett County Assessors' Office", attnLine: 'ATT: Appeals', line1: '75 LANGLEY DR', line2: null,
  city: 'Lawrenceville', stateAbbr: 'GA', zip: '30046-6935', confidence: 'confirmed', verifiedOn: '2027-02-01',
  cassValidated: true, postageRestriction: POSTAGE_RESTRICTIONS.NO_METERED,
};
const kitOrder = { ...structuredClone(SAMPLE), property: { ...SAMPLE.property, county: 'Gwinnett' } };
delete kitOrder.countyAddress;
const row = (patch = {}) => ({
  id: 'ord_1', state_code: 'GA', county: 'Gwinnett', payment_status: 'paid', dispute_status: 'kit_queued',
  customer_name: 'Pat Owner', customer_email: 'pat@example.com',
  owner_street: '12 Home St', owner_city: 'Lawrenceville', owner_state: 'GA', owner_zip: '30044',
  lob_letter_id: null, kit_order: kitOrder, ...patch,
});
const addressLookup = () => GWINNETT_ROW;
const spendOk = async () => ({ ok: true });
const run = (r, opts = {}) => dispatchKit(r, { supabase: opts.supabase || fakeSupabase(), resend: opts.resend ?? fakeResend(), alertOps, now: opts.now || NOW, lobApiKey: 'test_x', lobFetch: opts.lob || fakeLob(), addressLookup: opts.addressLookup || addressLookup, checkSpend: opts.checkSpend || spendOk });

// ── 1. THE LOB CALL ─────────────────────────────────────────────────────────
t('Georgia, Texas and Florida are kit states; Arkansas is not', isKitState('GA') && isKitState('ga') && isKitState('TX') && isKitState('FL') && !isKitState('AR'));
t('a recipient without a street is refused', (await code(() => lobRecipient({ name: 'A', city: 'X', state: 'GA', zip: '30044' }))) === 'recipient_incomplete');
t('a bad ZIP or state is refused', (await code(() => lobRecipient({ name: 'A', street: '1 St', city: 'X', state: 'Georgia', zip: '30044' }))) === 'recipient_incomplete'
  && (await code(() => lobRecipient({ name: 'A', street: '1 St', city: 'X', state: 'GA', zip: '3004' }))) === 'recipient_incomplete');
const to = lobRecipient({ name: 'Pat Owner', street: '12 Home St', city: 'Lawrenceville', state: 'ga', zip: '30044' });
// INJECTION: drop the idempotency-key check in mailKit -> FAILS.
t('no Lob call without an idempotency key', (await code(() => mailKit({ pdf: new Uint8Array([1]), to, lob: LOB_KIT_OPTIONS, apiKey: 'test_x', fetchImpl: fakeLob(), checkSpend: spendOk }))) === 'no_idempotency_key');
// INJECTION: allow extra_service through -> FAILS (a kit must never go certified to anyone).
t('certified mail or a missing return envelope is refused', (await code(() => mailKit({ pdf: new Uint8Array([1]), to, lob: { ...LOB_KIT_OPTIONS, extra_service: 'certified' }, idempotencyKey: 'k', apiKey: 'test_x', fetchImpl: fakeLob(), checkSpend: spendOk }))) === 'bad_lob_options'
  && (await code(() => mailKit({ pdf: new Uint8Array([1]), to, lob: { ...LOB_KIT_OPTIONS, return_envelope: false }, idempotencyKey: 'k', apiKey: 'test_x', fetchImpl: fakeLob(), checkSpend: spendOk }))) === 'bad_lob_options');
t('no Lob call without a key', (await code(() => mailKit({ pdf: new Uint8Array([1]), to, lob: LOB_KIT_OPTIONS, idempotencyKey: 'k', apiKey: '', fetchImpl: fakeLob(), checkSpend: spendOk }))) === 'no_key');

// ── 2. THE HAPPY PATH ───────────────────────────────────────────────────────
let lob = fakeLob(); let db = fakeSupabase(); let rs = fakeResend();
let r = await run(row(), { lob, supabase: db, resend: rs });
const call = lob.calls[0];
const form = call?.form;
t('a paid Georgia kit order is mailed once', r.status === KIT_STATUS.MAILED && lob.calls.length === 1 && call.url === 'https://api.lob.com/v1/letters');
// INJECTION: address the letter to the county row instead of the owner -> FAILS.
t('the letter goes to the CUSTOMER, not the county', form.get('to[name]') === 'Pat Owner' && form.get('to[address_line1]') === '12 Home St' && form.get('to[address_city]') === 'Lawrenceville' && !/Assessor/i.test(form.get('to[name]')));
t('the return address is ours', form.get('from[name]') === KIT_FROM.name && form.get('from[address_zip]') === '76119');
t('kit layout options: return envelope, page 7 perforated, address on page 1, no certified',
  form.get('return_envelope') === 'true' && form.get('perforated_page') === '7' && form.get('address_placement') === 'top_first_page' && form.get('extra_service') === null);
t('the file is the kit PDF', form.get('file') && (await form.get('file').arrayBuffer()).byteLength > 1000 && Buffer.from(await form.get('file').arrayBuffer()).subarray(0, 4).toString() === '%PDF');
// INJECTION: drop the Idempotency-Key header -> FAILS.
t('Lob gets an Idempotency-Key derived from the order', call.init.headers['Idempotency-Key'] === 'kit-ord_1');
t('the order row records kit_mailed, the Lob id and the mailing time', db.updates.some((u) => u.id === 'ord_1' && u.dispute_status === 'kit_mailed' && u.lob_letter_id === 'ltr_test_1' && u.mailed_at === NOW.toISOString()));
const em = rs.sent[0];
t('the customer is emailed the same kit as a PDF attachment', r.emailed === true && em && em.to[0] === 'pat@example.com' && em.attachments?.[0]?.filename.endsWith('.pdf') && Buffer.from(em.attachments[0].content).subarray(0, 4).toString() === '%PDF');
t('the email says we do not file or represent', /do not file your appeal or represent you/.test(em.text) && !/certified/i.test(em.text));

// ── 3. NEVER TWICE, NEVER WHEN IT SHOULD NOT ────────────────────────────────
lob = fakeLob();
r = await run(row({ lob_letter_id: 'ltr_already' }), { lob });
// INJECTION: drop the lob_letter_id check -> FAILS (a webhook retry would print a second kit).
t('an order that already has a letter is never mailed again', lob.calls.length === 0 && r.already === true);
for (const ps of ['refunded', 'partially_refunded', 'disputed', 'unpaid']) {
  lob = fakeLob(); r = await run(row({ payment_status: ps }), { lob });
  t(`a ${ps} order is never mailed`, lob.calls.length === 0 && r.reason === 'not_paid');
}
lob = fakeLob(); db = fakeSupabase(); r = await run(row({ kit_order: null }), { lob, supabase: db });
t('a pre-sale order with no notice data waits as awaiting_notice', lob.calls.length === 0 && r.status === 'awaiting_notice' && db.updates.some((u) => u.dispute_status === 'awaiting_notice'));
lob = fakeLob(); r = await run(row({ state_code: 'AR' }), { lob });
t('an Arkansas order is not sent down the kit path', lob.calls.length === 0 && r.reason === 'not_a_kit_state');

// Florida (16 Oct 2026): the same pipe, the DR-486 builder, Florida's receipt rule.
{
  const { flOrder, FL_NOW } = await import('./kit/fl-fixture.mjs');
  const flRow = row({ state_code: 'FL', county: 'Hillsborough', owner_street: '1234 Sample Oak Dr', owner_city: 'Tampa', owner_state: 'FL', owner_zip: '33614', kit_order: flOrder() });
  lob = fakeLob(); db = fakeSupabase(); rs = fakeResend();
  // 16 Aug 2027: 22 days before the 7 Sept deadline, past Florida's 16-day mail cut-off.
  r = await run(flRow, { lob, supabase: db, resend: rs, now: FL_NOW });
  const f = lob.calls[0]?.form;
  t('a paid Florida kit order is mailed once, to the customer', r.status === KIT_STATUS.MAILED && lob.calls.length === 1 && f.get('to[address_city]') === 'Tampa' && f.get('perforated_page') === '7' && f.get('extra_service') === null);
  const fem = rs.sent[0];
  // INJECTION: drop the FL branch of deadlineLine -> FAILS ("postmarked" would be told to a receipt state).
  t('the Florida email says RECEIVED, never postmarked, and names the fee check and Part 3',
    /RECEIVED by the Value Adjustment Board by September 7, 2027/.test(fem?.text) && !/postmarked/i.test(fem?.text)
    && /\$50 check or money order payable to "Board of County Commissioners"/.test(fem?.text)
    && /Part 3 of the DR-486 \(page 4\)/.test(fem?.text) && /do not file your petition/.test(fem?.text) && /^Petition-kit-2027-/.test(fem?.attachments?.[0]?.filename || ''));
  // 12 days out: a GA/TX kit would still mail (cut-off 10); Florida's is 16, so PDF only.
  lob = fakeLob(); db = fakeSupabase(); rs = fakeResend();
  r = await run(flRow, { lob, supabase: db, resend: rs, now: new Date('2027-08-26T15:00:00Z') });
  // INJECTION: call deliveryMode without the state in dispatchKit -> FAILS (it would mail, arriving too late).
  t('Florida 12 days out: PDF emailed, nothing mailed (Florida cut-off, not the GA/TX one)', r.status === KIT_STATUS.EMAILED && lob.calls.length === 0 && /Hand-deliver it/.test(rs.sent[0]?.text) && /601 East Kennedy Blvd, Floor 12/.test(rs.sent[0]?.text));
  lob = fakeLob(); alerts.length = 0;
  r = await run(flRow, { lob, now: new Date('2027-09-05T15:00:00Z') });
  t('Florida 2 days out: nothing sent, a person decides', lob.calls.length === 0 && r.status === 'needs_review' && r.reason === 'deadline_too_close');
  lob = fakeLob();
  r = await run(row({ state_code: 'FL', county: 'Dixie', kit_order: flOrder({ property: { ...flOrder().property, county: 'Dixie' } }) }), { lob, now: FL_NOW });
  t('Florida, county without a confirmed VAB address or fee: no mail, needs_review', lob.calls.length === 0 && r.status === 'needs_review' && /^(address|fee)_not_confirmed$/.test(r.reason));
}

// Texas (15 Oct 2026): the same pipe, the Texas builder.
{
  const { txKitOrder } = await import('./kit/tx-fixture.mjs');
  const { getAppealAddress } = await import('../lib/appealAddresses.js');
  const elPaso = { ...getAppealAddress('TX', 'El Paso'), confidence: 'confirmed', verifiedOn: '2027-03-01', cassValidated: true };
  const txRow = row({ state_code: 'TX', county: 'El Paso', owner_street: '8023 Marbella Creek Ave', owner_city: 'El Paso', owner_state: 'TX', owner_zip: '79907', kit_order: txKitOrder() });
  lob = fakeLob(); db = fakeSupabase(); rs = fakeResend();
  // 20 April: before the Texas floor (17 May 2027) by more than the mail cutoff.
  r = await run(txRow, { lob, supabase: db, resend: rs, addressLookup: () => elPaso, now: new Date('2027-04-20T00:00:00Z') });
  const f = lob.calls[0]?.form;
  t('a paid Texas kit order is mailed once, to the customer, with its own layout',
    r.status === KIT_STATUS.MAILED && lob.calls.length === 1 && f.get('to[address_city]') === 'El Paso' && f.get('perforated_page') === '7' && f.get('extra_service') === null);
  const tem = rs.sent[0];
  // INJECTION: hardcode "page 3" in kitEmailText -> FAILS (Texas signs on page 4).
  t('the Texas email sends them to Section 8 on the page the layout says, and says protest', /Section 8 of Form 50-132 \(page 4\)/.test(tem?.text) && /do not file your protest/.test(tem?.text) && /30 days after your notice/.test(tem?.text) && /^Protest-kit-2027-/.test(tem?.attachments?.[0]?.filename || ''));
  t('the Georgia email still names page 3', /appeal form \(page 3\)/.test(em.text));
  lob = fakeLob(); alerts.length = 0;
  // 22 Oct 2026: real rows are confirmed now, so the unconfirmed case is given explicitly.
  r = await dispatchKit(txRow, { supabase: fakeSupabase(), resend: fakeResend(), alertOps, now: NOW, lobApiKey: 'test_x', lobFetch: lob, checkSpend: spendOk, addressLookup: () => ({ ...elPaso, confidence: 'unverified', verifiedOn: null }) });
  t('Texas, an unconfirmed district address: no mail, needs_review, ops paged', lob.calls.length === 0 && r.status === 'needs_review' && r.reason === 'address_not_mailable' && alerts.length === 1);
}

// An unconfirmed county address (given explicitly: real GA rows are confirmed from 22 Oct 2026).
lob = fakeLob(); db = fakeSupabase(); alerts.length = 0;
r = await dispatchKit(row(), { supabase: db, resend: fakeResend(), alertOps, now: NOW, lobApiKey: 'test_x', lobFetch: lob, checkSpend: spendOk, addressLookup: () => ({ ...GWINNETT_ROW, confidence: 'unverified', verifiedOn: null }) });
// INJECTION: build with proof:true in dispatchKit -> FAILS (an unconfirmed address would be printed on a real envelope).
t('an unconfirmed county address: no mail, needs_review, ops paged', lob.calls.length === 0 && r.status === 'needs_review' && r.reason === 'address_not_mailable' && alerts.length === 1);
lob = fakeLob();
r = await run(row({ kit_order: { ...kitOrder, requestedValue: 0 } }), { lob });
t('a blank value assertion: no mail, needs_review', lob.calls.length === 0 && r.reason === 'value_blank');
lob = fakeLob();
r = await run(row({ kit_order: { ...kitOrder, property: { ...kitOrder.property, county: 'Douglas' } } }), { lob });
t('a county whose form is unconfirmed: no mail', lob.calls.length === 0 && r.reason === 'county_form_unconfirmed');

// ── 4. FAILURES ─────────────────────────────────────────────────────────────
db = fakeSupabase(); r = await run(row(), { lob: fakeLob(500, { error: { message: 'down', status_code: 500 } }), supabase: db });
t('Lob 5xx: stays kit_queued for the hourly retry', r.status === 'kit_queued' && db.updates.some((u) => u.dispute_status === 'kit_queued'));
db = fakeSupabase(); r = await run(row(), { lob: fakeLob(0, null, { throwNetwork: true }), supabase: db });
t('network failure: stays kit_queued', r.status === 'kit_queued' && r.reason === 'network');
db = fakeSupabase(); r = await run(row(), { lob: fakeLob(422, { error: { message: 'address undeliverable', status_code: 422 } }), supabase: db });
t('Lob 4xx (bad address): needs_review, a person looks', r.status === 'needs_review');
r = await run(row(), { resend: fakeResend({ fail: true }) });
t('an email failure never un-mails a kit', r.status === 'kit_mailed' && r.emailed === false);

// INJECTION: drop checkSpend from mailKit -> FAILS.
lob = fakeLob(); db = fakeSupabase(); r = await run(row(), { lob, supabase: db, checkSpend: async () => ({ ok: false }) });
t('daily Lob ceiling: nothing printed, stays kit_queued', lob.calls.length === 0 && r.status === 'kit_queued' && r.reason === 'mail_ceiling');

// ── 5. THE HOURLY RETRY ─────────────────────────────────────────────────────
const queue = [row({ id: 'a' }), row({ id: 'b', payment_status: 'refunded' }), row({ id: 'c', dispute_status: 'kit_mailed' })];
lob = fakeLob();
const origLookup = addressLookup;
const res = await (async () => {
  // dispatchQueuedKits selects kit_queued + paid only.
  const db2 = fakeSupabase(queue);
  const { dispatchQueuedKits: dq } = await import('../lib/kit/dispatchKit.js');
  return dq({ supabase: db2, resend: fakeResend(), alertOps, now: NOW });
})();
t('the hourly retry only picks paid kit_queued orders', res.length === 1 && res[0].id === 'a');
const { KIT_ROW_COLUMNS } = await import('../lib/kit/dispatchKit.js');
t('the retry never selects password_hash', !/password_hash|\*/.test(KIT_ROW_COLUMNS));

// ── 6. WIRING ───────────────────────────────────────────────────────────────
const fulfill = read('lib/fulfillOrder.js');
// INJECTION: remove the dispatchKit call from fulfillOrder -> FAILS.
t('a paid kit order is dispatched from the Stripe webhook path', /isKitState\(stateCode\)/.test(fulfill) && /await dispatchKit\(order,/.test(fulfill) && /kit_order: kitOrder/.test(fulfill));
// RE-POINTED 17 Oct 2026: the e-sign flow (ORDER_STATUS.AWAITING_SIGNATURE) is
// deleted. What must hold now: nothing in fulfillOrder can start an order as
// awaiting_signature, and a paid NON-kit order (checkout should make that
// impossible) lands in needs_review and pages a person, never silently.
// INJECTION: restore `!isKit ? ORDER_STATUS.AWAITING_SIGNATURE`, or drop the
// non-kit pageOps -> FAILS.
{
  const code = fulfill.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  t('no order can start as awaiting_signature', !/AWAITING_SIGNATURE|awaiting_signature/.test(code));
  t('a paid non-kit order starts as needs_review', /const disputeStatus = !isKit \? KIT_STATUS\.NEEDS_REVIEW/.test(code));
  t('...and pages a person', /if \(isKit\) return \{[^}]*\};\s*await pageOps\('Paid order for a non-kit state'/.test(code));
}
t('the hourly cron retries kits', /dispatchQueuedKits\(/.test(read('pages/api/cron/process-queued-orders.js')));
t('kit_order is a listed orders column', /'kit_order'/.test(read('lib/orderColumns.js')) && existsSync(new URL('../scripts/migrations/2026-10-14-kit-order.sql', import.meta.url)));
// The look-alike Georgia form route is gone, and nothing may call it.
// INJECTION: restore pages/api/generate-pt311a.js or its fetch in apply.js -> FAILS.
t('the look-alike PT-311A route is deleted', !existsSync(new URL('../pages/api/generate-pt311a.js', import.meta.url)));
t('the apply flow no longer calls it', !/fetch\(\s*["']\/api\/generate-pt311a/.test(read('pages/apply.js')));
// RE-POINTED 17 Oct 2026: the generic letter is deleted, so "cannot fall
// through to it" becomes: nothing in apply.js can generate one, every non-TX
// non-kit state stops on the not-preparing message before any document or
// checkout call, and checkout itself refuses non-kit states before Stripe.
// INJECTION: restore a fetch('/api/generate-letter'), drop the !isTX return,
// or move the STATE_NOT_OPEN gate below sessions.create -> FAILS.
{
  const applySrc = read('pages/apply.js');
  t('apply.js has no generate-letter / generate-dr486 call', !/fetch\(\s*["'`]\/api\/generate-(letter|dr486)/.test(applySrc));
  const run = applySrc.slice(applySrc.indexOf('function StepDispute('));
  t('GA and FL hand off to their kit step before anything else runs',
    /=== 'GA'\) \{ setGaKit\(true\); setLoading\(false\); return; \}/.test(run) &&
    /=== 'FL'\) \{ setFlKit\(true\); setLoading\(false\); return; \}/.test(run));
  t('a non-TX non-kit state stops on "not preparing appeals for this state"',
    /if \(!isTX\) \{\s*setErrMsg\("We are not preparing appeals for this state yet\."\);\s*setLoading\(false\);\s*return;\s*\}/.test(run));
  const co = read('pages/api/checkout.js');
  const gate = co.indexOf("code: 'STATE_NOT_OPEN'");
  t('checkout refuses non-kit states (STATE_NOT_OPEN) before creating a Stripe session',
    gate > -1 && gate < co.indexOf('stripe.checkout.sessions.create(') &&
    /if \(!\['GA', 'TX', 'FL'\]\.includes\(\(stateCode \|\| ''\)\.trim\(\)\.toUpperCase\(\)\)\) \{\s*return res\.status\(409\)/.test(co));
}
const tpl = await import('../pages/api/email-templates.js');
const kitReceipt = tpl.confirmationEmailTemplate({ firstName: 'Pat', lastName: 'Owner', address: 'x', county: 'Gwinnett', stateCode: 'GA', orderStatus: 'kit_queued' });
const presaleReceipt = tpl.confirmationEmailTemplate({ firstName: 'Pat', lastName: 'Owner', address: 'x', county: 'Gwinnett', stateCode: 'GA', orderStatus: 'awaiting_notice' });
t('the kit receipt never claims filing or certified mail', !/has been filed|certified mail|we mail it to the|is on its way to the/i.test(kitReceipt) && /we do not file your appeal/i.test(kitReceipt));
t('the pre-sale receipt promises the refund if the case no longer holds', /refund you in full before anything is mailed/.test(presaleReceipt) && !/has been filed/i.test(presaleReceipt));

// ── THE LAST DAYS: PDF ONLY (16 Oct 2026) ───────────────────────────────────
// Nathan, 14 Oct: "only a pdf option in the last few days". lib/kit/delivery.js
// decides; dispatch obeys it at send time. NOW is 2027-05-20.
{
  const { deliveryMode, MAIL_CUTOFF_DAYS, LAST_SALE_DAYS } = await import('../lib/kit/delivery.js');
  const inDays = (n) => new Date(Date.UTC(2027, 4, 20 + n));
  t(`${MAIL_CUTOFF_DAYS}+ days out: mailed`, deliveryMode(inDays(30), NOW) === 'mail' && deliveryMode(inDays(10), NOW) === 'mail');
  // INJECTION: change MAIL_CUTOFF_DAYS to 0 -> FAILS (a kit mailed 3 days out lands after the deadline).
  t(`${LAST_SALE_DAYS}-9 days out: PDF only`, deliveryMode(inDays(9), NOW) === 'pdf' && deliveryMode(inDays(2), NOW) === 'pdf');
  t('closer than that, or past it: not sold', deliveryMode(inDays(1), NOW) === 'closed' && deliveryMode(inDays(0), NOW) === 'closed' && deliveryMode(inDays(-3), NOW) === 'closed');
  t('no deadline yet (a pre-sale): mailed', deliveryMode(null, NOW) === 'mail');

  const late = (noticeDate) => row({ kit_order: { ...kitOrder, noticeDate } });
  // Georgia: deadline = notice + 45 days. 2027-04-10 + 45 = 25 May (5 days out).
  lob = fakeLob(); db = fakeSupabase(); rs = fakeResend(); alerts.length = 0;
  r = await run(late('2027-04-10'), { lob, supabase: db, resend: rs });
  // INJECTION: skip the delivery check in dispatchKit -> FAILS (Lob would print a kit that arrives too late).
  t('5 days out: no Lob letter, the PDF is emailed, status kit_emailed', lob.calls.length === 0 && r.status === 'kit_emailed' && rs.sent.length === 1 && db.updates.some((u) => u.dispute_status === 'kit_emailed'));
  const pe = rs.sent[0];
  t('the PDF email says nothing is coming in the post, and where to mail it', /Nothing will come in the post/.test(pe?.text) && /75 LANGLEY DR/.test(pe?.text) && /postmarked no later than May 25, 2027/.test(pe?.text) && pe?.attachments?.[0]?.filename.endsWith('.pdf'));
  lob = fakeLob(); db = fakeSupabase(); alerts.length = 0;
  r = await run(late('2027-04-06'), { lob, supabase: db, resend: fakeResend() });
  t('1 day out at send time: nothing sent, a person decides', lob.calls.length === 0 && r.status === 'needs_review' && r.reason === 'deadline_too_close' && alerts.length === 1);
  lob = fakeLob(); db = fakeSupabase(); alerts.length = 0;
  r = await run(late('2027-04-10'), { lob, supabase: db, resend: fakeResend({ fail: true }) });
  t('a PDF email that fails stays queued for the hourly retry, and never falls back to mail', lob.calls.length === 0 && r.status === 'kit_queued' && alerts.length === 1 && !db.updates.some((u) => u.dispute_status === 'kit_emailed'));

  const gq = read('lib/kit/gaQuote.js'); const tq = read('lib/kit/txQuote.js');
  t('both sell gates refuse inside the last days and report the delivery mode', /if \(delivery === DELIVERY\.CLOSED\) return \{ ok: false, reason: 'deadline_too_close' \}/.test(gq) && /if \(delivery === DELIVERY\.CLOSED\) return \{ ok: false, reason: 'deadline_too_close' \}/.test(tq) && /return \{ ok: true, delivery \}/.test(gq) && /return \{ ok: true, delivery \}/.test(tq));
  const co = read('pages/api/checkout.js');
  t('checkout takes the delivery mode from the STORED order and sells the PDF kit by name', /kitDelivery = sell\.delivery === 'pdf' \? 'pdf' : 'mail'/.test(co) && /Georgia appeal kit, PDF by email/.test(co) && /Texas protest kit, PDF by email/.test(co) && /kitDelivery: isKit \? kitDelivery : ''/.test(co) && /KIT_TOO_LATE/.test(co));
  t('the PDF kit receipt never promises a printed kit', /m\.kitDelivery === 'pdf' \? 'kit_pdf'/.test(read('lib/fulfillOrder.js')));
  const { confirmationEmailTemplate } = await import('../pages/api/email-templates.js');
  const pr = confirmationEmailTemplate({ firstName: 'Pat', lastName: 'O', address: '1 A St', county: 'Gwinnett', stateCode: 'GA', orderStatus: 'kit_pdf' });
  t('...it says the kit comes by email and goes in any envelope', /emailing you the completed kit as a PDF/.test(pr) && /any envelope/.test(pr) && !/envelope we include/.test(pr));
  t('the funnel and the page after payment say PDF in the last days', /quote\.delivery === 'pdf'/.test(read('components/GaKitStep.js')) && /review\?\.delivery === 'pdf'/.test(read('components/TxKitCheckout.js')) && /kitPdfOnly: isKit && meta\.kitDelivery === 'pdf'/.test(read('pages/api/verify-payment.js')) && /is coming by email/.test(read('pages/success.js')));
}

// ── "YOUR COUNTY IS OPEN" (15 Oct 2026) ────────────────────────────────────
// One email per ga/tx_county_not_open waitlister, only when checkout would now
// sell in that county. INJECTION: drop the formForCounty call in countyOpen.js
// -> FAILS (Douglas would be "open" while checkout refuses it).
{
  const { kitCountyOpen } = await import('../lib/kit/countyOpen.js');
  const { getAppealAddress } = await import('../lib/appealAddresses.js');
  const ok = (st) => () => ({ ...(st === 'GA' ? GWINNETT_ROW : { ...getAppealAddress('TX', 'El Paso'), confidence: 'confirmed', verifiedOn: '2027-03-01', cassValidated: true }) });
  t('Georgia, state-form county, confirmed address: open', kitCountyOpen('GA', 'Gwinnett', { now: NOW, taxYear: 2027, addressLookup: ok('GA') }).open === true);
  t('Georgia, county form unconfirmed (Douglas): not open even with an address', kitCountyOpen('GA', 'Douglas', { now: NOW, taxYear: 2027, addressLookup: ok('GA') }).reason === 'county_form_unconfirmed');
  t('Georgia, Cobb in 2027 (its form says 2026): not open', kitCountyOpen('GA', 'Cobb', { now: NOW, taxYear: 2027, addressLookup: ok('GA') }).reason === 'county_form_wrong_year');
  t('Texas, confirmed district address: open', kitCountyOpen('TX', 'Harris', { now: NOW, addressLookup: ok('TX') }).open === true);
  // 2 Nov 2026: every Texas county page now joins visitors to this list, so the
  // "open" email also needs the roll, and a district that takes reservations.
  // INJECTION: drop the Texas coverage check in kitCountyOpen -> FAILS (Bexar told "open" with no roll).
  t('Texas, a county whose roll we do not hold is never "open", whatever its address', kitCountyOpen('TX', 'Bexar', { now: NOW, addressLookup: ok('TX') }).reason === 'not_covered');
  // 9 Nov 2026: El Paso publishes no early file, but staff look its values up by
  // hand (lib/tx/manualLookup.js), so it takes reservations and gets this email.
  t('Texas, a district finished by hand lookups is not held back for its data', kitCountyOpen('TX', 'El Paso', { now: NOW, addressLookup: ok('TX') }).reason !== 'no_season_data');
  t('the real address tables: a county still unconfirmed is not open', kitCountyOpen('GA', 'Hall', { now: NOW, taxYear: 2027 }).open === false && kitCountyOpen('TX', 'Wichita', { now: NOW }).open === false);
  t('Florida is not a kit state here', kitCountyOpen('FL', 'Broward').open === false);
  const cron = read('pages/api/cron/notify-waitlist.js');
  const branch = cron.slice(cron.indexOf("if (blocked_reason === 'ga_county_not_open' || blocked_reason === 'tx_county_not_open') {"));
  t('the cron emails a kit waitlister only when the county is open AND the season lets them buy', /kitCountyOpen\(stateUpper, county/.test(branch) && /if \(open && canBuy\)/.test(branch) && /canFile \|\| windowStatus\?\.canPreOrder/.test(branch));
  t('the reason is cleared only after the email is sent (so it is sent once, and retried on failure)', branch.indexOf('resend.emails.send(') < branch.indexOf('blocked_reason: null') && branch.indexOf('blocked_reason: null') < branch.indexOf('continue;'));
  t('the email sends them back through the check rather than promising the old answer', /We will run the check again before you pay/.test(cron));
  t('the sellability gates make the same county calls', /formForCounty\(county, \{ taxYear: kitOrder\.taxYear \}\)/.test(read('lib/kit/gaQuote.js')) && /getAppealAddress\('GA', county\)/.test(read('lib/kit/gaQuote.js')) && /getAppealAddress\('TX', kitOrder\?\.property\?\.county\)/.test(read('lib/kit/txQuote.js')));
}

// ── THE PAGE AFTER PAYMENT (15 Oct 2026) ───────────────────────────────────
// A paid kit customer used to land on "Your protest is filed!" and a timeline
// promising certified mail to the district. INJECTION: drop the isKit branch in
// pages/success.js -> FAILS.
{
  const vp = read('pages/api/verify-payment.js');
  const succ = read('pages/success.js');
  t('verify-payment says whether the order is a kit, without returning the kitKey', /const isKit = typeof meta\.kitKey === 'string'/.test(vp) && /^\s*isKit,$/m.test(vp) && !/kitKey:/.test(vp));
  // RE-POINTED 17 Oct 2026: the signing flow and the browser-side mailing
  // (SignatureStep, runMail, setMailStatus) are deleted from success.js. A kit
  // session renders KitSuccess, and none of the old machinery may come back.
  // INJECTION: re-import SignatureStep or restore runMail -> FAILS.
  const succCode = succ.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  t('a kit order renders the kit confirmation', /session\?\.isKit \? \(\s*<KitSuccess session=\{session\}/.test(succCode));
  t('success.js has no signature step and no browser-side mailing',
    !/SignatureStep|runMail|setMailStatus|needsSignature/.test(succCode));
  const kitSucc = succ.slice(succ.indexOf('function KitSuccess('), succ.indexOf('function SetPasswordCard('));
  t('the kit confirmation never says filed or certified, and says we do not file', kitSucc.length > 500 && !/certified|is filed|we file|we mail it to the/i.test(kitSucc) && /We do not file your \{word\}, represent you or appear for you/.test(kitSucc));
}

console.log(`verify-kit-dispatch: ${pass} passed, ${failures.length} failed`);
for (const f of failures) console.log('  FAIL:', f);
process.exit(failures.length ? 1 : 0);
