import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { colors } from '../lib/theme';

/** Browser pull-to-refresh with a centered, branded indicator. */
export default function WebPullToRefresh() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    const indicator = document.createElement('div');
    indicator.setAttribute('role', 'status');
    indicator.setAttribute('aria-label', 'تحديث المحتوى');
    Object.assign(indicator.style, {
      position: 'fixed',
      zIndex: '2147483000',
      top: '50%',
      left: '50%',
      width: '58px',
      height: '58px',
      marginLeft: '-29px',
      marginTop: '-29px',
      borderRadius: '50%',
      background: 'rgba(12, 24, 20, 0.96)',
      border: '1px solid rgba(69, 220, 145, 0.48)',
      boxShadow: '0 0 0 8px rgba(69,220,145,0.07), 0 0 30px rgba(69,220,145,0.24)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      opacity: '0',
      transform: 'scale(0.78)',
      transition: 'opacity 180ms ease, transform 220ms cubic-bezier(.2,.8,.2,1)',
      pointerEvents: 'none',
    } as CSSStyleDeclaration);

    const spinner = document.createElement('div');
    Object.assign(spinner.style, {
      width: '28px',
      height: '28px',
      borderRadius: '50%',
      border: '3px solid rgba(69, 220, 145, 0.18)',
      borderTopColor: colors.accent,
      borderRightColor: colors.accent,
      boxSizing: 'border-box',
    } as CSSStyleDeclaration);
    indicator.appendChild(spinner);
    document.body.appendChild(indicator);

    let startY = 0;
    let pullDistance = 0;
    let activeScroller: HTMLElement | null = null;
    let tracking = false;
    let refreshing = false;
    let hideTimer: number | undefined;

    const show = (progress: number) => {
      indicator.style.opacity = String(Math.min(1, progress));
      indicator.style.transform = `scale(${0.78 + Math.min(1, progress) * 0.22})`;
    };
    const hideIndicator = () => {
      indicator.style.opacity = '0';
      indicator.style.transform = 'scale(0.78)';
      spinner.style.animation = 'none';
    };
    const cancelPendingHide = () => {
      if (hideTimer !== undefined) window.clearTimeout(hideTimer);
      hideTimer = undefined;
    };
    const refresh = async () => {
      if (refreshing) return;
      refreshing = true;
      cancelPendingHide();
      show(1);
      spinner.style.animation = 'blinkr-pull-spin 0.72s linear infinite';
      try {
        await queryClient.refetchQueries({ type: 'active' });
        window.dispatchEvent(new CustomEvent('blinkr:pull-refresh'));
      } finally {
        refreshing = false;
        hideTimer = window.setTimeout(hideIndicator, 220);
      }
    };

    const findScroller = (target: EventTarget | null): HTMLElement | null => {
      let node = target instanceof Element ? target : null;
      while (node && node !== document.body && node !== document.documentElement) {
        const element = node as HTMLElement;
        const overflowY = window.getComputedStyle(element).overflowY;
        if ((overflowY === 'auto' || overflowY === 'scroll') && element.scrollHeight > element.clientHeight + 2) return element;
        node = node.parentElement;
      }
      const pageScroller = document.scrollingElement as HTMLElement | null;
      return pageScroller && pageScroller.scrollHeight > pageScroller.clientHeight + 2 ? pageScroller : null;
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
        hideIndicator();
        return;
      }
      pullDistance = Math.min(distance, 112);
      show(pullDistance / 68);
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
    const onNavigateAway = () => {
      hideIndicator();
      spinner.style.animation = 'none';
      tracking = false;
      pullDistance = 0;
      activeScroller = null;
    };
    const style = document.createElement('style');
    style.textContent = '@keyframes blinkr-pull-spin { to { transform: rotate(360deg); } }';
    document.head.appendChild(style);
    document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    document.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true, capture: true });
    document.addEventListener('touchcancel', onTouchEnd, { passive: true, capture: true });
    window.addEventListener('popstate', onNavigateAway);
    window.addEventListener('hashchange', onNavigateAway);
    document.addEventListener('visibilitychange', onNavigateAway);

    return () => {
      cancelPendingHide();
      document.removeEventListener('touchstart', onTouchStart, true);
      document.removeEventListener('touchmove', onTouchMove, true);
      document.removeEventListener('touchend', onTouchEnd, true);
      document.removeEventListener('touchcancel', onTouchEnd, true);
      window.removeEventListener('popstate', onNavigateAway);
      window.removeEventListener('hashchange', onNavigateAway);
      document.removeEventListener('visibilitychange', onNavigateAway);
      indicator.remove();
      style.remove();
    };
  }, [queryClient]);

  return null;
}
