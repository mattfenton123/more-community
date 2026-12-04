"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, MessageCircle, User, Activity, Calendar, Shield, Crown } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { useChat } from '../context/ChatContext';
import { getProfilePath } from '../lib/profileLinks';

export default function BottomNav() {
  const currentPath = usePathname();
  const { user, users } = useAppContext();
  const { directMessages, chatReadReceipts } = useChat();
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
  const isDeepPage = currentPath.match(/^\/events\/[^/]+$/) || 
                     currentPath.match(/^\/community\/[^/]+$/) || 
                     currentPath.match(/^\/chat\/[^/]+\/[^/]+$/) || 
                     currentPath.match(/^\/chat\/dm\/[^/]+$/) ||
                     currentPath.match(/^\/chat\/event\/[^/]+$/) ||
                     currentPath.match(/^\/experiences\/[^/]+$/) ||
                     currentPath.match(/^\/checkout\/experience\/[^/]+$/) ||
                     currentPath === '/settings';
  
  const isDashboardPage = currentPath?.startsWith('/dashboard') || 
                          currentPath?.startsWith('/admin') || 
                          currentPath?.startsWith('/council-dashboard');

  const hideBottomNav = currentPath === '/login' || currentPath === '/onboarding' || isDeepPage || hasModalOpen || (isDashboardPage && isDesktop);
  
  if (hideBottomNav) return null;

  let unreadChatCount = 0;
  if (user && user.id) {
    const dmUsers = new Set();
    directMessages.forEach(dm => {
      if (dm.senderId === user.id) dmUsers.add(dm.receiverId);
      if (dm.receiverId === user.id) dmUsers.add(dm.senderId);
    });
    dmUsers.forEach(otherId => {
      const latestDm = directMessages.filter(m => (m.senderId === otherId && m.receiverId === user.id) || (m.senderId === user.id && m.receiverId === otherId)).pop();
      if (latestDm && latestDm.senderId !== user.id) {
        const lastReadMs = chatReadReceipts
          .filter(r => !r.community_id && r.channel_id === otherId)
          .reduce((max, r) => Math.max(max, new Date(r.last_read_at || 0).getTime()), 0);
        const latestMsgMs = new Date(latestDm.createdAt || latestDm.created_at || new Date().toISOString()).getTime();
        if (!lastReadMs || lastReadMs < latestMsgMs) {
          unreadChatCount++;
        }
      }
    });
  }

  const isAdmin = Boolean(user?.isAdmin || currentPath?.startsWith('/admin'));

  const navItems = [
    { id: 'home', label: 'Home', icon: Activity, href: '/app' },
    { id: 'discover', label: 'Discover', icon: Compass, href: '/discover' },
    { id: 'events', label: 'Events', icon: Calendar, href: '/events' },
    { id: 'chat', label: 'Chat', icon: MessageCircle, href: '/chat', badge: unreadChatCount },
    ...(isLeader
      ? [{ id: 'leader', label: 'Leader', icon: Crown, href: '/dashboard' }]
      : isAdmin
        ? [{ id: 'admin', label: 'Admin', icon: Shield, href: '/admin' }]
        : []),
    { id: 'profile', label: 'Profile', icon: User, href: user?.id ? getProfilePath(user, users) : '/login' },
  ];

  return (
    <div className="bottom-nav" style={{ maxWidth: navItems.length > 5 ? '440px' : '400px' }}>
      {navItems.map(item => {
        const isActive = currentPath === item.href || 
          (item.id === 'home' && (currentPath === '/app' || currentPath === '/')) || 
          (item.id === 'chat' && currentPath?.startsWith('/chat')) || 
          (item.id === 'profile' && currentPath?.startsWith('/profile')) ||
          (item.id === 'admin' && currentPath?.startsWith('/admin')) ||
          (item.id === 'leader' && (currentPath?.startsWith('/dashboard') || (currentPath?.startsWith('/community/') && currentPath?.includes('/admin'))));
        const Icon = item.icon;
        
        return (
          <Link key={item.id} href={item.href} className={`bottom-nav-item ${isActive ? 'active' : ''}`}>
            <div className="icon-wrapper">
              <Icon size={24} strokeWidth={isActive ? 2.5 : 2} />
              {item.badge > 0 && (
                <div className="nav-badge">
                  {item.badge > 9 ? '9+' : item.badge}
                </div>
              )}
            </div>
            <span className="nav-label">{item.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
