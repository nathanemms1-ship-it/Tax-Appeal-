import { useState } from 'react';
import Link from 'next/link';
import { C } from '../lib/theme';
import { LOADED_COUNTY_NAMES } from '../lib/tx/coverage';

/**
 * THE TEXAS ANSWER ON THE FREE CHECK. 29 Dec 2026.
 *
 * /api/check has answered for Texas since September and the check page never had a
 * screen for it: it read Florida's fields off a Texas parcel, threw, and showed the
 * visitor "Application error". Every Texas county page has sent people there since
 * 2 Nov. The words and the order of the verdicts match StepTexasCheck in
 * pages/apply.js, so the two cannot tell one owner two different things.
 *
 * `d` is the /api/check response. `onCounty(name)` re-runs the check in a county the
 * owner named. `address` is what they typed, kept for the waitlist row.
 */
const FEE = 89;
const AMBER_INK = '#8A5A00'; // C.amber is a ground, not a text colour
const money = (n) => (n || n === 0 ? `$${Number(n).toLocaleString()}` : null);
const perSqft = (n) => (n ? `$${Number(n).toFixed(2)} / sq ft` : null);

const card = { background: C.white, border: `1px solid ${C.border}`, borderRadius: 12, padding: 'clamp(18px, 4vw, 24px)', marginBottom: 20 };
const input = { padding: '13px 14px', fontSize: 16, border: `1px solid ${C.border}`, borderRadius: 8, fontFamily: 'inherit', background: C.white, boxSizing: 'border-box' };
const button = { padding: '13px 20px', fontSize: 16, fontWeight: 600, background: C.navy, color: C.white, border: 'none', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit' };
const p = { color: C.bodyGray, lineHeight: 1.65, fontSize: 16, margin: '0 0 14px' };

function Line({ label, value, strong, last }) {
  if (value === null || value === undefined) return null;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '11px 0', borderBottom: last ? 'none' : `1px solid ${C.border}` }}>
      <span style={{ fontSize: 15, color: C.bodyGray }}>{label}</span>
      <span style={{ fontSize: 15, color: C.darkNavy, fontWeight: strong ? 700 : 500, textAlign: 'right' }}>{value}</span>
    </div>
  );
}

/** Email capture. Says it worked only when the server said so. */
export function CheckLead({ state, county, address, blockedReason = null, promise, label = 'Email me' }) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('idle');
  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim() || status === 'loading') return;
    setStatus('loading');
    try {
      const r = await fetch('/api/join-waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), state, county: county || '', propertyAddress: address || '', blockedReason }),
      });
      setStatus(r.ok ? 'done' : 'error');
    } catch { setStatus('error'); }
  };
  if (status === 'done') return <p style={{ color: C.green, fontWeight: 600, margin: 0 }}>Done. We&rsquo;ll email you {promise}</p>;
  return (
    <form onSubmit={submit}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" aria-label="Email address" autoComplete="email" style={{ ...input, flex: '2 1 240px' }} />
        <button type="submit" disabled={status === 'loading'} style={{ ...button, flex: '1 1 150px' }}>{status === 'loading' ? 'Saving…' : label}</button>
      </div>
      {status === 'error' && <p style={{ color: AMBER_INK, fontSize: 14, margin: '10px 0 0' }}>That didn&rsquo;t save. Please try again.</p>}
    </form>
  );
}

function CountyPicker({ onCounty, label }) {
  return (
    <>
      <label htmlFor="ta-check-county" style={{ display: 'block', fontSize: 14, fontWeight: 600, color: C.darkNavy, marginBottom: 6 }}>{label}</label>
      <select id="ta-check-county" defaultValue="" onChange={(e) => { if (e.target.value) onCounty(e.target.value); }} style={{ ...input, width: '100%' }}>
        <option value="">Select your county…</option>
        {LOADED_COUNTY_NAMES.map((n) => <option key={n} value={n}>{n} County</option>)}
      </select>
    </>
  );
}

/** What the owner can do next, from the county's own offer (lib/tx/countyOffer.js). */
function NextStep({ d, address }) {
  const o = d.offer;
  if (!o) return null;
  if (o.sells && o.reservationsOpen) {
    const stash = () => {
      try {
        const s = d.parcel?.situs;
        if (s?.street) sessionStorage.setItem('ta_property', JSON.stringify({ street: s.street, city: s.city || '', state: 'TX', zip: s.zip || '' }));
      } catch { /* a lost prefill costs retyping, nothing more */ }
    };
    return (
      <div style={{ background: C.navy, borderRadius: 12, padding: 24, color: C.white }}>
        <h2 style={{ fontSize: 20, margin: '0 0 8px', color: C.white }}>{o.heading}</h2>
        <p style={{ lineHeight: 1.6, margin: '0 0 16px', color: '#C5D3E8' }}>{o.body} Flat ${FEE}. You sign it and mail it.</p>
        <Link href="/apply?state=TX" onClick={stash} style={{ display: 'inline-block', background: C.gold, color: C.darkNavy, padding: '15px 28px', borderRadius: 8, fontSize: 16, fontWeight: 700, textDecoration: 'none' }}>Reserve my kit — ${FEE} →</Link>
      </div>
    );
  }
  return (
    <div style={card}>
      <h2 style={{ fontSize: 20, margin: '0 0 8px' }}>{o.heading}</h2>
      <p style={p}>{o.sells ? `Leave your email and we'll write on ${o.preOrderText}, the day reservations open. Nothing to pay now.` : o.body}</p>
      <CheckLead state="TX" county={o.county} address={address} blockedReason={o.blockedReason} label="Remind me" promise={o.promise || 'when your county opens.'} />
    </div>
  );
}

export default function TexasCheckResult({ d, address, onCounty, onPick }) {
  if (!d) return null;

  if (!d.found && (d.reason === 'county_unresolved' || d.needsCounty)) {
    const offered = (d.suggestedCounties?.length ? d.suggestedCounties : [d.suggestedCounty]).filter((c) => c && LOADED_COUNTY_NAMES.includes(c));
    return (
      <div style={card}>
        <h2 style={{ fontSize: 20, margin: '0 0 8px' }}>{offered.length === 1 ? `Is this home in ${offered[0]} County?` : 'Which county is this home in?'}</h2>
        <p style={p}>{d.message}</p>
        {offered.map((c) => (
          <button key={c} type="button" onClick={() => onCounty(c)} style={{ ...button, display: 'block', width: '100%', marginBottom: 12 }}>{offered.length === 1 ? `Yes, ${c} County` : `${c} County`}</button>
        ))}
        <CountyPicker onCounty={onCounty} label={offered.length ? 'It is in a different county' : 'County'} />
        <p style={{ ...p, fontSize: 14, margin: '14px 0 12px' }}>Not listed? We don&rsquo;t hold that county&rsquo;s roll yet. Leave your email and we&rsquo;ll write when we open more Texas counties.</p>
        <CheckLead state="TX" address={address} promise="when we open more Texas counties." />
      </div>
    );
  }

  if (!d.found && d.reason === 'not_covered') {
    return (
      <div style={card}>
        <h2 style={{ fontSize: 20, margin: '0 0 8px' }}>{d.county ? `We don\u2019t serve ${d.county} County yet` : 'We don\u2019t serve that county yet'}</h2>
        <p style={p}>We build every protest from the appraisal district&rsquo;s own roll, and we don&rsquo;t hold this one yet, so we can&rsquo;t check your home. You can still protest on your own, free: see <Link href="/texas/protest-deadline" style={{ color: C.navy }}>the Texas deadline and how to file</Link>.</p>
        <CheckLead state="TX" county={d.county} address={address} blockedReason="tx_county_not_open" promise={d.county ? `when we open ${d.county} County.` : 'when we open your county.'} />
      </div>
    );
  }

  if (!d.found) {
    const list = Array.isArray(d.candidates) ? d.candidates : [];
    return (
      <div style={card}>
        <h2 style={{ fontSize: 20, margin: '0 0 8px' }}>{d.reason === 'lookup_failed' ? 'We couldn\u2019t reach the roll just now' : d.reason === 'ambiguous' ? 'Which one is yours?' : `We couldn\u2019t find that address in ${d.county ? `${d.county} County` : 'the county'}`}</h2>
        <p style={p}>{d.reason === 'lookup_failed' ? d.message : d.reason === 'ambiguous' ? 'The county has more than one property matching that address.' : 'That is usually a spelling, a unit number, or a city that crosses a county line. Check the street number and name above, or try another county.'}</p>
        {list.length > 0 && (
          <div style={{ margin: '0 0 14px' }}>
            <p style={{ ...p, fontSize: 14, fontWeight: 600, margin: '0 0 8px' }}>Is it one of these?</p>
            {list.slice(0, 8).map((c, i) => (
              <button key={c.accountNumber || i} type="button" onClick={() => onPick(c)} style={{ ...button, display: 'block', width: '100%', textAlign: 'left', background: C.white, color: C.darkNavy, border: `1px solid ${C.border}`, fontWeight: 500, fontSize: 15, marginBottom: 8 }}>{c.full || c.street}</button>
            ))}
          </div>
        )}
        <CountyPicker onCounty={onCounty} label="Try a different county" />
        <p style={{ ...p, fontSize: 14, margin: '14px 0 12px' }}>Still not right? Leave your email and we&rsquo;ll look it up.</p>
        <CheckLead state="TX" county={d.county} address={address} promise="when we can help." />
      </div>
    );
  }

  const parcel = d.parcel || {};
  const ev = d.evidence || {};
  const med = ev.medianPerSqft || null;
  const subj = ev.subjectPerSqft || null;
  const above = med && subj ? ((subj / med) - 1) * 100 : null;
  const parcelSaving = d.estimateBasis === 'parcel' && d.estimatedSaving != null ? d.estimatedSaving : null;
  const belowFee = parcelSaving !== null ? parcelSaving < FEE : d.savingWarning === true;
  const kind = !d.eligible ? 'capped' : ev.hasCase === false ? 'none' : belowFee ? 'small' : 'yes';

  const tone = kind === 'yes' ? { bg: '#F0F9F4', line: '#BFE3CE', ink: C.green } : { bg: C.amber, line: '#F0DFB0', ink: AMBER_INK };
  const head = {
    yes: 'This one looks worth protesting',
    none: 'We don\u2019t have a case for this one yet',
    small: 'We don\u2019t think this one is worth the fee',
    capped: 'A protest can\u2019t lower your bill this year',
  }[kind];
  const text = {
    yes: med && above > 0
      ? `Your home is valued ${above.toFixed(1)}% above the median for ${ev.compCount || 'similar'} similar homes nearby, per square foot.`
      : 'On the district\u2019s own numbers, a protest could lower your tax bill.',
    none: 'The district values your home at or below similar homes nearby, so its own numbers don\u2019t show an over-appraisal. Damage or defects it hasn\u2019t seen can still make a case.',
    small: parcelSaving !== null
      ? `Similar homes support a reduction worth about ${money(parcelSaving)} a year, less than our $${FEE} fee.`
      : `A realistic reduction here would save less than our $${FEE} fee.`,
    capped: d.message || d.capStatement || 'Your taxable value is already capped below what the district says your home is worth, so a lower market value would not change your bill.',
  }[kind];

  return (
    <>
      <div style={{ background: tone.bg, border: `1px solid ${tone.line}`, borderRadius: 12, padding: 'clamp(18px, 4vw, 24px)', marginBottom: 20 }}>
        <h2 style={{ fontSize: 22, margin: '0 0 8px', color: tone.ink, fontFamily: '"DM Serif Display", serif' }}>{head}</h2>
        <p style={{ fontSize: 17, lineHeight: 1.6, margin: 0, color: C.darkNavy }}>{text}</p>
      </div>

      <div style={card}>
        <h2 style={{ fontSize: 18, margin: '0 0 4px' }}>What {d.county} County&rsquo;s own roll says</h2>
        <p style={{ fontSize: 13, color: C.muted, margin: '0 0 12px' }}>From the {parcel.rollYear ? `${parcel.rollYear} ` : ''}appraisal roll. Your next notice will carry a new value.</p>
        <Line label="Property" value={parcel.address || null} />
        <Line label="Account number" value={parcel.parcelId || null} />
        <Line label="Market value" value={money(d.marketValue ?? parcel.marketValue)} />
        <Line label="Value you are taxed on" value={money(d.appraisedValue ?? parcel.appraisedValue)} strong />
        {d.isCapped && <Line label="Held below market by a cap" value={money(d.requiredReduction)} />}
        {med && <Line label={`Median for ${ev.compCount || 'similar'} similar homes`} value={perSqft(med)} />}
        {subj && <Line label="Your home" value={perSqft(subj)} />}
        {ev.requestedValue && <Line label="Value we would ask for" value={money(ev.requestedValue)} strong />}
        {parcelSaving > 0 && <Line label="Worth about, per year" value={money(parcelSaving)} strong last />}
        {parcelSaving > 0 && <p style={{ fontSize: 13, color: C.muted, margin: '10px 0 0', lineHeight: 1.55 }}>An estimate and a ceiling, not a promise: it assumes the board grants the full request and does not subtract your exemptions.</p>}
      </div>

      {kind === 'yes'
        ? <NextStep d={d} address={parcel.address || address} />
        : (
          <div style={card}>
            <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>Want us to check again?</h2>
            <p style={p}>{d.county} County sends new values each spring. Leave your email and we&rsquo;ll write when it&rsquo;s time to check this home on the new numbers. Nothing to pay now.</p>
            <CheckLead state="TX" county={d.county} address={parcel.address || address} blockedReason="tx_awaiting_data" label="Remind me" promise="when it's time to check again." />
          </div>
        )}
    </>
  );
}
