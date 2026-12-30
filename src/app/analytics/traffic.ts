const platforms = [
  ['Органический поиск (SEO)', 'Яндекс', 'yandex ya.ru yandex.ru'],
  ['Органический поиск (SEO)', 'Google', 'google google.com google.ru'],
  ['Органический поиск (SEO)', 'Bing', 'bing bing.com'],
  ['Платный поиск', 'Яндекс Директ', 'direct yandex_direct yandex.direct direct.yandex.ru'],
  ['Контент-маркетинг', 'VC.ru', 'vc vc.ru'],
  ['Контент-маркетинг', 'Дзен', 'dzen dzen.ru дзен'],
  ['Контент-маркетинг', 'Пикабу', 'pikabu pikabu.ru пикабу'],
  ['Контент-маркетинг', 'Хабр', 'habr habr.com хабр'],
  ['Социальные сети', 'Telegram', 'telegram t.me telegram.org tg'],
  ['Социальные сети', 'VK', 'vk vk.com vk.ru вконтакте'],
  ['Социальные сети', 'MAX', 'max max.ru'],
  ['Видеоплатформы', 'YouTube', 'youtube youtube.com youtu.be'],
  ['Видеоплатформы', 'VK Видео', 'vkvideo vk_video vkvideo.ru'],
  ['Видеоплатформы', 'Rutube', 'rutube rutube.ru'],
  ['Платные размещения', 'РСЯ', 'rsya рся'],
  ['Платные размещения', 'Блогеры', 'blogger influencer'],
  ['Платные размещения', 'Медийная реклама', 'display banner'],
  ['ИИ-ассистенты (GEO)', 'ChatGPT', 'chatgpt chatgpt.com chat.openai.com'],
  ['ИИ-ассистенты (GEO)', 'Perplexity', 'perplexity perplexity.ai'],
  ['ИИ-ассистенты (GEO)', 'Алиса', 'alice алиса alice.yandex.ru'],
  ['ИИ-ассистенты (GEO)', 'DeepSeek', 'deepseek deepseek.com chat.deepseek.com'],
  ['CRM-коммуникации', 'Email', 'email mail'],
  ['CRM-коммуникации', 'Push-уведомления', 'push'],
  ['Продуктовый трафик', 'Шеринг прогнозов', 'share shared_forecast'],
  ['Продуктовый трафик', 'Реферальные механики', 'referral_program'],
  ['Источник неизвестен', 'Без данных о переходе', 'unknown'],
  ['Прямые заходы', 'Прямой вход по данным Метрики', 'direct_visit'],
  ['Реферальный трафик', 'Другие сайты', 'external'],
  ['Внутренние переходы', 'Лендинг Чекбилета', 'landing checkbilet.ru'],
  ['Внутренние переходы', 'Внутри приложения', 'internal app.checkbilet.ru'],
  ['Прочее', 'Источник не записан', 'legacy'],
  ['Прочее', 'Без указания площадки', 'tagged'],
];
const aliases = new Map<string, { channel: string; platform: string }>();
for (const [channel, platform, names] of platforms) {
  for (const name of names.split(' ')) aliases.set(name, { channel, platform });
}

export function classify(source: string, medium: string | null = '', group = '') {
  medium = medium?.toLowerCase() ?? '';
  const key = source
    .trim()
    .toLowerCase()
    .replace(/^www\./, '');
  const known = aliases.get(key);
  const platform = known?.platform ?? (source || 'Без уточнения');
  const type = group.toLowerCase();
  if (medium === 'internal' || key === 'landing')
    return { channel: 'Внутренние переходы', platform: 'Лендинг Чекбилета' };
  if (/^(email|push)$/.test(medium)) return aliases.get(medium)!;
  if (/^(share|shared_forecast|referral_program)$/.test(medium)) return aliases.get(medium)!;
  if (/^(partner|affiliate|integration)$/.test(medium))
    return { channel: 'Партнерский трафик', platform };
  if (/^(rsya|display|banner|blogger|influencer|paid_social|seeding)$/.test(medium)) {
    return { channel: 'Платные размещения', platform: medium === 'rsya' ? 'РСЯ' : platform };
  }
  if (/^(cpc|ppc|paid|paid_search|cpm|cpa)$/.test(medium) || /реклам|advertising|paid/.test(type)) {
    const search =
      medium === 'paid_search' ||
      (medium !== 'cpm' && ['Яндекс', 'Яндекс Директ', 'Google', 'Bing'].includes(platform));
    return {
      channel: search ? 'Платный поиск' : 'Платные размещения',
      platform: search && platform === 'Яндекс' ? 'Яндекс Директ' : platform,
    };
  }
  if (/прям|direct traffic/.test(type)) return aliases.get('direct_visit')!;
  if (/внутрен|internal traffic/.test(type)) return { channel: 'Внутренние переходы', platform };
  if (known) return known;
  if (/поиск|search engine/.test(type) || medium === 'organic')
    return { channel: 'Органический поиск (SEO)', platform };
  if (/социал|мессендж|social|messenger/.test(type))
    return { channel: 'Социальные сети', platform };
  if (/ссылк|link traffic/.test(type) || medium === 'referral')
    return { channel: 'Реферальный трафик', platform };
  return { channel: 'Прочее', platform };
}
