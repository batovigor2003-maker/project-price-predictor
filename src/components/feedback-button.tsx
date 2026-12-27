'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import { MessageCircle, ThumbsDown, ThumbsUp } from 'lucide-react';
import { canSend, feedbackDraft, feedbackLimit, type FeedbackContext } from '@/lib/feedback';
import { FlightSheet } from './flight-sheet';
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
  const input = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const field = input.current;
    const sheet = field?.closest('dialog');
    const viewport = window.visualViewport;
    if (!field || !sheet || !viewport) return;
    function fit() {
      if (!viewport || !sheet || !field) return;
      sheet.style.setProperty('--feedback-height', viewport.height + 'px');
      sheet.style.bottom =
        Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px';
      if (document.activeElement !== field) return;
      const bounds = field.getBoundingClientRect();
      const visible = sheet.getBoundingClientRect();
      if (bounds.bottom > visible.bottom) sheet.scrollTop += bounds.bottom - visible.bottom;
      else if (bounds.top < visible.top) sheet.scrollTop += bounds.top - visible.top;
    }
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    field.addEventListener('focus', fit);
    field.addEventListener('input', fit);
    field.addEventListener('select', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
      field.removeEventListener('focus', fit);
      field.removeEventListener('input', fit);
      field.removeEventListener('select', fit);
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
      setStatus(response.ok ? 'sent' : 'error');
    } catch {
      setStatus('error');
    } finally {
      sending.current = false;
    }
  }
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
            <p role="alert" className="mb-2 text-sm">
              Не удалось отправить отзыв. Попробуйте ещё раз.
            </p>
          )}
          {status === 'sent' ? (
            <p role="status" className="py-3 text-center font-semibold">
              Спасибо за отзыв!
            </p>
          ) : (
            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={busy || !canSend(draft)}
              onClick={send}
            >
              {busy ? 'Отправляем…' : 'Отправить отзыв'}
            </Button>
          )}
        </>
      }
    >
      <fieldset
        disabled={busy || status === 'sent'}
        className="min-w-0 px-[var(--sheet-padding)] pb-5 pt-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 id="feedback-rating" className="font-semibold">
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
        <label htmlFor="feedback-comment" className="mb-2 mt-6 block font-semibold">
          Что можно улучшить?
        </label>
        <textarea
          ref={input}
          id="feedback-comment"
          rows={3}
          className="block w-full resize-none rounded-xl bg-[var(--field)] px-4 py-3 text-base placeholder:text-[var(--muted)]"
          placeholder="Расскажите, что понравилось или чего не хватило"
          aria-describedby="feedback-hint"
          value={draft.comment}
          onChange={(event) => setDraft(feedbackDraft(draft.rating, event.target.value))}
        />
        <div id="feedback-hint" className="mt-2 text-sm text-[var(--muted)]">
          <p className="text-right">
            {draft.count} из {feedbackLimit}
          </p>
          <p>Пожалуйста, не указывайте персональные данные в отзыве.</p>
        </div>
      </fieldset>
    </FlightSheet>
  );
}
