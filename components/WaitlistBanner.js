import { useRouter } from 'next/router';
import { C, FONTS } from "../lib/theme";
/**
 * Site-wide "not filing yet" banner, rendered from _app.js on every page while
 * sales are paused.
 *
 * WHY A BANNER RATHER THAN EDITING THE PAGES
 * ------------------------------------------
 * 200+ marketing pages carry filing calls to action — "File My Miami Appeal",
 * "Reserve your Florida spot now", deadline countdowns. Rewriting all of them is
 * a large blind edit across templates whose heroes have been deleted by exactly
 * that kind of change before (round 6). One banner, rendered above everything,
 * corrects the framing on every page at once and reverts cleanly the day sales
 * reopen: set SALES_ENABLED=true, redeploy, and it disappears everywhere.
 *
 * It is deliberately a real banner and not a dismissible toast. Someone who
 * lands on /miami from a search result should learn we are not filing yet before
 * they read a page that says "File My Miami Appeal — $104 All-In".
 *
 * The one countdown that had to be edited anyway is on /florida, which said
 * "Lock in the $89 rate today" — a banner cannot soften a sentence that specific.
 */
/** The state the visitor is reading about, so the form opens on it. */
export function bannerState(path) {
  const m = /^\/(texas|georgia|florida)(?:\/|$)/.exec(path) || /^\/counties\/.*-(tx|ga|fl)$/.exec(path);
  if (m) return { texas: 'TX', georgia: 'GA', florida: 'FL' }[m[1]] || m[1].toUpperCase();
  if (/^\/(houston|dallas|fort-worth|austin|san-antonio|el-paso)$/.test(path)) return 'TX';
  if (/^\/(atlanta|augusta)$/.test(path)) return 'GA';
  if (/^\/(miami|tampa|orlando|jacksonville|fort-lauderdale)$/.test(path)) return 'FL';
  return null;
}

export default function WaitlistBanner() {
  const router = useRouter();
  if (process.env.NEXT_PUBLIC_SALES_ENABLED === 'true') return null;
  const st = bannerState((router?.asPath || '').split(/[?#]/)[0]);

  return (
    <div
      role="status"
      style={{
        background: C.darkNavy,
        color: C.white,
        padding: '11px 20px',
        fontSize: 14,
        lineHeight: 1.5,
        textAlign: 'center',
        fontFamily: FONTS.body,
      }}
    >
      <strong style={{ color: C.gold }}>We&apos;re not taking orders yet.</strong>{' '}
      TaxAppeal USA is finishing county verification before taking any orders.{' '}
      <a
        href={st ? `/apply?state=${st}` : '/apply'}
        style={{ color: C.white, textDecoration: 'underline', fontWeight: 600, whiteSpace: 'nowrap' }}
      >
        Join the waitlist →
      </a>
    </div>
  );
}
