function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildSponsorImpactEmail({
  sponsorName = 'Local Partner',
  monthLabel = '',
  communityNames = [],
  totalMemberReach = 0,
  eventsHosted = 0,
  profileViews = 0,
  websiteClicks = 0,
  aiRecommendations = 0,
  aiBookings = 0,
  founderNote = '',
}) {
  const period =
    monthLabel ||
    new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const safeSponsor = escapeHtml(sponsorName);
  const safePeriod = escapeHtml(period);
  const safeClubs =
    communityNames.length > 0
      ? communityNames.map(escapeHtml).join(', ')
      : 'Tunbridge Wells & Kent Communities';
  const safeNote = founderNote ? escapeHtml(founderNote).replace(/\n/g, '<br/>') : '';

  const subject = `Your ${period} Community Impact Report — ${sponsorName} × More Community`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#121212;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f5f5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#121212;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#1c1c1c;border:1px solid #2b2b2b;border-radius:18px;overflow:hidden;">
          <tr>
            <td style="padding:26px 28px 18px;background:linear-gradient(135deg,#1d2d2a 0%,#1c1c1c 100%);border-bottom:1px solid #2b2b2b;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#2dd4bf;margin-bottom:8px;">
                MONTHLY SPONSOR IMPACT REPORT · ${safePeriod}
              </div>
              <h1 style="margin:0 0 8px;font-size:23px;line-height:1.25;color:#ffffff;font-weight:800;">
                Thank you for backing local community, ${safeSponsor}
              </h1>
              <p style="margin:0;font-size:14px;line-height:1.55;color:#cbd5e1;">
                Here is the real-world and Personal AI reach your sponsorship powered across <strong>${safeClubs}</strong> this month.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:22px 28px 10px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td width="50%" style="padding:0 6px 12px 0;">
                    <div style="background:#242424;border:1px solid #323232;border-radius:14px;padding:16px;">
                      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#94a3b8;font-weight:700;">Community Reach</div>
                      <div style="font-size:28px;font-weight:800;color:#ffffff;margin-top:4px;">${Number(totalMemberReach || 0).toLocaleString()}</div>
                      <div style="font-size:12px;color:#2dd4bf;margin-top:2px;">active local members</div>
                    </div>
                  </td>
                  <td width="50%" style="padding:0 0 12px 6px;">
                    <div style="background:#242424;border:1px solid #323232;border-radius:14px;padding:16px;">
                      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#94a3b8;font-weight:700;">Events Supported</div>
                      <div style="font-size:28px;font-weight:800;color:#ffffff;margin-top:4px;">${Number(eventsHosted || 0).toLocaleString()}</div>
                      <div style="font-size:12px;color:#fbbf24;margin-top:2px;">real-life meetups</div>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td width="50%" style="padding:0 6px 12px 0;">
                    <div style="background:#242424;border:1px solid #323232;border-radius:14px;padding:16px;">
                      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#94a3b8;font-weight:700;">Sponsor Views &amp; Clicks</div>
                      <div style="font-size:28px;font-weight:800;color:#ffffff;margin-top:4px;">${Number(profileViews || 0).toLocaleString()}</div>
                      <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">${Number(websiteClicks || 0).toLocaleString()} website / perk clicks</div>
                    </div>
                  </td>
                  <td width="50%" style="padding:0 0 12px 6px;">
                    <div style="background:#172624;border:1px solid #1f4b45;border-radius:14px;padding:16px;">
                      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#5eead4;font-weight:700;">Personal AI Discovery</div>
                      <div style="font-size:28px;font-weight:800;color:#ffffff;margin-top:4px;">${Number(aiRecommendations || 0).toLocaleString()}</div>
                      <div style="font-size:12px;color:#5eead4;margin-top:2px;">${Number(aiBookings || 0).toLocaleString()} AI booking handoffs</div>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          ${safeNote ? `
          <tr>
            <td style="padding:6px 28px 16px;">
              <div style="background:#26201c;border-left:3px solid #eb5738;border-radius:10px;padding:14px 16px;">
                <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#fb923c;margin-bottom:4px;">Note from More Community</div>
                <div style="font-size:13.5px;line-height:1.55;color:#f1f5f9;">${safeNote}</div>
              </div>
            </td>
          </tr>
          ` : ''}

          <tr>
            <td style="padding:10px 28px 26px;">
              <p style="margin:0 0 16px;font-size:13.5px;line-height:1.6;color:#cbd5e1;">
                Because of local partners like <strong>${safeSponsor}</strong>, grassroots community leaders keep More Community <strong>100% free forever</strong> — and 80% of community sponsorships go straight into local club funds.
              </p>
              <a href="https://www.morecommunity.app/tunbridge-wells" style="display:inline-block;padding:12px 22px;background:#eb5738;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:700;font-size:14px;">
                View Live Local Directory &rarr;
              </a>
            </td>
          </tr>

          <tr>
            <td style="padding:16px 28px;background:#161616;border-top:1px solid #262626;font-size:12px;color:#64748b;">
              More Community · Royal Tunbridge Wells, Kent &amp; East Sussex · <a href="mailto:hello@morecommunity.app" style="color:#94a3b8;text-decoration:none;">hello@morecommunity.app</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Monthly Sponsor Impact Report (${period}) — ${sponsorName} x More Community`,
    `Communities backed: ${communityNames.join(', ') || 'Tunbridge Wells & Kent Communities'}`,
    `- Community Reach: ${totalMemberReach} members`,
    `- Events Supported: ${eventsHosted}`,
    `- Sponsor Views / Clicks: ${profileViews} views, ${websiteClicks} website/perk clicks`,
    `- Personal AI Discovery: ${aiRecommendations} AI queries/recommendations, ${aiBookings} AI booking handoffs`,
    founderNote ? `\nNote: ${founderNote}` : '',
    `\nView live directory: https://www.morecommunity.app/tunbridge-wells`,
  ]
    .filter(Boolean)
    .join('\n');

  return { subject, html, text };
}
