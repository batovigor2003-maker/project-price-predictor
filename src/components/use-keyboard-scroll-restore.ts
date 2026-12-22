'use client';

import { useEffect, type RefObject } from 'react';

type ViewportSnapshot = { scrollY: number; height: number };
type KeyboardSession = ViewportSnapshot & {
  touch: boolean;
  keyboardOpened: boolean;
  lastHeight: number;
  unchangedSince: number | null;
};

function isTextInput(element: EventTarget | null): element is HTMLInputElement {
  return element instanceof HTMLInputElement && element.type === 'text';
}

export function useKeyboardScrollRestore(formRef: RefObject<HTMLFormElement | null>, enabled: boolean) {
  useEffect(() => {
    const form = formRef.current;
    if (!enabled || !form) return;

    const viewport = window.visualViewport;
    const coarsePointer = window.matchMedia('(pointer: coarse)');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let touch: (ViewportSnapshot & { at: number }) | null = null;
    let session: KeyboardSession | null = null;
    let interval: number | undefined;
    let blurFrame: number | undefined;
    let restoreFrame: number | undefined;

    function viewportHeight() {
      return Math.min(window.innerHeight, viewport?.height ?? window.innerHeight);
    }

    function stopWatching() {
      window.clearInterval(interval);
      interval = undefined;
      session = null;
    }

    function cancelRestore() {
      if (restoreFrame !== undefined) window.cancelAnimationFrame(restoreFrame);
      restoreFrame = undefined;
    }

    function restoreScroll(target: number) {
      restoreFrame = window.requestAnimationFrame(() => {
        restoreFrame = undefined;
        if (Math.abs(target - window.scrollY) < 1) return;
        window.scrollTo({ top: target, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
      });
    }

    function checkViewport() {
      const current = session;
      if (!current) return;

      const active = document.activeElement;
      const editingForm = isTextInput(active) && Boolean(form?.contains(active));
      if (Math.abs((viewport?.scale ?? 1) - 1) > 0.02 ||
        (!editingForm && active?.matches('input, textarea, [contenteditable="true"]'))) {
        stopWatching();
        return;
      }

      const height = viewportHeight();
      const heightLost = current.height - height;
      if (heightLost >= 120) current.keyboardOpened = true;
      const now = performance.now();
      current.unchangedSince = editingForm || Math.abs(height - current.lastHeight) > 1
        ? null
        : current.unchangedSince ?? now;
      current.lastHeight = height;
      const viewportRecovered = current.keyboardOpened && heightLost < 72;
      // On blur, wait for a reported keyboard animation only while the viewport is still moving.
      const finishedEditing = !editingForm && (!current.keyboardOpened ||
        (current.unchangedSince !== null && now - current.unchangedSince >= 125));
      if (!viewportRecovered && !finishedEditing) return;

      stopWatching();
      if (!current.keyboardOpened && !current.touch) return;
      if (editingForm) active.blur();
      restoreScroll(current.scrollY);
    }

    function startWatching() {
      stopWatching();
      cancelRestore();
      const recentTouch = touch && performance.now() - touch.at < 750 ? touch : null;
      touch = null;
      const height = viewportHeight();
      session = {
        scrollY: recentTouch?.scrollY ?? window.scrollY,
        height: recentTouch?.height ?? height,
        touch: Boolean(recentTouch) || coarsePointer.matches,
        keyboardOpened: false,
        lastHeight: height,
        unchangedSince: null,
      };
      // Some Safari versions omit the final resize event even when the height recovers.
      interval = window.setInterval(checkViewport, 25);
    }

    function rememberTouch(event: PointerEvent) {
      cancelRestore();
      if (event.pointerType !== 'touch' || !(event.target instanceof Element)) return;
      const control = isTextInput(event.target) ? event.target : event.target.closest('label')?.control ?? null;
      if (!isTextInput(control)) return;
      const alreadyFocused = document.activeElement === control;
      if (alreadyFocused && session) return;
      touch = { scrollY: window.scrollY, height: viewportHeight(), at: performance.now() };
      if (alreadyFocused) startWatching();
    }

    function handleFocus(event: FocusEvent) {
      if (!isTextInput(event.target)) return;
      if (session?.keyboardOpened) {
        touch = null;
      } else {
        startWatching();
      }
    }

    function handleBlur() {
      if (session) blurFrame = window.requestAnimationFrame(checkViewport);
    }

    form.addEventListener('pointerdown', rememberTouch, true);
    form.addEventListener('focusin', handleFocus);
    form.addEventListener('focusout', handleBlur);
    viewport?.addEventListener('resize', checkViewport);
    window.addEventListener('resize', checkViewport);
    return () => {
      form.removeEventListener('pointerdown', rememberTouch, true);
      form.removeEventListener('focusin', handleFocus);
      form.removeEventListener('focusout', handleBlur);
      viewport?.removeEventListener('resize', checkViewport);
      window.removeEventListener('resize', checkViewport);
      stopWatching();
      if (blurFrame !== undefined) window.cancelAnimationFrame(blurFrame);
      cancelRestore();
    };
  }, [enabled, formRef]);
}
