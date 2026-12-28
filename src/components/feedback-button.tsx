'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, MessageCircle, ThumbsDown, ThumbsUp } from 'lucide-react';
import {
  canSend,
  feedbackDraft,
  feedbackLimit,
  scheduleFeedbackClose,
  type FeedbackContext,
} from '@/lib/feedback';
import { FlightSheet } from './flight-sheet';
import { PriceCheckNotice } from './price-check-notice';
import { Button } from './ui/button';

export function FeedbackButton({ context }: { context: FeedbackContext }) {
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  return (
    <>
      <button
        type="button"
        aria-label="Обратная связь"
        aria-haspopup="dialog"
        className="action-control ml-auto grid size-10 shrink-0 place-items-center rounded-[var(--check-tile)] bg-white/10 text-white hover:bg-white/20"
        onClick={(event) => setTrigger(event.currentTarget)}
      >
        <MessageCircle size={18} aria-hidden />
      </button>
      {trigger && (
        <FeedbackSheet context={context} trigger={trigger} close={() => setTrigger(null)} />
      )}
    </>
  );
}

function FeedbackSheet({
  context,
  trigger,
  close,
}: {
  context: FeedbackContext;
  trigger: HTMLElement;
  close: () => void;
}) {
  const [draft, setDraft] = useState(() => feedbackDraft(null, ''));
  const [status, setStatus] = useState<'idle' | 'pending' | 'error' | 'sent'>('idle');
  const [limitReached, setLimitReached] = useState(false);
  useLayoutEffect(() => {
    if (!limitReached) return;
    const timeout = window.setTimeout(() => setLimitReached(false), 1800);
    return () => window.clearTimeout(timeout);
  }, [limitReached]);
  const input = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const field = input.current;
    const sheet = field?.closest('dialog');
    const viewport = window.visualViewport;
    if (!field || !sheet || !viewport) return;
    const header = sheet.querySelector<HTMLElement>('.flight-sheet-header');
    const content = sheet.querySelector<HTMLElement>('.flight-sheet-content');
    if (!header || !content) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer = 0;
    let frame = 0;
    let restore = false;
    let lockedHeight = 0;
    let initialHeight = 0;
    let initialTop = 0;
    function alignField() {
      if (!sheet || !field || !header || !viewport || !content) return;
      const behavior = motion.matches ? 'instant' : 'smooth';
      if (restore) {
        restore = false;
        lockedHeight = 0;
        sheet.style.removeProperty('height');
        sheet.style.removeProperty('top');
        sheet.style.removeProperty('bottom');
        sheet.style.removeProperty('--feedback-height');
        sheet.style.removeProperty('--feedback-visible');
        content.scrollTo({ top: 0, behavior });
        return;
      }
      if (document.activeElement !== field || viewport.height === initialHeight) return;
      const bounds = field.getBoundingClientRect();
      const bottom = Math.min(
        sheet.getBoundingClientRect().bottom,
        viewport.offsetTop + viewport.height,
      );
      const headerBounds = header.getBoundingClientRect();
      const target = Math.max(headerBounds.bottom, bottom - headerBounds.height - bounds.height);
      const offset = bounds.top - target;
      if (Math.abs(offset) > 1) content.scrollBy({ top: offset, behavior });
    }
    function resize() {
      if (!viewport || !sheet) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        sheet.style.setProperty('--feedback-top', viewport.offsetTop + 'px');
        if (
          !lockedHeight ||
          (viewport.height === initialHeight &&
            viewport.offsetTop === initialTop &&
            !sheet.style.top)
        )
          return;
        sheet.style.setProperty(
          '--feedback-visible',
          Math.min(lockedHeight, viewport.height) + 'px',
        );
        // Move the whole sheet with the keyboard, keeping its layout stable.
        const top = Math.max(
          viewport.offsetTop,
          viewport.offsetTop + viewport.height - lockedHeight,
        );
        sheet.style.top = top + 'px';
        sheet.style.bottom = 'auto';
      });
      // Safari sends several viewport updates during a single keyboard animation.
      window.clearTimeout(timer);
      timer = window.setTimeout(alignField, 90);
    }
    function focus() {
      if (!sheet || !viewport) return;
      if (!lockedHeight) {
        initialHeight = viewport.height;
        initialTop = viewport.offsetTop;
        lockedHeight = sheet.offsetHeight;
        sheet.style.setProperty('--feedback-height', lockedHeight + 'px');
        sheet.style.height = lockedHeight + 'px';
      }
      restore = false;
      resize();
    }
    function blur() {
      restore = true;
      resize();
    }
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    field.addEventListener('focus', focus);
    field.addEventListener('blur', blur);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      field.removeEventListener('blur', blur);
      field.removeEventListener('focus', focus);
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
    };
  }, []);
  const sending = useRef(false);
  const busy = status === 'pending';
  async function send() {
    if (sending.current || !canSend(draft) || status === 'sent') return;
    sending.current = true;
    setStatus('pending');
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: draft.rating, comment: draft.comment, context }),
        signal: AbortSignal.timeout(20000),
      });
      setStatus(response.status === 204 ? 'sent' : 'error');
    } catch {
      setStatus('error');
    } finally {
      sending.current = false;
    }
  }
  if (status === 'sent') return <FeedbackSuccess trigger={trigger} close={close} />;
  return (
    <FlightSheet
      title="Обратная связь"
      titleId="feedback-title"
      closeLabel="Закрыть обратную связь"
      restoreFocusOnClose
      className="feedback-sheet"
      trigger={trigger}
      onClose={close}
      busy={busy}
      footer={
        <>
          {status === 'error' && (
            <p role="alert" className="mb-2 text-balance text-sm">
              Не удалось отправить отзыв. Попробуйте ещё раз.
            </p>
          )}
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={busy || !canSend(draft)}
            onClick={send}
          >
            {busy ? 'Отправляем…' : 'Отправить отзыв'}
          </Button>
        </>
      }
    >
      {limitReached && <PriceCheckNotice text="Достигнут лимит в 500 символов" />}
      <fieldset disabled={busy} className="min-w-0 px-[var(--sheet-padding)] pb-5 pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 id="feedback-rating" className="font-semibold text-balance">
            Был ли полезен прогноз?
          </h3>
          <button
            type="button"
            className="text-sm font-medium text-[var(--muted)]"
            onClick={() => setDraft(feedbackDraft(null, draft.comment))}
          >
            Сбросить
          </button>
        </div>
        <div role="group" aria-labelledby="feedback-rating" className="mt-3 grid grid-cols-2 gap-2">
          {(['yes', 'no'] as const).map((value) => {
            const Icon = value === 'yes' ? ThumbsUp : ThumbsDown;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={draft.rating === value}
                className="action-control flex h-14 items-center justify-center gap-2 rounded-xl bg-[var(--field)] font-semibold aria-pressed:bg-[var(--brand)] aria-pressed:text-white"
                onClick={() => setDraft(feedbackDraft(value, draft.comment))}
              >
                <Icon size={22} aria-hidden />
                {value === 'yes' ? 'Да' : 'Нет'}
              </button>
            );
          })}
        </div>
        <div className="mb-2 mt-6 flex items-center justify-between gap-2">
          <label htmlFor="feedback-comment" className="font-semibold text-balance">
            Что можно улучшить?
          </label>
          <span className="shrink-0 text-sm text-[var(--muted)]">
            {draft.count} из {feedbackLimit}
          </span>
        </div>
        <textarea
          ref={input}
          id="feedback-comment"
          rows={3}
          className="block w-full resize-none rounded-xl bg-[var(--field)] px-4 py-3 text-base placeholder:text-[var(--muted)]"
          placeholder="Расскажите, что понравилось или чего не хватило"
          aria-describedby="feedback-hint"
          value={draft.comment}
          onChange={(event) => {
            const next = feedbackDraft(draft.rating, event.target.value);
            setLimitReached(next.comment !== event.target.value);
            setDraft(next);
          }}
        />
        <div id="feedback-hint" className="mt-2 text-sm text-[var(--muted)]">
          <p className="text-balance">
            Пожалуйста, не указывайте персональные данные в&nbsp;отзыве.
          </p>
        </div>
      </fieldset>
    </FlightSheet>
  );
}

export function FeedbackSuccess({ trigger, close }: { trigger: HTMLElement; close: () => void }) {
  return (
    <FlightSheet
      title="Обратная связь"
      titleId="feedback-title"
      closeLabel="Закрыть обратную связь"
      restoreFocusOnClose
      className="feedback-sheet feedback-success"
      trigger={trigger}
      onClose={close}
      footer={(dismiss) => <FeedbackSuccessActions dismiss={dismiss} />}
    >
      <div
        role="status"
        className="grid justify-items-center gap-2 px-[var(--sheet-padding)] pb-10 text-center"
      >
        <span className="grid size-16 place-items-center rounded-full bg-[var(--check-advice)] text-[var(--check-success)]">
          <Check className="size-9" aria-hidden />
        </span>
        <h3 className="text-balance text-2xl font-semibold">Спасибо за отзыв!</h3>
        <p className="text-balance text-[var(--muted)]">Вы помогаете сделать Чекбилет лучше.</p>
      </div>
    </FlightSheet>
  );
}

function FeedbackSuccessActions({ dismiss }: { dismiss: () => void }) {
  useEffect(() => scheduleFeedbackClose(dismiss), [dismiss]);
  return (
    <Button type="button" size="lg" className="w-full" onClick={dismiss}>
      Готово
    </Button>
  );
}
