import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire('c:/More Community App/more-community/app/package.json');
const { chromium } = require('@playwright/test');

const IMAGES_DIR = 'c:/More Community App/more-community/app/public/images';
const OUT_DIR = 'c:/More Community App/more-community/exports/social-carousel-launch';
fs.mkdirSync(OUT_DIR, { recursive: true });

function dataUri(relPath) {
  const full = path.join(IMAGES_DIR, relPath);
  const ext = path.extname(full).toLowerCase().replace('.', '');
  const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
  const b64 = fs.readFileSync(full).toString('base64');
  return `data:${mime};base64,${b64}`;
}

const LOGO_URI = dataUri('more-logo-white.webp');

const SLIDES = [
  {
    num: 1,
    badge: 'LOCAL LEADERS',
    photo: dataUri('leaders-opt.jpg'),
    photoPos: 'center 25%',
    headline: '2027 is the year you stop running your club <mark>at 11pm.</mark>',
    subtext: '',
    footerRight: 'Swipe &rarr;',
  },
  {
    num: 2,
    photo: dataUri('wellness-opt.jpg'),
    photoPos: 'center 35%',
    headline: 'Scrolling isn&rsquo;t working. People are <mark>logging off.</mark>',
    subtext: '<strong>1 in 6 people</strong> worldwide say they feel lonely. They want real faces, not another feed.',
    citation: 'Source: WHO Commission on Social Connection, 2025',
    footerRight: '2 / 10',
  },
  {
    num: 3,
    photo: dataUri('running-opt.jpg'),
    photoPos: 'center 28%',
    headline: 'Local walking, running &amp; social clubs are <mark>exploding.</mark>',
    subtext: 'Running clubs on Strava grew <strong>3.5&times;</strong> in a single year &mdash; people want a reason to show up.',
    citation: 'Source: Strava Year in Sport Trend Report',
    footerRight: '3 / 10',
  },
  {
    num: 4,
    customVisual: 'lateNight',
    headline: 'Behind every great club is someone doing it <mark>alone.</mark>',
    subtext: 'Chasing RSVPs, juggling spreadsheets, paying monthly app fees out of pocket &mdash; after the day job.',
    footerRight: '4 / 10',
  },
  {
    num: 5,
    customVisual: 'groupChat',
    headline: 'You can&rsquo;t grow a community inside a <mark>group chat.</mark>',
    subtext: '47 unread messages, buried meeting points, and new neighbours who never find you.',
    footerRight: '5 / 10',
  },
  {
    num: 6,
    photo: dataUri('walking-opt.jpg'),
    photoPos: 'center 30%',
    headline: 'We built More from burnout to <mark>belonging.</mark>',
    subtext: 'Because community leaders shouldn&rsquo;t burn out bringing everyone else together.',
    footerRight: '6 / 10',
  },
  {
    num: 7,
    customVisual: 'moreApp',
    headline: 'One calm, free home for your <mark>whole club.</mark>',
    subtext: 'Events, 1-tap RSVPs, member chat, door check-in &amp; lifts.',
    footerRight: '7 / 10',
  },
  {
    num: 8,
    photo: dataUri('tunbridge-wells-opt.jpg'),
    photoPos: 'center 35%',
    headline: 'Back your club with <mark>local sponsors.</mark>',
    subtext: 'Local caf&eacute;s and businesses support your group &mdash; <strong>80%</strong> goes straight to your club fund.',
    footerRight: '8 / 10',
  },
  {
    num: 9,
    photo: dataUri('hero-home.jpg'),
    photoPos: 'center 35%',
    headline: 'No monthly fees. No algorithms. <mark>Live today.</mark>',
    subtext: 'No 2027 waitlist. Launch or claim your local group in under two minutes.',
    footerRight: '9 / 10',
  },
  {
    num: 10,
    solidOnly: true,
    badge: 'FREE FOR LEADERS',
    headline: 'Your town needs what you&rsquo;re <mark>building.</mark>',
    subtext: 'Start or claim your club free today at morecommunity.app.',
    cta: 'morecommunity.app &rarr;',
    footerRight: '10 / 10',
  },
];

function renderCustomVisual(kind) {
  if (kind === 'lateNight') {
    return `
      <div class="visual-stage">
        <div class="ambient-glow" style="background: radial-gradient(circle at 50% 42%, rgba(235, 87, 56, 0.22), transparent 65%);"></div>
        <div class="mock-card mock-late">
          <div class="mock-late-top">
            <span class="pill-time">23:14 &middot; TUESDAY</span>
            <span class="pill-warn">Still chasing replies</span>
          </div>
          <div class="mock-sheet-row header">
            <span>Member</span><span>Paid?</span><span>RSVP</span>
          </div>
          <div class="mock-sheet-row"><span>Sarah M.</span><span class="dim">Pending</span><span class="amber">Maybe?</span></div>
          <div class="mock-sheet-row"><span>Tom + 1</span><span class="dim">Bank link?</span><span class="red">No reply</span></div>
          <div class="mock-sheet-row"><span>Hannah K.</span><span class="spruce">Sent</span><span class="dim">Needs lift</span></div>
          <div class="mock-sheet-row"><span>Dave R.</span><span class="dim">&mdash;</span><span class="red">Left chat</span></div>
          <div class="mock-late-foot">Monthly meetup platform bill: <strong>&pound;29.99 / mo</strong></div>
        </div>
      </div>
    `;
  }
  if (kind === 'groupChat') {
    return `
      <div class="visual-stage">
        <div class="ambient-glow" style="background: radial-gradient(circle at 50% 40%, rgba(217, 155, 61, 0.20), transparent 65%);"></div>
        <div class="chat-stack">
          <div class="chat-notif faded-top">
            <div class="notif-dot"></div>
            <div class="notif-body">
              <div class="notif-head"><strong>Sunday Walkers (142)</strong><span>2m ago</span></div>
              <div class="notif-txt">Wait &mdash; which car park are we meeting at tomorrow??</div>
            </div>
          </div>
          <div class="chat-notif active-notif">
            <div class="notif-badge">47</div>
            <div class="notif-body">
              <div class="notif-head"><strong>47 unread messages</strong><span>now</span></div>
              <div class="notif-txt">&ldquo;Is it still on in the rain?&rdquo; &middot; &ldquo;Can I bring my dog?&rdquo; &middot; &ldquo;Where&rsquo;s the payment link?&rdquo;</div>
            </div>
          </div>
          <div class="chat-notif">
            <div class="notif-dot spruce-dot"></div>
            <div class="notif-body">
              <div class="notif-head"><strong>New local member</strong><span>5m ago</span></div>
              <div class="notif-txt">Scrolled 80 messages up and still couldn&rsquo;t find the time&hellip;</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
  if (kind === 'moreApp') {
    return `
      <div class="visual-stage">
        <div class="ambient-glow" style="background: radial-gradient(circle at 50% 42%, rgba(58, 142, 118, 0.24), transparent 65%);"></div>
        <div class="phone-frame">
          <div class="phone-notch"></div>
          <div class="phone-head">
            <img src="${LOGO_URI}" alt="More" class="phone-logo" />
            <span class="phone-pill">Tunbridge Wells</span>
          </div>
          <div class="phone-card">
            <div class="phone-badges">
              <span class="p-badge spruce">Verified Leader</span>
              <span class="p-badge accent">18 Going</span>
            </div>
            <div class="phone-title">Sunday Common Loop &amp; Coffee</div>
            <div class="phone-meta">Sun 09:30 &middot; The Pantiles Bandstand</div>
            <div class="phone-chips">
              <span>2 Lifts Available</span>
              <span>Free Pass</span>
              <span>Solo Friendly</span>
            </div>
            <div class="phone-cta">Count Me In &rarr;</div>
          </div>
          <div class="phone-nav">
            <span class="active">Home</span>
            <span>Discover</span>
            <span>Events</span>
            <span>Chat</span>
            <span>Leader</span>
          </div>
        </div>
      </div>
    `;
  }
  return '';
}

function buildSlideHtml(s) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,600;0,9..144,700;1,9..144,600&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px;
    height: 1350px;
    overflow: hidden;
    background: #121212;
    color: #F4F1EA;
    font-family: 'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .slide {
    position: relative;
    width: 1080px;
    height: 1350px;
    background: #121212;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    overflow: hidden;
  }
  .photo-layer {
    position: absolute;
    inset: 0 0 42% 0;
    background-size: cover;
    background-repeat: no-repeat;
    filter: saturate(0.78) contrast(1.06) brightness(0.85) sepia(0.09);
    transform: scale(1.02);
  }
  .photo-scrim {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(180deg,
        rgba(18, 18, 18, 0.14) 0%,
        rgba(18, 18, 18, 0.28) 32%,
        rgba(18, 18, 18, 0.90) 50%,
        #121212 61%,
        #121212 100%);
  }
  .solid-glow {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(circle at 22% 24%, rgba(235, 87, 56, 0.14), transparent 52%),
      radial-gradient(circle at 82% 76%, rgba(58, 142, 118, 0.12), transparent 50%);
  }
  .visual-stage {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 700px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 68px 78px 28px;
  }
  .ambient-glow {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .visual-fade {
    position: absolute;
    left: 0; right: 0; top: 520px; height: 220px;
    background: linear-gradient(180deg, rgba(18,18,18,0) 0%, #121212 94%);
    pointer-events: none;
  }

  /* Custom Visual 1: Late Night Sheet */
  .mock-card {
    position: relative;
    width: 100%;
    max-width: 820px;
    background: #1B1B1B;
    border: 1.5px solid rgba(244, 241, 234, 0.16);
    border-radius: 28px;
    padding: 36px 40px;
    box-shadow: 0 32px 80px rgba(0,0,0,0.55);
  }
  .mock-late-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 28px;
  }
  .pill-time {
    font-size: 20px;
    font-weight: 800;
    letter-spacing: 0.1em;
    color: #E5B263;
    background: rgba(217, 155, 61, 0.14);
    border: 1px solid rgba(217, 155, 61, 0.35);
    padding: 10px 20px;
    border-radius: 999px;
  }
  .pill-warn {
    font-size: 20px;
    font-weight: 700;
    color: #F07171;
  }
  .mock-sheet-row {
    display: grid;
    grid-template-columns: 1.4fr 1fr 1fr;
    padding: 18px 8px;
    border-bottom: 1px solid rgba(244, 241, 234, 0.08);
    font-size: 24px;
    font-weight: 600;
    color: #F4F1EA;
  }
  .mock-sheet-row.header {
    font-size: 18px;
    text-transform: uppercase;
    letter-spacing: 0.09em;
    color: #9E9B95;
    padding-top: 0;
  }
  .dim { color: #9E9B95; }
  .amber { color: #E5B263; }
  .red { color: #F07171; }
  .spruce { color: #3A8E76; }
  .mock-late-foot {
    margin-top: 24px;
    font-size: 22px;
    color: #C8C4BC;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .mock-late-foot strong { color: #F07171; font-size: 26px; }

  /* Custom Visual 2: Group Chat Chaos */
  .chat-stack {
    position: relative;
    width: 100%;
    max-width: 820px;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  .chat-notif {
    background: #1B1B1B;
    border: 1.5px solid rgba(244, 241, 234, 0.14);
    border-radius: 26px;
    padding: 28px 32px;
    display: flex;
    align-items: flex-start;
    gap: 22px;
    box-shadow: 0 22px 50px rgba(0,0,0,0.45);
  }
  .chat-notif.faded-top { opacity: 0.68; transform: scale(0.97); }
  .chat-notif.active-notif {
    background: #231D1A;
    border-color: rgba(235, 87, 56, 0.55);
    transform: scale(1.02);
  }
  .notif-badge {
    width: 60px;
    height: 60px;
    border-radius: 18px;
    background: #EB5738;
    color: #FFFFFF;
    font-size: 26px;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .notif-dot {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #E5B263;
    margin-top: 10px;
    flex-shrink: 0;
  }
  .spruce-dot { background: #3A8E76; }
  .notif-body { flex: 1; }
  .notif-head {
    display: flex;
    justify-content: space-between;
    font-size: 23px;
    color: #F4F1EA;
    margin-bottom: 8px;
  }
  .notif-head span { color: #9E9B95; font-size: 20px; font-weight: 600; }
  .notif-txt { font-size: 23px; line-height: 1.45; color: #C8C4BC; }

  /* Custom Visual 3: Calm More Phone */
  .phone-frame {
    position: relative;
    width: 560px;
    background: #171717;
    border: 2.5px solid rgba(244, 241, 234, 0.22);
    border-radius: 46px;
    padding: 26px 28px 24px;
    box-shadow: 0 36px 90px rgba(0,0,0,0.65);
  }
  .phone-notch {
    width: 130px;
    height: 18px;
    border-radius: 99px;
    background: #0A0A0A;
    margin: 0 auto 24px;
  }
  .phone-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 24px;
  }
  .phone-logo { height: 28px; display: block; }
  .phone-pill {
    font-size: 17px;
    font-weight: 700;
    color: #E5B263;
    background: rgba(217, 155, 61, 0.15);
    border: 1px solid rgba(217, 155, 61, 0.35);
    padding: 7px 16px;
    border-radius: 999px;
  }
  .phone-card {
    background: #222222;
    border: 1.5px solid rgba(244, 241, 234, 0.14);
    border-radius: 26px;
    padding: 26px;
    margin-bottom: 22px;
  }
  .phone-badges { display: flex; gap: 10px; margin-bottom: 14px; }
  .p-badge {
    font-size: 16px;
    font-weight: 800;
    padding: 6px 14px;
    border-radius: 999px;
  }
  .p-badge.spruce { background: rgba(58, 142, 118, 0.20); color: #52B79A; }
  .p-badge.accent { background: rgba(235, 87, 56, 0.20); color: #F27257; }
  .phone-title {
    font-family: 'Fraunces', Georgia, serif;
    font-size: 31px;
    font-weight: 700;
    color: #F4F1EA;
    line-height: 1.18;
    margin-bottom: 10px;
  }
  .phone-meta { font-size: 20px; color: #C8C4BC; margin-bottom: 18px; }
  .phone-chips { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 22px; }
  .phone-chips span {
    font-size: 16px;
    font-weight: 700;
    color: #F4F1EA;
    background: #161616;
    border: 1px solid rgba(244, 241, 234, 0.14);
    padding: 8px 14px;
    border-radius: 12px;
  }
  .phone-cta {
    background: #EB5738;
    color: #FFFFFF;
    text-align: center;
    font-size: 22px;
    font-weight: 800;
    padding: 16px;
    border-radius: 16px;
  }
  .phone-nav {
    display: flex;
    justify-content: space-around;
    padding: 16px 8px 4px;
    border-top: 1px solid rgba(244, 241, 234, 0.10);
    font-size: 16px;
    font-weight: 700;
    color: #9E9B95;
  }
  .phone-nav .active { color: #EB5738; }

  /* Editorial Text Block */
  .content {
    position: relative;
    z-index: 2;
    padding: 0 84px 156px;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }
  .slide.solid-only {
    justify-content: center;
  }
  .slide.solid-only .content {
    padding-bottom: 140px;
  }
  .eyebrow-badge {
    display: inline-block;
    align-self: flex-start;
    background: #EB5738;
    color: #FFFFFF;
    font-size: 22px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    font-style: italic;
    padding: 10px 22px;
    border-radius: 6px;
    transform: rotate(-1.8deg);
    margin-bottom: 6px;
  }
  h1 {
    font-family: 'Fraunces', Georgia, serif;
    font-size: ${s.solidOnly ? '80px' : '70px'};
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.025em;
    color: #F4F1EA;
  }
  h1 mark {
    background: #EB5738;
    color: #FFFFFF;
    padding: 2px 18px 8px;
    border-radius: 12px;
    white-space: nowrap;
    display: inline-block;
    line-height: 1.08;
  }
  .subtext {
    font-size: 31px;
    line-height: 1.42;
    color: #C8C4BC;
    font-weight: 500;
    max-width: 880px;
  }
  .subtext strong { color: #F4F1EA; font-weight: 800; }
  .citation {
    font-size: 21px;
    color: #8E8A83;
    font-weight: 600;
    margin-top: -10px;
  }
  .cta-pill {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    margin-top: 12px;
    padding: 22px 42px;
    border-radius: 999px;
    border: 2.5px solid #F4F1EA;
    color: #F4F1EA;
    font-size: 30px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .footer {
    position: absolute;
    left: 84px;
    right: 84px;
    bottom: 48px;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 22px;
    border-top: 1px solid rgba(244, 241, 234, 0.14);
  }
  .footer-brand {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .brand-dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #EB5738;
  }
  .footer-logo { height: 28px; display: block; opacity: 0.94; }
  .footer-right {
    font-size: 24px;
    font-weight: 700;
    color: #9E9B95;
    letter-spacing: 0.04em;
  }
</style>
</head>
<body>
  <div class="slide ${s.solidOnly ? 'solid-only' : ''}">
    ${
      s.solidOnly
        ? '<div class="solid-glow"></div>'
        : s.photo
          ? `<div class="photo-layer" style="background-image:url('${s.photo}');background-position:${s.photoPos || 'center'};"></div><div class="photo-scrim"></div>`
          : `${renderCustomVisual(s.customVisual)}<div class="visual-fade"></div>`
    }
    <div class="content">
      ${s.badge ? `<div class="eyebrow-badge">${s.badge}</div>` : ''}
      <h1>${s.headline}</h1>
      ${s.subtext ? `<p class="subtext">${s.subtext}</p>` : ''}
      ${s.citation ? `<p class="citation">${s.citation}</p>` : ''}
      ${s.cta ? `<div class="cta-pill">${s.cta}</div>` : ''}
    </div>
    <div class="footer">
      <div class="footer-brand">
        <span class="brand-dot"></span>
        <img src="${LOGO_URI}" alt="More Community" class="footer-logo" />
      </div>
      <div class="footer-right">${s.footerRight}</div>
    </div>
  </div>
</body>
</html>`;
}

async function main() {
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const browser = await chromium.launch({
    executablePath: fs.existsSync(chromePath) ? chromePath : undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  const context = await browser.newContext({
    viewport: { width: 1080, height: 1350 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  const outPaths = [];
  for (const slide of SLIDES) {
    const html = buildSlideHtml(slide);
    await page.setContent(html, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts && document.fonts.ready);
    await page.waitForTimeout(150);
    const filename = `slide-${String(slide.num).padStart(2, '0')}.png`;
    const fp = path.join(OUT_DIR, filename);
    await page.screenshot({ path: fp, type: 'png' });
    outPaths.push(fp);
    console.log('Rendered', filename);
  }

  // Also render a 5x2 visual contact sheet for instant review
  const contactImgs = outPaths.map((p) => {
    const b64 = fs.readFileSync(p).toString('base64');
    return `<img src="data:image/png;base64,${b64}" style="width:100%;border-radius:12px;border:1px solid rgba(244,241,234,0.16);display:block;" />`;
  });
  const sheetPage = await browser.newPage({ viewport: { width: 1920, height: 1060 }, deviceScaleFactor: 1 });
  await sheetPage.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:28px;background:#0b0b0b;font-family:system-ui;color:#F4F1EA;">
    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:18px;">${contactImgs.join('')}</div>
  </body></html>`);
  const sheetPath = path.join(OUT_DIR, 'contact-sheet-all-10.png');
  await sheetPage.screenshot({ path: sheetPath, type: 'png', fullPage: true });
  console.log('Rendered contact sheet:', sheetPath);

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
