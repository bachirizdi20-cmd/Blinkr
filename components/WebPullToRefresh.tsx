import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { colors } from '../lib/theme';

/**
 * Browser pull-to-refresh gesture.
 * Native screens keep using React Native's RefreshControl; this component
 * adds the equivalent touch gesture for the Expo web build.
 */
export default function WebPullToRefresh() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    const indicator = document.createElement('div');
    indicator.setAttribute('role', 'status');
    indicator.setAttribute('aria-label', 'جارٍ تحديث الصفحة');
    Object.assign(indicator.style, {
      position: 'fixed',
      zIndex: '2147483000',
      top: '-52px',
      left: '50%',
      width: '38px',
      height: '38px',
      marginLeft: '-19px',
      borderRadius: '50%',
      background: '#101a16',
      border: '1px solid rgba(69, 220, 145, 0.35)',
      boxShadow: '0 4px 18px rgba(0,0,0,0.28)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      opacity: '0',
      transform: 'translateY(0)',
      transition: 'top 180ms ease, opacity 180ms ease',
      pointerEvents: 'none',
    } as CSSStyleDeclaration);

    const spinner = document.createElement('div');
    Object.assign(spinner.style, {
      width: '19px',
      height: '19px',
      borderRadius: '50%',
      border: '2.5px solid rgba(69, 220, 145, 0.2)',
      borderTopColor: colors.accent,
      boxSizing: 'border-box',
    } as CSSStyleDeclaration);
    indicator.appendChild(spinner);
    document.body.appendChild(indicator);

    let startY = 0;
    let pullDistance = 0;
    let activeScroller: HTMLElement | null = null;
    let tracking = false;
    let refreshing = false;

    const findScroller = (target: EventTarget | null): HTMLElement | null => {
      let node = target instanceof Element ? target : null;
      while (node && node !== document.body && node !== document.documentElement) {
        const element = node as HTMLElement;
        const overflowY = window.getComputedStyle(element).overflowY;
        if ((overflowY === 'auto' || overflowY === 'scroll') && element.scrollHeight > element.clientHeight + 2) {
          return element;
        }
        node = node.parentElement;
      }
      const pageScroller = document.scrollingElement as HTMLElement | null;
      return pageScroller && pageScroller.scrollHeight > pageScroller.clientHeight + 2 ? pageScroller : null;
    };

    const hideIndicator = () => {
      indicator.style.top = '-52px';
      indicator.style.opacity = '0';
      spinner.style.animation = 'none';
    };

    const refresh = async () => {
      if (refreshing) return;
      refreshing = true;
      indicator.style.top = '14px';
      indicator.style.opacity = '1';
      spinner.style.animation = 'blinkr-pull-spin 0.75s linear infinite';
      try {
        await queryClient.refetchQueries({ type: 'active' });
        window.dispatchEvent(new CustomEvent('blinkr:pull-refresh'));
      } finally {
        refreshing = false;
        window.setTimeout(hideIndicator, 180);
      }
    };

    const onTouchStart = (event: TouchEvent) => {
      if (refreshing || event.touches.length !== 1) return;
      const scroller = findScroller(event.target);
      if (!scroller || scroller.scrollTop > 1) return;
      startY = event.touches[0].clientY;
      pullDistance = 0;
      activeScroller = scroller;
      tracking = true;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!tracking || refreshing || event.touches.length !== 1 || !activeScroller) return;
      const distance = event.touches[0].clientY - startY;
      if (distance <= 0 || activeScroller.scrollTop > 1) {
        tracking = false;
        return;
      }
      pullDistance = Math.min(distance, 112);
      indicator.style.top = `${Math.max(-8, -52 + pullDistance * 0.72)}px`;
      indicator.style.opacity = String(Math.min(1, pullDistance / 65));
      if (distance > 8) event.preventDefault();
    };

    const onTouchEnd = () => {
      if (!tracking) return;
      tracking = false;
      activeScroller = null;
      if (pullDistance >= 68) void refresh();
      else hideIndicator();
      pullDistance = 0;
    };

    const style = document.createElement('style');
    style.textContent = '@keyframes blinkr-pull-spin { to { transform: rotate(360deg); } }';
    document.head.appendChild(style);

    document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    document.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true, capture: true });
    document.addEventListener('touchcancel', onTouchEnd, { passive: true, capture: true });

    return () => {
      document.removeEventListener('touchstart', onTouchStart, true);
      document.removeEventListener('touchmove', onTouchMove, true);
      document.removeEventListener('touchend', onTouchEnd, true);
      document.removeEventListener('touchcancel', onTouchEnd, true);
      indicator.remove();
      style.remove();
    };
  }, [queryClient]);

  return null;
}
