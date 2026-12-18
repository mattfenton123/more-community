"use client";
import React from 'react';
import AppHeader from '../../../src/components/AppHeader';

export default function TermsOfUse() {
  return (
    <div className="view-legal" style={{ minHeight: '100dvh', paddingBottom: '100px', background: 'var(--surface-canvas)', color: 'var(--ink-secondary)' }}>
      <AppHeader title="Terms of Use" showBack={true} />
      <div style={{ padding: '24px 20px', maxWidth: '800px', margin: '0 auto', lineHeight: '1.7', fontSize: '0.92rem' }}>
        <h1 style={{ color: 'var(--ink-primary)', fontSize: '1.75rem', fontFamily: 'var(--font-heading)', fontWeight: 800, marginBottom: '6px' }}>Terms of Service</h1>
        <p style={{ color: 'var(--ink-muted)', fontSize: '0.82rem', marginBottom: '24px' }}>
          Last updated: April 2026 · Operated by <strong>More Community Ltd</strong> (Company No. 17609084, registered in England &amp; Wales)
        </p>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '28px', marginBottom: '8px', fontWeight: 700 }}>1. Acceptance of Terms</h2>
        <p>By accessing or using More Community (<strong>morecommunity.app</strong>), operated by <strong>More Community Ltd</strong> (Company No. 17609084), you agree to be bound by these Terms of Service, our Privacy Policy, and any community-specific safety guidelines. If you do not agree, please do not use the platform.</p>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '28px', marginBottom: '8px', fontWeight: 700 }}>2. Real-World Community Meetups &amp; Safety</h2>
        <p>More Community connects independent local clubs, organisers, and members for in-person activities. Participation in any meetup, walk, sports session, or workshop is voluntary. Attendees are responsible for assessing their personal fitness and suitability for activities. Community Leaders operate independently and must comply with local venue rules, council regulations, and applicable safety standards.</p>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '28px', marginBottom: '8px', fontWeight: 700 }}>3. Paid Events, Tickets &amp; Stripe Direct Charges</h2>
        <p>Online ticket purchases and Leader Pro subscriptions on More Community are processed via <strong>Stripe</strong>. By purchasing a ticket or subscription, you authorise Stripe to charge your chosen payment method.</p>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
          <li><strong>Leader as Merchant of Record:</strong> Paid event tickets are processed using <strong>Stripe Connect Direct Charges</strong> directly into the Community Leader’s connected Stripe account. The Community Leader is the Merchant of Record for their event tickets and is solely responsible for event delivery, attendee refunds, chargebacks, and any applicable tax or VAT obligations.</li>
          <li><strong>Ticket Pricing:</strong> Prices displayed on event pages are final for attendees — no extra booking fee is added at checkout.</li>
          <li><strong>Platform &amp; Processing Fees:</strong> For online card ticket sales, More Community Ltd collects a <strong>5% standard platform fee</strong> (reduced to <strong>2% for Leader Pro</strong> subscribers), and Stripe deducts standard card processing fees (typically <strong>1.5% + 20p</strong> for UK cards) directly from the organiser’s Stripe account. Cash on Arrival reservations incur <strong>£0 platform or card fees</strong>.</li>
          <li><strong>Zero Card Data Storage:</strong> More Community Ltd never stores credit or debit card numbers. All payment data is handled on Stripe’s PCI-DSS Level 1 certified infrastructure.</li>
        </ul>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '28px', marginBottom: '8px', fontWeight: 700 }}>4. Cancellations &amp; Refund Policy</h2>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
          <li><strong>Event Cancelled by Organiser:</strong> If a Community Leader cancels a paid event (for example due to weather or venue issues), the organiser can trigger a 100% refund to all paid ticket holders via their connected Stripe account.</li>
          <li><strong>Member Cancellation:</strong> If you cancel a paid RSVP, refund eligibility follows the organiser’s stated event policy. Because the organiser is the Merchant of Record, refunds are issued from the organiser’s Stripe account back to your original payment method.</li>
          <li><strong>Unattended Events:</strong> No-shows without prior notice are generally non-refundable unless agreed by the organiser.</li>
        </ul>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '28px', marginBottom: '8px', fontWeight: 700 }}>5. Community Leader Responsibilities &amp; Multi-Town Chapters</h2>
        <p>Community Leaders and Co-Leaders who organise events or collect ticket revenue agree to:</p>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
          <li><strong>Duty of Delivery:</strong> Deliver scheduled events as described or promptly refund paid attendees via Stripe.</li>
          <li><strong>Stripe Connect Standard Account:</strong> Maintain accurate identity, bank, and business details with Stripe to receive payouts directly to their UK bank account.</li>
          <li><strong>Taxes &amp; Compliance:</strong> Account for any applicable UK tax, VAT, permits, or insurance requirements relating to their events.</li>
          <li><strong>Official Chapters:</strong> Volunteer leads running an official chapter of a founding network manage local sessions in good faith while the network’s brand name, logo, and chapter slot remain part of the founding community. Founding HQ may pause, reclaim leadership of, or unlink and de-brand a chapter where needed to protect members or the network brand.</li>
        </ul>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '28px', marginBottom: '8px', fontWeight: 700 }}>6. Community Sponsorships, Perks &amp; Non-Circumvention</h2>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
          <li><strong>Revenue Split &amp; Reporting:</strong> Paid club and multi-chapter network sponsorships arranged through More Community allocate <strong>80% to the Community / Network</strong> and <strong>20% to More Community Ltd</strong> to fund platform hosting, Sponsor Portal placements, member perk cards, Stripe billing, and monthly impact reporting. Where a club introduces its own existing partner into More’s Sponsor Portal, a reduced <strong>90% Club / 10% More</strong> split may apply.</li>
          <li><strong>Pre-Existing Grants &amp; Relationships:</strong> More Community never claims a share of independent grants, charitable donations, or sponsorships arranged entirely outside the platform. However, structured Sponsor Cards, Member Perk Passes, and Email Digest placements on More are reserved for active More Sponsors.</li>
          <li><strong>12-Month Non-Circumvention:</strong> Where a brand or local business is introduced to a community through More Community (including via our Partner Hub, Network pages, or sponsorship proposals), both the Community Leader and Partner agree not to bypass More Community to transact that sponsorship offline for <strong>12 months</strong> from the introduction or end of the active sponsorship period.</li>
        </ul>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '28px', marginBottom: '8px', fontWeight: 700 }}>7. Suspension &amp; Removal</h2>
        <p>To keep communities safe, More Community Ltd reserves the right to suspend or permanently remove any user, member, leader, or partner who violates our Code of Conduct, engages in harassment, endangers participant safety, or engages in fraudulent activity. Where a qualified Co-Leader is active in a community, leadership may be transitioned so scheduled meetups can continue safely.</p>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '28px', marginBottom: '8px', fontWeight: 700 }}>8. Carpooling &amp; Lift Sharing</h2>
        <p>The in-app Carpool Hub is a free coordination tool for members travelling to the same meetup. More Community Ltd does not process payments for lifts, does not provide transport services, and drivers must ensure they hold valid UK Social, Domestic &amp; Pleasure (SDP) insurance and never charge for profit.</p>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '28px', marginBottom: '8px', fontWeight: 700 }}>9. Limitation of Liability</h2>
        <p>More Community Ltd acts as a discovery and coordination platform for independent clubs and organisers. To the maximum extent permitted by UK law, More Community Ltd shall not be liable for indirect, incidental, or consequential damages resulting from event attendance, transport, injuries, or third-party venue conditions.</p>

        <h2 style={{ color: 'var(--brand-accent)', fontSize: '1.12rem', marginTop: '28px', marginBottom: '8px', fontWeight: 700 }}>10. Contact</h2>
        <p>For questions about these Terms, safety concerns, or platform support, email us at <strong>hello@morecommunity.co.uk</strong>.</p>
      </div>
    </div>
  );
}
