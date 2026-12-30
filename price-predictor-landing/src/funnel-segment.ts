const sources = ['vk', 'google', 'yandex', 'bing', 'telegram', 'pikabu', 'vc.ru', 'dzen', 'checkbilet', 'other'];
const media = ['cpc', 'organic', 'social', 'referral', 'internal', 'paid_social', 'other'];
const campaigns = ['landing', 'other'];

export function segment(tags: Record<string, string>) {
  const source = tags.utm_source?.toLowerCase();
  const medium = tags.utm_medium?.toLowerCase();
  const campaign = tags.utm_campaign?.toLowerCase();
  if (source === 'qa' && campaign === 'analytics') return null;
  return [
    sources.includes(source) ? source : 'other',
    media.includes(medium) ? medium : 'other',
    campaigns.includes(campaign) ? campaign : 'other',
  ].join('.');
}
