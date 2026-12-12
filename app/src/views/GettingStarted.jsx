"use client";
import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAppContext } from '../context/AppContext';
import { useToast } from '../components/Toast';
import { Compass, Users, MapPin, Check, ArrowRight, Sparkle as Sparkles, Pulse as Activity } from '@phosphor-icons/react';
import AppHeader from '../components/AppHeader';
import { MoreBadgeIcon } from '../components/ui/MoreIcon';
import { FALLBACK_IMAGES } from '../lib/constants';
import { getCommunityLocation } from '../lib/location';
import { getCommunitySlug } from '../lib/communityLinks';

export default function GettingStarted() {
  const { user, communities, users, communityMemberships, joinCommunity, events } = useAppContext();
  const { toast } = useToast();
  const router = useRouter();
  const [joiningId, setJoiningId] = useState(null);
  const [justJoined, setJustJoined] = useState([]);

  // Recommendation engine (mirrors Discover's logic)
  const recommended = useMemo(() => {
    if (!user || !user.interests || user.interests.length === 0) {
      // If no interests, just return all communities sorted by member count
      return communities
        .filter(c => c.id !== 'more-leaders-network')
        .sort((a, b) => (b.members || 0) - (a.members || 0));
    }

    const similarUsers = users.filter(u =>
      u.id !== user.id &&
      u.interests?.some(interest => user.interests.includes(interest))
    );

    const scored = communities
      .filter(c => c.id !== 'more-leaders-network')
      .map(c => {
        let score = 0;

        // Direct interest match via tags (+3 points)
        const matchingTags = (c.tags || []).filter(tag => {
          return user.interests.some(interest => {
            const cleanInterest = interest.split(' ').slice(1).join(' ').toLowerCase();
            return tag.toLowerCase().includes(cleanInterest) || cleanInterest.includes(tag.toLowerCase());
          });
        });
        score += matchingTags.length * 3;

        // Category match (+2 points)
        if (c.category) {
          const catMatch = user.interests.some(interest => {
            const cleanInterest = interest.split(' ').slice(1).join(' ').toLowerCase();
            return c.category.toLowerCase().includes(cleanInterest);
          });
          if (catMatch) score += 2;
        }

        // Description keyword match (+1 point)
        if (c.description) {
          const descLower = c.description.toLowerCase();
          user.interests.forEach(interest => {
            const cleanInterest = interest.split(' ').slice(1).join(' ').toLowerCase();
            if (descLower.includes(cleanInterest)) score += 1;
          });
        }

        // Collaborative filtering (+1 per similar user)
        const memberships = communityMemberships[c.id] || [];
        const similarJoined = memberships.filter(m =>
          similarUsers.some(su => su.id === m.userId)
        ).length;
        score += similarJoined;

        // Activity bonus
        const communityEvents = events.filter(e => e.communityId === c.id).length;
        if (communityEvents > 0) score += 1;

        return { ...c, score, matchingTags };
      });

    // Sort by score descending, then by member count
    return scored.sort((a, b) => b.score - a.score || (b.members || 0) - (a.members || 0));
  }, [user, communities, users, communityMemberships, events]);

  const handleJoin = async (communityId) => {
    setJoiningId(communityId);
    try {
      await joinCommunity(communityId);
      setJustJoined(prev => [...prev, communityId]);
      const comm = communities.find(c => c.id === communityId);
      toast.success('Joined!', `You're now a member of ${comm?.name}`);
    } catch (err) {
      toast.error('Error', err.message);
    }
    setJoiningId(null);
  };

  const getMemberCount = (communityId) => {
    const c = communities.find(cc => cc.id === communityId);
    return c?.members || (communityMemberships[communityId] || []).length || 1;
  };

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'var(--slate-950)',
      paddingBottom: '100px',
    }}>
      <AppHeader title="Home" />
      {/* Warm Editorial Photo Hero */}
      <div style={{ maxWidth: '880px', margin: '0 auto', padding: '16px 20px 24px' }}>
        <div
          style={{
            position: 'relative',
            borderRadius: '24px',
            overflow: 'hidden',
            padding: '32px 24px 26px',
            textAlign: 'center',
            background:
              'linear-gradient(180deg, rgba(18, 18, 18, 0.34) 0%, rgba(18, 18, 18, 0.88) 100%), url(/images/hero-home.jpg) center/cover no-repeat',
            border: '1px solid var(--hairline-border-strong)',
            boxShadow: '0 18px 40px rgba(0, 0, 0, 0.24)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '14px' }}>
            <MoreBadgeIcon
              name="sparkles"
              size={24}
              boxSize={50}
              tone="accent"
              style={{
                borderRadius: '16px',
                background: 'rgba(18, 18, 18, 0.72)',
                borderColor: 'rgba(235, 87, 56, 0.45)',
                color: '#F27257',
                backdropFilter: 'blur(8px)',
              }}
            />
          </div>
          <h1
            style={{
              fontFamily: 'var(--font-heading)',
              fontSize: 'clamp(1.7rem, 4.5vw, 2.2rem)',
              fontWeight: 700,
              color: '#F4F1EA',
              margin: '0 0 10px 0',
              lineHeight: 1.15,
            }}
          >
            Let&apos;s find your people
          </h1>
          <p
            style={{
              color: 'rgba(244, 241, 234, 0.85)',
              fontSize: '0.94rem',
              margin: '0 auto',
              maxWidth: '420px',
              lineHeight: 1.55,
            }}
          >
            Real local walks, runs, coffee tables, and creative nights near you. Tap any group below to step in.
          </p>

          {/* Local life photo strip */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '8px',
              marginTop: '18px',
            }}
          >
            {[
              { src: '/images/walking-opt.jpg', alt: 'Local walking club' },
              { src: '/images/running-opt.jpg', alt: 'Social running crew' },
              { src: '/images/wellness-opt.jpg', alt: 'Mindfulness & wellness group' },
              { src: '/images/arts-opt.jpg', alt: 'Creative local workshops' },
            ].map((photo) => (
              <img
                key={photo.src}
                src={photo.src}
                alt={photo.alt}
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '14px',
                  objectFit: 'cover',
                  border: '2px solid rgba(244, 241, 234, 0.35)',
                  boxShadow: '0 6px 14px rgba(0, 0, 0, 0.3)',
                }}
              />
            ))}
          </div>

          {user?.interests?.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: '8px',
                marginTop: '16px',
              }}
            >
              {user.interests.map((interest) => (
                <span
                  key={interest}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '999px',
                    background: 'rgba(18, 18, 18, 0.65)',
                    border: '1px solid rgba(244, 241, 234, 0.24)',
                    color: '#F4F1EA',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    backdropFilter: 'blur(6px)',
                  }}
                >
                  {interest}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Start Community Option for Leaders */}
      <div style={{ padding: '0 20px', marginBottom: '24px' }}>
        <div 
          onClick={() => router.push('/create-community')}
          className="interactive-press"
          style={{
            background: 'linear-gradient(135deg, rgba(235, 87, 56, 0.14) 0%, rgba(235, 87, 56, 0.03) 100%)',
            borderRadius: '16px',
            padding: '16px 20px',
            border: '1px solid rgba(235, 87, 56,0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            cursor: 'pointer'
          }}
        >
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--teal-400)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Want to lead?
            </div>
            <div style={{ fontWeight: 800, color: 'var(--white)', fontSize: '0.98rem' }}>
              Start your own community
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--slate-300)', marginTop: '2px' }}>
              Bring people together around your passion. Full leader toolkit included.
            </div>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); router.push('/create-community'); }}
            className="btn btn-primary"
            style={{
              padding: '10px 18px',
              borderRadius: '12px',
              fontSize: '0.85rem',
              fontWeight: 700,
              whiteSpace: 'nowrap',
              background: 'linear-gradient(135deg, var(--teal-500), #2563eb)'
            }}
          >
            Start →
          </button>
        </div>
      </div>

      {/* Recommended Communities */}
      <div style={{ padding: '0 20px' }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          marginBottom: '16px',
        }}>
          <h2 style={{
            fontFamily: 'var(--font-heading)', fontSize: '1.2rem',
            color: 'var(--white)', margin: 0,
          }}>
            Recommended for you
          </h2>
          <span style={{
            fontSize: '0.8rem', color: 'var(--slate-500)',
          }}>
            {recommended.length} communities
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {recommended.slice(0, 8).map((comm, index) => {
            const isJoined = justJoined.includes(comm.id);
            const isJoining = joiningId === comm.id;
            const memberCount = getMemberCount(comm.id);

            return (
              <div
                key={comm.id}
                style={{
                  background: isJoined
                    ? 'rgba(235, 87, 56,0.06)'
                    : 'rgba(255,255,255,0.03)',
                  border: isJoined
                    ? '1px solid rgba(235, 87, 56,0.25)'
                    : '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '16px',
                  overflow: 'hidden',
                  transition: 'all 0.3s ease',
                  animation: `fadeInUp 0.4s ease ${index * 0.06}s both`,
                }}
              >
                {/* Cover image */}
                <div
                  onClick={() => router.push(`/community/${getCommunitySlug(comm, communities)}`)}
                  style={{
                    height: '140px',
                    background: `url(${comm.image || comm.cover_image || FALLBACK_IMAGES.community})`,
                    backgroundSize: 'cover', backgroundPosition: 'center',
                    position: 'relative', cursor: 'pointer',
                  }}
                >
                  <div style={{
                    position: 'absolute', inset: 0,
                    background: 'linear-gradient(to bottom, transparent 30%, rgba(27, 27, 27,0.95))',
                  }} />
                  {/* Score badge */}
                  {comm.score > 0 && (
                    <div style={{
                      position: 'absolute', top: '12px', right: '12px',
                      background: 'rgba(235, 87, 56,0.85)', backdropFilter: 'blur(8px)',
                      padding: '4px 10px', borderRadius: '99px',
                      fontSize: '0.7rem', fontWeight: 700, color: 'var(--white)',
                      display: 'flex', alignItems: 'center', gap: '4px',
                    }}>
                      <Sparkles size={12} /> Great match
                    </div>
                  )}
                  {/* Community name overlay */}
                  <div style={{ position: 'absolute', bottom: '12px', left: '16px', right: '16px' }}>
                    <h3 style={{
                      margin: 0, fontFamily: 'var(--font-heading)',
                      fontSize: '1.3rem', color: 'var(--white)', fontWeight: 700,
                    }}>
                      {comm.name}
                    </h3>
                  </div>
                </div>

                {/* Body */}
                <div style={{ padding: '16px' }}>
                  <p style={{
                    margin: '0 0 12px 0', fontSize: '0.88rem',
                    color: 'var(--slate-400)', lineHeight: 1.5,
                    display: '-webkit-box', WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical', overflow: 'hidden',
                  }}>
                    {comm.description}
                  </p>

                  {/* Meta */}
                  <div style={{
                    display: 'flex', gap: '16px', marginBottom: '14px',
                    fontSize: '0.8rem', color: 'var(--slate-400)',
                  }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Users size={14} color="var(--slate-500)" /> {memberCount} member{memberCount === 1 ? '' : 's'}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <MapPin size={14} color="var(--slate-500)" /> {getCommunityLocation(comm)}
                    </span>
                    {comm.activity_level && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Activity size={14} color="var(--teal-500)" /> {comm.activity_level}
                      </span>
                    )}
                  </div>

                  {/* Tags */}
                  {comm.tags && comm.tags.length > 0 && (
                    <div style={{
                      display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '14px',
                    }}>
                      {comm.tags.slice(0, 4).map(tag => (
                        <span key={tag} style={{
                          fontSize: '0.7rem',
                          background: 'rgba(255,255,255,0.05)',
                          color: 'var(--slate-400)',
                          padding: '3px 8px', borderRadius: '6px',
                        }}>
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Join CTA */}
                  {isJoined ? (
                    <div style={{
                      width: '100%', padding: '12px', borderRadius: '12px',
                      background: 'rgba(235, 87, 56,0.1)',
                      border: '1px solid rgba(235, 87, 56,0.2)',
                      color: 'var(--teal-400)', fontWeight: 600, fontSize: '0.9rem',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                    }}>
                      <Check size={18} /> Joined!
                    </div>
                  ) : (
                    <button
                      onClick={() => handleJoin(comm.id)}
                      disabled={isJoining}
                      className="btn btn-primary interactive-press"
                      style={{
                        width: '100%', padding: '12px', borderRadius: '12px',
                        fontSize: '0.9rem', fontWeight: 600,
                        opacity: isJoining ? 0.6 : 1,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                      }}
                    >
                      {isJoining ? 'Joining...' : 'Join Community'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Continue to Feed CTA */}
        {justJoined.length > 0 && (
          <div style={{
            position: 'sticky',
            bottom: '24px',
            zIndex: 50,
            padding: '0 20px',
            marginTop: '24px',
            display: 'flex',
            justifyContent: 'center',
          }}>
            <button
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.href = '/app';
                } else {
                  router.push('/app');
                }
              }}
              className="btn btn-primary interactive-press"
              style={{
                width: '100%',
                maxWidth: '400px',
                padding: '16px 24px',
                borderRadius: '16px',
                fontSize: '1.05rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                boxShadow: '0 10px 25px rgba(235, 87, 56,0.4)',
                background: 'var(--teal-500)',
                color: '#1B1B1B',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              Go to Your Feed ({justJoined.length} {justJoined.length === 1 ? 'community' : 'communities'} joined) <ArrowRight size={20} />
            </button>
          </div>
        )}

        {/* Browse all link */}
        <div style={{ textAlign: 'center', marginTop: '24px', paddingBottom: '20px' }}>
          <button
            onClick={() => router.push('/discover')}
            className="interactive-press"
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: 'var(--slate-300)',
              padding: '14px 32px', borderRadius: '14px',
              fontSize: '0.95rem', fontWeight: 600, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: '8px',
            }}
          >
            <Compass size={18} color="var(--teal-400)" />
            Browse All Communities
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* Animation keyframes */}
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}} />
    </div>
  );
}
