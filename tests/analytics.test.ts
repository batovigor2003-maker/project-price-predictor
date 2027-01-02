import { expect, test, vi } from 'vitest';
import {
  attribution,
  currentCampaign,
  campaign,
  analyticsLocation,
  trackGoal,
  trackPriceResult,
  trackStep,
  openingSource,
  countEvent,
  countSubmission,
  countJourneyStage,
  trackVisibleAdvice,
  observeVisibleAdvice,
} from '../src/lib/attribution';
import { trackedFetch, checkValues, recordDemand } from '../src/lib/analytics';
const values = vi.fn();
const execute = vi.fn();
vi.mock('@/db/client', () => ({ getUsageDb: () => ({ execute, insert: () => ({ values }) }) }));
test('a check without consent only increments the daily total', async () => {
  const upsert = vi.fn();
  values.mockReturnValueOnce({ onConflictDoUpdate: upsert });
  await recordDemand(
    {
      originCode: 'SVO',
      destinationCode: 'AER',
      airline: 'SU',
      departureDate: '2027-01-18',
      returnDate: null,
      amount: 9500,
    },
    null,
    'check',
    { utm_source: 'vk' },
    null,
  );
  expect(values).toHaveBeenLastCalledWith({
    day: expect.anything(),
    originCode: 'SVO',
    destinationCode: 'AER',
    source: 'check',
    outcome: 'unavailable',
    count: 1,
  });
  expect(upsert).toHaveBeenCalledOnce();
});
test('keeps only the first campaign and filters unrelated parameters', () => {
  const storage = new Map<string, string>();
  const session = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  };
  const first = attribution(
    '?utm_source=vk&utm_medium=social&utm_campaign=winter&utm_term=air&utm_content=one&token=secret',
    session,
  );
  expect(first).toEqual({
    utm_source: 'vk',
    utm_medium: 'social',
    utm_campaign: 'winter',
    utm_term: 'air',
    utm_content: 'one',
  });
  expect(attribution('?utm_source=other', session)).toEqual(first);
});
test('uses the current opening for checks and keeps first attribution separate', () => {
  const sessionStorage = new Map<string, string>();
  const storage = {
    getItem: (key: string) => sessionStorage.get(key) ?? null,
    setItem: (key: string, value: string) => sessionStorage.set(key, value),
  };
  const location = { search: '?utm_source=vk', pathname: '/' };
  vi.stubGlobal('window', { location, sessionStorage: storage });
  vi.stubGlobal('location', location);
  vi.stubGlobal('document', { referrer: '' });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
  try {
    countEvent('open');
    expect(currentCampaign()).toEqual({ utm_source: 'vk' });
    location.search = '?utm_source=google&utm_medium=cpc';
    countEvent('open');
    expect(currentCampaign()).toEqual({ utm_source: 'google', utm_medium: 'cpc' });
    expect(attribution(location.search, storage)).toEqual({ utm_source: 'vk' });
    location.search = '';
    expect(currentCampaign()).toEqual({ utm_source: 'google', utm_medium: 'cpc' });
    countEvent('open');
    expect(currentCampaign()).toEqual({});
  } finally {
    vi.unstubAllGlobals();
  }
});
test('keeps a cancelled check separate from provider errors in the daily totals', async () => {
  values.mockReturnValueOnce({ onConflictDoUpdate: vi.fn() });
  await recordDemand(
    {
      originCode: 'SVO',
      destinationCode: 'AER',
      airline: 'SU',
      departureDate: '2027-01-18',
      returnDate: null,
      amount: 9500,
    },
    'cancelled',
    'check',
    undefined,
    null,
  );
  expect(values).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'cancelled' }));
});
test('records a failed API call without credentials or invented costs', async () => {
  const failure = new Error('offline');
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(failure));
  try {
    await expect(trackedFetch('airhint', 'https://example.org/?key=secret', {})).rejects.toBe(
      failure,
    );
    expect(values).toHaveBeenLastCalledWith({ provider: 'airhint', status: null });
  } finally {
    vi.unstubAllGlobals();
  }
});
test('records cached advice with price and sanitized attribution', async () => {
  const check = checkValues(
    {
      originCode: 'SVO',
      destinationCode: 'AER',
      airline: 'SU',
      departureDate: '2027-01-18',
      returnDate: null,
      amount: 9500,
    },
    { forecast: { suggestion: 'Wait', dropProbability: 55 } },
    'cache',
    { utm_source: 'vk', token: 'secret' },
    'private-key',
  );
  expect(check).toEqual(
    expect.objectContaining({
      historyKey: 'private-key',
      amount: 9500,
      source: 'cache',
      suggestion: 'Wait',
      probability: 55,
      utm: { utm_source: 'vk' },
    }),
  );
});
test('sends only the goal name', () => {
  const ym = vi.fn();
  vi.stubGlobal('window', { ym });
  try {
    trackStep('validation_error', 'price');
    expect(ym).toHaveBeenCalledWith(115542691, 'params', {
      journey: { validation_error: 'price' },
    });
    trackGoal('aviasales_click');
    expect(ym).toHaveBeenCalledWith(115542691, 'reachGoal', 'aviasales_click');
    trackGoal('price_submit');
    expect(ym).toHaveBeenCalledWith(115542691, 'reachGoal', 'price_submit');
  } finally {
    vi.unstubAllGlobals();
  }
});

test('drops contact details and unique IDs from campaign tags', () => {
  expect(
    campaign({
      utm_source: 'mail@example.org',
      utm_medium: '+7 (999) 123-45-67',
      utm_campaign: 'spring_2026',
      utm_content: '1234567890',
      utm_term: '123e4567-e89b-12d3-a456-426614174000',
    }),
  ).toEqual({ utm_campaign: 'spring_2026' });
});

test('analytics never gets the ticket URL, query or private referrer', () => {
  expect(
    analyticsLocation('/forecast/123?price=1000', 'https://checkbilet.ru/?email=private'),
  ).toEqual({
    url: 'https://app.checkbilet.ru/forecast',
    referer: 'https://checkbilet.ru/',
  });
  expect(
    analyticsLocation(
      '/search/SVO-LED-2099-12-24-SU-86000/123',
      'https://app.checkbilet.ru/forecast/123',
    ),
  ).toEqual({
    url: 'https://app.checkbilet.ru/forecast',
    referer: 'https://app.checkbilet.ru/',
  });
});

test('sends only supported campaign fields on the sanitized analytics hit', () => {
  const hit = analyticsLocation('/forecast/private', 'https://checkbilet.ru/', {
    utm_source: 'vk',
    utm_medium: 'cpc',
    utm_term: 'person@example.com',
    token: 'secret',
  });
  expect(hit.url).toEqual('https://app.checkbilet.ru/forecast?utm_source=vk&utm_medium=cpc');
});

test('keeps only the public search engine origin for direct arrivals', () => {
  for (const host of ['yandex.ru', 'www.google.com']) {
    const origin = 'https://' + host + '/';
    expect(analyticsLocation('/', origin + 'search?q=private').referer).toBe(origin);
  }
  expect(analyticsLocation('/', 'https://yandex.ru.example.org/?q=private').referer).toBe(
    'https://app.checkbilet.ru/',
  );
});

test('waits for visibility and records the recommendation once', () => {
  const report = vi.fn();
  const events = new EventTarget();
  const card = new EventTarget();
  const observer = { observe: vi.fn(), disconnect: vi.fn() };
  let notify: IntersectionObserverCallback = () => {};
  let opacity = '0';
  const doc = Object.assign(events, { hidden: true });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('getComputedStyle', () => ({ opacity }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        notify = callback;
      }
      observe = observer.observe;
      disconnect = observer.disconnect;
    },
  );
  try {
    const heading = { closest: () => card } as unknown as HTMLHeadingElement;
    const stop = observeVisibleAdvice(heading, report);
    const enter = () =>
      notify(
        [{ isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry],
        observer as unknown as IntersectionObserver,
      );
    enter();
    expect(report).not.toHaveBeenCalled();
    doc.hidden = false;
    events.dispatchEvent(new Event('visibilitychange'));
    expect(report).not.toHaveBeenCalled();
    opacity = '1';
    card.dispatchEvent(new Event('animationend'));
    enter();
    expect(report).toHaveBeenCalledOnce();
    stop();
    enter();
    expect(report).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});

test('records only a visit parameter for a visible recommendation', () => {
  const ym = vi.fn();
  vi.stubGlobal('window', { ym });
  try {
    trackVisibleAdvice();
    expect(ym).toHaveBeenCalledExactlyOnceWith(115542691, 'params', { advice_visible: 'yes' });
  } finally {
    vi.unstubAllGlobals();
  }
});

test('counts successful advice separately from responses without advice', () => {
  const ym = vi.fn();
  vi.stubGlobal('window', { ym });
  try {
    trackPriceResult(null);
    expect(ym).not.toHaveBeenCalledWith(115542691, 'reachGoal', 'forecast_success');
    trackPriceResult({ suggestion: 'Wait', dropProbability: 55 });
    expect(ym).toHaveBeenCalledWith(115542691, 'reachGoal', 'forecast_success');
    expect(ym.mock.calls.filter((call) => call[2] === 'price_result')).toHaveLength(2);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('classifies anonymous openings without sending a referrer URL or an identifier', () => {
  expect(openingSource('https://www.google.com/search?q=private')).toBe('google');
  expect(openingSource('https://pikabu.ru/story/123')).toBe('pikabu');
  expect(openingSource('https://www.bing.com/search')).toBe('bing');
  expect(openingSource('https://t.me/channel', '/forecast/private')).toBe('shared_forecast');
  expect(openingSource('https://chatgpt.com/')).toBe('chatgpt');
  expect(openingSource('https://vkvideo.ru/')).toBe('vkvideo');
  expect(openingSource('https://vc.ru/article')).toBe('vc.ru');
  expect(openingSource('https://private.example/path')).toBe('external');
  expect(openingSource('')).toBe('unknown');
  expect(openingSource('https://app.checkbilet.ru/forecast/private')).toBe('internal');
  expect(openingSource('https://google.com.example.org')).toBe('external');
});

test('records ordered stages once, with independent actions after visible advice', async () => {
  const send = vi
    .fn()
    .mockResolvedValue(
      new Response(null, { status: 204, headers: { 'x-opening-day': '2026-12-30' } }),
    );
  vi.stubGlobal('fetch', send);
  vi.stubGlobal('location', { search: '?utm_source=vk', pathname: '/' });
  vi.stubGlobal('document', { referrer: '' });
  try {
    countEvent('open');
    countJourneyStage('share');
    countJourneyStage('start');
    countJourneyStage('start');
    countSubmission();
    countJourneyStage('buy');
    countJourneyStage('advice');
    countJourneyStage('buy');
    countJourneyStage('share');
    countJourneyStage('share');
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(6));
    const bodies = send.mock.calls.map(([, options]) => JSON.parse(options.body));
    expect(bodies.slice(1).map((body) => body.event)).toEqual([
      'start',
      'submit',
      'advice',
      'buy',
      'share',
    ]);
    expect(bodies[0].revised).toBe(true);
    expect(bodies[5]).toEqual({ event: 'share', day: '2026-12-30' });
    countEvent('open');
    countJourneyStage('buy');
    expect(send).toHaveBeenCalledTimes(7);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('only the first form submission uses the original opening and its Moscow day', async () => {
  const send = vi
    .fn()
    .mockResolvedValue(
      new Response(null, { status: 204, headers: { 'x-opening-day': '2026-12-29' } }),
    );
  vi.stubGlobal('fetch', send);
  vi.stubGlobal('location', { search: '?utm_source=vk', pathname: '/' });
  vi.stubGlobal('document', { referrer: 'https://google.com/private' });
  try {
    countEvent('open');
    countSubmission();
    countSubmission();
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(JSON.parse(send.mock.calls[0][1].body)).toMatchObject({ sourceCoverage: true });
    expect(JSON.parse(send.mock.calls[1][1].body)).toEqual({
      sourceCoverage: true,
      event: 'submit',
      day: '2026-12-29',
      utm_source: 'vk',
      source: 'google',
      journey: true,
      prefilled: true,
    });
    countEvent('open');
    countSubmission();
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(4));
  } finally {
    vi.unstubAllGlobals();
  }
});

test('a valid prefilled submission reaches advice and buy without a new input', async () => {
  const send = vi
    .fn()
    .mockResolvedValue(
      new Response(null, { status: 204, headers: { 'x-opening-day': '2026-12-30' } }),
    );
  vi.stubGlobal('fetch', send);
  vi.stubGlobal('location', { search: '', pathname: '/' });
  vi.stubGlobal('document', { referrer: '' });
  try {
    countEvent('open');
    countSubmission();
    countJourneyStage('start');
    countSubmission();
    countJourneyStage('advice');
    countJourneyStage('buy');
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(4));
    const bodies = send.mock.calls.map(([, options]) => JSON.parse(options.body));
    expect(bodies[1]).toMatchObject({ event: 'submit', journey: true, prefilled: true });
    expect(bodies.slice(2).map((body) => body.event)).toEqual(['advice', 'buy']);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('excludes marked QA traffic even without consent, including clicks', async () => {
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', send);
  vi.stubGlobal('location', { search: '?utm_source=qa&utm_campaign=analytics', pathname: '/' });
  vi.stubGlobal('document', { referrer: '' });
  try {
    countEvent('open');
    countSubmission();
    countEvent('purchase_partner');
    countEvent('white_label_search_error');
    const ym = vi.fn();
    vi.stubGlobal('window', { ym });
    trackGoal('price_submit');
    expect(ym).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    values.mockClear();
    await recordDemand(
      {
        originCode: 'SVO',
        destinationCode: 'AER',
        airline: 'SU',
        departureDate: '2027-01-18',
        returnDate: null,
        amount: 9500,
      },
      null,
      'check',
      { utm_source: 'qa', utm_campaign: 'analytics' },
      null,
    );
    expect(values).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

test('drops QA openings at the database boundary, even from an older client', async () => {
  const { POST } = await import('../src/app/api/statistics/route');
  execute.mockClear();
  const response = await POST(
    new Request('https://app.checkbilet.ru/api/statistics', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'same-origin' },
      body: JSON.stringify({
        utm_source: 'qa',
        utm_campaign: 'analytics',
        funnel: true,
        journey: true,
      }),
    }),
  );
  expect(response.status).toBe(204);
  expect(response.headers.has('x-opening-day')).toBe(false);
  expect(execute).not.toHaveBeenCalled();
});

test('retries a lost opening response with the same delivery key and preserves stage order', async () => {
  const send = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(
      new Response(null, { status: 204, headers: { 'x-opening-day': '2026-12-30' } }),
    );
  vi.stubGlobal('fetch', send);
  vi.stubGlobal('location', { search: '', pathname: '/' });
  vi.stubGlobal('document', { referrer: '' });
  try {
    countEvent('open');
    countSubmission();
    countJourneyStage('advice');
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(4));
    const keys = send.mock.calls.map(([, options]) => options.headers['x-delivery-key']);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(new Set(keys).size).toBe(3);
    expect(JSON.parse(send.mock.calls[2][1].body).event).toBe('submit');
    expect(JSON.parse(send.mock.calls[3][1].body).event).toBe('advice');
  } finally {
    vi.unstubAllGlobals();
  }
});

test('concurrent retries of the same delivery increment the counter once', async () => {
  const { POST } = await import('../src/app/api/statistics/route');
  execute.mockClear();
  execute.mockResolvedValueOnce({ rows: [{ day: '2026-12-30' }] });
  const key = crypto.randomUUID();
  const post = () =>
    POST(
      new Request('https://app.checkbilet.ru/api/statistics', {
        method: 'POST',
        headers: { 'sec-fetch-site': 'same-origin', 'x-delivery-key': key },
        body: JSON.stringify({ journey: true }),
      }),
    );
  const results = await Promise.all([post(), post()]);
  expect(execute).toHaveBeenCalledOnce();
  expect(results.map((response) => response.headers.get('x-opening-day'))).toEqual([
    '2026-12-30',
    '2026-12-30',
  ]);
});

test('counts only filtered opening tags even without analytics consent', async () => {
  execute.mockClear();
  const { POST } = await import('../src/app/api/statistics/route');

  const result = await POST(
    new Request('https://app.checkbilet.ru/api/statistics', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'same-origin' },
      body: JSON.stringify({ utm_source: 'vk', utm_term: '123456789', token: 'secret' }),
    }),
  );
  expect(result.status).toBe(204);
  expect(execute).toHaveBeenCalledOnce();
  const { PgDialect } = await import('drizzle-orm/pg-core');
  const query = new PgDialect().sqlToQuery(execute.mock.calls[0][0]);
  expect(query.params).toEqual(['open_source:tagged', '{"utm_source":"vk"}']);
});

test('a White Label error increments the daily counter once on retry', async () => {
  const { POST } = await import('../src/app/api/statistics/route');
  const upsert = vi.fn();
  values.mockReturnValueOnce({ onConflictDoUpdate: upsert });
  const key = crypto.randomUUID();
  const post = () =>
    POST(
      new Request('https://app.checkbilet.ru/api/statistics', {
        method: 'POST',
        headers: { 'sec-fetch-site': 'same-origin', 'x-delivery-key': key },
        body: 'white_label_search_error',
      }),
    );
  expect((await post()).status).toBe(204);
  expect((await post()).status).toBe(204);
  expect(upsert).toHaveBeenCalledOnce();
  expect(values).toHaveBeenLastCalledWith({
    day: expect.anything(),
    event: 'white_label_search_error',
    count: 1,
  });
});
