/**
 * lib/e2ePass.js — the end-to-end test buyer. 10 Nov 2026.
 *
 * Nathan, 10 Nov 2026: run the end-to-end tests live, on his own card, before
 * reservations open on 31 January. Every season is shut until then, so checkout
 * refuses everyone. This lets exactly one kind of buyer through the season gate,
 * and nothing else:
 *
 *   E2E_TEST_TOKEN   a secret of 24+ characters, carried by the private link
 *                    /apply?e2e=<token> (lib/e2eClient.js sends it to checkout)
 *   E2E_TEST_EMAILS  comma-separated; the order's email must be one of them
 *   E2E_UNTIL        an ISO date; the pass is dead from that day on. Required,
 *                    and refused if more than 60 days away, so a forgotten env
 *                    var cannot leave a side door open into the season.
 *
 * All three must hold. Anything missing, short, malformed or expired: no pass.
 * It opens ONLY the season gate. Every other check (sellability, address,
 * the case itself, price) runs exactly as it will for a customer.
 */
import crypto from 'crypto';

const MAX_DAYS = 60;

export function e2eConfig(env = process.env, now = new Date()) {
  const token = String(env.E2E_TEST_TOKEN || '').trim();
  const emails = String(env.E2E_TEST_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const until = /^\d{4}-\d{2}-\d{2}$/.test(String(env.E2E_UNTIL || '').trim()) ? new Date(`${String(env.E2E_UNTIL).trim()}T00:00:00Z`) : null;
  if (token.length < 24 || !emails.length || !until || Number.isNaN(until.getTime())) return null;
  if (now >= until || until.getTime() - now.getTime() > MAX_DAYS * 86400000) return null;
  return { token, emails, until };
}

/** True only for the configured token AND an allowed email, before E2E_UNTIL. */
export function e2ePass({ token, email } = {}, { env = process.env, now = new Date() } = {}) {
  const c = e2eConfig(env, now);
  if (!c) return false;
  const t = Buffer.from(String(token || ''));
  const want = Buffer.from(c.token);
  if (t.length !== want.length || !crypto.timingSafeEqual(t, want)) return false;
  return c.emails.includes(String(email || '').trim().toLowerCase());
}

export default { e2eConfig, e2ePass };
