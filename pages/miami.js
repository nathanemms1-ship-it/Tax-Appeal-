import Head from 'next/head';
import { breadcrumbSchema } from '../lib/breadcrumbs';
import { useState } from 'react';
import { useRouter } from 'next/router';

import { C } from "../lib/theme";
import LogoMark from '../components/LogoMark';
const FONT = `@import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@400;500;600;700&display=swap');`;

const faqs = [
["How do I appeal my Miami property taxes?","You file a petition (Form DR-486) with the Miami-Dade Value Adjustment Board within 25 days of your TRIM notice. We check first whether a petition will actually lower your bill. If it will, we mail you the petition filled in, your evidence, a checklist and an envelope addressed to the VAB. You sign it and mail it, or hand-deliver it."],
["Do you file the petition for me?","No. We prepare it and mail it to you; you sign it and mail it. It takes about five minutes. We do not file your petition, represent you, or attend the hearing, and the Value Adjustment Board writes to you directly. Forward us anything it sends and we'll help you understand it."],
["What is the county filing fee?","Florida House Bill 7031 (effective July 2025) lets counties charge up to $50 per petition. Miami-Dade's rate is $15, paid to the Miami-Dade Value Adjustment Board. You pay it to the county, with a cheque you put in the envelope we send you. It is not part of our $89 fee."],
["What is the Miami-Dade Property Appraiser?","The Miami-Dade County Property Appraiser determines the assessed value of all properties in Miami-Dade County. If your property is over-assessed, you can file a petition with the Value Adjustment Board to challenge it."],
["How much can Miami homeowners save?","Your saving is the size of the reduction multiplied by your local tax rate, so it depends entirely on your own property — and where an assessment cap absorbs the reduction, it can be nothing at all. Our free check tells you which applies to you before you pay. If a petition won't lower your bill, we tell you and don't sell you one."],
["What is the Miami property tax appeal deadline?","25 days after your TRIM notice is mailed, typically mid-September. Florida requires your petition to be RECEIVED by this date — postmark is not enough — so mail it the day your kit arrives or hand-deliver it. Close to the deadline we email the kit as a PDF to print, sign and deliver."],
["What is the Save Our Homes cap in Miami?","The Save Our Homes cap limits assessment increases on homestead properties to 3% per year. However if you recently purchased your home or your assessed value exceeds market value, you can still benefit from filing a VAB petition."]
];

/**
 * THE FILING WINDOW DATES ARE DERIVED, NOT TYPED. 11 Aug 2026.
 *
 * This page carried `windowOpen = new Date('2026-08-11')`. lib/filingWindows.js
 * moved Florida to 24 Aug — because filing before TRIM notices exist produces
 * premature petitions against the prior year's assessed value — and this hardcoded
 * copy never followed. From 11 Aug the banner read "Florida's filing window is
 * open, file before your county's 25-day deadline" and linked to /apply, while
 * pages/apply.js refused anything but a pre-order for another thirteen days.
 *
 * The templated city pages (pages/florida/[city].js) were corrected on 10 Aug.
 * These five hand-written metro pages were missed, and they have zero inbound
 * internal links, so nothing pointed at them to notice.
 *
 * Now from FILING_WINDOWS.FL, the same table the checkout gate reads.
 * scripts/verify-pages.mjs asserts it.
 */
export async function getStaticProps() {
  const { FILING_WINDOWS } = await import('../lib/filingWindows');
  /**
   * THE PETITION DOES NOT GO TO THE PROPERTY APPRAISER, AND THIS PAGE SAID IT DID.
   *
   * The contact card below carried the Property Appraiser's street address, phone
   * number and website under a heading about filing. lib/flVabAddresses.js opens
   * with the reason that is not a cosmetic error: a DR-486 mailed to the Property
   * Appraiser is never filed, and the owner loses the appeal year with no recovery,
   * because Florida's deadline is satisfied by physical receipt.
   *
   * Our own dispatch was always correct — send-letter.js reads this same table. It
   * was the page telling a homeowner who decided to file themselves to mail into a
   * void.
   */
  const { getFlVabAddress } = await import('../lib/flVabAddresses');
  const w = FILING_WINDOWS.FL;
  // The season this page is about (lib/season.js, 18 Oct 2026), never a typed year.
  const { seasonYear, seasonDates, flSeasonDeadline } = await import('../lib/season');
  const SY = seasonYear('FL');
  const at = (m, d) => new Date(Date.UTC(SY, m - 1, d));
  const pretty = (dt) => dt.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return {
    props: {
      windowOpenISO: at(w.openMonth, w.openDay).toISOString().slice(0, 10),
      windowCloseISO: at(w.closeMonth, w.closeDay).toISOString().slice(0, 10),
      trimOpen: pretty(at(w.openMonth, w.openDay)),
      // Miami-Dade County's own date when our table holds it for this season; the statewide
      // 18 Sept was never this county's deadline.
      trimDeadline: flSeasonDeadline('Miami-Dade').text,
      preOrderISO: seasonDates('FL').preOrderISO,
      vab: getFlVabAddress('Miami-Dade'),
    },
  };
}

export default function Miami({ windowOpenISO, windowCloseISO, trimOpen, trimDeadline, vab, preOrderISO }) {
const router = useRouter();
const [openFaq, setOpenFaq] = useState(null);
const go = () => router.push('/apply?state=FL');

return (
<>
<Head>
<title>Miami Property Tax Appeal Service | $89 Flat | TaxAppeal USA</title>
<meta name="description" content="Miami property tax appeal for $89 flat. We check whether a VAB petition will lower your Miami-Dade bill first, then mail you a ready-to-sign kit." />
<link rel="canonical" href="https://www.taxappealusa.com/miami" key="canonical" />
<meta property="og:title" content="Miami Property Tax Appeal — $89 Flat | TaxAppeal USA" key="og:title" />
<meta property="og:description" content="We check whether a VAB petition will lower your Miami tax bill before you pay. If it will, we mail you a ready-to-sign kit for $89. You sign it and mail it." key="og:description" />
<meta property="og:url" content="https://www.taxappealusa.com/miami" key="og:url" />
<meta property="og:type" content="website" key="og:type" />
<script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(breadcrumbSchema([{name:'Home',href:'/'},{name:'Florida',href:'/florida'},{name:'Miami-Dade County',href:'/counties/miami-dade-county-fl'},{name:'Miami'}],'https://www.taxappealusa.com/miami'))}} />
<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
"@context":"https://schema.org","@type":"Service",
"name":"Miami Property Tax Appeal Kit",
"provider":{"@type":"Organization","name":"TaxAppeal USA"},
"areaServed":{"@type":"City","name":"Miami"},
"description":"A check of whether a VAB petition will lower your bill, then a ready-to-sign Form DR-486 kit with evidence and a return envelope addressed to the Miami-Dade Value Adjustment Board, mailed to Miami homeowners.",
"offers":{"@type":"Offer","price":"89.00","priceCurrency":"USD"}
})}} />
</Head>
{/* dangerouslySetInnerHTML, not a text child: React escapes ' & > in text and the client does not, so the two differ and hydration re-renders the whole root. See pages/apply.js. */}
<style dangerouslySetInnerHTML={{ __html: `
${FONT}
*{box-sizing:border-box;margin:0;padding:0;}
body{font-family:'DM Sans',sans-serif;background:${C.bg};color:${C.darkNavy};}
.btn-primary{background:${C.navy};color:#fff;border:none;border-radius:8px;padding:16px 36px;font-size:16px;font-weight:500;cursor:pointer;font-family:'DM Sans',sans-serif;transition:background 0.2s;}
.btn-primary:hover{background:${C.gold};color:${C.darkNavy};}
@media(max-width:768px){.hero-stats{grid-template-columns:1fr 1fr !important;}.compare-grid{grid-template-columns:1fr !important;}.hero-title{font-size:28px !important;}.district-grid{grid-template-columns:1fr !important;}}
` }} />

{(() => {
  const preOrderOpen = new Date(preOrderISO);
  const windowOpen = new Date(windowOpenISO);
  const windowClose = new Date(windowCloseISO);
  const today = new Date();
  const barStyle = { background: C.gold, color: C.darkNavy, textAlign: 'center', padding: '10px 16px', fontSize: 14, fontWeight: 600 };
  if (today >= preOrderOpen && today < windowOpen) {
    const days = Math.ceil((windowOpen - today) / (1000*60*60*24));
    return (
      <div style={barStyle}>
        🔒 Reserve your Miami-Dade County kit now — TRIM notices start arriving in {days} days. We check again when values are published and refund you in full if the case is gone. <a href="/apply?state=FL" style={{ color: C.darkNavy, textDecoration: 'underline', marginLeft: 6, fontWeight: 700 }}>Get started →</a>
      </div>
    );
  }
  if (today >= windowOpen && today <= windowClose) {
    return (
      <div style={barStyle}>
        🚨 Florida's filing window is open — get your petition kit in time to meet your county's 25-day deadline. <a href="/apply?state=FL" style={{ color: C.darkNavy, textDecoration: 'underline', marginLeft: 6, fontWeight: 700 }}>Get started →</a>
      </div>
    );
  }
  return null;
})()}


<div style={{background:C.white,borderBottom:`1.5px solid ${C.border}`,padding:"16px 40px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
<a href="/" style={{display:"flex",alignItems:"center",gap:10,textDecoration:"none"}}>
<LogoMark />
<div>
<div style={{fontFamily:"'DM Serif Display',serif",fontSize:18,color:C.darkNavy}}>TaxAppeal USA</div>
<div style={{fontSize:9,textTransform:"uppercase",letterSpacing:"1.5px",color:C.mutedGray}}>Property Tax Dispute</div>
</div>
</a>
<button className="btn-primary" style={{padding:"10px 22px",fontSize:14}} onClick={go}>Start my appeal →</button>
</div>

<section style={{background:C.navy,padding:"64px 40px",color:C.white}}>
<div style={{maxWidth:900,margin:"0 auto"}}>
<div style={{fontSize:12,color:C.gold,textTransform:"uppercase",letterSpacing:"2px",marginBottom:16}}>Miami, Florida — Property Tax Appeal Service</div>
<h1 className="hero-title" style={{fontFamily:"'DM Serif Display',serif",fontSize:42,lineHeight:1.15,marginBottom:16}}>Miami Property Tax Appeal — $89 Flat</h1>
<p style={{fontSize:18,color:C.mutedGray,lineHeight:1.6,maxWidth:640,marginBottom:16}}>Miami home values have surged to record highs, and many Miami-Dade homeowners are significantly over-assessed. We check whether a petition will actually lower your tax bill, after caps and exemptions, before you pay. If it won&rsquo;t, we&rsquo;ll tell you, and we won&rsquo;t sell you one. If it will, we mail you a ready-to-sign VAB petition kit for $89.</p>
{/* Pricing breakdown */}
<div style={{background:"rgba(255,255,255,0.07)",border:"1px solid rgba(255,255,255,0.12)",borderRadius:10,padding:"12px 16px",marginBottom:20,display:"inline-flex",gap:16,flexWrap:"wrap",alignItems:"center"}}>
<span style={{fontSize:13,color:C.mutedGray}}><span style={{color:C.gold,fontWeight:700}}>$89</span> for your kit</span>
<span style={{color:"#5A7A9F"}}>·</span>
<span style={{fontSize:13,color:C.mutedGray}}><span style={{color:C.gold,fontWeight:700}}>$15</span> Miami-Dade VAB fee <span style={{fontSize:11,color:"#5A7A9F"}}>(you pay the county, by cheque in the envelope)</span></span>
<span style={{color:"#5A7A9F"}}>·</span>
<span style={{fontSize:14,color:C.white,fontWeight:700}}>You sign it and mail it to the VAB</span>
</div>
<div style={{background:C.red,display:"inline-block",borderRadius:6,padding:"8px 14px",fontSize:13,color:C.white,fontWeight:500,marginBottom:24,marginLeft:0}}>
⚠️ Florida counts your petition when it is RECEIVED, not postmarked. Mail it the day your kit arrives, or hand-deliver it.
</div>
<div className="hero-stats" style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:16,marginBottom:32}}>
{[["$89","Kit fee"],["$15","County fee, paid by you"],["0%","Of your savings taken"],["Miami-Dade","Service area"]].map(([n,l]) => (
<div key={l} style={{background:C.darkNavy,borderRadius:10,padding:"16px",textAlign:"center"}}>
<div style={{fontFamily:"'DM Serif Display',serif",fontSize:n.length>8?14:28,color:C.gold}}>{n}</div>
<div style={{fontSize:11,color:"#5A7A9F",marginTop:4}}>{l}</div>
</div>
))}
</div>
<button className="btn-primary" style={{background:C.gold,color:C.darkNavy,fontSize:17,padding:"18px 44px"}} onClick={go}>Start My Miami Appeal — $89 →</button>
<div style={{fontSize:13,color:"#5A7A9F",marginTop:12}}>Takes about 4 minutes. We check first: if a petition won&rsquo;t lower your bill, we tell you and don&rsquo;t sell you one.</div>
</div>
</section>

<section style={{padding:"56px 40px",background:C.white}}>
<div style={{maxWidth:800,margin:"0 auto"}}>
<h2 style={{fontFamily:"'DM Serif Display',serif",fontSize:30,textAlign:"center",marginBottom:12}}>Why Miami Homeowners Should File</h2>
<p style={{fontSize:15,color:C.bodyGray,textAlign:"center",marginBottom:36,lineHeight:1.7}}>For tax year 2024 the Miami-Dade Value Adjustment Board reduced 14,856 of the 41,942 residential petitions filed, removing $1.34 billion in taxable value (Miami-Dade VAB, Form DR-529). Here's why Miami homeowners have especially strong grounds.</p>
<div style={{display:"grid",gap:24}}>
{[
["📊","Miami-Dade Uses Mass Appraisal — Your Home May Be Over-Valued","Florida's TRIM notice arrives every August showing your assessed value. You have only 25 days to file a petition with the Value Adjustment Board — and Florida requires RECEIPT by the deadline, not just postmark."],
["📈","Market Conditions Support Your Case","Miami-Dade's booming real estate market means many properties are assessed at values that exceed their actual fair market value under Florida Statute §193.011."],
["💳","The County Fee Goes Straight to the County","Miami-Dade charges a $15 VAB filing fee (HB 7031 allows counties up to $50; Miami-Dade's own adopted rate is $15). You pay it to the county with a cheque you put in the envelope we send you. It is not part of our $89 fee."],
].map(([icon,title,desc]) => (
<div key={title} style={{display:"flex",gap:16}}>
<div style={{width:44,height:44,background:C.lightBlue,borderRadius:10,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,flexShrink:0}}>{icon}</div>
<div>
<h3 style={{fontSize:17,fontWeight:500,marginBottom:6}}>{title}</h3>
<p style={{fontSize:14,color:C.bodyGray,lineHeight:1.7}}>{desc}</p>
</div>
</div>
))}
</div>
</div>
</section>

<section style={{padding:"56px 40px",background:C.lightBlue}}>
<div style={{maxWidth:800,margin:"0 auto"}}>
<h2 style={{fontFamily:"'DM Serif Display',serif",fontSize:30,textAlign:"center",marginBottom:12}}>Where Your Miami-Dade Petition Goes</h2>
<p style={{fontSize:15,color:C.bodyGray,textAlign:"center",marginBottom:36}}>We prepare your petition and mail it to you with an envelope addressed to the Miami-Dade Value Adjustment Board. You sign it, add the county&rsquo;s fee cheque and a stamp, and mail it the day it arrives, or hand-deliver it.</p>
<div className="district-grid" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
<div style={{background:C.white,border:`1.5px solid ${C.border}`,borderRadius:12,padding:24}}>
<div style={{fontSize:11,textTransform:"uppercase",letterSpacing:"1px",color:C.mutedGray,marginBottom:12}}>Appraisal Authority</div>
<div style={{fontSize:16,fontWeight:600,color:C.darkNavy,marginBottom:16}}>Miami-Dade County VAB</div>
{[["📍",`${vab.vabName}`],["✉️",`${vab.attn}`],["🏛️",`${vab.street}, ${vab.city}, ${vab.state} ${vab.zip}`],["📅",`Deadline: ${trimDeadline} — by physical receipt, not postmark`],["💵","County VAB fee: $15, paid by you to the county with your petition (not part of our $89)"],["⚖️","Florida Statute §194.011"]].map(([icon,text]) => (
<div key={text} style={{display:"flex",gap:10,marginBottom:10,fontSize:13,color:C.bodyGray}}>
<span style={{flexShrink:0}}>{icon}</span><span>{text}</span>
</div>
))}
</div>
<div style={{background:C.navy,borderRadius:12,padding:24,color:C.white}}>
<div style={{fontSize:11,textTransform:"uppercase",letterSpacing:"1px",color:C.gold,marginBottom:12}}>What TaxAppeal Does</div>
<div style={{fontFamily:"'DM Serif Display',serif",fontSize:22,color:C.gold,marginBottom:16}}>What We Do For You</div>
{["Check first: will a petition lower your bill after caps and exemptions?","Analyze comparable values in Miami","Fill in Form DR-486 citing Florida Statute §194.011","Mail you the kit: petition, evidence, checklist and an envelope addressed to the VAB","A PDF copy of the full kit, also emailed to you the same day","Keep 100% of your savings"].map(item => (
<div key={item} style={{display:"flex",alignItems:"flex-start",gap:8,marginBottom:10,fontSize:13}}>
<span style={{flexShrink:0,marginTop:1,color:C.gold}}>✓</span><span style={{color:"#cbd5e1"}}>{item}</span>
</div>
))}
</div>
</div>
</div>
</section>

<section style={{padding:"56px 40px",background:C.white}}>
<div style={{maxWidth:800,margin:"0 auto"}}>
<h2 style={{fontFamily:"'DM Serif Display',serif",fontSize:30,textAlign:"center",marginBottom:12}}>TaxAppeal vs. Other Miami Tax Appeal Companies</h2>
<p style={{fontSize:15,color:C.bodyGray,textAlign:"center",marginBottom:36}}>Most Miami property tax firms charge 25–40% of your savings every year. Here's how TaxAppeal's flat $89 compares.</p>
<div className="compare-grid" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
<div style={{background:C.white,border:`1.5px solid ${C.border}`,borderRadius:12,padding:24}}>
<div style={{fontSize:12,textTransform:"uppercase",letterSpacing:"1px",color:C.mutedGray,marginBottom:12}}>Typical Miami Firm</div>
<div style={{fontFamily:"'DM Serif Display',serif",fontSize:28,color:C.red,marginBottom:8}}>25–40% of savings</div>
<p style={{fontSize:14,color:C.bodyGray,lineHeight:1.7,marginBottom:16}}>On a $2,800 reduction, that's $700–$1,120 in fees — every single year.</p>
{["Contingency fee, often charged every year","The fee grows with your saving","A share of your saving goes to the firm"].map(item => (
<div key={item} style={{display:"flex",alignItems:"center",gap:8,marginBottom:8,fontSize:13,color:C.red}}>✗ {item}</div>
))}
</div>
<div style={{background:C.navy,borderRadius:12,padding:24}}>
<div style={{fontSize:12,textTransform:"uppercase",letterSpacing:"1px",color:C.gold,marginBottom:12}}>TaxAppeal USA</div>
<div style={{fontFamily:"'DM Serif Display',serif",fontSize:28,color:C.gold,marginBottom:8}}>$89 flat. Period.</div>
<p style={{fontSize:14,color:C.mutedGray,lineHeight:1.7,marginBottom:16}}>Same $2,800 saving: you keep $2,696 after our $89 and the county&rsquo;s $15 filing fee. Every year after is 100% yours.</p>
{["We check your bill before you pay","Official form, evidence and a pre-addressed envelope, mailed to you","Keep 100% of your savings","You sign it and mail it: about five minutes"].map(item => (
<div key={item} style={{display:"flex",alignItems:"center",gap:8,marginBottom:8,fontSize:13,color:C.gold}}>✓ {item}</div>
))}
</div>
</div>
</div>
</section>

<section style={{padding:"56px 40px",background:C.bg}}>
<div style={{maxWidth:800,margin:"0 auto"}}>
<h2 style={{fontFamily:"'DM Serif Display',serif",fontSize:30,textAlign:"center",marginBottom:36}}>Miami Property Tax Appeal FAQ</h2>
{faqs.map(([q,a],i) => (
<div key={i} style={{background:C.white,border:`1.5px solid ${openFaq===i?C.navy:C.border}`,borderRadius:10,marginBottom:10,overflow:"hidden"}}>
<div onClick={() => setOpenFaq(openFaq===i?null:i)} style={{padding:"16px 20px",fontSize:15,fontWeight:500,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
{q}<span style={{color:C.mutedGray,transform:openFaq===i?"rotate(180deg)":"none",transition:"transform 0.2s"}}>▾</span>
</div>
{openFaq===i && <div style={{padding:"0 20px 16px",fontSize:14,color:C.bodyGray,lineHeight:1.7}}>{a}</div>}
</div>
))}
</div>
</section>

<section style={{background:C.navy,padding:"64px 40px",textAlign:"center"}}>
<h2 style={{fontFamily:"'DM Serif Display',serif",fontSize:34,color:C.white,marginBottom:12}}>Ready to appeal your Miami property taxes?</h2>
<p style={{fontSize:16,color:C.mutedGray,marginBottom:8}}>Join Miami homeowners saving money every year.</p>
<p style={{fontSize:14,color:"#5A7A9F",marginBottom:28}}>$89 for your kit. The $15 Miami-Dade VAB fee is paid by you, to the county, with a cheque in the envelope.</p>
<button className="btn-primary" style={{background:C.gold,color:C.darkNavy,fontSize:17,padding:"18px 44px"}} onClick={go}>Start My Miami Appeal — $89 →</button>
</section>

<footer style={{background:C.darkNavy,padding:"24px 40px",display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:12}}>
<p style={{color:C.mutedGray,fontSize:12}}>© 2026 TaxAppeal USA · customerservice@taxappealusa.com</p>
<div style={{display:"flex",gap:16,flexWrap:"wrap"}}>
{[["Texas","/texas"],["Georgia","/georgia"],["Florida","/florida"],["Houston","/houston"],["Dallas","/dallas"],["Fort Worth","/fort-worth"],["Austin","/austin"],["Atlanta","/atlanta"],["Miami","/miami"],["Tampa","/tampa"],["Terms","/terms"],["Privacy","/privacy"]].map(([label,href]) => (
<a key={href} href={href} style={{color:C.mutedGray,fontSize:12,textDecoration:"none"}}>{label}</a>
))}
</div>
</footer>
</>
);
}
