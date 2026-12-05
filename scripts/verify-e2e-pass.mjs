/**
 * verify-e2e-pass — the end-to-end test buyer (lib/e2ePass.js, 10 Nov 2026).
 * The one thing it may open is the season gate, for the configured token AND an
 * allowed email, before E2E_UNTIL. Offline. INJECTION lines name the bug each
 * assertion catches.
 */
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('./resolve-extensionless.mjs', import.meta.url);
const { e2ePass, e2eConfig } = await import('../lib/e2ePass.js');

let pass = 0; const failures = [];
const t = (name, cond) => (cond ? pass++ : failures.push(name));
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const TOKEN = 'x'.repeat(16) + 'abcdef0123456789';
const NOW = new Date('2026-11-10T12:00:00Z');
const env = { E2E_TEST_TOKEN: TOKEN, E2E_TEST_EMAILS: 'Owner@Example.com, second@example.com', E2E_UNTIL: '2026-12-15' };
const ok = (p, e = env, now = NOW) => e2ePass(p, { env: e, now });

t('the configured token and an allowed email pass (email case-insensitive)', ok({ token: TOKEN, email: 'owner@example.com' }) && ok({ token: TOKEN, email: ' SECOND@example.com ' }));
// INJECTION: drop the email check -> FAILS.
t('the right token with any other email does not', !ok({ token: TOKEN, email: 'someone@else.com' }) && !ok({ token: TOKEN, email: '' }));
t('a wrong, short or missing token does not', !ok({ token: TOKEN.slice(0, -1) + 'Z', email: 'owner@example.com' }) && !ok({ token: 'abc', email: 'owner@example.com' }) && !ok({ email: 'owner@example.com' }));
t('nothing configured: closed', !ok({ token: TOKEN, email: 'owner@example.com' }, {}) && e2eConfig({}, NOW) === null);
t('a short secret is refused even if it matches', !ok({ token: 'short-secret', email: 'owner@example.com' }, { ...env, E2E_TEST_TOKEN: 'short-secret' }));
// INJECTION: make E2E_UNTIL optional -> FAILS (a forgotten env var leaves the door open).
t('no end date: closed', !ok({ token: TOKEN, email: 'owner@example.com' }, { ...env, E2E_UNTIL: '' }) && !ok({ token: TOKEN, email: 'owner@example.com' }, { ...env, E2E_UNTIL: 'soon' }));
t('on and after the end date: closed', !ok({ token: TOKEN, email: 'owner@example.com' }, env, new Date('2026-12-15T00:00:00Z')));
t('an end date more than 60 days away is refused', !ok({ token: TOKEN, email: 'owner@example.com' }, { ...env, E2E_UNTIL: '2027-03-01' }));

const co = read('pages/api/checkout.js');
// INJECTION: let the pass skip more than the season gate -> FAILS.
t('checkout: the pass skips only the season gate', /const isE2e = e2ePass\(\{ token: e2eToken, email \}\);/.test(co) && /if \(!isE2e && \(!windowStatus \|\| !windowStatus\.canSell\)\) \{/.test(co) && (co.match(/isE2e/g) || []).length === 4);
t('checkout: a test order is marked in Stripe metadata', /\.\.\.\(isE2e \? \{ e2e: 'true' \} : \{\}\),/.test(co));
t('fulfilment marks the order row', /m\.e2e === 'true' \? \{ \.\.\.kitOrder0, e2e: true \}/.test(read('lib/fulfillOrder.js')));
t('the browser only walks past the closed screen with the link, and both kit checkouts send it', /if \(!e2eActive\(\) && windowBlocksEntry\(sc, countyName, ws\)\)/.test(read('pages/apply.js'))
  && /e2eToken: e2eToken\(\),/.test(read('components/TxKitCheckout.js')) && /e2eToken: e2eToken\(\),/.test(read('components/GaKitStep.js')));
const lk = read('pages/api/admin-lookups.js');
t('finish-now is behind the admin password and runs the nightly code', lk.indexOf("requireAdmin(req, res, 'admin-lookups')") < lk.indexOf('if (b.finish)') && /processTxLookup\(row, \{/.test(lk));
t("test lookups are marked e2e for cleanup", /enteredBy: b\.e2e === true \? 'e2e' : 'admin'/.test(lk));

console.log(`verify-e2e-pass: ${pass} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  FAIL: ${f}`);
process.exit(failures.length ? 1 : 0);
