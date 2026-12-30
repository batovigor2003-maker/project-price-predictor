const platforms = [
  ['Органический поиск', 'Яндекс', 'yandex ya ya.ru yandex.ru'],
  ['Органический поиск', 'Google', 'google google.com google.ru'],
  ['Органический поиск', 'Bing', 'bing bing.com'],
  ['Платная реклама', 'Яндекс Директ', 'direct yandex_direct yandex.direct direct.yandex.ru'],
  ['Платная реклама', 'VK Ads', 'vk_ads vkads ads.vk.com'],
  ['Платная реклама', 'Telegram Ads', 'telegram_ads telegramads ads.telegram.org'],
  ['Платная реклама', 'РСЯ', 'rsya рся'],
  ['Платная реклама', 'Медийная реклама', 'display banner'],
  ['Социальные сети', 'VK', 'vk vk.com vk.ru вконтакте'],
  ['Социальные сети', 'Telegram', 'telegram t.me telegram.org tg'],
  ['Социальные сети', 'YouTube', 'youtube youtube.com youtu.be'],
  ['Социальные сети', 'Instagram', 'instagram instagram.com'],
  ['Социальные сети', 'MAX', 'max max.ru'],
  ['Социальные сети', 'VK Видео', 'vkvideo vk_video vkvideo.ru'],
  ['Социальные сети', 'Rutube', 'rutube rutube.ru'],
  ['Контент-маркетинг', 'VC.ru', 'vc vc.ru'],
  ['Контент-маркетинг', 'Дзен', 'dzen dzen.ru дзен'],
  ['Контент-маркетинг', 'Пикабу', 'pikabu pikabu.ru пикабу'],
  ['Контент-маркетинг', 'Habr', 'habr habr.com хабр'],
  ['ИИ-ассистенты', 'ChatGPT', 'chatgpt chatgpt.com chat.openai.com'],
  ['ИИ-ассистенты', 'Perplexity', 'perplexity perplexity.ai'],
  ['ИИ-ассистенты', 'Алиса', 'alice алиса alice.yandex.ru'],
  ['ИИ-ассистенты', 'Gemini', 'gemini gemini.google.com'],
  ['ИИ-ассистенты', 'DeepSeek', 'deepseek deepseek.com chat.deepseek.com'],
  ['Партнерский трафик', 'Партнерские сайты', 'partner affiliate integration'],
  ['Партнерский трафик', 'Блогеры', 'blogger influencer'],
  ['Партнерский трафик', 'Туристические сервисы', 'travel travel_service'],
  ['Реферальный трафик', 'Ссылки с других сайтов', 'external referral'],
  ['CRM-коммуникации', 'Email', 'email'],
  ['CRM-коммуникации', 'Push', 'push'],
  ['CRM-коммуникации', 'Рассылки в мессенджерах', 'messenger newsletter'],
  ['Прямые заходы', 'Переходы без определяемого источника', 'unknown direct_visit'],
  ['Прочее', 'Неклассифицированные источники', 'legacy tagged unclassified'],
  ['Прочее', 'Лендинг Чекбилета', 'landing checkbilet.ru'],
  ['Прочее', 'Внутри приложения', 'internal app.checkbilet.ru'],
  ['Прочее', 'Шеринг прогнозов', 'share shared_forecast'],
  ['Прочее', 'Реферальные механики', 'referral_program'],
];
const aliases = new Map<string, { channel: string; platform: string }>();
export const channelOrder = new Map<string, number>();
export const platformOrder = new Map<string, number>();
for (const [channel, platform, names] of platforms) {
  if (!channelOrder.has(channel)) channelOrder.set(channel, channelOrder.size);
  platformOrder.set(platform, platformOrder.size);
  for (const name of names.split(' ')) aliases.set(name, { channel, platform });
}

export function classify(source: string, medium: string | null = '') {
  medium = medium?.toLowerCase() ?? '';
  const key = source
    .trim()
    .toLowerCase()
    .replace(/^www\./, '');
  const known = aliases.get(key);
  const platform = known?.platform ?? (source || 'Без уточнения');
  if (medium === 'internal' || key === 'landing') return aliases.get('landing')!;
  if (
    /^(email|push|share|shared_forecast|referral_program|blogger|influencer|rsya|display|banner)$/.test(
      medium,
    )
  )
    return aliases.get(medium)!;
  if (medium === 'newsletter' || medium === 'messenger')
    return aliases.get(known?.channel === 'Социальные сети' ? 'messenger' : 'email')!;
  if (/^(partner|affiliate|integration)$/.test(medium))
    return { channel: 'Партнерский трафик', platform };
  if (/^(cpc|ppc|paid|paid_search|cpm|cpa|paid_social|seeding)$/.test(medium)) {
    if (platform === 'Яндекс') return aliases.get('direct')!;
    if (platform === 'VK') return aliases.get('vk_ads')!;
    if (platform === 'Telegram') return aliases.get('telegram_ads')!;
    return { channel: 'Платная реклама', platform };
  }
  if (known) return known;
  if (medium === 'organic') return { channel: 'Органический поиск', platform };
  if (medium === 'social') return { channel: 'Социальные сети', platform };
  if (medium === 'referral') return { channel: 'Реферальный трафик', platform };
  return { channel: 'Прочее', platform };
}
