import Link from 'next/link';
import { C } from '../lib/theme';

/** The blocks on a Texas or Georgia county page that belong to that county alone. */
const wrap = { background: C.white, padding: '48px 32px', borderTop: '1px solid #E5E3DC' };
const h2 = { fontSize: 22, fontWeight: 700, color: C.navy, margin: '0 0 8px' };
const text = { fontSize: 15, color: C.bodyGray, lineHeight: 1.7, margin: '0 0 16px' };

export default function CountyLocalFacts({ county, cities = [], rates = null }) {
  const isTx = county.code === 'TX';
  const base = isTx ? '/texas' : '/georgia';
  return (
    <>
      {rates && (
        <div style={wrap}>
          <div style={{ maxWidth: 860, margin: '0 auto' }}>
            <h2 style={h2}>{`${county.name} County property tax rates`}</h2>
            <p style={text}>{`Georgia taxes 40% of your home's fair market value. These are the ${rates.year} rates in ${county.name} County, in dollars per $1,000 of that 40%.`}</p>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15, marginBottom: 16 }}>
              <tbody>
                {rates.lines.map(([label, v]) => (
                  <tr key={label} style={{ borderBottom: `1px solid ${C.border}` }}>
                    <td style={{ padding: '10px 0', color: C.bodyGray }}>{label}</td>
                    <td style={{ padding: '10px 0', color: C.darkNavy, fontWeight: 600, textAlign: 'right' }}>{`$${v.toFixed(3)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rates.exampleSaving !== null && (
              <p style={text}>{`At the county and county school rates, an appeal that lowers a ${county.name} County home's value by $${rates.exampleReduction.toLocaleString()} is worth about $${rates.exampleSaving.toLocaleString()} a year, before exemptions. City taxes are extra.`}</p>
            )}
            {rates.hb581 && (
              <p style={text}>
                {rates.hb581.county === 'in' && rates.hb581.school === 'in'
                  ? `If you have a homestead exemption, both the county and school parts of your bill were covered by Georgia's floating homestead exemption (HB 581) in ${rates.hb581.year}. It limits how fast your taxed value can rise, so an appeal may not lower the bill right away.`
                  : rates.hb581.county === 'in'
                    ? `If you have a homestead exemption, the county part of your bill was covered by Georgia's floating homestead exemption (HB 581) in ${rates.hb581.year}, and the school part was not. A lower value mainly cuts the school part.`
                    : rates.hb581.school === 'in'
                      ? `If you have a homestead exemption, the school part of your bill was covered by Georgia's floating homestead exemption (HB 581) in ${rates.hb581.year}, and the county part was not. A lower value mainly cuts the county part.`
                      : `${county.name} County's government and school district both opted out of Georgia's floating homestead exemption (HB 581) for ${rates.hb581.year}.`}
                {rates.hb581.note ? ` Locally: ${rates.hb581.note}.` : ''}
              </p>
            )}
            <p style={{ fontSize: 13, color: C.muted, margin: 0 }}>{`Rates: Georgia Department of Revenue, ${rates.year} county millage rates. Fire, city and special-district taxes are not shown.`}</p>
          </div>
        </div>
      )}

      {cities.length > 0 && (
        <div style={wrap}>
          <div style={{ maxWidth: 860, margin: '0 auto' }}>
            <h2 style={h2}>{`${isTx ? 'Protest' : 'Appeal'} by city in ${county.name} County`}</h2>
            <p style={text}>{`Each of these cities uses the ${county.district} and the same ${isTx ? 'protest' : 'appeal'} deadline.`}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 18px' }}>
              {cities.map((c) => (
                <a key={c.slug} href={`${base}/${c.slug}`} style={{ color: C.navy, fontSize: 15 }}>{`${c.name} property tax ${isTx ? 'protest' : 'appeal'}`}</a>
              ))}
            </div>
          </div>
        </div>
      )}

      {isTx && (
        <div style={{ ...wrap, paddingTop: 28, paddingBottom: 28 }}>
          <div style={{ maxWidth: 860, margin: '0 auto', fontSize: 15 }}>
            <Link href="/texas/protest-deadline" style={{ color: C.navy }}>Texas property tax protest deadline: how the date is set</Link>
          </div>
        </div>
      )}
    </>
  );
}
