import {
  parseCard,
  identifyOffers,
  orderCards,
  widgetAction,
  searchState,
  type Card,
} from './white-label';

export type Offer = Card & { id: string };
export type Snapshot = { cards: Offer[]; state: ReturnType<typeof searchState>; message?: string };
const field = (root: ParentNode, name: string) =>
  root.querySelector('[class*="__' + name + '___"]')?.textContent?.trim() ?? '';
function readOffer(element: Element, roundTrip: boolean) {
  const legs = Array.from(element.querySelectorAll('[class*="__cardBlockFlight___"]'), (leg) => {
    const points = Array.from(leg.querySelectorAll('[class*="__cardFlightInfo___"]'));
    const time = (index: number) => (points[index] ? field(points[index], 'cardFlightTime') : '');
    const day = (index: number) => (points[index] ? field(points[index], 'cardFlightDay') : '');
    const airports = Array.from(
      leg.querySelectorAll('[class*="__airportCode___"]'),
      (e) => e.textContent,
    ).join(' ');
    const name = field(leg.querySelector('[class*=cardBlockFlightAirCompany]') ?? leg, 'text');
    const airportLabels = Array.from(
      leg.querySelectorAll('[class*="__cardFlightTravelTop___"] [class*="__text___"]'),
      (node) => node.textContent?.match(/^(?:Вылет из|Прилёт в) (.+?) \(/)?.[1] ?? '',
    );
    const carriers = Array.from(
      leg.querySelectorAll('[class*="__cardBlockFlightAirCompany___"] [class*="__text___"]'),
      (node) => node.textContent?.trim() ?? '',
    );
    return [
      name,
      time(0),
      points[0] ? 'city:' + field(points[0], 'cardFlightCity') : '',
      day(0),
      field(leg, 'cardFlightTravelTime'),
      airports,
      time(1),
      points[1] ? 'city:' + field(points[1], 'cardFlightCity') : '',
      day(1),
      ...airportLabels.map((label) => 'airport:' + label),
      ...carriers.map((label) => 'carrier:' + label),
    ].join('\n');
  });
  return parseCard(field(element, 'cardLeft'), legs, roundTrip);
}

function selectSetting(root: ShadowRoot, setting: 'EN' | 'USD') {
  const button = Array.from(root.querySelectorAll('button')).find(
    (el) => el.textContent?.trim() === setting,
  );
  const menu = root.ownerDocument.getElementById('tpwl-modals')?.shadowRoot ?? root;
  const input = menu.querySelector<HTMLInputElement>(
    setting === 'EN' ? 'input[placeholder="Search"]' : 'input[placeholder="Поиск"]',
  );
  if (!input) {
    button?.click();
    return;
  }
  const query = setting === 'EN' ? 'Рус' : 'RUB';
  if (input.value !== query) {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set?.call(input, query);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  const label = setting === 'EN' ? 'Русский' : 'RUB';
  const choice = Array.from(menu.querySelectorAll<HTMLElement>('button,span,div,li'))
    .reverse()
    .find((el) => el.textContent?.trim() === label);
  choice?.click();
}

export function startWidget(
  document: Document,
  roundTrip: boolean,
  report: (result: Snapshot) => void,
) {
  const form = document.getElementById('tpwl-search')!;
  const tickets = document.getElementById('tpwl-tickets')!;
  const script = document.createElement('script');
  script.type = 'module';
  script.src = 'https://tp.media/wl_web/main.js?wl_id=68';
  let cards: Offer[] = [];
  let stopped = false;
  let lastChange = Date.now();
  let lastAction = 0;
  let lastCount = -1;
  let lastRead = '';
  let expandedAt = 0;
  let settingsReady = false;
  const start = Date.now();
  const observer = new MutationObserver(() => {
    lastChange = Date.now();
  });
  let root: ShadowRoot | null = null;
  function stop() {
    stopped = true;
    clearInterval(timer);
    observer.disconnect();
    script.remove();
  }
  function finish(message?: string) {
    if (stopped) return;
    stop();
    report({ cards, state: searchState(cards.length, false, Boolean(message)), message });
  }
  script.onerror = () => finish('Не удалось загрузить поиск White Label.');
  function tick() {
    const now = Date.now();
    const search = form.shadowRoot;
    const results = tickets.shadowRoot;
    const text = results?.textContent ?? '';
    const action = widgetAction(
      Array.from(search?.querySelectorAll('button') ?? [], (el) => el.textContent).join(''),
      text,
    );
    if (action === 'blocked') return finish('Источник ограничил поиск.');
    if (now - start > 45000)
      return finish(
        settingsReady
          ? 'Поиск занял слишком много времени.'
          : 'Не удалось включить русский язык и рубли.',
      );
    if (!search || !results) return;
    if (root !== results) {
      root = results;
      observer.disconnect();
      observer.observe(results, { childList: true, subtree: true, characterData: true });
    }
    if (action !== 'ready') {
      if ((action === 'EN' || action === 'USD') && now - lastAction > 600) {
        lastAction = now;
        selectSetting(search, action);
      }
      return;
    }
    settingsReady = true;
    const elements = Array.from(results.querySelectorAll('[class*="FlightCard-module__card___"]'));
    if (!elements.length) {
      if (/билетов не найдено|ничего не нашли|рейсов не найдено|нет билетов/i.test(text)) finish();
      return;
    }
    if (elements.length !== lastCount) {
      lastCount = elements.length;
      expandedAt = 0;
      lastChange = now;
    }
    if (lastRead && now - lastChange > 1000 && text.includes('Ищем у поставщиков')) return;
    const offers = identifyOffers(
      elements.flatMap((element) => {
        const data = readOffer(element, roundTrip);
        if (!data) return [];
        return [data];
      }),
    );
    const next = JSON.stringify(offers);
    if (next !== lastRead && offers.length) {
      lastRead = next;
      cards = orderCards(offers);
      report({ cards, state: 'loading' });
    }
    if (text.includes('Ищем у поставщиков') || now - lastChange < 800) return;
    const more = Array.from(results.querySelectorAll('button')).find((el) =>
      /Показать ещ[её] варианты/.test(el.textContent ?? ''),
    );
    if (more) {
      if (!expandedAt) {
        expandedAt = now;
        more.click();
      } else if (now - expandedAt > 5000) finish('Дополнительные билеты не загрузились.');
      return;
    }
    if (offers.length !== elements.length)
      return finish('Часть цен не удалось прочитать в рублях.');
    finish();
  }
  const timer = setInterval(tick, 250);
  document.head.append(script);
  return stop;
}
