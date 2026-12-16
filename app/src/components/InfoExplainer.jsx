"use client";
import React, { useState, useEffect, useCallback } from 'react';
import {
  Question,
  CheckCircle as CheckCircle2,
  Sparkle as Sparkles,
  SpeakerHigh,
  StopCircle,
  TextAa,
  Eye,
  Pulse as Activity,
  ChatCenteredText,
} from '@phosphor-icons/react';
import BaseModal from './ui/BaseModal';
import { useAppContext } from '../context/AppContext';

const STORAGE_KEY = 'more_seen_explainers_v1';

export function hasSeenExplainer(key) {
  if (typeof window === 'undefined' || !key) return true;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const seen = raw ? JSON.parse(raw) : {};
    return Boolean(seen[key]);
  } catch {
    return false;
  }
}

export function markExplainerSeen(key) {
  if (typeof window === 'undefined' || !key) return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const seen = raw ? JSON.parse(raw) : {};
    seen[key] = true;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seen));
  } catch {
    // ignore storage errors
  }
}

export const EXPLAINER_CONTENT = {
  // ── Page-level Guides (used by the header ? Help button) ──────────────────
  page_home: {
    badge: 'Home Guide',
    title: 'How Your Home Screen Works',
    summary: 'Your personal hub for upcoming meetups, communities you have joined, and quick links to explore locally.',
    steps: [
      'Your next booked events appear near the top so you can check the time, meeting pin, and Check-In Code (QR) in one tap.',
      'Scroll down to see updates from your joined communities or browse suggested local groups nearby.',
      'Use the bottom bar (or top bar on laptop) to jump between Home, Discover, Events, and Chat anytime.'
    ],
    tip: 'Everything on More Community is free to browse and free to join—there are never hidden subscriptions for members.'
  },
  page_discover: {
    badge: 'Discover Guide',
    title: 'Find Local Groups & Ideas',
    summary: 'Explore real-life clubs, walks, socials, and local ideas gathering momentum near you.',
    steps: [
      'Filter by town or interest pills (like Walking, Coffee & Socials, or Creative) to narrow down what fits you.',
      'Switch between List, Map, or Swipe view to browse whichever way feels easiest.',
      'Scroll to "Local Ideas Gathering Momentum" to back a new meetup idea—tapping "I’m In!" is free and carries zero pressure.'
    ],
    tip: 'Joining a community is always free, and you can mute notifications or leave anytime in one tap.'
  },
  page_events: {
    badge: 'Events Guide',
    title: 'Browse & Book Upcoming Meetups',
    summary: 'Every upcoming walk, coffee catch-up, workshop, and social across your local communities in one calendar.',
    steps: [
      'Tap any event card to see the meeting place, start time, who is going, and whether it is free or ticketed.',
      'Tap "I’m Going" to reserve your spot—you will get a Digital Pass and optional calendar reminder.',
      'Use the search bar or filter chips at the top to find free events, this weekend’s plans, or a specific group.'
    ],
    tip: 'If plans change, open the event and cancel your spot anytime so someone on the waitlist can take your place.'
  },
  page_event_detail: {
    badge: 'Event Page Guide',
    title: 'Booking, Meeting Pin & Check-In',
    summary: 'Everything you need before and on the day of this meetup, all on one page.',
    steps: [
      'Tap "I’m Going" to book your spot (free events cost £0; paid events use secure Stripe checkout).',
      'Check the Meeting Point map pin and any host notes before setting off.',
      'On arrival, either tap GPS Check-In or simply give your name to the host—you never need GPS or a printed ticket.'
    ],
    tip: 'Questions about parking, pace, or coming solo? Post in the Event Q&A below—only attendees and the host see it.'
  },
  page_community: {
    badge: 'Community Page Guide',
    title: 'Inside a Local Community',
    summary: 'See what this group is all about, who organises it, and when they next meet in person.',
    steps: [
      'Tap "Join Community" (free) to unlock group chat, polls, and updates whenever new dates go live.',
      'Check the Upcoming Events tab to book your first meetup—newcomers and solo visitors are always welcome.',
      'Tap the Community Chat tab to say hello or ask a friendly question before you attend.'
    ],
    tip: 'You stay in complete control of alerts—you can mute any community or leave whenever you like.'
  },
  page_chat: {
    badge: 'Chat Guide',
    title: 'How Messaging Works Safely',
    summary: 'Chat keeps conversations calm and organised so you only hear from the groups and events you care about.',
    steps: [
      'Group Channels are shared with everyone in a community (great for general chat and welcome intros).',
      'Event Q&A chats are just for people attending a specific meetup (car shares, weather checks, meeting spot updates).',
      'Direct Messages are private 1-to-1 conversations—you can mute, block, or report anyone in one tap.'
    ],
    tip: 'New to a group? A quick "Hi, coming solo to Sunday’s walk!" is the easiest way to meet friendly faces beforehand.'
  },
  page_dashboard: {
    badge: 'Leader Dashboard Guide',
    title: 'Run Your Community Calmly',
    summary: 'Your all-in-one organiser hub for scheduling events, checking people in, and welcoming members without spreadsheet stress.',
    steps: [
      'Start in Calm View for just the essentials—switch to Full Pro Tools anytime without losing any data.',
      'Tap "+ Create Event" to add a one-off or recurring meetup, upload or AI-fit a cover photo, and toggle options like Emergency Contacts.',
      'On event day, tap "Registration" to tick people off by full name, scan QR codes, or add walk-ins—even offline on trails.'
    ],
    tip: 'Every core leader tool is 100% free forever. Free events never incur any platform fees.'
  },
  page_settings: {
    badge: 'Settings Guide',
    title: 'Your Comfort, Privacy & Alerts',
    summary: 'Tailor text size, screen contrast, email alerts, calendar sync, and your private emergency contact.',
    steps: [
      'Use Accessibility & Comfort to turn on Larger Text, High Contrast, Reduced Motion, or Extra Help Labels.',
      'Add an optional Emergency Contact (ICE)—it stays completely private and only shares with a host when an event asks for it.',
      'Turn email reminders or push notifications on or off whenever you like.'
    ],
    tip: 'Comfort settings (like Larger Text and High Contrast) save straight to your device so the whole app stays easy to read.'
  },

  // ── Leader Explainers ─────────────────────────────────────────────────────
  leader_calm_vs_pro: {
    badge: 'Leader View Mode',
    title: 'Calm View vs Full Pro Tools',
    summary: 'Choose how much you want on screen—both views use the exact same live community data.',
    steps: [
      'Calm View shows only the essentials: your next event, Registration check-in, and quick member invites.',
      'Full Pro Tools unlocks extra tabs like Member Care, Sponsors, Broadcasts, Polls, and Venue Safety Packs.',
      'Switching back and forth never deletes or changes anything—pick whichever feels most comfortable today.'
    ],
    tip: 'Most leaders keep Calm View on their phone for event mornings and use Full Pro Tools when planning ahead.'
  },
  leader_registration: {
    badge: 'Event Day Check-In',
    title: 'How Registration & Day Tools Work',
    summary: 'Tick attendees in quickly on your phone—works even if mobile signal drops out on a trail.',
    steps: [
      'Tap "Check In" next to each attendee’s full name as they arrive, or tap "Scan QR" to scan their Digital Pass.',
      'Tap the handshake icon to mark someone as a Helper (someone helping welcome newcomers or tail-walk).',
      'Use the "Walk-In / QR" tab to add people who turned up on the day—and tap any ICE phone badge to call their emergency contact instantly.'
    ],
    tip: 'Check-ins save locally if you lose signal and sync automatically once you are back online at the café or pub.'
  },
  leader_event_options: {
    badge: 'Event Options Guide',
    title: 'Choosing the Right Event Toggles',
    summary: 'Every option is optional—leave defaults as they are for casual socials, or switch extras on when needed.',
    steps: [
      'Require Emergency Contact (ICE): Great for walks, runs, outdoor swims, or active sessions—keeps emergency phone numbers private to hosts only.',
      'Require Host Approval: Ideal for small peer-support circles or home suppers where you want to confirm each spot first.',
      'Allow +1 Guests & Carpool Hub: Let members bring a friend or share lifts safely without exposing personal phone numbers.'
    ],
    tip: 'You can edit any toggle later—even after publishing the event.'
  },
  leader_ai_cover: {
    badge: 'Smart Cover Photos',
    title: 'Upload Any Photo or Generate One',
    summary: 'Never worry about awkward cropping—the app automatically fits your cover for both mobile cards and wide laptop headers.',
    steps: [
      'Upload any photo, poster, or logo from your phone—if it is portrait or square, AI Auto-Fit expands or frames it cleanly to 16:9.',
      'Prefer to create a brand-new cover? Use the AI Cover Studio to generate a custom visual in seconds.',
      'You always see a live Mobile Card and Desktop Banner preview before saving, and can tap "Use Original" anytime.'
    ],
    tip: 'Keep faces and key words inside the dashed Safe Zone box so nothing is ever cut off on any screen.'
  },
  leader_events: {
    badge: 'Leader Guide',
    title: 'Events, AI Studio & Posters',
    summary: 'Everything you need to plan, promote, and run great in-person events without juggling five different apps.',
    steps: [
      'Use AI Co-Pilot or Magic AI Draft to turn a rough sentence into a full event, poll, or announcement in seconds.',
      'Click "Flyer & Poster" on any event to export a print-ready poster with a built-in Check-In Code (QR) for local cafés.',
      'On the day, open Registration or the QR Scanner on your phone to check members in with one tap.'
    ],
    tip: 'You can duplicate any past event or set a recurring schedule (weekly, fortnightly, or monthly) in one click.'
  },
  leader_people: {
    badge: 'Member Care & Automation',
    title: 'Keep Members Feeling Welcome',
    summary: 'See who is active, who hasn’t been along lately, and let friendly automated messages welcome newcomers.',
    steps: [
      'Member Care groups attendees into Active, Engaged, Haven’t Seen Lately, and Inactive based on real check-ins.',
      'Automated Triggers send warm welcome notes to new joiners and helpful reminders before events.',
      'Use Broadcasts, Polls, or the Idea Board to ask members what they want to do next.'
    ],
    tip: 'A quick, kind message to someone you haven’t seen lately is the easiest way to help them feel welcome back.'
  },
  leader_monetisation: {
    badge: 'Funding & Payouts',
    title: 'Fund Your Community, Not Out-of-Pocket',
    summary: 'Accept paid memberships, sell event tickets, or partner with local sponsors so your club pays for itself.',
    steps: [
      'Connect your UK bank once via Stripe to receive automated Faster Payments payouts.',
      'Local business sponsorships send 80% straight to your community fund (and you approve every sponsor first).',
      'Platform fee is a flat 5% on paid tickets (£0 booking fee added for members), plus standard Stripe card fees.'
    ],
    tip: 'Free community events always cost £0 to host and £0 for members to book.'
  },
  leader_experiences: {
    badge: 'Specialist Vault',
    title: 'Book Vetted Coaches & Specialists',
    summary: 'Bring guest instructors, wellbeing coaches, or creative teachers to your group without chasing invoices.',
    steps: [
      'Browse specialists with verified qualifications and £5M insurance cover.',
      'Review 1-on-1 session pitches from local providers in one tap—zero inbox spam.',
      'Ticketed guest sessions hold funds safely in 24–48h post-event escrow.'
    ],
    tip: 'You can add a club fund markup to guest experiences, and 100% of your markup goes straight to your club.'
  },
  leader_network: {
    badge: 'Town Network',
    title: 'Co-Host & Grow Sister Chapters',
    summary: 'Team up with other local communities to co-host events or expand into neighbouring towns.',
    steps: [
      'Use "Promote to My Community" to share a partner group’s event onto your calendar.',
      'Assign trusted deputy co-hosts so no community relies on just one person.',
      'Launch sister chapters in nearby towns using your proven event format.'
    ],
    tip: 'Shared leadership prevents organiser burnout and keeps your calendar active even when you take a break.'
  },
  leader_pro: {
    badge: 'Club Safety & Insurance Vault (Free)',
    title: 'Free Safety Packs & Independent PLI Tracking',
    summary: 'Every club on More Community gets free venue safety templates and a vault to record independent UK Public Liability Insurance.',
    steps: [
      'Generate free 1-click Event Risk Assessment (RAMS) PDFs and safety summaries for councils, parks, and halls.',
      'Record your independent UK Public Liability insurer, policy number, and expiry date to display an Insured Host badge.',
      'Need cover? Compare independent FCA-regulated UK insurers directly—More Community does not advise on or sell insurance.'
    ],
    tip: 'One £15/mo local Club Supporter sends £144/yr (80%) to your club fund—often enough to pay for an annual grassroots PLI policy.'
  },
  leader_crm_card: {
    badge: 'Member Care',
    title: 'How Member Engagement Works',
    summary: 'More Community tracks event check-ins automatically so you can spot newcomers and regulars at a glance.',
    steps: [
      'Active & Engaged: Members attending regularly or recently.',
      'Haven’t Seen Lately: Members who used to attend and may appreciate a friendly hello.',
      'Inactive: Members who haven’t checked in for a while.'
    ],
    tip: 'Ticking attendees off in Registration keeps these numbers accurate automatically.'
  },
  leader_flyer: {
    badge: 'Flyer & Poster Studio',
    title: 'Print-Ready Posters in Seconds',
    summary: 'Turn any event into a clean, branded poster for local cafés, community noticeboards, or Instagram.',
    steps: [
      'Pick a layout and choose a style with your event Check-In Code (QR) built right in.',
      'Anyone scanning the QR code on a noticeboard lands straight on your event booking page.',
      'Download as an image or PDF ready to print or share.'
    ],
    tip: 'Putting a poster in the café where you meet is one of the fastest ways to reach locals who aren’t on social media.'
  },
  leader_sponsors: {
    badge: 'Local Sponsors',
    title: 'How Local Sponsorships Work',
    summary: 'Trusted local businesses can support your community in exchange for a calm, respectful thank-you badge.',
    steps: [
      'You always review and approve any local business before their logo or offer appears on your community page.',
      '80% of every sponsorship goes straight into your community fund; 20% helps keep More Community free for leaders.',
      'You can pause or cancel a sponsorship anytime.'
    ],
    tip: 'Think local cafés, sports shops, wellness studios, or independent venues your members already love.'
  },

  // ── Member Explainers ─────────────────────────────────────────────────────
  member_rsvp: {
    badge: 'Booking a Spot',
    title: 'How Booking ("I’m Going") Works',
    summary: 'Reserving your place takes one tap and helps the organiser know how many friendly faces to expect.',
    steps: [
      'Free events cost £0—just tap "I’m Going" and you are instantly confirmed.',
      'Paid events use secure Stripe card or Apple/Google Pay checkout inside the app.',
      'If an event is full, joining the Waitlist automatically lets you know if a spot opens up.'
    ],
    tip: 'Plans change! You can cancel your spot anytime on the event page so someone else can join.'
  },
  member_gps_checkin: {
    badge: 'On-Site Check-In',
    title: 'How Check-In Works (GPS Is Optional)',
    summary: 'Checking in lets the organiser know you arrived safely and unlocks your community attendance badges.',
    steps: [
      'When you are near the meeting spot, tap "Check In" to confirm you are there in one tap.',
      'We only check your location for that single moment—we never track you in the background.',
      'Prefer not to share GPS? No problem at all—just tell the host your name and they will tick you in.'
    ],
    tip: 'If mobile signal is patchy on a trail, the host can still check everyone in offline.'
  },
  member_emergency_contact: {
    badge: 'Private Safety Contact',
    title: 'Why Emergency Contact (ICE) Is Asked',
    summary: 'Some outdoor walks, runs, or active meetups ask for an "In Case of Emergency" contact so hosts can look after you if needed.',
    steps: [
      'Your emergency contact name and number are 100% private—other members can NEVER see them.',
      'Only the organiser of this specific event can view them during the meetup.',
      'We save them privately to your account so you don’t have to re-type them next time, and you can edit or clear them anytime in Settings.'
    ],
    tip: 'You can add a partner, family member, or trusted friend—whoever you would want contacted first.'
  },
  member_badges: {
    badge: 'Community Badges',
    title: 'What Member Badges Mean',
    summary: 'Warm little markers that help newcomers and regulars recognise each other.',
    steps: [
      'First-Timer: Shown to the host so they know to give you an extra warm welcome on your first meetup.',
      'Helper: Someone helping the organiser welcome newcomers, lead a pace group, or tail-walk.',
      'Regular / Verified: Members who have checked in to real-world meetups with the group.'
    ],
    tip: 'Going solo for the first time? Almost every More Community meetup has several first-timers—hosts love looking out for you.'
  },
  member_chat_types: {
    badge: 'Messaging Privacy',
    title: 'Who Sees My Messages?',
    summary: 'More Community separates group chat, event Q&A, and private messages so nothing goes to the wrong place.',
    steps: [
      'Group Channels: Visible to members of that community.',
      'Event Q&A: Visible only to the organiser and people looking at or booked onto that event.',
      'Direct Messages: Private 1-to-1 chat between you and one other person—you can mute or block anytime.'
    ],
    tip: 'Tap the bell or settings icon anytime if you want quieter chat notifications.'
  },
  member_calendar_sync: {
    badge: 'Calendar Sync',
    title: 'Auto-Sync Meetups to Your Phone Calendar',
    summary: 'Connect your personal calendar link once so every event you book appears automatically on Apple, Google, or Outlook Calendar.',
    steps: [
      'Copy your private calendar link and paste it into "Add Calendar by URL" on Google, Apple, or Outlook.',
      'Whenever you book or cancel an event on More Community, your phone calendar updates automatically.',
      'Your calendar link is private to you—never share it publicly.'
    ],
    tip: 'You can also add a single event one at a time using "Add to Calendar" on any event page.'
  },
  member_ticket: {
    badge: 'Your Digital Pass',
    title: 'How Your Event Pass Works',
    summary: 'No printing needed. Your Digital Pass stays saved on your phone even if you lose mobile signal.',
    steps: [
      'Show your Check-In Code (QR) to the host when you arrive—or just tell them your name.',
      'Tap "Add to Calendar" so you get an automatic reminder before the event.',
      'Bringing a friend? Add them with a +1 Guest Pass (free on free events, no extra sign-up needed).'
    ],
    tip: 'Check the exact meeting pin on your pass before setting off so you know right where to find the group.'
  },
  member_carpool: {
    badge: 'Carpool Hub',
    title: 'Share a Lift Safely',
    summary: 'Coordinate rides with fellow attendees without giving out your personal phone number.',
    steps: [
      'Drivers can offer spare seats with their rough pickup area and departure time.',
      'Members without transport can request a seat in one tap.',
      'Pickup details are shared privately once the driver confirms your seat.'
    ],
    tip: 'Sharing a lift is a great way to break the ice before you even arrive at the event.'
  },
  member_ideas: {
    badge: 'Local Idea Board',
    title: 'Test a Local Meetup Idea',
    summary: 'Have an idea for a walk, coffee morning, craft night, or social? Gauge local interest before planning a thing.',
    steps: [
      'Share a short title, vibe, and how many people it would take to get meetup #1 going.',
      'Other locals tap "I’m In!" to show interest—no pressure or payment needed.',
      'You can offer to host meetup #1 yourself OR tick "Looking for someone to host" so a local organiser can step up.'
    ],
    tip: 'Even a simple "Sunday morning dog walk & coffee" often hits its target in a few days.'
  },
  member_discover: {
    badge: 'Explore Communities',
    title: 'Find Groups & Events Your Way',
    summary: 'Switch between List, Map, or Swipe view to discover what is happening nearby.',
    steps: [
      'Use category pills to filter by interests like Creative, Fitness, Social, or Walking.',
      'Switch to Map view to see events and groups right around your neighbourhood.',
      'Tap any group to preview upcoming events before you join.'
    ],
    tip: 'Joining a community is always free, and you can leave or mute notifications anytime.'
  },

  // ── Admin Console Guides (plain-English explanations for every /admin tab) ──
  admin_overview: {
    badge: 'Admin Guide · Overview',
    title: 'Your Daily Snapshot',
    summary: 'A quick morning check-in showing what is happening across More Community today.',
    steps: [
      'See live totals for registered people, active groups, and meetups happening today.',
      'Spot anything urgent right away—such as pending group approvals or open safety reports.',
      'Use the View switcher (Leader / Member / Sponsor / Host) to preview how the app looks from someone else’s shoes.'
    ],
    tip: 'Previewing another role never changes live user data—click "Exit Preview" anytime to return to Admin.'
  },
  admin_communities: {
    badge: 'Admin Guide · Communities',
    title: 'Manage Local Groups',
    summary: 'Review every community on the platform, verify trusted organisers, and choose who is featured.',
    steps: [
      'Toggle Verified to display the blue trust tick on established local groups.',
      'Toggle Featured to highlight a group near the top of Discover.',
      'Open any group to inspect its leader, member count, or open its public page.'
    ],
    tip: 'New grassroots clubs can launch free straight away; verifying them gives first-timers extra confidence.'
  },
  admin_users: {
    badge: 'Admin Guide · Users',
    title: 'Member Directory & Account Care',
    summary: 'Look up any registered person, check which groups they belong to, or step in if an account needs help.',
    steps: [
      'Search by name or email to find a member or community leader quickly.',
      'View their role, joined groups, and recent attendance.',
      'Suspend or reinstate an account if there is ever a genuine trust & safety concern.'
    ],
    tip: 'Suspending an account blocks login and hides their posts without deleting audit records.'
  },
  admin_events: {
    badge: 'Admin Guide · All Events',
    title: 'Every Meetup Across the Platform',
    summary: 'View upcoming and past events across all communities, check attendance lists, or send reminders.',
    steps: [
      'Expand any event to see who has booked, who has checked in, and whether it is free or ticketed.',
      'Use "Send Reminder" to nudge attendees before an event starts.',
      'Cancel or reinstate an event if a leader asks the team for help.'
    ],
    tip: 'Leaders normally manage their own events from their Leader Hub—this tab is your central oversight view.'
  },
  admin_analytics: {
    badge: 'Admin Guide · Analytics',
    title: 'Understanding Growth & Activity Numbers',
    summary: 'Shows how many people are joining and returning to the app—no data-science degree needed.',
    steps: [
      'Daily Active People (DAU): How many unique people used the app on an average day.',
      'Monthly Active People (MAU): How many unique people used the app in the past 30 days.',
      'Repeat Return Rate (Stickiness): The percentage of monthly users who come back on a typical day—above 20% means people are forming a real habit.'
    ],
    tip: 'Use "Copy Summary" or "Export CSV" whenever you want clean numbers for an investor or council update.'
  },
  admin_leader_pipeline: {
    badge: 'Admin Guide · Leader Pipeline',
    title: 'Track Future Group Organisers',
    summary: 'A simple shared list for the team to keep track of local club leaders you are inviting onto More Community.',
    steps: [
      'Add any walk leader, run club captain, or workshop organiser you speak with.',
      'Move them from Prospect → Pitched → In Talks → Onboarding → Active as conversations progress.',
      'Changes sync automatically across the whole admin team.'
    ],
    tip: 'Add a quick note after every coffee chat so anyone on the team knows the next step.'
  },
  admin_revenue: {
    badge: 'Admin Guide · Revenue & Sponsors',
    title: 'Tickets, Local Sponsors & Leader Payouts',
    summary: 'Tracks paid event tickets, local business sponsorships, and how much money goes to community leaders.',
    steps: [
      'Total Ticket Sales: Full value of paid event tickets booked across the platform.',
      'More Platform Fee: Flat 5% on paid tickets (£0 added for buyers). Leaders keep 95% (minus standard Stripe card fees).',
      'Local Sponsorships: Monthly support from local businesses—80% goes straight to the community fund and 20% supports More Community.'
    ],
    tip: 'Free events always cost £0 in fees for both leaders and members.'
  },
  admin_ai_connector: {
    badge: 'What Is the AI Connector Link?',
    title: 'Letting AI Assistants Recommend Local Meetups',
    summary: 'This link (known technically as an "MCP URL") lets AI apps like Claude or ChatGPT safely read More Community’s public list of upcoming local events.',
    steps: [
      'When someone asks an AI assistant "What walks or socials are on near Tunbridge Wells this weekend?", the AI can check More Community live and recommend real local groups.',
      'You do NOT need to touch this day-to-day—it works automatically in the background once connected.',
      'The numbers below track how many times AI assistants searched More Community and how many people clicked through to book, plus let you send monthly thank-you impact emails to local sponsors.'
    ],
    tip: 'Only click "Copy AI Connector Link" if you want to plug More Community into Claude or another AI assistant to test how it answers.'
  },
  admin_group_map: {
    badge: 'Admin Guide · Group Map',
    title: 'Where Active Communities Are Based',
    summary: 'Visual map showing every local group’s home area across Kent, Sussex, and beyond.',
    steps: [
      'Green pins show active groups with recent meetups; amber or red pins help spot quieter areas.',
      'Switch between Road, Satellite, and Terrain map styles using the buttons at the top right.',
      'Click any pin to see the group’s name, town, and member count.'
    ],
    tip: 'Great for spotting nearby towns where More Community doesn’t have a walking or social group yet.'
  },
  admin_moderation: {
    badge: 'Admin Guide · Moderation',
    title: 'Trust, Safety & Approvals Queue',
    summary: 'One calm inbox for anything that needs a human decision from the More Community team.',
    steps: [
      'Safety Reports: Flags submitted by members about a person or group—inspect, suspend if needed, or mark resolved.',
      'Pending Chapters: New sister-chapter requests waiting for approval.',
      'Suspended Accounts & Proposals: Review paused accounts or member event suggestions.'
    ],
    tip: 'When this screen says "All Clear — Zero Open Flags", nothing requires your attention.'
  },
  admin_announcements: {
    badge: 'Admin Guide · Announcements & Email',
    title: 'Weekly "What’s On" Email & Platform Updates',
    summary: 'Two ways to reach people: the automatic Sunday email digest and one-off app announcements.',
    steps: [
      'Weekly "What’s On" Email: Automatically emails members every Sunday at 5:00 PM UK time with upcoming events near them—edit the intro copy and send yourself a test preview anytime.',
      'Send Platform Announcement: Sends an immediate in-app notification either to Everyone or to Leaders Only (with a 2-step confirmation so nothing sends by mistake).',
      'Recent Feed Activity: Quick glance at the latest posts across community feeds.'
    ],
    tip: 'Always click "Send Test to Me" before saving major edits to the Sunday email.'
  },
  admin_system: {
    badge: 'Admin Guide · System & Exports',
    title: 'App Health, Backups & Search Tools',
    summary: 'Behind-the-scenes controls for checking app health, exporting spreadsheets, and keeping smart search fresh.',
    steps: [
      'Live Health & Error Monitor: Shows whether the database is online and lists any unexpected app errors.',
      'Audit & Financial Exports: Download clean CSV spreadsheets of users, communities, events, or revenue anytime.',
      'Smart Search Index: Keeps plain-English search working smoothly—new items update automatically.'
    ],
    tip: 'Everything here is read-only or safe to refresh—you can’t accidentally delete community data from this page.'
  },
  admin_ai_search: {
    badge: 'What Is Smart Search Indexing?',
    title: 'How Plain-English Search Works',
    summary: 'Powers the Discover search bar so people can type natural phrases like "gentle dog walk with coffee" and find matching groups even if those exact words aren’t in the title.',
    steps: [
      'New and edited groups and events are added to Smart Search automatically.',
      'Click "Update Missing Items" only if you imported data directly into the database.',
      'Click "Rebuild All" only if search results ever seem stale—it takes a few seconds and never affects live users.'
    ],
    tip: 'In normal day-to-day running, you rarely need to click either button.'
  },
  admin_error_monitor: {
    badge: 'Live Health & Error Monitor',
    title: 'How Error Alerts & "Resolve" Work',
    summary: 'Watches the live app 24/7 for unexpected glitches so you hear about them before users have to report them.',
    steps: [
      'When a brand-new error happens on live, it logs here once (repeats increment a ×N counter) and emails you automatically.',
      'Clicking "Resolve" simply marks the alert as handled and clears it from the Open list—it does not edit code on its own.',
      'Once a code fix is deployed, resolve the old alerts so any fresh problem stands out immediately.'
    ],
    tip: 'Your daily 8:00 AM Auto-Triage automation checks this list automatically and prepares tested fixes on dev if anything new appears.'
  }
};

export function resolvePageExplainerKey(pathname) {
  const path = String(pathname || '');
  if (path.startsWith('/dashboard')) return 'page_dashboard';
  if (path.startsWith('/discover')) return 'page_discover';
  if (path.startsWith('/events/')) return 'page_event_detail';
  if (path.startsWith('/events')) return 'page_events';
  if (path.startsWith('/community/')) return 'page_community';
  if (path.startsWith('/chat')) return 'page_chat';
  if (path.startsWith('/settings')) return 'page_settings';
  return 'page_home';
}

function useReadAloud(isOpen, textToSpeak) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    if (!isOpen) stopSpeaking();
    return () => stopSpeaking();
  }, [isOpen, stopSpeaking]);

  const toggleSpeak = useCallback(() => {
    if (!canSpeak) return;
    if (isSpeaking) {
      stopSpeaking();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(textToSpeak);
      utter.lang = 'en-GB';
      utter.rate = 0.96;
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utter);
    } catch {
      setIsSpeaking(false);
    }
  }, [canSpeak, isSpeaking, stopSpeaking, textToSpeak]);

  return { canSpeak, isSpeaking, toggleSpeak, stopSpeaking };
}

export function ExplainerModal({
  isOpen,
  onClose,
  badge,
  title,
  summary,
  steps = [],
  tip,
  onAction,
  actionLabel,
  extraFooterContent = null,
}) {
  const fullSpeechText = [title, summary, ...(steps || []), tip ? `Tip: ${tip}` : '']
    .filter(Boolean)
    .join('. ');
  const { canSpeak, isSpeaking, toggleSpeak, stopSpeaking } = useReadAloud(isOpen, fullSpeechText);

  if (!isOpen) return null;

  const handleClose = (e) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    stopSpeaking();
    onClose?.();
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={handleClose}
      size="sm"
      closedby="any"
      title={title}
      eyebrow={
        badge ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Sparkles size={11} /> {badge}
          </span>
        ) : undefined
      }
      footer={
        <>
          {canSpeak && (
            <button
              type="button"
              onClick={toggleSpeak}
              aria-pressed={isSpeaking}
              style={{
                padding: '10px 14px',
                minHeight: '44px',
                borderRadius: '10px',
                border: '1px solid var(--hairline-border-strong)',
                background: isSpeaking ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                color: isSpeaking ? 'var(--brand-accent)' : 'var(--ink-primary)',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                marginRight: 'auto',
              }}
            >
              {isSpeaking ? <StopCircle size={16} weight="fill" /> : <SpeakerHigh size={16} />}
              {isSpeaking ? 'Stop' : 'Listen'}
            </button>
          )}
          {onAction && actionLabel && (
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onAction();
                onClose?.();
              }}
              style={{
                padding: '10px 16px',
                minHeight: '44px',
                borderRadius: '10px',
                border: '1px solid rgba(242, 114, 87, 0.4)',
                background: 'var(--brand-accent-soft)',
                color: 'var(--brand-accent)',
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: 'pointer',
              }}
            >
              {actionLabel}
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={handleClose}
            style={{
              padding: '10px 20px',
              minHeight: '44px',
              borderRadius: '10px',
              border: 'none',
              background: 'var(--brand-accent)',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
            }}
          >
            Got it
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {summary && (
          <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.55, color: 'var(--ink-secondary)' }}>
            {summary}
          </p>
        )}

        {steps.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {steps.map((s, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                }}
              >
                <CheckCircle2 size={17} color="var(--brand-accent)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span style={{ fontSize: '0.88rem', lineHeight: 1.5, color: 'var(--ink-primary)' }}>{s}</span>
              </div>
            ))}
          </div>
        )}

        {tip && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'var(--brand-accent-soft)',
              border: '1px solid rgba(235, 87, 56, 0.28)',
              fontSize: '0.84rem',
              lineHeight: 1.5,
              color: 'var(--ink-primary)',
            }}
          >
            <strong style={{ color: 'var(--brand-accent)' }}>Tip:</strong> {tip}
          </div>
        )}

        {extraFooterContent}
      </div>
    </BaseModal>
  );
}

/**
 * Context-aware "How this page works" modal + 1-tap Reading & Comfort accessibility controls.
 * Triggered from the persistent `?` Help button in AppHeader.
 */
export function PageHelpDrawer({ isOpen, onClose, pathname }) {
  const ctx = useAppContext() || {};
  const {
    textScale = 'standard',
    setTextScale,
    highContrast = false,
    setHighContrast,
    reduceMotion = false,
    setReduceMotion,
    extraHints = false,
    setExtraHints,
  } = ctx;

  const pageKey = resolvePageExplainerKey(pathname);
  const preset = EXPLAINER_CONTENT[pageKey] || EXPLAINER_CONTENT.page_home;

  const comfortControls = (
    <div
      style={{
        marginTop: '6px',
        padding: '12px',
        borderRadius: '14px',
        background: 'var(--surface-elevated)',
        border: '1px solid var(--hairline-border-strong)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-muted)' }}>
        Reading &amp; Accessibility Comfort
      </div>

      {/* Text Size Segmented Control */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
          <TextAa size={16} color="var(--brand-accent)" /> Text Size
        </span>
        <div style={{ display: 'inline-flex', gap: '4px', padding: '3px', borderRadius: '10px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }}>
          {[
            { id: 'standard', label: 'Standard' },
            { id: 'large', label: 'Large' },
            { id: 'xlarge', label: 'XL' },
          ].map((opt) => {
            const active = textScale === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTextScale?.(opt.id)}
                style={{
                  minHeight: '34px',
                  padding: '0 10px',
                  borderRadius: '8px',
                  border: 'none',
                  background: active ? 'var(--brand-accent)' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Toggle Pills */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button
          type="button"
          aria-pressed={Boolean(extraHints)}
          onClick={() => setExtraHints?.((v) => !v)}
          style={{
            minHeight: '38px',
            padding: '6px 11px',
            borderRadius: '10px',
            border: extraHints ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
            background: extraHints ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
            color: extraHints ? 'var(--brand-accent)' : 'var(--ink-primary)',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <ChatCenteredText size={14} /> Extra Help Labels: {extraHints ? 'On' : 'Off'}
        </button>

        <button
          type="button"
          aria-pressed={Boolean(highContrast)}
          onClick={() => setHighContrast?.((v) => !v)}
          style={{
            minHeight: '38px',
            padding: '6px 11px',
            borderRadius: '10px',
            border: highContrast ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
            background: highContrast ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
            color: highContrast ? 'var(--brand-accent)' : 'var(--ink-primary)',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <Eye size={14} /> High Contrast: {highContrast ? 'On' : 'Off'}
        </button>

        <button
          type="button"
          aria-pressed={Boolean(reduceMotion)}
          onClick={() => setReduceMotion?.((v) => !v)}
          style={{
            minHeight: '38px',
            padding: '6px 11px',
            borderRadius: '10px',
            border: reduceMotion ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
            background: reduceMotion ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
            color: reduceMotion ? 'var(--brand-accent)' : 'var(--ink-primary)',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <Activity size={14} /> Reduce Motion: {reduceMotion ? 'On' : 'Off'}
        </button>
      </div>
    </div>
  );

  return (
    <ExplainerModal
      isOpen={isOpen}
      onClose={onClose}
      badge={preset.badge}
      title={preset.title}
      summary={preset.summary}
      steps={preset.steps}
      tip={preset.tip}
      extraFooterContent={comfortControls}
    />
  );
}

/**
 * Accessible contextual `?` help trigger.
 * - Uses a real `<button type="button">` with generous mobile hit area (min 36–40px)
 * - Displays a crisp `?` icon (and automatically expands to `? What's this?` when Extra Help Labels is enabled)
 */
export default function InfoExplainer({
  explainerKey,
  badge,
  title,
  summary,
  steps,
  tip,
  size = 16,
  label,
  style = {},
}) {
  const [open, setOpen] = useState(false);
  const appCtx = useAppContext() || {};
  const extraHints = Boolean(appCtx.extraHints);

  const preset = explainerKey ? EXPLAINER_CONTENT[explainerKey] : null;
  const resolved = {
    badge: badge || preset?.badge,
    title: title || preset?.title || 'How this works',
    summary: summary || preset?.summary || '',
    steps: steps || preset?.steps || [],
    tip: tip || preset?.tip,
  };

  const displayLabel = label || (extraHints ? "What's this?" : '');

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setOpen(true);
        }}
        title={`Explain: ${resolved.title}`}
        aria-label={`Help: explain ${resolved.title}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="interactive-press"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '5px',
          minWidth: displayLabel ? 'auto' : '32px',
          minHeight: '32px',
          padding: displayLabel ? '4px 10px' : '4px',
          borderRadius: '999px',
          border: '1px solid rgba(235, 87, 56, 0.42)',
          background: 'rgba(235, 87, 56, 0.13)',
          color: 'var(--brand-accent)',
          cursor: 'pointer',
          verticalAlign: 'middle',
          flexShrink: 0,
          fontSize: '0.75rem',
          fontWeight: 700,
          lineHeight: 1,
          ...style,
        }}
      >
        <Question size={size} weight="bold" aria-hidden="true" />
        {displayLabel && <span>{displayLabel}</span>}
      </button>

      <ExplainerModal
        isOpen={open}
        onClose={() => setOpen(false)}
        {...resolved}
      />
    </>
  );
}

export function FeatureUnlockModal({ featureKey, enabled = true }) {
  const [open, setOpen] = useState(false);
  const preset = featureKey ? EXPLAINER_CONTENT[featureKey] : null;

  useEffect(() => {
    if (!enabled || !featureKey || !preset) return;
    if (!hasSeenExplainer(featureKey)) {
      const timer = setTimeout(() => setOpen(true), 220);
      return () => clearTimeout(timer);
    }
  }, [featureKey, enabled, preset]);

  if (!preset) return null;

  const handleClose = () => {
    markExplainerSeen(featureKey);
    setOpen(false);
  };

  return (
    <ExplainerModal
      isOpen={open}
      onClose={handleClose}
      badge={preset.badge}
      title={preset.title}
      summary={preset.summary}
      steps={preset.steps}
      tip={preset.tip}
    />
  );
}
