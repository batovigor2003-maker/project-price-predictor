import { expect, it, vi } from 'vitest';
import { feedbackDraft, canSend, scheduleFeedbackClose } from '../src/lib/feedback';

it('keeps the comment on reset and accepts either field', () => {
  const draft = feedbackDraft('yes', 'Удобно');
  expect(canSend(draft)).toBe(true);
  expect(canSend(feedbackDraft('no', ''))).toBe(true);
  expect(canSend(feedbackDraft(null, ' \n '))).toBe(false);
  const reset = feedbackDraft(null, draft.comment);
  expect(reset.comment).toBe('Удобно');
  expect(canSend(reset)).toBe(true);
});

it('counts visible characters and clips pasted text without splitting emoji', () => {
  const text = 'а'.repeat(499) + '👩‍✈️';
  expect(feedbackDraft(null, text + '!')).toMatchObject({ comment: text, count: 500 });
  expect(feedbackDraft(null, '').count).toBe(0);
});

import { fareContext } from '../src/lib/feedback';

it('drops the previous recommendation when the search changes', () => {
  const fare = { origin: 'SVO', destination: 'LED', departureDate: '2027-01-05', amount: 5000 };
  expect(fareContext({ ...fare, suggestion: 'Buy' })).toMatchObject({
    advice: 'Лучше купить сейчас',
    price: expect.stringContaining('₽'),
  });
  expect(fareContext({ ...fare, destination: 'KZN', amount: null })).toMatchObject({
    destination: 'KZN',
    price: undefined,
    advice: undefined,
  });
});

import { feedbackMessage } from '../src/lib/feedback';

it('includes the fare and advice only when available', () => {
  const data = {
    rating: 'yes',
    comment: 'Полезно',
    context: {
      origin: 'SVO',
      destination: 'LED',
      departureDate: '2027-01-05',
      returnDate: '2027-01-08',
      price: '5000 ₽',
      advice: 'Можно подождать',
    },
  };
  const text = feedbackMessage(data);
  for (const field of ['Да', 'Полезно', ...Object.values(data.context)])
    expect(text).toContain(field);
  expect(feedbackMessage({ rating: 'no', comment: '', context: {} })).not.toContain('Цена');
  expect(feedbackMessage({ ...data, user_id: 123 })).toBeNull();
  expect(feedbackMessage({ ...data, comment: 'а'.repeat(501) })).toBeNull();
  expect(feedbackMessage({ ...data, context: { user_id: '123' } })).toBeNull();
  expect(feedbackMessage({ rating: null, comment: ' ', context: {} })).toBeNull();
});

it('closes the confirmation once after two seconds and cancels on early dismissal', () => {
  vi.useFakeTimers();
  try {
    const close = vi.fn();
    scheduleFeedbackClose(close);
    vi.advanceTimersByTime(1999);
    expect(close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(close).toHaveBeenCalledOnce();
    const cancel = scheduleFeedbackClose(close);
    cancel();
    vi.advanceTimersByTime(2000);
    expect(close).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});
