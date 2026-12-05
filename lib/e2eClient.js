/**
 * lib/e2eClient.js — the browser half of the end-to-end test pass (lib/e2ePass.js).
 *
 * /apply?e2e=<token> stores the token for this tab. While it is present the
 * funnel does not stop at the closed-season screen, and checkout carries the
 * token. That grants nothing by itself: /api/checkout still refuses unless the
 * token, the email and the date all check out on the server.
 */
const KEY = 'tau_e2e';

export function e2eToken() {
  if (typeof window === 'undefined') return null;
  try {
    const q = new URLSearchParams(window.location.search).get('e2e');
    if (q && q.length >= 24) window.sessionStorage.setItem(KEY, q);
    return window.sessionStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

export const e2eActive = () => !!e2eToken();

export default { e2eToken, e2eActive };
