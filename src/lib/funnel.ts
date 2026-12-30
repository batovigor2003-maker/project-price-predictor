import { segment } from '../../price-predictor-landing/src/funnel-segment';
export { segment };

export function validSegment(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const fields = value.split('.');
  const utm_campaign = fields.pop();
  const utm_medium = fields.pop();
  const utm_source = fields.join('.');
  if (!utm_medium || !utm_campaign) return false;
  return segment({ utm_source, utm_medium, utm_campaign }) === value;
}

export const stages = ['open', 'submit', 'advice', 'buy'] as const;
export type Stage = (typeof stages)[number];
export function funnelSteps() {
  let next = 0;
  return (stage: Stage) => {
    if (stages[next] !== stage) return false;
    next++;
    return true;
  };
}
