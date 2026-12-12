"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import MoreIcon from './ui/MoreIcon';
import { useAppContext } from '../context/AppContext';
import { useChat } from '../context/ChatContext';
import { getProfilePath } from '../lib/profileLinks';
import { countUnreadChatThreads } from '../lib/chatUnread';

export default function BottomNav() {
  const currentPath = usePathname();
  const { user, users, channels, events, eventRsvps, eventComments, isUserBlocked } = useAppContext();
  const { directMessages, messages, chatReadReceipts } = useChat();
  const isLeader = user?.ledCommunities?.length > 0;

  const [hasModalOpen, setHasModalOpen] = React.useState(false);
  const [isDesktop, setIsDesktop] = React.useState(false);

  React.useEffect(() => {
    const handleResize = () => setIsDesktop(typeof window !== 'undefined' && window.innerWidth >= 1024);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  React.useEffect(() => {
    const checkModal = () => {
      if (typeof document !== 'undefined') {
        const modal = document.querySelector('.modal-overlay, .copilot-portal-backdrop');
        setHasModalOpen(!!modal);
      }
    };
    checkModal();
    const observer = new MutationObserver(checkModal);
    observer.observe(document.body, { childList: true });
    return () => observer.disconnect();
  }, []);

  // Hide bottom nav on specific pages, particularly deep pages where fixed footers or chat inputs shouldn't be obscured
  const isDeepPage = currentPath?.match(/^\/events\/[^/]+$/) || 
                     currentPath?.match(/^\/community\/[^/]+$/) || 
                     currentPath?.match(/^\/chat\/[^/]+\/[^/]+$/) || 
                     currentPath?.match(/^\/chat\/dm\/[^/]+$/) ||
                     currentPath?.match(/^\/chat\/event\/[^/]+$/) ||
                     currentPath?.match(/^\/experiences\/[^/]+$/) ||
                     currentPath?.match(/^\/checkout\/experience\/[^/]+$/) ||
                     currentPath?.startsWith('/settings') ||
                     currentPath === '/update-password' ||
                     currentPath === '/notifications';
  
  const isDashboardPage = currentPath?.startsWith('/dashboard') || 
                          currentPath?.startsWith('/admin') || 
                          currentPath?.startsWith('/council-dashboard');

  const hideBottomNav = currentPath === '/login' || currentPath === '/dev-login' || currentPath === '/onboarding' || isDeepPage || hasModalOpen || (isDashboardPage && isDesktop);
  
  if (hideBottomNav) return null;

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

  const isAdmin = Boolean(user?.isAdmin || currentPath?.startsWith('/admin'));
  const showAdminSlot = Boolean(isAdmin && (!isLeader || currentPath?.startsWith('/admin')));

  const navItems = [
    { id: 'home', label: 'Home', iconName: 'home', tone: 'accent', href: '/app' },
    { id: 'discover', label: 'Discover', iconName: 'discover', tone: 'accent', href: '/discover' },
    { id: 'events', label: 'Events', iconName: 'events', tone: 'accent', href: '/events' },
    { id: 'chat', label: 'Chat', iconName: 'chat', tone: 'accent', href: '/chat', badge: unreadChatCount },
    ...(showAdminSlot
      ? [{ id: 'admin', label: 'Admin', iconName: 'admin', tone: 'spruce', href: '/admin' }]
      : isLeader
        ? [{ id: 'leader', label: 'Leader', iconName: 'leader', tone: 'amber', href: '/dashboard' }]
        : []),
    { id: 'profile', label: 'Profile', iconName: 'profile', tone: 'accent', href: user?.id ? getProfilePath(user, users) : '/login' },
  ];

  return (
    <nav aria-label="Primary navigation" className="bottom-nav" style={{ maxWidth: navItems.length > 5 ? '440px' : '400px' }}>
      {navItems.map(item => {
        const isActive = currentPath === item.href || 
          (item.id === 'home' && (currentPath === '/app' || currentPath === '/')) || 
          (item.id === 'chat' && currentPath?.startsWith('/chat')) || 
          (item.id === 'profile' && currentPath?.startsWith('/profile')) ||
          (item.id === 'admin' && currentPath?.startsWith('/admin')) ||
          (item.id === 'leader' && (currentPath?.startsWith('/dashboard') || (currentPath?.startsWith('/community/') && currentPath?.includes('/admin'))));
        
        return (
          <Link key={item.id} href={item.href} aria-current={isActive ? 'page' : undefined} className={`bottom-nav-item ${isActive ? 'active' : ''}`}>
            <div className="icon-wrapper">
              <MoreIcon name={item.iconName} size={24} active={isActive} tone={item.tone} />
              {item.badge > 0 && (
                <div className="nav-badge" aria-label={`${item.badge} unread`}>
                  {item.badge > 9 ? '9+' : item.badge}
                </div>
              )}
            </div>
            <span className="nav-label">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
