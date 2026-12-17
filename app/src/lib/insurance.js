import { jsPDF } from 'jspdf';
import { cleanLocationName } from './location';

/**
 * FCA-Safe UK Independent Insurer Directory (Informational hand-off only).
 * More Community Ltd is NOT FCA-authorised and does NOT advise on, recommend,
 * arrange, or sell insurance policies. Links below open independent UK
 * FCA-regulated providers directly (ready for Principal-approved IAR URLs).
 */
export const UK_INSURANCE_DIRECTORY = [
  {
    id: 'protectivity',
    name: 'Protectivity',
    bestFor: 'Walking groups, fitness, wellness & community event PLI',
    typicalCover: 'Public Liability & Event cover (UK)',
    url: 'https://www.protectivity.com/',
  },
  {
    id: 'insure4sport',
    name: 'Insure4Sport',
    bestFor: 'Running crews, outdoor clubs, coaches & instructors',
    typicalCover: 'Sports PLI & Coaching cover (UK)',
    url: 'https://www.insure4sport.co.uk/',
  },
  {
    id: 'superscript',
    name: 'Superscript',
    bestFor: 'Flexible monthly cover for paid workshops & hosts',
    typicalCover: 'Flexible Public Liability & Professional Indemnity',
    url: 'https://gosuperscript.com/',
  },
  {
    id: 'zurich',
    name: 'Zurich Community / Charities',
    bestFor: 'Constituted clubs, CICs, charities & trustee committees',
    typicalCover: 'Community PLI, Trustees & Committee cover',
    url: 'https://www.zurich.co.uk/charity-insurance',
  },
];

export const FCA_DISCLAIMER =
  'More Community Ltd is a technology platform and is not authorised or regulated by the Financial Conduct Authority (FCA). We do not provide insurance advice, recommend policies, arrange cover, or handle claims. Any insurance is arranged directly between you and an FCA-regulated UK insurer or broker.';

/**
 * Checks whether a community has a genuine, in-date third-party insurance record on file.
 * Prevents legacy software flags from ever displaying an "Insured" badge without real policy details.
 */
export function hasValidRecordedInsurance(community) {
  if (!community || !community.is_insured) return false;
  const policyNo = String(community.insurance_policy_number || '').trim();
  const provider = String(community.insurance_tier || '').trim();
  // Reject legacy synthetic platform placeholders
  if (!policyNo || policyNo.startsWith('MC-PRO-') || policyNo.startsWith('MC-SAFE-')) return false;
  if (provider.toLowerCase() === 'pro') return false;
  if (community.insurance_expires_at) {
    const exp = new Date(community.insurance_expires_at);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
      return false;
    }
  }
  return true;
}

export function isInsuranceExpiringSoon(community, days = 30) {
  if (!hasValidRecordedInsurance(community) || !community.insurance_expires_at) return false;
  const exp = new Date(community.insurance_expires_at);
  if (Number.isNaN(exp.getTime())) return false;
  const diffDays = (exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= days;
}

/**
 * Resolves effective PLI cover for a community or official chapter.
 * Supports Umbrella PLI when a founding parent organisation has a valid in-date policy
 * AND has enabled "Umbrella PLI covers official chapters".
 */
export function getEffectiveInsurance(community, allCommunities = []) {
  if (!community) return { insured: false, source: null };
  if (hasValidRecordedInsurance(community)) {
    return {
      insured: true,
      source: 'self',
      provider: community.insurance_tier,
      policyNumber: community.insurance_policy_number,
      expiresAt: community.insurance_expires_at,
    };
  }
  const parentId = community.parent_community_id || community.parentCommunityId;
  const isApprovedChapter =
    parentId &&
    community.chapter_status !== 'pending_approval' &&
    community.chapter_status !== 'declined';
  if (isApprovedChapter && Array.isArray(allCommunities) && allCommunities.length > 0) {
    const parent = allCommunities.find((c) => c.id === parentId);
    if (parent && parent.umbrella_pli_covers_chapters && hasValidRecordedInsurance(parent)) {
      return {
        insured: true,
        source: 'parent_umbrella',
        parentName: parent.name,
        provider: parent.insurance_tier,
        policyNumber: parent.insurance_policy_number,
        expiresAt: parent.insurance_expires_at,
      };
    }
  }
  return { insured: false, source: null };
}

// Backwards-compatible config export (free safety tools, no £16.50/mo software paywall)
export const LEADER_PRO_CONFIG = {
  monthlyPrice: 0,
  annualPrice: 0,
  coverAmount: 'Free Venue Safety Packs & Independent PLI Tracking',
  underwriter: 'Independent Third-Party UK Insurer (Recorded by Host)',
  schemeName: 'More Community Club Safety & Insurance Vault',
  perks: [
    {
      id: 'rams',
      title: 'Council & Venue Risk Assessment (RAMS) PDFs',
      badge: 'Free Forever',
      desc: 'Generate clean 1-click safety and risk assessment templates for local councils, church halls, schools, and parks.',
    },
    {
      id: 'pli_vault',
      title: 'Public Liability Certificate & Expiry Tracker',
      badge: 'Free Vault',
      desc: 'Record your independent UK Public Liability insurer, policy number, and renewal date so venues and members see verified, in-date cover.',
    },
    {
      id: 'waivers',
      title: 'Health & Safety Participation Acknowledgements',
      badge: 'UK Compliant',
      desc: 'Optional health & safety confirmations plus emergency contact capture whenever members RSVP.',
    },
    {
      id: 'sponsor_cover',
      title: 'Fund Annual Cover Through a Local Club Sponsor',
      badge: '80% to Club',
      desc: 'Just one £15/mo Club Supporter puts £144/yr straight into your club fund — often enough to pay for an annual grassroots PLI policy.',
    },
  ],
};

// UK UCTA 1977 & Consumer Rights Act 2015 compliant acknowledgement (does NOT purport to exclude negligence liability for personal injury)
export const STANDARD_LIABILITY_WAIVER = `By RSVPing and attending this community event, I confirm that my participation is voluntary and that I consider myself in suitable health and physical condition to take part. I agree to follow reasonable safety briefings and instructions provided by the event host, bring appropriate clothing or equipment, and take reasonable care for my own safety and personal belongings. Nothing in this acknowledgement affects statutory rights or excludes liability for death or personal injury caused by negligence.`;

/**
 * Generates a Venue Safety & Risk Management Declaration PDF (explicitly NOT an insurance policy).
 */
export function generateSafetyDeclarationPdf({ community, leaderName }) {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const commName = community?.name || 'Community';
  const organizer = leaderName || 'Registered Community Leader';
  const issueDate = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const hasRealPli = hasValidRecordedInsurance(community);
  const insurerName = hasRealPli ? (community.insurance_tier || 'Independent UK Insurer') : 'Not recorded on file';
  const policyNo = hasRealPli ? community.insurance_policy_number : 'Attach independent PLI certificate if required by venue';
  const expiryText =
    hasRealPli && community.insurance_expires_at
      ? new Date(community.insurance_expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
      : '—';

  // Outer Frame
  pdf.setDrawColor(235, 87, 56);
  pdf.setLineWidth(1.1);
  pdf.rect(10, 10, 190, 277);

  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.3);
  pdf.rect(12, 12, 186, 273);

  // Top Header Bar
  pdf.setFillColor(15, 23, 42);
  pdf.rect(12, 12, 186, 28, 'F');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.setTextColor(255, 255, 255);
  pdf.text('MORE COMMUNITY — VENUE SAFETY PACK', 105, 23, { align: 'center' });

  pdf.setFontSize(8.5);
  pdf.setTextColor(247, 153, 132);
  pdf.text('ORGANISER RISK MANAGEMENT & SAFETY SUMMARY (NOT AN INSURANCE POLICY)', 105, 32, { align: 'center' });

  // Intro
  pdf.setTextColor(30, 41, 59);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.text('FOR VENUE MANAGERS & LOCAL AUTHORITIES', 105, 48, { align: 'center' });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.2);
  pdf.text('This summary records the safety protocols used by the independent community organiser named below.', 105, 54, { align: 'center' });
  pdf.text('More Community is a listing & group-management platform and does not underwrite insurance.', 105, 59, { align: 'center' });

  // Details Box
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(226, 232, 240);
  pdf.roundedRect(20, 66, 170, 122, 3, 3, 'FD');

  const rows = [
    ['Community Group:', commName],
    ['Independent Organiser:', organizer],
    ['Attendee Safety Check-In:', 'Digital participation acknowledgement & optional emergency contact on RSVP'],
    ['Risk Assessment:', '5-step hazard identification & control template prepared per event'],
    ['First Aid & Escalation:', 'Host safety briefing & 999 emergency escalation procedure'],
    ['Independent PLI Insurer:', insurerName],
    ['Independent Policy Ref:', policyNo],
    ['PLI Expiry Date:', expiryText],
    ['Document Issued:', issueDate],
  ];

  let currentY = 76;
  rows.forEach(([label, value], idx) => {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(71, 85, 105);
    pdf.text(label, 26, currentY);

    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(15, 23, 42);
    const splitValue = pdf.splitTextToSize(String(value), 96);
    pdf.text(splitValue, 84, currentY);

    currentY += Math.max(splitValue.length * 4.6, 10);

    if (idx < rows.length - 1) {
      pdf.setDrawColor(241, 245, 249);
      pdf.setLineWidth(0.2);
      pdf.line(26, currentY - 2.5, 184, currentY - 2.5);
    }
  });

  // Regulatory & Verification Notice
  pdf.setFillColor(255, 247, 237);
  pdf.setDrawColor(253, 186, 116);
  pdf.roundedRect(20, 196, 170, 50, 3, 3, 'FD');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(154, 52, 18);
  pdf.text('IMPORTANT INSURANCE & REGULATORY NOTICE', 26, 204);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(51, 65, 85);
  const notes = [
    '• Not an Insurance Certificate: More Community Ltd is not FCA-regulated and does not provide or underwrite Public Liability Insurance.',
    '• Independent Cover Verification: Where a venue or council requires Public Liability Insurance, the organiser should provide their official insurer schedule directly alongside this safety summary.',
    '• Independent Host Responsibility: Community groups listed on morecommunity.app are organised independently by their named hosts.',
  ];
  let noteY = 211;
  notes.forEach((note) => {
    const splitNote = pdf.splitTextToSize(note, 158);
    pdf.text(splitNote, 26, noteY);
    noteY += splitNote.length * 4 + 2.5;
  });

  // Signatures
  pdf.setDrawColor(203, 213, 225);
  pdf.setLineWidth(0.4);
  pdf.line(26, 265, 85, 265);
  pdf.line(125, 265, 184, 265);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(30, 41, 59);
  pdf.text('Generated via More Community', 26, 270);
  pdf.text('Independent Community Organiser', 125, 270);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(100, 116, 139);
  pdf.text(`morecommunity.app • ${issueDate}`, 26, 274);
  pdf.text(organizer, 125, 274);

  const cleanFileName = `MORE-Venue-Safety-Summary-${commName.replace(/[^a-zA-Z0-9]/g, '-')}.pdf`;
  pdf.save(cleanFileName);
}

// Backwards-compatible alias for existing callers
export const generatePliCertificatePdf = generateSafetyDeclarationPdf;

/**
 * Generates an Event Risk Assessment & Method Statement (RAMS) PDF template for venue and council applications.
 */
export function generateRamsPdf({ community, event, leaderName }) {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const commName = community?.name || 'Community';
  const evTitle = event?.title || 'Community Gathering';
  const evDate = event?.date || 'Scheduled Date';
  const evTime = event?.time || '10:00';
  const evLoc = cleanLocationName(event?.location || 'Designated Venue / Meeting Point');
  const lead = leaderName || 'Lead Organiser';
  const hasRealPli = hasValidRecordedInsurance(community);
  const insuranceLine = hasRealPli
    ? `${community.insurance_tier || 'Independent Insurer'} (${community.insurance_policy_number})`
    : 'Attach host PLI certificate if required';
  const capacity = event?.maxCapacity || event?.attendees || 25;

  // Header Box
  pdf.setFillColor(15, 23, 42);
  pdf.rect(10, 10, 190, 24, 'F');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.setTextColor(255, 255, 255);
  pdf.text('EVENT RISK ASSESSMENT & SAFETY TEMPLATE (RAMS)', 105, 20, { align: 'center' });

  pdf.setFontSize(8.5);
  pdf.setTextColor(247, 153, 132);
  pdf.text('Prepared by Independent Event Organiser via More Community', 105, 28, { align: 'center' });

  // Section 1: Event Summary
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(15, 23, 42);
  pdf.text('1. EVENT & ORGANISER PARTICULARS', 12, 42);

  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(226, 232, 240);
  pdf.roundedRect(12, 46, 186, 36, 2, 2, 'FD');

  const metaCols = [
    ['Event Title:', evTitle],
    ['Community Group:', commName],
    ['Date & Time:', `${evDate} at ${evTime}`],
    ['Venue / Start Point:', evLoc],
    ['Lead Organiser:', lead],
    ['Expected Attendees:', `Approx. ${capacity} participants`],
    ['Host PLI On File:', insuranceLine],
    ['Emergency Contact:', `${lead} (First Aid Kit / 999 Ready)`],
  ];

  metaCols.forEach(([lbl, val], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = col === 0 ? 16 : 108;
    const y = 53 + row * 7.5;

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(71, 85, 105);
    pdf.text(lbl, x, y);

    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(15, 23, 42);
    pdf.text(pdf.splitTextToSize(String(val), 55)[0], x + 34, y);
  });

  // Section 2: Hazard Identification & Risk Matrix
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(15, 23, 42);
  pdf.text('2. HAZARD IDENTIFICATION & CONTROL MEASURES', 12, 90);

  pdf.setFillColor(30, 41, 59);
  pdf.rect(12, 94, 186, 8, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(255, 255, 255);
  pdf.text('Hazard / Activity', 16, 99.5);
  pdf.text('Who is at Risk', 62, 99.5);
  pdf.text('Initial Risk', 92, 99.5);
  pdf.text('Control Measures & Mitigations', 116, 99.5);
  pdf.text('Residual', 184, 99.5);

  const hazards = [
    {
      hazard: 'Slips, Trips & Falls\n(Wet paths, uneven trails, steps)',
      risk: 'Members & Public',
      initial: 'Med',
      controls: 'Pre-event route check. Briefing on suitable footwear. Avoid unlit or icy paths. Lead moves at comfortable pace with rear sweeper.',
      res: 'Low',
    },
    {
      hazard: 'Road Crossings & Traffic\n(Urban routes, road transit)',
      risk: 'Pedestrians',
      initial: 'High',
      controls: 'Use signalised or zebra crossings where available. Group waits for full clearance before crossing. High-vis encouraged in low light.',
      res: 'Low',
    },
    {
      hazard: 'Adverse Weather\n(Extreme heat, heavy rain, gale)',
      risk: 'All Participants',
      initial: 'Med',
      controls: 'Check Met Office forecast beforehand. Hydration reminders. Postpone or move indoors via Quick Plan Change if severe warnings issue.',
      res: 'Low',
    },
    {
      hazard: 'Medical Emergency\n(Sudden illness, fainting, sprain)',
      risk: 'Affected Member',
      initial: 'Med',
      controls: 'Basic first aid kit carried. Charged mobile phone for 999 escalation. Optional ICE emergency contacts stored in RSVP register.',
      res: 'Low',
    },
    {
      hazard: 'Lost / Separated Persons\n(Large groups, parkland trails)',
      risk: 'New Members',
      initial: 'Med',
      controls: 'Registration check-in at start and finish. Co-host acts as rear sweeper. Agreed regrouping checkpoints every 15–20 minutes.',
      res: 'Low',
    },
  ];

  let tableY = 102;
  hazards.forEach((h, idx) => {
    pdf.setFillColor(idx % 2 === 0 ? 255 : 248, 250, 252);
    pdf.rect(12, tableY, 186, 17, 'F');
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.2);
    pdf.line(12, tableY + 17, 198, tableY + 17);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(h.hazard.split('\n')[0], 16, tableY + 5.5);
    if (h.hazard.includes('\n')) {
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(100, 116, 139);
      pdf.text(h.hazard.split('\n')[1], 16, tableY + 9.5);
    }

    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(51, 65, 85);
    pdf.text(h.risk, 62, tableY + 7);

    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(h.initial === 'High' ? 220 : 180, h.initial === 'High' ? 38 : 100, 38);
    pdf.text(h.initial, 94, tableY + 7);

    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(30, 41, 59);
    const splitCtrl = pdf.splitTextToSize(h.controls, 64);
    pdf.text(splitCtrl, 116, tableY + 5.5);

    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(22, 163, 74);
    pdf.text(h.res, 186, tableY + 7);

    tableY += 17;
  });

  // Section 3: Emergency Protocol & Sign-off
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(15, 23, 42);
  pdf.text('3. EMERGENCY ESCALATION & ORGANISER SIGN-OFF', 12, 198);

  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(226, 232, 240);
  pdf.roundedRect(12, 202, 186, 68, 2, 2, 'FD');

  const emergencySteps = [
    '1. Immediate Safety: Pause the group safely and assess any injured participant.',
    '2. Emergency Services: Call 999 / 112 immediately for serious injury, chest pain, head trauma, or collapse.',
    '3. Exact Location: Share precise meeting point / GPS pin or What3Words with emergency responders.',
    '4. Host Review: Review and adapt this template to match your specific route, venue, or activity before the meetup.',
  ];

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text('Emergency Response Procedure:', 16, 209);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(51, 65, 85);
  emergencySteps.forEach((s, idx) => {
    pdf.text(s, 16, 215 + idx * 5);
  });

  pdf.line(16, 254, 85, 254);
  pdf.line(116, 254, 185, 254);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(15, 23, 42);
  pdf.text('Lead Organiser Signature:', 16, 259);
  pdf.text('Date Reviewed:', 116, 259);

  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(100, 116, 139);
  pdf.text(lead, 16, 264);
  pdf.text(new Date().toLocaleDateString('en-GB'), 116, 264);

  const cleanFileName = `MORE-RAMS-${evTitle.replace(/[^a-zA-Z0-9]/g, '-')}.pdf`;
  pdf.save(cleanFileName);
}
