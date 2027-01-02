import { expect, test } from 'vitest';
import { initialTab } from '@/lib/home-search';
test('home defaults to search with the flag and no restored check', () => {
  expect(initialTab('development', '1', false)).toBe('search');
  expect(initialTab('production', '1', false)).toBe('search');
  expect(initialTab('development', undefined, false)).toBe('check');
  expect(initialTab('development', '1', true)).toBe('check');
});
import { HomeTabs } from '@/components/home-tabs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
test('the active tab alone is in the tab order', () => {
  const html = renderToStaticMarkup(createElement(HomeTabs, { tab: 'search', select: () => {} }));
  expect(html).toContain('aria-selected="true" tabindex="0"');
  expect(html).toContain('aria-selected="false" tabindex="-1"');
});
import { prepareSearch } from '@/lib/home-search';
test('search validates route and retains passengers and class', () => {
  const input = {
    originCode: 'MOW',
    destinationCode: 'SVX',
    departureDate: '2027-01-11',
    returnDate: null,
    adults: 2,
    children: 1,
    infants: 0,
    cabinClass: 'business',
  };
  expect(prepareSearch(input, '2027-01-01')).toBe('MOW1101SVXc21');
  expect(prepareSearch({ ...input, destinationCode: 'MOW' }, '2027-01-01')).toBeNull();
});
import { resultsPath, editPath } from '@/lib/home-search';
test('a submitted search opens the results page and editing returns to the home form', () => {
  expect(resultsPath('MOW0801SVX1')).toBe('/flights/white-label?flightSearch=MOW0801SVX1');
  expect(editPath('MOW0801SVX1')).toBe('/?edit=MOW0801SVX1');
});
import { forecastSharePath } from '@/lib/home-search';
test('only a saved forecast can be shared', () => {
  const sharePath = '/forecast/2a3cde87-5bf4-40ce-a5eb-6ade71db8805';
  expect(
    forecastSharePath({ forecast: { suggestion: 'Wait', dropProbability: 61 }, sharePath }),
  ).toBe(sharePath);
  expect(forecastSharePath({ forecast: null, sharePath })).toBeUndefined();
  expect(
    forecastSharePath({ forecast: { suggestion: 'Buy', dropProbability: 10 } }),
  ).toBeUndefined();
});

import { ForecastShareActions } from '@/components/forecast-share-actions';
test('the purchase action is followed by the share control only for a saved forecast', () => {
  const render = (sharePath?: string) =>
    renderToStaticMarkup(
      createElement(ForecastShareActions, {
        children: createElement('a', { href: '/purchase' }, 'Купить билет'),
        sharePath,
        track: false,
      }),
    );
  const html = render('/forecast/2a3cde87-5bf4-40ce-a5eb-6ade71db8805');
  expect(html).toContain('forecast-share-row');
  expect(html.indexOf('Купить билет')).toBeLessThan(html.indexOf('Поделиться прогнозом'));
  expect(render()).not.toContain('Поделиться прогнозом');
});
import { SearchResultsPage } from '@/components/search-results-page';
test('the advertiser is visible above the route', () => {
  const html = renderToStaticMarkup(
    createElement(SearchResultsPage, {
      code: 'MOW0801SVX1',
      input: {
        originCode: 'MOW',
        destinationCode: 'SVX',
        departureDate: '2027-01-08',
        returnDate: null,
        adults: 1,
        children: 0,
        infants: 0,
        cabinClass: 'economy',
      },
    }),
  );
  expect(html).toContain('id="tpwl-search"');
  expect(html).toContain('id="tpwl-tickets"');
  expect(html).not.toContain('<iframe');
  expect(html).toContain('Реклама. Go Travel Un Limited. ИНН 9909520797');
  expect(html.indexOf('Реклама.')).toBeLessThan(html.indexOf('Москва, все аэропорты'));
  expect(html.indexOf('Реклама.')).toBeLessThan(html.indexOf('Показано'));
  expect(html).toContain('purchase-disclosure text-center text-xs text-[var(--disclosure-color)]');
});
test('a ticket with no share link can show an inactive share control', () => {
  const html = renderToStaticMarkup(
    createElement(ForecastShareActions, {
      children: 'Купить билет',
      showDisabledShare: true,
      track: false,
    }),
  );
  expect(html).toContain('Поделиться прогнозом');
  expect(html).toContain('disabled=""');
});

import { PurchaseLabel } from '@/components/price-check-results';
test('the compact purchase label names the destination below the action', () => {
  const html = renderToStaticMarkup(createElement(PurchaseLabel, { compact: true }));
  expect(html).toContain('>Купить</span>');
  expect(html).toContain('>на Авиасейлс</span>');
});

import { reportSearchFailure } from '@/lib/home-search';
test('only a failed search without tickets is counted, once per attempt', () => {
  const events: string[] = [];
  const report = reportSearchFailure((event) => events.push(event));
  report('loading');
  report('empty');
  report('partial');
  expect(events).toEqual([]);
  report('error');
  report('error');
  expect(events).toEqual(['white_label_search_error']);
});
