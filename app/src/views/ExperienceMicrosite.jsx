"use client";
import React, { useState, useEffect } from 'react';
import { useParams, useRouter as useNavigate } from 'next/navigation';
import { MapPin, Clock, Users, ArrowLeft, ShareNetwork as Share2, Star, Sparkle as Sparkles, CalendarBlank as Calendar, Check, X, ShieldCheck, Info, Ticket, ArrowSquareOut as ExternalLink, CircleNotch as Loader2, CheckSquare as Vote, ChatCircle as MessageCircle } from '@phosphor-icons/react';
import { useAppContext } from '../context/AppContext';
import { useToast } from '../components/Toast';
import HostExperienceModal from '../components/HostExperienceModal';
import PitchExperienceModal from '../components/PitchExperienceModal';
import EventCreatedShareModal from '../components/EventCreatedShareModal';
import { isAffiliateExperience, parseExperienceMeta, buildAffiliateUrl, getHostPassEconomics } from '../lib/experiencePricing';

export default function ExperienceMicrosite() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { experiences, communities, user, createEvent, events, createPoll } = useAppContext();
  const { toast } = useToast();
  const [showHostModal, setShowHostModal] = useState(false);
  const [showPitchModal, setShowPitchModal] = useState(false);
  const [showGroupExplainer, setShowGroupExplainer] = useState(false);
  const [createdEvent, setCreatedEvent] = useState(null);
  const [singleExp, setSingleExp] = useState(null);
  const [isLoadingSingle, setIsLoadingSingle] = useState(false);
  const [isLoadingFullDetails, setIsLoadingFullDetails] = useState(false);
  const [activeHeroImage, setActiveHeroImage] = useState(null);

  const baseExperience = experiences?.find(e => e.id === id || e.productCode === id) || null;
  const experience = singleExp
    ? { ...(baseExperience || {}), ...singleExp, location: baseExperience?.location || singleExp.location }
    : baseExperience;

  useEffect(() => {
    const productCode = baseExperience?.productCode || id;
    const shouldFetchViator =
      Boolean(productCode) &&
      (!baseExperience || (isAffiliateExperience(baseExperience) && !singleExp?.fullDetailsLoaded));

    if (!shouldFetchViator) return;

    let cancelled = false;
    if (!baseExperience) setIsLoadingSingle(true);
    else setIsLoadingFullDetails(true);

    fetch(`/api/experiences/discover?code=${encodeURIComponent(productCode)}&provider=viator`)
      .then(r => r.json())
      .then(data => {
        if (!cancelled && data.status === 'success' && data.data) {
          setSingleExp(data.data);
        }
      })
      .catch(console.error)
      .finally(() => {
        if (!cancelled) {
          setIsLoadingSingle(false);
          setIsLoadingFullDetails(false);
        }
      });

    return () => { cancelled = true; };
  }, [id, baseExperience?.id, baseExperience?.productCode, singleExp?.fullDetailsLoaded]);

  if (isLoadingSingle) {
    return (
      <div style={{ minHeight: '100dvh', background: 'var(--slate-950)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <Loader2 size={32} className="animate-spin" style={{ color: 'var(--teal-400)' }} />
          <div style={{ color: 'var(--slate-400)', fontSize: '0.9rem', fontFamily: "'Syne', sans-serif" }}>Loading experience details...</div>
        </div>
      </div>
    );
  }

  if (!experience) {
    return (
      <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--white)', minHeight: '100dvh', background: 'var(--slate-950)' }}>
        <h2>Experience not found</h2>
        <p style={{ color: 'var(--slate-400)', marginTop: '8px' }}>This experience may no longer be available.</p>
        <button onClick={() => navigate.push('/experiences')} className="btn btn-outline" style={{ marginTop: '20px' }}>
          Browse All Experiences
        </button>
      </div>
    );
  }

  const isAffiliate = isAffiliateExperience(experience);
  const guidePrice = experience.supplierBase || experience.basePrice || 35;
  const hostPassDefault = experience.hostPassFee ?? experience.suggestedHostPass ?? 15;
  const trackedSoloUrl = isAffiliate && experience.productUrl
    ? buildAffiliateUrl(experience.productUrl, {
        communityId: experience.promotedBy || user?.joinedCommunities?.[0] || 'general',
        leaderId: user?.id,
        experienceId: experience.id || experience.productCode,
      })
    : experience.productUrl;

  const getTotalPrice = (exp) => {
    if (isAffiliateExperience(exp)) return exp.supplierBase || exp.basePrice || 35;
    return Math.round((exp.basePrice || 25) * (1 + (exp.leaderMarkup || 15) / 100));
  };

  const isLeader = user?.ledCommunities?.length > 0;

  const handlePitchSubmit = async (data) => {
    if (createPoll) {
      await createPoll(data.communityId, data.question, data.options);
    }
  };

  const handleHostSubmit = async (data) => {
    setShowHostModal(false);
    try {
      const metadata = {
        isExperience: true,
        baseExperienceId: experience.id,
        nonMemberPrice: data.nonMemberPrice,
        bookingModel: data.bookingModel || (isAffiliate ? 'affiliate_host_pass' : 'direct_escrow'),
        provider: data.provider || experience.provider || experience.source || '',
        productUrl: data.productUrl || experience.productUrl || '',
        supplierEstimate: data.supplierEstimate || guidePrice,
        minGroupSize: data.minGroupSize || 6,
      };
      
      const newEvent = {
        title: experience.title,
        description: experience.description + `\n\nProvider: ${experience.provider}\n<!--META:${JSON.stringify(metadata)}-->`,
        date: data.date,
        time: data.time,
        location: experience.location,
        image: experience.image,
        communityId: data.communityId,
        status: data.isPublic ? 'published' : 'private',
        maxCapacity: data.maxCapacity,
        minGroupSize: metadata.minGroupSize,
        ticketPrice: data.memberPrice,
        nonMemberPrice: data.nonMemberPrice,
        isExperience: true,
        baseExperienceId: experience.id
      };
      const created = await createEvent(data.communityId, newEvent);
      setCreatedEvent({ ...newEvent, id: created?.id || `ev-${Date.now()}` });
      toast.success('Experience Hosted!', `${experience.title} added to your community events.`);
    } catch (err) {
      toast.error('Error', 'Failed to host experience.');
    }
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: experience.title,
        text: `Check out this experience: ${experience.title}`,
        url: window.location.href,
      }).catch(console.error);
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast.success('Link Copied', 'Copied to clipboard');
    }
  };

  const communityEvents = (events || []).filter(ev => {
    if (ev.title === experience.title) return true;
    if (ev.description && ev.description.includes(`"baseExperienceId":"${experience.id}"`)) return true;
    return false;
  });

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--slate-950)', color: 'var(--white)', paddingBottom: '120px' }}>
      {/* Hero Section */}
      <div style={{ position: 'relative', height: '350px' }}>
        <img src={activeHeroImage || experience.image} alt={experience.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '100px', background: 'linear-gradient(to bottom, rgba(0,0,0,0.6), transparent)' }} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '150px', background: 'linear-gradient(to top, var(--slate-950), transparent)' }} />
        
        {/* Top Bar Actions */}
        <div style={{ position: 'absolute', top: '20px', left: '20px', right: '20px', display: 'flex', justifyContent: 'space-between', zIndex: 10 }}>
          <button onClick={() => navigate.back()} className="interactive-press" style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(10px)', border: 'none', color: 'var(--white)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <ArrowLeft size={20} />
          </button>
          <button onClick={handleShare} className="interactive-press" style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(10px)', border: 'none', color: 'var(--white)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <Share2 size={20} />
          </button>
        </div>

        {/* Category Pill */}
        <div style={{ position: 'absolute', bottom: '20px', left: '20px', background: 'rgba(242, 114, 87,0.2)', border: '1px solid rgba(242, 114, 87,0.4)', color: 'var(--teal-300)', padding: '6px 14px', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 700 }}>
          {experience.category}
        </div>
      </div>

      <div style={{ padding: '0 24px 24px' }}>
        <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.85rem', lineHeight: 1.2, margin: '16px 0 12px', color: 'var(--white)' }}>
          {experience.title}
        </h1>

        <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--amber-400)', fontSize: '0.9rem', fontWeight: 600 }}>
            <Star size={16} weight="fill" /> {experience.rating} {experience.reviewsCount ? `(${experience.reviewsCount} reviews)` : ''}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--slate-400)', fontSize: '0.9rem' }}>
            <MapPin size={16} /> {experience.location}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--slate-400)', fontSize: '0.9rem' }}>
            <Clock size={16} /> {experience.duration}
          </div>
        </div>

        {/* Provider Box */}
        <div style={{ padding: '20px', background: 'rgba(255,255,255,0.03)', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.06)', marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--slate-800)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Users size={20} color="var(--teal-400)" />
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--slate-400)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Partner Provider</div>
                <div style={{ fontSize: '1rem', color: 'var(--white)', fontWeight: 600 }}>{experience.provider}</div>
              </div>
            </div>
            {trackedSoloUrl && (
              <a 
                href={trackedSoloUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                style={{ fontSize: '0.75rem', color: 'var(--teal-400)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}
              >
                {experience.provider || 'Viator'} Partner <ExternalLink size={12} />
              </a>
            )}
          </div>
          <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)', margin: '12px 0' }} />
          <p style={{ color: 'var(--slate-300)', fontSize: '0.92rem', lineHeight: 1.6, margin: 0, whiteSpace: 'pre-line' }}>
            {experience.description}
          </p>
        </div>

        {/* Photo Gallery Strip (when Viator returns multiple photos) */}
        {Array.isArray(experience.gallery) && experience.gallery.length > 1 && (
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '6px', marginBottom: '20px' }}>
            {experience.gallery.map((g, idx) => {
              const isSelected = (activeHeroImage || experience.image) === g.url;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveHeroImage(g.url)}
                  style={{
                    width: '84px',
                    height: '60px',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    padding: 0,
                    border: isSelected ? '2px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                    cursor: 'pointer',
                    flexShrink: 0,
                    background: 'var(--surface-elevated)',
                  }}
                >
                  <img src={g.url} alt={g.caption || ''} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                </button>
              );
            })}
          </div>
        )}

        {/* Loading full Viator details indicator */}
        {isLoadingFullDetails && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 16px', borderRadius: '12px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', marginBottom: '20px', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
            <Loader2 size={15} className="animate-spin" color="var(--brand-accent)" />
            Loading full itinerary, inclusions, meeting point &amp; cancellation details...
          </div>
        )}

        {/* Inclusions & Exclusions */}
        {((experience.inclusions && experience.inclusions.length > 0) || (experience.exclusions && experience.exclusions.length > 0)) && (
          <div style={{ padding: '20px', background: 'var(--surface-card)', borderRadius: '16px', border: '1px solid var(--hairline-border)', marginBottom: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '18px' }}>
            {experience.inclusions && experience.inclusions.length > 0 && (
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  What&apos;s Included
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {experience.inclusions.map((inc, i) => {
                    const label = typeof inc === 'string' ? inc : (inc.otherDescription || inc.typeDescription || inc.categoryDescription);
                    if (!label) return null;
                    return (
                      <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.85rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                        <Check size={15} color="#16a34a" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span>{label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {experience.exclusions && experience.exclusions.length > 0 && (
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Not Included
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {experience.exclusions.map((exc, i) => {
                    const label = typeof exc === 'string' ? exc : (exc.otherDescription || exc.typeDescription || exc.categoryDescription);
                    if (!label) return null;
                    return (
                      <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.85rem', color: 'var(--ink-muted)', lineHeight: 1.45 }}>
                        <X size={15} color="#dc2626" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span>{label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Itinerary / What to Expect */}
        {((experience.itineraryItems && experience.itineraryItems.length > 0) || experience.itinerarySummary) && (
          <div style={{ padding: '20px', background: 'var(--surface-card)', borderRadius: '16px', border: '1px solid var(--hairline-border)', marginBottom: '20px' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              What to Expect &amp; Itinerary
            </div>
            {experience.itinerarySummary && (
              <p style={{ margin: '0 0 12px', fontSize: '0.88rem', color: 'var(--ink-secondary)', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
                {experience.itinerarySummary}
              </p>
            )}
            {experience.itineraryItems && experience.itineraryItems.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {experience.itineraryItems.map((stop) => (
                  <div key={stop.step} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                    <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', fontSize: '0.74rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '2px' }}>
                      {stop.step}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--ink-primary)', marginBottom: '3px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span>{stop.title}</span>
                        {stop.duration && (
                          <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--ink-muted)' }}>({stop.duration})</span>
                        )}
                        {stop.admissionIncluded === 'YES' && (
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', background: 'rgba(22,163,74,0.12)', color: '#16a34a' }}>Admission Included</span>
                        )}
                      </div>
                      {stop.description && (
                        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                          {stop.description}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Meeting Point, Tickets & Cancellation */}
        {(experience.logistics?.startLocations?.length > 0 || experience.logistics?.pickupInfo || experience.cancellationPolicy?.description || experience.ticketInfo) && (
          <div style={{ padding: '20px', background: 'var(--surface-card)', borderRadius: '16px', border: '1px solid var(--hairline-border)', marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {experience.cancellationPolicy?.description && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <ShieldCheck size={18} color={experience.cancellationPolicy.isFreeCancellation ? '#16a34a' : 'var(--brand-accent)'} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '2px' }}>
                    {experience.cancellationPolicy.isFreeCancellation ? 'Free Cancellation' : 'Cancellation Policy'}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                    {experience.cancellationPolicy.description}
                  </div>
                </div>
              </div>
            )}

            {(experience.logistics?.startLocations?.length > 0 || experience.logistics?.pickupInfo) && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <MapPin size={18} color="var(--brand-accent)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '2px' }}>
                    Meeting &amp; Pickup
                  </div>
                  {experience.logistics.pickupInfo && (
                    <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45, marginBottom: '4px' }}>
                      {experience.logistics.pickupInfo}
                    </div>
                  )}
                  {experience.logistics.startLocations?.map((loc, idx) => (
                    <div key={idx} style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                      {loc}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {experience.ticketInfo && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <Ticket size={18} color="var(--brand-accent)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '2px' }}>Tickets</div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>{experience.ticketInfo}</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Good to Know / Additional Info */}
        {Array.isArray(experience.additionalInfo) && experience.additionalInfo.length > 0 && (
          <div style={{ padding: '20px', background: 'var(--surface-card)', borderRadius: '16px', border: '1px solid var(--hairline-border)', marginBottom: '24px' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Info size={14} color="var(--brand-accent)" /> Good to Know
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
              {experience.additionalInfo.slice(0, 8).map((info, i) => (
                <li key={i}>{info}</li>
              ))}
            </ul>
          </div>
        )}

        {/* LEADER VIEW: Transparent Pricing Breakdown & 2-Step Actions */}
        {isLeader && (
          <div style={{ padding: '24px', background: 'linear-gradient(to right, rgba(235, 87, 56, 0.05) 0%, rgba(235, 87, 56, 0.03) 100%)', borderRadius: '16px', border: '1px solid rgba(242, 114, 87,0.2)', marginBottom: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <Sparkles size={18} color="var(--teal-400)" />
              <span style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--teal-300)' }}>
                {isAffiliate ? 'Leader Guide: Group Host Pass + Affiliate Link' : 'Leader Tools & Profit Margin'}
              </span>
            </div>

            {isAffiliate ? (() => {
              const econ = getHostPassEconomics({ guidePrice, hostPassMember: hostPassDefault, minGroupSize: experience.minGroupSize || 6 });
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <p style={{ margin: '0 0 4px', fontSize: '0.84rem', color: 'var(--slate-300)', lineHeight: 1.5 }}>
                    Members pay <strong>{experience.provider || 'Viator'}</strong> directly for their tour ticket via your tracked link once your minimum group size joins. Charge a <strong>More Group Host Pass</strong> to cover hosting, More&apos;s fee, and your own spot.
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.9rem' }}>
                    <div style={{ color: 'var(--slate-400)' }}>Tour Ticket (Member pays {experience.provider || 'Viator'})</div>
                    <div style={{ color: 'var(--white)', fontWeight: 600 }}>~£{guidePrice}</div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.9rem' }}>
                    <div style={{ color: 'var(--teal-400)' }}>Recommended Group Host Pass (via More)</div>
                    <div style={{ color: 'var(--teal-300)', fontWeight: 700 }}>+£{econ.hostPassMember} / person</div>
                  </div>
                  <div style={{ height: '1px', background: 'rgba(255,255,255,0.1)', margin: '4px 0' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ fontSize: '0.88rem', color: 'var(--slate-200)', fontWeight: 600 }}>
                      At {econ.minGroupSize} Members (After 10% More Fee)
                    </div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#34d399' }}>
                      £{econ.netToHost} ({econ.coversLeaderTicket ? `covers your ~£${guidePrice} ticket + £${econ.leaderNetAfterOwnTicket}` : 'subsidises your ticket'})
                    </div>
                  </div>
                </div>
              );
            })() : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.9rem' }}>
                  <div style={{ color: 'var(--slate-400)' }}>Base Cost (to Provider)</div>
                  <div style={{ color: 'var(--white)', fontWeight: 600 }}>£{experience.basePrice}</div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.9rem' }}>
                  <div style={{ color: 'var(--teal-400)' }}>Your Profit ({experience.leaderMarkup || 15}% markup)</div>
                  <div style={{ color: 'var(--teal-300)', fontWeight: 600 }}>+£{Math.round((experience.basePrice || 25) * ((experience.leaderMarkup || 15) / 100))}</div>
                </div>

                <div style={{ height: '1px', background: 'rgba(255,255,255,0.1)', margin: '4px 0' }} />

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: '0.95rem', color: 'var(--white)', fontWeight: 600 }}>Total Member Ticket Price</div>
                  <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--white)' }}>£{getTotalPrice(experience)}</div>
                </div>
              </div>
            )}

            {/* Quick 2-Step Leader Actions */}
            <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid rgba(242, 114, 87,0.2)', display: 'flex', gap: '10px' }}>
              <button 
                onClick={() => setShowPitchModal(true)} 
                className="btn btn-outline interactive-press" 
                style={{ flex: 1, padding: '10px 12px', fontSize: '0.82rem', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <Vote size={14} color="var(--teal-400)" /> 1. Pitch & Poll Dates
              </button>
              <button 
                onClick={() => setShowHostModal(true)} 
                className="btn btn-primary interactive-press" 
                style={{ flex: 1, padding: '10px 12px', fontSize: '0.82rem', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <Sparkles size={14} /> 2. Host & Get Link
              </button>
            </div>
          </div>
        )}

        {/* Upcoming Community Trips Section */}
        {communityEvents.length > 0 && (
          <div style={{ padding: '24px', background: 'rgba(255,255,255,0.02)', borderRadius: '16px', border: '1px dashed rgba(255,255,255,0.1)', marginBottom: '24px' }}>
            <h3 style={{ fontSize: '1.2rem', fontFamily: 'var(--font-heading)', color: 'var(--white)', margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={20} color="var(--teal-400)" /> Upcoming Community Trips
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {communityEvents.map(ev => {
                const comm = communities?.find(c => c.id === ev.communityId);
                
                const meta = parseExperienceMeta(ev.description) || {};
                const nonMemberPrice = meta.nonMemberPrice || ((ev.ticketPrice || 0) + 10);
                const isAffTrip = meta.bookingModel === 'affiliate_host_pass' || isAffiliate;
                const minGroup = meta.minGroupSize || ev.minGroupSize || 6;
                const supplierEst = meta.supplierEstimate || guidePrice;
                const providerName = meta.provider || experience.provider || 'Viator';

                return (
                  <div key={ev.id} style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px', background: 'var(--slate-900)', borderRadius: '12px', border: '1px solid var(--slate-800)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.76rem', color: 'var(--slate-400)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Hosted By</span>
                          {isAffTrip && (
                            <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: '99px', background: 'rgba(235, 87, 56,0.16)', color: 'var(--teal-300)', fontWeight: 700 }}>
                              2-Step Group Trip • Min {minGroup}
                            </span>
                          )}
                        </div>
                        <div style={{ color: 'var(--white)', fontWeight: 700, fontSize: '1.1rem' }}>{comm?.name || 'A Community'}</div>
                        <div style={{ fontSize: '0.9rem', color: 'var(--slate-300)', marginTop: '4px' }}><Calendar size={14} style={{ display: 'inline', marginRight: '4px' }} />{ev.date} at {ev.time}</div>
                      </div>
                      <button onClick={() => navigate.push(`/checkout/experience/${ev.id}`)} className="btn btn-primary interactive-press" style={{ padding: '8px 16px', borderRadius: '8px', fontSize: '0.9rem' }}>
                        {isAffTrip ? `Join (£${ev.ticketPrice} Pass)` : 'Join Trip'}
                      </button>
                    </div>
                    
                    {isAffTrip ? (
                      <div style={{ display: 'flex', gap: '12px', marginTop: '4px', flexWrap: 'wrap' }}>
                        <div style={{ flex: '1 1 180px', padding: '12px', background: 'rgba(235, 87, 56,0.06)', borderRadius: '8px', border: '1px solid rgba(235, 87, 56,0.22)' }}>
                          <div style={{ fontSize: '0.73rem', color: 'var(--teal-400)', marginBottom: '4px', fontWeight: 700 }}>Step 1: More Group Host Pass</div>
                          <div style={{ fontSize: '1.1rem', color: 'var(--teal-300)', fontWeight: 700 }}>£{ev.ticketPrice} <span style={{ fontSize: '0.74rem', color: 'var(--slate-400)', fontWeight: 500 }}>(£{nonMemberPrice} non-members)</span></div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', marginTop: '3px' }}>Refunded if min {minGroup} don&apos;t join</div>
                        </div>
                        <div style={{ flex: '1 1 180px', padding: '12px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <div style={{ fontSize: '0.73rem', color: 'var(--slate-400)', marginBottom: '4px', fontWeight: 600 }}>Step 2: Own {providerName} Ticket</div>
                          <div style={{ fontSize: '1.1rem', color: 'var(--white)', fontWeight: 600 }}>~£{supplierEst}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', marginTop: '3px' }}>Paid directly once confirmed</div>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: '12px', marginTop: '4px' }}>
                        <div style={{ flex: 1, padding: '12px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--slate-400)', marginBottom: '4px' }}>Non-Member</div>
                          <div style={{ fontSize: '1.1rem', color: 'var(--white)', fontWeight: 600 }}>£{nonMemberPrice}</div>
                        </div>
                        <div style={{ flex: 1, padding: '12px', background: 'rgba(235, 87, 56,0.05)', borderRadius: '8px', border: '1px solid rgba(235, 87, 56,0.2)' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--teal-400)', marginBottom: '4px', fontWeight: 700 }}>Member Price</div>
                          <div style={{ fontSize: '1.1rem', color: 'var(--teal-300)', fontWeight: 700 }}>£{ev.ticketPrice}</div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Bottom Booking Bar */}
      <div style={{
        position: 'fixed', bottom: 'calc(80px + env(safe-area-inset-bottom))', left: 0, right: 0,
        background: 'rgba(18, 18, 18,0.95)', backdropFilter: 'blur(20px)',
        borderTop: '1px solid rgba(255,255,255,0.1)',
        padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 90
      }}>
        <div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--white)' }}>
            {isAffiliate ? `~£${guidePrice}` : `£${getTotalPrice(experience)}`}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)' }}>
            {isAffiliate ? `est. on ${experience.provider || 'Viator'} (+ ~£${hostPassDefault} Group Pass)` : 'per person'}
          </div>
        </div>
        
        {isLeader ? (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button 
              onClick={() => setShowPitchModal(true)} 
              className="btn btn-outline interactive-press" 
              style={{ padding: '10px 16px', borderRadius: '99px', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Vote size={14} color="var(--teal-400)" /> Pitch & Poll
            </button>
            <button 
              onClick={() => setShowHostModal(true)} 
              className="btn btn-primary interactive-press" 
              style={{ padding: '10px 20px', borderRadius: '99px', fontSize: '0.9rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Sparkles size={15} /> Host Trip
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {trackedSoloUrl ? (
              <>
                <a 
                  href={trackedSoloUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="btn btn-primary interactive-press" 
                  style={{ padding: '10px 18px', borderRadius: '99px', fontSize: '0.88rem', fontWeight: 600, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  Book Solo on {experience.provider || 'Viator'} <ExternalLink size={13} />
                </a>
                <button 
                  onClick={() => setShowGroupExplainer(true)}
                  className="btn btn-outline interactive-press" 
                  style={{ padding: '10px 14px', borderRadius: '99px', fontSize: '0.84rem', fontWeight: 600 }}
                >
                  Group Trip
                </button>
              </>
            ) : (
              <button 
                onClick={() => toast.success('Interest registered!', 'The leader will contact you to confirm your ticket.')}
                className="btn btn-primary interactive-press" 
                style={{ padding: '12px 24px', borderRadius: '99px', fontSize: '0.95rem', fontWeight: 600 }}
              >
                Register Interest
              </button>
            )}
          </div>
        )}
      </div>

      {showHostModal && (
        <HostExperienceModal 
          experience={experience} 
          communities={communities}
          user={user}
          onClose={() => setShowHostModal(false)}
          onHost={handleHostSubmit}
        />
      )}

      {showPitchModal && (
        <PitchExperienceModal
          experience={experience}
          communities={communities}
          user={user}
          onClose={() => setShowPitchModal(false)}
          onPitch={handlePitchSubmit}
        />
      )}

      {createdEvent && (
        <EventCreatedShareModal
          event={createdEvent}
          experience={experience}
          onClose={() => setCreatedEvent(null)}
        />
      )}

      {showGroupExplainer && (
        <div
          onClick={() => setShowGroupExplainer(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 1050, background: 'rgba(18, 18, 18,0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ background: 'var(--slate-900)', border: '1px solid rgba(242, 114, 87,0.3)', borderRadius: '20px', maxWidth: '460px', width: '100%', padding: '24px', color: 'var(--white)' }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--teal-400)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>
              How More Group Trips Work
            </div>
            <h3 style={{ margin: '0 0 12px', fontSize: '1.25rem', fontFamily: 'var(--font-heading)' }}>
              2-Step Booking with Your Community
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.86rem', color: 'var(--slate-300)', lineHeight: 1.5, marginBottom: '18px' }}>
              <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(235, 87, 56,0.08)', border: '1px solid rgba(235, 87, 56,0.2)' }}>
                <strong style={{ color: 'var(--teal-300)' }}>1. Group Host Pass (~£{hostPassDefault})</strong>
                <div>A community leader proposes a date &amp; minimum group size (e.g. 6). Your Host Pass funds hosting and helps pay for the leader&apos;s own ticket — 100% refunded if numbers aren&apos;t met.</div>
              </div>
              <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <strong style={{ color: '#fff' }}>2. Own Ticket (~£{guidePrice} on {experience.provider || 'Viator'})</strong>
                <div>Once the group confirms, you book your own ticket directly with {experience.provider || 'Viator'} via the tracked group link so your ticket and cancellation cover stay protected.</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => {
                  setShowGroupExplainer(false);
                  toast.success('Group Interest Registered!', 'We have logged your interest for community leaders.');
                }}
                className="btn btn-primary interactive-press"
                style={{ flex: 1, padding: '11px 16px', borderRadius: '12px', fontWeight: 700 }}
              >
                Register Group Interest
              </button>
              <button
                onClick={() => setShowGroupExplainer(false)}
                className="btn btn-outline interactive-press"
                style={{ padding: '11px 16px', borderRadius: '12px' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
