export const feedbackLimit = 500;
export type Rating = 'yes' | 'no' | null;
export type FeedbackContext = {
  origin?: string;
  destination?: string;
  departureDate?: string;
  returnDate?: string | null;
  price?: string;
  advice?: string;
};
const segmenter = new Intl.Segmenter('ru', { granularity: 'grapheme' });

export function feedbackDraft(rating: Rating, comment: string) {
  let count = 0;
  for (const { index } of segmenter.segment(comment)) {
    if (count === feedbackLimit) return { rating, comment: comment.slice(0, index), count };
    count++;
  }
  return { rating, comment, count };
}

export function canSend(draft: ReturnType<typeof feedbackDraft>) {
  return draft.rating !== null || draft.comment.trim().length > 0;
}

export function fareContext({
  amount,
  suggestion,
  ...route
}: FeedbackContext & { amount: number | null; suggestion?: 'Buy' | 'Wait' }): FeedbackContext {
  return {
    ...route,
    price:
      amount === null
        ? undefined
        : amount.toLocaleString('ru-RU', {
            style: 'currency',
            currency: 'RUB',
            minimumFractionDigits: 0,
          }),
    advice: suggestion
      ? suggestion === 'Wait'
        ? 'Можно подождать'
        : 'Лучше купить сейчас'
      : undefined,
  };
}

const labels = {
  origin: 'Откуда',
  destination: 'Куда',
  departureDate: 'Вылет',
  returnDate: 'Обратно',
  price: 'Цена',
  advice: 'Совет',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function feedbackMessage(data: unknown) {
  if (
    !isRecord(data) ||
    Object.keys(data).some((key) => !['comment', 'rating', 'context'].includes(key))
  )
    return null;
  const { rating, comment, context } = data;
  if (
    (rating !== null && rating !== 'yes' && rating !== 'no') ||
    typeof comment !== 'string' ||
    !isRecord(context)
  )
    return null;
  const draft = feedbackDraft(rating, comment);
  if (draft.comment !== comment || !canSend(draft)) return null;
  if (Object.keys(context).some((key) => !Object.hasOwn(labels, key))) return null;
  const lines = ['Чекбилет. Обратная связь'];
  if (rating) lines.push('Был ли полезен прогноз? ' + (rating === 'yes' ? 'Да' : 'Нет'));
  for (const [key, label] of Object.entries(labels)) {
    const value = context[key];
    if (value == null || value === '') continue;
    if (typeof value !== 'string' || value.length > 80 || /[\r\n]/.test(value)) return null;
    lines.push(label + ': ' + value);
  }
  if (comment.trim()) lines.push('Комментарий:', comment);
  const text = lines.join('\n');
  return text.length <= 4000 ? text : null;
}

export const feedbackBytes = 16384;

export function scheduleFeedbackClose(close: () => void) {
  const timer = setTimeout(close, 2000);
  return () => clearTimeout(timer);
}
