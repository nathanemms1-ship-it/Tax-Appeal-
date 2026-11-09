/**
 * POST /api/admin-lookups — the hand-lookup queue for Texas 'lookup' districts.
 * 9 Nov 2026, lib/tx/manualLookup.js.
 *
 *   { password }                                    every reservation still waiting, with its homes to look up
 *   { password, cadId, taxYear, account,
 *     marketValue, appraisedValue | notFound,
 *     confirm? }                                    save one home (warnings need confirm: true)
 *
 * A saved home serves every reservation that compares against it. The nightly
 * pass (pages/api/cron/notice-reminder.js) finishes an order once its list is
 * complete: case -> kit; no case -> refund.
 */
import { requireAdmin } from '../../lib/adminAuth';
import { getSupabaseAdmin } from './supabase';
import { KIT_STATUS } from '../../lib/kit/dispatchKit';
import { isLookupDistrict, dataCutoff } from '../../lib/tx/inSeason.js';
import { lookupProgress, validateEntry, LOOKUP } from '../../lib/tx/manualLookup.js';
import { loadEntries, saveEntry } from '../../lib/tx/manualLookupStore';
import { getCountyPortal } from '../../lib/countyPortals';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (await requireAdmin(req, res, 'admin-lookups')) return;
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(503).json({ error: 'Database unavailable' });
  const b = req.body || {};

  if (!b.account) {
    const { data: rows, error } = await supabase.from('orders').select('id, customer_name, dispute_status, payment_status, kit_order')
      .eq('state_code', 'TX').eq('dispute_status', KIT_STATUS.AWAITING_NOTICE).eq('payment_status', 'paid').limit(500);
    if (error) return res.status(500).json({ error: error.message });
    const orders = [];
    for (const r of rows || []) {
      const k = r.kit_order || {};
      if (k.presale !== true || !isLookupDistrict(k.cadId) || !k.lookup?.accounts?.length) continue;
      let entries;
      try { entries = await loadEntries(supabase, k.cadId, k.taxYear, k.lookup.accounts.map((x) => x.account)); }
      catch (e) { return res.status(500).json({ error: e.message }); }
      // Addresses for the comps come from last year's roll (the grid stores none).
      const missing = k.lookup.accounts.filter((x) => !x.address).map((x) => x.account);
      const addr = new Map();
      if (missing.length) {
        const { data: pr } = await supabase.from('tx_parcels').select('account_number, situs_street, situs_city').eq('cad_id', k.cadId).eq('tax_year', k.screenYear).in('account_number', missing);
        for (const p of pr || []) addr.set(String(p.account_number), [p.situs_street, p.situs_city].filter(Boolean).join(', '));
      }
      let cutoff = null;
      try { cutoff = dataCutoff(k.taxYear).toISOString().slice(0, 10); } catch { /* unsupported year */ }
      orders.push({
        id: r.id, customer: r.customer_name, county: k.property?.county || null, cadId: k.cadId, taxYear: k.taxYear, screenYear: k.screenYear,
        cutoff, searchUrl: getCountyPortal('TX', k.property?.county)?.searchUrl || null,
        progress: lookupProgress(k.lookup.accounts, entries),
        homes: k.lookup.accounts.map((x) => {
          const e = entries.get(x.account);
          return { account: x.account, role: x.role, address: x.address || addr.get(x.account) || null, last: x.last || null,
            status: !e ? LOOKUP.PENDING : e.notFound ? LOOKUP.NOT_FOUND : LOOKUP.ENTERED, entry: e || null };
        }),
      });
    }
    orders.sort((a, b2) => String(a.cutoff).localeCompare(String(b2.cutoff)) || b2.progress.pending - a.progress.pending);
    return res.status(200).json({ orders });
  }

  // ── save one home ─────────────────────────────────────────────────────────
  const cadId = Number(b.cadId), taxYear = Number(b.taxYear), account = String(b.account).trim();
  if (!isLookupDistrict(cadId)) return res.status(400).json({ error: 'Not a lookup district.' });
  if (!(taxYear >= 2027 && taxYear <= 2100) || !account) return res.status(400).json({ error: 'cadId, taxYear and account are required.' });
  // Last year's numbers from the roll, never from the browser.
  const { data: lastRows } = await supabase.from('tx_parcels').select('market_value, appraised_value').eq('cad_id', cadId).eq('tax_year', taxYear - 1).eq('account_number', account).limit(1);
  const last = lastRows?.[0] ? { marketValue: Number(lastRows[0].market_value), appraisedValue: Number(lastRows[0].appraised_value) } : null;
  const entry = { marketValue: b.marketValue, appraisedValue: b.appraisedValue, notFound: b.notFound === true };
  const v = validateEntry(entry, last);
  if (!v.ok) return res.status(400).json({ error: v.errors.join(' ') });
  if (v.warnings.length && b.confirm !== true) return res.status(200).json({ needsConfirm: true, warnings: v.warnings });
  try {
    const saved = await saveEntry(supabase, { cadId, taxYear, account, ...entry, enteredBy: 'admin' });
    return res.status(200).json({ ok: true, saved });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
