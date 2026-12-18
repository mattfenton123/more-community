"use client";
import { useRouter as useNavigate, usePathname } from 'next/navigation';
import Link from 'next/link';
import { CaretLeft as ChevronLeft, Sun, Moon, Monitor, X, DotsThreeVertical as MoreVertical, Plus, Question } from '@phosphor-icons/react';
import MoreIcon from './ui/MoreIcon';
import { useChat } from '../context/ChatContext';
import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import NotificationsFeed from './NotificationsFeed';
import ConnectQRModal from './ConnectQRModal';
import { PageHelpDrawer } from './InfoExplainer';
import { useAppContext } from '../context/AppContext';
import { resolveUserAvatar } from '../lib/avatar';
import { getProfilePath } from '../lib/profileLinks';
import { countUnreadChatThreads } from '../lib/chatUnread';

export default function AppHeader({ title, subtitle, rightElement, showBack = false, onBack, avatar, onAvatarClick }) {
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [showConnectQR, setShowConnectQR] = useState(false);
  const [showPageHelp, setShowPageHelp] = useState(false);
  const [showMobileOverflowMenu, setShowMobileOverflowMenu] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const checkWidth = () => {
      setIsDesktop(typeof window !== 'undefined' && window.innerWidth >= 768);
    };
    checkWidth();
    window.addEventListener('resize', checkWidth);
    return () => window.removeEventListener('resize', checkWidth);
  }, []);

  const handleBellClick = () => {
    if (isDesktop) {
      setShowNotificationsModal(prev => !prev);
    } else {
      navigate.push('/notifications');
    }
  };
  const navigate = useNavigate();
  const currentPath = usePathname();
  const { user, realUser, users = [], channels = [], events = [], eventRsvps = {}, eventComments = {}, isUserBlocked, notifications, theme, setTheme } = useAppContext();
  const isPlatformAdmin = Boolean(realUser?.isAdmin || user?.isAdmin);
  const chatCtx = useChat() || {};
  const directMessages = Array.isArray(chatCtx.directMessages) ? chatCtx.directMessages : [];
  const messages = Array.isArray(chatCtx.messages) ? chatCtx.messages : [];
  const chatReadReceipts = Array.isArray(chatCtx.chatReadReceipts) ? chatCtx.chatReadReceipts : [];
  const unreadCount = Array.isArray(notifications) ? notifications.filter(n => !n.is_read).length : 0;

  const unreadChatCount = countUnreadChatThreads({
    user,
    directMessages,
    messages,
    channels,
    events,
    eventRsvps,
    eventComments,
    chatReadReceipts,
    isUserBlocked,
  });

  const isLeader = Array.isArray(user?.ledCommunities) && user.ledCommunities.length > 0;
  const desktopNavItems = [
    { id: 'home', label: 'Home', iconName: 'home', tone: 'accent', href: '/app', active: currentPath === '/app' || currentPath === '/' },
    { id: 'discover', label: 'Discover', iconName: 'discover', tone: 'accent', href: '/discover', active: Boolean(currentPath?.startsWith('/discover')) },
    { id: 'events', label: 'Events', iconName: 'events', tone: 'accent', href: '/events', active: Boolean(currentPath?.startsWith('/events')) },
    { id: 'chat', label: 'Chat', iconName: 'chat', tone: 'accent', href: '/chat', badge: unreadChatCount, active: Boolean(currentPath?.startsWith('/chat')) },
    ...(isLeader ? [{ id: 'leader', label: 'Leader', iconName: 'leader', tone: 'amber', href: '/dashboard', active: Boolean(currentPath?.startsWith('/dashboard')) }] : []),
    ...((user?.isAdmin || currentPath?.startsWith('/admin')) ? [{ id: 'admin', label: 'Admin', iconName: 'admin', tone: 'spruce', href: '/admin', active: Boolean(currentPath?.startsWith('/admin')) }] : []),
  ];

  const handleBack = () => {
    if (onBack) onBack();
    else navigate.back();
  };

  const defaultRightElement = (
    <div style={{ display: 'flex', alignItems: 'center', gap: isDesktop ? '8px' : '4px', flexShrink: 0 }}>
      {isDesktop && (
        <button
          onClick={() => navigate.push('/create-community')}
          className="interactive-press"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            padding: '5px 10px',
            borderRadius: '999px',
            background: 'rgba(235, 87, 56, 0.15)',
            border: '1px solid rgba(235, 87, 56, 0.4)',
            color: 'var(--teal-300)',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
          title="Start a Community"
          aria-label="Start a Community"
        >
          <span style={{ fontSize: '1rem', lineHeight: 1, fontWeight: 800 }}>+</span>
          <span className="header-start-text">Start a Group</span>
        </button>
      )}
      {isDesktop && (
        <button
          type="button"
          className="interactive-press"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink-secondary)', minWidth: '34px', minHeight: '34px', padding: '5px', borderRadius: '10px', flexShrink: 0 }}
          title="Toggle Theme"
          aria-label="Toggle Theme"
        >
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>
      )}
      <button
        type="button"
        className="interactive-press"
        onClick={() => setShowPageHelp(true)}
        style={{
          background: 'rgba(235, 87, 56, 0.12)',
          border: '1px solid rgba(235, 87, 56, 0.34)',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '4px',
          color: 'var(--brand-accent)',
          minWidth: '34px',
          minHeight: '34px',
          padding: isDesktop ? '0 10px' : '0 6px',
          borderRadius: '999px',
          fontSize: '0.76rem',
          fontWeight: 700,
          flexShrink: 0,
        }}
        title="How this page works & accessibility comfort"
        aria-label="Help: how this page works and accessibility settings"
      >
        <Question size={17} weight="bold" aria-hidden="true" />
        {isDesktop && <span>Help</span>}
      </button>
      <button
        type="button"
        className="interactive-press"
        onClick={handleBellClick}
        style={{ position: 'relative', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '32px', minHeight: '32px', padding: '4px', borderRadius: '10px', flexShrink: 0 }}
        title="Notifications"
        aria-label="Notifications"
      >
        <MoreIcon name="bell" size={19} color={theme === 'light' ? '#4A433B' : 'var(--slate-300)'} />
        {unreadCount > 0 && (
          <div
            className="notification-badge"
            style={{
              position: 'absolute', top: '2px', right: '2px',
              background: '#ef4444', color: '#ffffff',
              fontSize: '0.55rem', fontWeight: 800,
              minWidth: '15px', height: '15px', borderRadius: '999px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              padding: '0 3px',
              border: theme === 'light' ? '2px solid #ffffff' : '2px solid var(--slate-900)',
              lineHeight: 1
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </div>
        )}
      </button>
      {isDesktop && user?.id && (
        <button
          type="button"
          className="interactive-press"
          onClick={() => setShowConnectQR(true)}
          style={{ position: 'relative', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '32px', minHeight: '32px', padding: '4px', borderRadius: '10px', flexShrink: 0 }}
          title="Share My QR"
          aria-label="Share My QR"
        >
          <MoreIcon name="qr" size={18} color={theme === 'light' ? '#4A433B' : 'var(--slate-300)'} />
        </button>
      )}
      {!isDesktop && isPlatformAdmin && (
        <button
          type="button"
          className="interactive-press"
          onClick={() => navigate.push('/admin')}
          style={{
            background: currentPath?.startsWith('/admin') ? 'rgba(59, 130, 246, 0.2)' : 'rgba(59, 130, 246, 0.1)',
            border: '1px solid rgba(59, 130, 246, 0.34)',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            color: '#60a5fa',
            minWidth: '32px',
            minHeight: '32px',
            padding: '0 8px',
            borderRadius: '999px',
            fontSize: '0.72rem',
            fontWeight: 700,
            flexShrink: 0,
          }}
          title="Platform Admin"
          aria-label="Open Platform Admin"
        >
          <MoreIcon name="admin" size={14} tone="spruce" />
          <span>Admin</span>
        </button>
      )}
      {!isDesktop && (
        <button
          type="button"
          className="interactive-press"
          onClick={() => setShowMobileOverflowMenu((v) => !v)}
          style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '32px', minHeight: '32px', padding: '4px', borderRadius: '10px', color: theme === 'light' ? '#4A433B' : 'var(--slate-300)', flexShrink: 0 }}
          title="More Actions"
          aria-label="More Actions"
        >
          <MoreVertical size={18} />
        </button>
      )}
      {user?.id ? (
        <button
          type="button"
          className="interactive-press"
          onClick={() => navigate.push(getProfilePath(user, users))}
          style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2px', flexShrink: 0 }}
          title="Profile"
          aria-label="Profile"
        >
          <img src={resolveUserAvatar(user)} alt={user.name || 'User'} style={{ width: '28px', height: '28px', borderRadius: '50%', border: '2px solid var(--hairline-border-strong)', objectFit: 'cover' }} />
        </button>
      ) : (
        <button
          onClick={() => navigate.push('/login')}
          className="interactive-press"
          style={{
            padding: '5px 10px',
            borderRadius: '999px',
            background: 'var(--slate-800)', border: '1px solid var(--slate-700)', color: 'var(--white)',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
        >
          Sign In
        </button>
      )}
    </div>
  );

  return (
    <div className="app-header">
      <div className="app-header-left" style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: '1 1 0', overflow: 'hidden' }}>
        {showBack ? (
          <button 
            onClick={handleBack}
            className="interactive-press"
            style={{ 
              width: '30px', height: '30px', borderRadius: '50%', flexShrink: 0,
              background: 'var(--slate-800)', border: '1px solid var(--slate-700)', color: 'var(--white)', 
              display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' 
            }}
            title="Go Back"
          >
            <ChevronLeft size={18} />
          </button>
        ) : null}
        
        <button
          type="button"
          onClick={() => navigate.push('/app')}
          aria-label="Go to More Home"
          className="interactive-press"
          style={{
            background: "none",
            border: "none",
            padding: "6px 8px",
            margin: "-6px -4px",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            borderRadius: "8px"
          }}
        >
          <img 
            src="/logo.png" className="theme-invert" 
            alt="More Community" 
            style={{ height: isDesktop ? "22px" : "18px", display: "block", pointerEvents: "none" }} 
          />
        </button>
        
        {title && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, overflow: 'hidden' }}>
            <span style={{ color: 'var(--slate-500)', fontSize: '1rem', flexShrink: 0 }}>/</span>
            {avatar && (
              <img 
                src={avatar} 
                alt={title} 
                onClick={onAvatarClick}
                style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover', cursor: onAvatarClick ? 'pointer' : 'default', flexShrink: 0 }} 
              />
            )}
            <div style={{ minWidth: 0, overflow: 'hidden', flex: 1 }}>
              <h1 style={{ margin: 0, display: 'block', fontSize: isDesktop ? '1.05rem' : '0.95rem', fontFamily: 'var(--font-heading)', color: 'var(--white)', cursor: onAvatarClick ? 'pointer' : 'default', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} onClick={onAvatarClick}>{title}</h1>
              {subtitle && <div style={{ fontSize: '0.7rem', color: 'var(--slate-400)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{subtitle}</div>}
            </div>
          </div>
        )}
      </div>
      <nav className="desktop-nav-bar" aria-label="Primary navigation">
        {desktopNavItems.map(item => (
            <Link
              key={item.id}
              href={item.href}
              className={`desktop-nav-item ${item.active ? 'active' : ''}`}
            >
              <MoreIcon name={item.iconName} size={17} active={item.active} tone={item.tone} />
              <span>{item.label}</span>
              {item.badge > 0 && (
                <span className="desktop-nav-badge">
                  {item.badge > 9 ? '9+' : item.badge}
                </span>
              )}
            </Link>
        ))}
      </nav>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
        {rightElement !== undefined ? rightElement : defaultRightElement}
      </div>

      {isMounted && showMobileOverflowMenu && !isDesktop && createPortal(
        <div
          onClick={() => setShowMobileOverflowMenu(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100001,
            background: 'rgba(0,0,0,0.28)',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: '58px',
              right: '12px',
              width: '220px',
              borderRadius: '14px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              boxShadow: '0 14px 36px rgba(0,0,0,0.32)',
              padding: '6px',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setShowMobileOverflowMenu(false);
                navigate.push('/create-community');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(235, 87, 56, 0.12)',
                border: 'none',
                color: '#EB5738',
                fontSize: '0.84rem',
                fontWeight: 800,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <Plus size={16} /> Start a Group
            </button>
            {user?.id && (
              <button
                type="button"
                onClick={() => {
                  setShowMobileOverflowMenu(false);
                  setShowConnectQR(true);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--ink-primary)',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <MoreIcon name="qr" size={16} /> Share My QR
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTheme(theme === 'dark' ? 'light' : 'dark');
                setShowMobileOverflowMenu(false);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'transparent',
                border: 'none',
                color: 'var(--ink-primary)',
                fontSize: '0.84rem',
                fontWeight: 600,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
              {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
            </button>
            {isPlatformAdmin && (
              <button
                type="button"
                onClick={() => {
                  setShowMobileOverflowMenu(false);
                  navigate.push('/admin');
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: currentPath?.startsWith('/admin') ? 'rgba(59, 130, 246, 0.14)' : 'transparent',
                  border: 'none',
                  color: currentPath?.startsWith('/admin') ? '#3b82f6' : 'var(--ink-primary)',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <MoreIcon name="admin" size={16} tone="spruce" /> Platform Admin
              </button>
            )}
          </div>
        </div>,
        document.body
      )}

      {isMounted && showNotificationsModal && createPortal(
        <div 
          className="modal-overlay notifications-desktop-overlay"
          onClick={() => setShowNotificationsModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100000,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'flex-end',
            padding: '68px 24px 24px',
            overflowY: 'auto'
          }}
        >
          <div 
            className="notifications-modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '440px',
              maxHeight: 'calc(100dvh - 92px)',
              borderRadius: '16px',
              overflow: 'hidden',
              background: theme === 'light' ? '#ffffff' : '#1B1B1B',
              border: theme === 'light' ? '1px solid rgba(27, 27, 27, 0.12)' : '1px solid rgba(255, 255, 255, 0.14)',
              boxShadow: theme === 'light'
                ? '0 25px 60px -15px rgba(27, 27, 27, 0.25)'
                : '0 25px 60px -15px rgba(0, 0, 0, 0.7)',
              animation: 'slideDownFade 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
          >
            <NotificationsFeed onClose={() => setShowNotificationsModal(false)} isModal={true} />
          </div>
        </div>,
        document.body
      )}
      {isMounted && showConnectQR && createPortal(
        <ConnectQRModal isOpen={showConnectQR} onClose={() => setShowConnectQR(false)} />,
        document.body
      )}
      {isMounted && showPageHelp && (
        <PageHelpDrawer
          isOpen={showPageHelp}
          onClose={() => setShowPageHelp(false)}
          pathname={currentPath}
        />
      )}
    </div>
  );
}
