/**
 * lib/tx/manualLookupStore.js — reading and writing tx_manual_values
 * (scripts/sql/tx_manual_values.sql). One row per home per tax year, shared by
 * every reservation that compares against that home.
 */

/** Map(account -> { marketValue, appraisedValue, notFound, enteredBy, enteredAt }) for these accounts. */
export async function loadEntries(supabase, cadId, taxYear, accounts) {
  const out = new Map();
  const list = [...new Set((accounts || []).map(String))];
  for (let i = 0; i < list.length; i += 200) {
    const { data, error } = await supabase.from('tx_manual_values')
      .select('account_number, market_value, appraised_value, not_found, entered_by, entered_at')
      .eq('cad_id', Number(cadId)).eq('tax_year', Number(taxYear)).in('account_number', list.slice(i, i + 200));
    if (error) throw new Error(error.message);
    for (const r of data || []) {
      out.set(String(r.account_number), {
        marketValue: r.market_value === null ? null : Number(r.market_value),
        appraisedValue: r.appraised_value === null ? null : Number(r.appraised_value),
        notFound: r.not_found === true, enteredBy: r.entered_by || null, enteredAt: r.entered_at || null,
      });
    }
  }
  return out;
}

/** Save (or replace) one home's values. */
export async function saveEntry(supabase, { cadId, taxYear, account, marketValue, appraisedValue, notFound, enteredBy }) {
  const row = {
    cad_id: Number(cadId), tax_year: Number(taxYear), account_number: String(account),
    market_value: notFound ? null : Number(marketValue), appraised_value: notFound ? null : Number(appraisedValue),
    not_found: !!notFound, entered_by: enteredBy || 'admin', entered_at: new Date().toISOString(),
  };
  const { error } = await supabase.from('tx_manual_values').upsert(row, { onConflict: 'cad_id,tax_year,account_number' });
  if (error) throw new Error(error.message);
  return row;
}

export default { loadEntries, saveEntry };
