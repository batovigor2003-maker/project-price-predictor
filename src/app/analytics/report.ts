import { classify } from './traffic';
import { funnelReport } from './funnel';
import { fields } from '@/lib/attribution';
import { periods, rangeFor } from './periods';
import type { loadDashboard } from '@/lib/dashboard';
import type { metrikaReport, metrikaBreakdown } from '@/lib/metrika-report';
import { adviceTrackingStart } from '@/lib/metrika-report';
import type { travelpayoutsReport } from '@/lib/travelpayouts-report';
import type { rsyaReport } from '@/lib/rsya-report';
import type { readEconomics } from '@/lib/economics';

const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const number = (value: number | null | undefined, unit = '') =>
  value == null ? '—' : format.format(value) + unit;
function metric(label: string, value: number | null | undefined, unit = '') {
  return `<div><dt>${label}</dt><dd>${number(value, unit)}</dd></div>`;
}
const escape = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;
type Breakdown = Awaited<ReturnType<typeof metrikaBreakdown>>;
function trend(
  title: string,
  dates: string[],
  values: (number | null)[],
  unit = '',
  opens?: (number | null)[],
) {
  const known = [...values, ...(opens ?? [])].filter((value): value is number => value !== null);
  if (!known.length) return `<article><h3>${title}</h3><p>Нет данных за этот период.</p></article>`;
  const max = Math.max(1, ...known);
  function series(pointsData: (number | null)[], secondary = false) {
    const points = pointsData.map((v, i) =>
      v === null ? '' : `${(i * 600) / Math.max(1, values.length - 1)},${140 - (v * 130) / max}`,
    );
    const segments = points
      .map((point, i) =>
        point && points[i - 1] ? `<polyline points="${points[i - 1]} ${point}"/>` : '',
      )
      .join('');
    const dots = points
      .map((point, i) => {
        if (!point) return '';
        const [x, y] = point.split(',');
        const above = secondary
          ? values[i] != null && Number(pointsData[i]) > Number(values[i])
          : opens?.[i] == null || Number(pointsData[i]) >= Number(opens[i]);
        const label =
          pointsData.length <= 10
            ? '<text x="' +
              x +
              '" y="' +
              (Number(y) + (above ? -9 : 16)) +
              '">' +
              number(pointsData[i], unit) +
              '</text>'
            : '';
        return `<circle cx="${x}" cy="${y}" r="3"><title>${dates[i]} · ${number(pointsData[i], unit)}</title></circle>${label}`;
      })
      .join('');
    return '<g class="' + (secondary ? 'secondary' : 'primary') + '">' + segments + dots + '</g>';
  }
  const legend = opens
    ? '<div class="legend"><span>Визиты · Метрика</span><span>Открытия · Чекбилет</span></div>'
    : '';
  return `<article><h3>${title}</h3>${legend}
  <svg class="trend" viewBox="-24 -12 648 174" role="img" aria-label="${title}">${series(values)}${opens ? series(opens, true) : ''}</svg>
  <div class="axis"><span>${dates[0]}</span><span>${dates.at(-1)}</span></div>
  <details><summary>По дням</summary><table>${opens ? '<thead><tr><th>Дата</th><th>Визиты</th><th>Открытия</th></tr></thead>' : ''}<tbody>${dates.map((day, i) => `<tr><th>${day}</th><td>${number(values[i], unit)}</td>${opens ? '<td>' + number(opens[i]) + '</td>' : ''}</tr>`).join('')}</tbody></table></details></article>`;
}
function bars(rows: [string, number][], total: number) {
  return rows
    .map(
      ([
        label,
        count,
      ]) => `<div class="bar"><span>${label}</span><b>${number(count)} · ${number(total ? (count * 100) / total : null, ' %')}</b>
  <meter value="${count}" max="${total || 1}"></meter></div>`,
    )
    .join('');
}
export function journeyFunnel(events: Dashboard['events']) {
  const {
    opens,
    journeyStart,
    revisedStart,
    journeyOpens,
    journeyStarted,
    journeySubmitted,
    journeyPrefilled = 0,
    journeyAdvice,
    journeyBuy,
    journeyShare,
  } = events;
  const valid =
    journeyOpens <= opens &&
    journeyStarted <= journeyOpens &&
    journeyPrefilled <= journeySubmitted &&
    journeySubmitted - journeyPrefilled <= journeyStarted &&
    journeyStarted + journeyPrefilled <= journeyOpens &&
    journeyAdvice <= journeySubmitted &&
    journeyBuy <= journeyAdvice &&
    journeyShare <= journeyAdvice;
  const stages: [string, number][] = [
    ['Открыли приложение', journeyOpens],
    [
      journeyPrefilled ? 'Начали заполнять или отправили без изменений' : 'Начали заполнять форму',
      journeyStarted + journeyPrefilled,
    ],
    ['Отправили форму', journeySubmitted],
    ['Увидели совет', journeyAdvice],
  ];
  const measured = journeyOpens > 0 && valid;
  const rows = stages.map(([label, count], index) => {
    const value = measured ? count : null;
    const rate = measured ? (count / journeyOpens) * 100 : null;
    const previous = stages[index - 1]?.[1];
    const loss = previous - count;
    const gap =
      measured && previous && loss > 0
        ? `<div class="journey-loss" aria-label="Потери от предыдущего этапа">−${number(loss)} · ${number((loss / previous) * 100, ' %')}</div>`
        : '';
    const band = rate
      ? `<svg aria-hidden="true"><rect x="${(100 - rate) / 2}%" width="${rate}%" height="100%" rx="6"/></svg>`
      : '';
    return `${gap}<div class="journey-step"><span>${label}</span>
    <div class="journey-band${rate && rate >= 20 ? ' filled' : ''}">${band}<b>${number(value)}</b></div>
    <b class="journey-rate">${number(rate, ' %')}</b></div>`;
  });
  function action(label: string, count: number) {
    const value = measured ? count : null;
    const rate = measured && journeyAdvice ? (count / journeyAdvice) * 100 : null;
    return `<div class="journey-action"><span>${label}</span><div><b>${number(value)}</b> ${number(rate, ' %')}</div>
    ${measured ? `<small>${number((count / journeyOpens) * 100, ' %')} от открытий в воронке</small>` : ''}</div>`;
  }
  const note = !opens
    ? 'Нет открытий за выбранный период.'
    : !valid
      ? 'Показатели этапов расходятся. Обновите отчёт позже.'
      : !journeyOpens
        ? journeyStart
          ? 'За этот период нет открытий с полным учётом. Сбор начался ' +
            journeyStart.split('-').reverse().join('.') +
            '.'
          : 'Сбор полной воронки ещё не начался.'
        : '';
  return `<article class="journey"><h3>Воронка приложения · Чекбилет</h3>
  <p>В расчёте ${number(journeyOpens)} из ${number(opens)} открытий. Повторные действия в одном открытии считаются один раз.</p>
  ${revisedStart ? `<p>Отправки без изменений учитываются с ${revisedStart.split('-').reverse().join('.')}. В более ранних данных они могли отсутствовать.</p>` : ''}
  ${measured && journeyPrefilled ? `<p>Начали заполнять · ${number(journeyStarted)}. Отправили без изменений · ${number(journeyPrefilled)}.</p>` : ''}
  <div class="journey-step journey-head"><span>Открытия</span><span>Конверсия</span></div>
  ${rows.join('')}
  <h4>Действия после совета</h4>
  ${measured ? `<p>Открытия с советом · ${number(journeyAdvice)}</p>` : ''}
  <div class="grid equal">${action('Нажали «Купить билет»', journeyBuy)}${action('Нажали «Поделиться»', journeyShare)}</div>
  ${note ? '<p>' + note + '</p>' : ''}</article>`;
}

export function visitFunnel(
  from: string,
  visits: number | undefined,
  activity: Breakdown,
  visible: number | null,
  users?: number,
) {
  const submitted = activity?.reduce((sum, row) => sum + row.submitted, 0);
  const total = activity?.reduce((sum, row) => sum + row.visits, 0);
  const stages =
    visits != null && total === visits && submitted != null
      ? bars(
          [
            ['Все визиты', visits],
            ['Отправили форму', submitted],
          ],
          visits,
        )
      : '<p>Нет данных о визитах.</p>';
  const shown =
    from < adviceTrackingStart
      ? '<p>Увидели совет с 30 декабря: ' + number(visible) + '</p>'
      : visits && visible != null && visible <= visits
        ? bars([['Увидели совет', visible]], visits)
        : '<p>Увидели совет: ' + number(visible) + '</p>';
  return `<article class="metrika"><h3>Визиты · Метрика</h3>${stages}${shown}
 <p>Уникальные посетители · ${number(users)} за выбранный период.</p>
 <p>Только визиты с согласием на аналитику. Один визит учитывается один раз на каждом этапе.</p></article>`;
}
export function monthLabel(date: string) {
  const month = new Intl.DateTimeFormat('ru-RU', { month: 'long', timeZone: 'UTC' }).format(
    new Date(date),
  );
  return month[0].toUpperCase() + month.slice(1) + ' ' + date.slice(0, 4);
}
type TrafficRow = {
  visits?: number;
  submitted?: number;
  openings?: number;
  sent?: number | null;
  covered?: number;
  coveredSent?: number;
};
type Channel = TrafficRow & { platforms: Map<string, TrafficRow> };

export function sources(
  channels: Breakdown,
  tags: Dashboard['utm'],
  openings: Dashboard['openings'],
  search = '',
  searchForm = '',
) {
  const groups = new Map<string, Channel>();
  function add(channel: string, platform: string, values: TrafficRow) {
    const group: Channel = groups.get(channel) ?? { platforms: new Map() };
    const row = group.platforms.get(platform) ?? {};
    for (const target of [group, row]) {
      if (values.visits != null) {
        target.visits = (target.visits ?? 0) + values.visits;
        target.submitted = (target.submitted ?? 0) + (values.submitted ?? 0);
      }
      if (values.openings != null) {
        target.openings = (target.openings ?? 0) + values.openings;
        target.sent =
          target.sent === null || values.sent == null ? null : (target.sent ?? 0) + values.sent;
        target.covered = (target.covered ?? 0) + (values.covered ?? 0);
        target.coveredSent = (target.coveredSent ?? 0) + (values.coveredSent ?? 0);
      }
    }
    group.platforms.set(platform, row);
    groups.set(channel, group);
  }
  for (const entry of channels ?? []) {
    const { channel, platform } = classify(entry.detail ?? '', '', entry.name);
    add(channel, platform, entry);
  }
  for (const entry of openings) {
    const { channel, platform } = classify(entry.source, entry.medium);
    add(channel, platform, entry);
  }
  const total = openings.reduce((sum, row) => sum + row.openings, 0);
  const visits = channels?.reduce((sum, row) => sum + row.visits, 0);
  const ranked = [...groups].sort((a, b) => (b[1].openings ?? 0) - (a[1].openings ?? 0));
  function chart(key: 'openings' | 'visits', sum: number | undefined) {
    if (!sum) return '<p>Нет данных за выбранный период.</p>';
    const rows = ranked.filter(([, row]) => row[key]).sort((a, b) => b[1][key]! - a[1][key]!);
    const paid = rows
      .filter(([name]) => name === 'Платные размещения' || name === 'Платный поиск')
      .reduce((sum, [, row]) => sum + row[key]!, 0);
    const organic = groups.get('Органический поиск (SEO)')?.[key];
    const summary =
      '<p>Органический поиск · ' +
      number(((organic ?? 0) / sum) * 100, ' %') +
      '　Платное продвижение · ' +
      number((paid / sum) * 100, ' %') +
      '</p>';
    return (
      summary +
      rows
        .map(([name, row]) => {
          const value = row[key]!;
          const label = number(value) + ' · ' + number((value / sum) * 100, ' %');
          return `<div class="bar"><span>${name}</span><span>${label}</span></div><meter aria-label="${name}" max="${sum}" value="${value}"></meter>`;
        })
        .join('')
    );
  }
  function cells(row: TrafficRow) {
    const rate = row.visits && row.submitted != null ? (row.submitted / row.visits) * 100 : null;
    const conversion =
      row.covered &&
      row.coveredSent != null &&
      row.coveredSent <= row.covered &&
      row.covered <= (row.openings ?? 0)
        ? number((row.coveredSent / row.covered) * 100, ' %') +
          ' · ' +
          number(row.covered) +
          ' из ' +
          number(row.openings)
        : '—';
    const share = number(total && row.openings != null ? (row.openings / total) * 100 : null, ' %');
    return `<td data-label="Визиты">${number(row.visits)}</td><td data-label="С отправкой">${number(row.submitted)}</td><td data-label="Конверсия">${number(rate, ' %')}</td><td data-label="Открытия">${number(row.openings)}</td><td data-label="С отправкой">${number(row.sent)}</td><td data-label="Конверсия">${conversion}</td><td data-label="Доля">${share}</td>`;
  }
  const totals: TrafficRow = {
    visits,
    submitted: channels?.reduce((sum, row) => sum + row.submitted, 0),
    openings: total,
    covered: openings.reduce((sum, row) => sum + (row.covered ?? 0), 0),
    coveredSent: openings.reduce((sum, row) => sum + (row.coveredSent ?? 0), 0),
  };
  if (openings.length && openings.every((row) => row.sent != null))
    totals.sent = openings.reduce((sum, row) => sum + (row.sent ?? 0), 0);
  const campaigns = new Map<string, string[]>();
  for (const row of tags) {
    if (!row.openings) continue;
    const source = classify(row.utm.utm_source || 'tagged', row.utm.utm_medium);
    const key = source.channel + ':' + source.platform;
    const label = fields
      .filter((field) => row.utm[field])
      .map((field) => escape(row.utm[field]))
      .join(' · ');
    const rows = campaigns.get(key) ?? [];
    rows.push(
      `<tr class="subrow campaign" ${search ? '' : 'hidden'}><th scope="row"><div>${label}</div></th>${cells(row)}</tr>`,
    );
    campaigns.set(key, rows);
  }
  const tableRows = ranked.map(([name, group]) => {
    let matches = false;
    const details = [...group.platforms]
      .map(([platform, row]) => {
        const tags = campaigns.get(name + ':' + platform);
        const label = escape(platform);
        if (tags) matches = true;
        const title = tags
          ? `<details class="platform" ${search ? 'open' : ''}><summary>${label}</summary></details>`
          : label;
        return `<tr class="subrow"><th scope="row">${title}</th>${cells(row)}</tr>${tags?.join('') ?? ''}`;
      })
      .join('');
    return `<tbody><tr><th scope="row"><details ${(search && matches) || name === 'Органический поиск (SEO)' ? 'open' : ''}><summary>${name}</summary></details></th>${cells(group)}</tr>${details}</tbody>`;
  });
  const taggedChecks = tags.filter((row) => row.checks > 0);
  const checks = taggedChecks.length
    ? `<details><summary>Проверки с метками</summary>
    <p>Только подробная история с согласием. Поиск по меткам меняет детализацию, общие итоги сохраняются.</p>
    ${taggedChecks
      .map(({ utm, checks }) => {
        const label = fields
          .filter((field) => utm[field])
          .map((field) => escape(utm[field]))
          .join(' · ');
        return `<p>${label} · Проверки ${number(checks)}</p>`;
      })
      .join('')}</details>`
    : '';
  return `<div class="traffic-chart">
  <label><input type="radio" name="traffic" checked value="openings"> Чекбилет · открытий ${number(total)}</label>
  <label class="metrika"><input type="radio" name="traffic" value="visits"> Метрика · визитов ${number(visits)}</label>
  <div class="local-traffic">${chart('openings', total)}</div><div class="metrika">${chart('visits', visits)}</div></div>
  ${searchForm}<div class="utm-table"><table class="sources"><thead>
  <tr><th rowspan="2">Канал и площадка</th><th colspan="3" class="metrika-heading">Яндекс Метрика</th><th colspan="4" class="local-heading">Чекбилет</th></tr>
  <tr><th>Визиты</th><th>С отправкой</th><th>Конверсия</th><th>Открытия</th><th>С отправкой</th><th>Конверсия</th><th>Доля</th></tr>
  </thead>${tableRows.join('')}<tfoot><tr><th scope="row">Итого</th>${cells(totals)}</tr></tfoot></table></div>
  ${search && !campaigns.size ? '<p>Нет открытий с такими метками.</p>' : ''}${checks}`;
}
function change(value: number, previous: number | undefined) {
  if (previous == null) return 'Нет сравнения';
  const delta = value - previous;
  return (
    (delta > 0 ? '+' : '') +
    number(delta) +
    (previous ? ' (' + number((delta * 100) / previous, ' %') + ')' : '')
  );
}
function utmReport(data: Dashboard, from: string, to: string, channels: Breakdown) {
  const { search } = data.utmFilter;
  const searchForm = `<form id="utm" action="#utm">
  <input type="hidden" name="from" value="${from}"><input type="hidden" name="to" value="${to}">
  <label>Поиск по меткам <input type="search" name="utmSearch" maxlength="128" value="${escape(search ?? '').replaceAll('"', '&quot;')}"></label>

  <button>Найти</button></form>`;
  return `<p>Чекбилет считает все открытия, включая повторы. Метрика — визиты с согласием. Конверсия — доля открытий или визитов с хотя бы одной отправкой формы. Прочерк — нет данных.</p>
  <p>Поиск по меткам меняет только детализацию. Итоги включают все источники. В старых данных возможны тестовые переходы.</p>
  <p>Чекбилет показывает все зарегистрированные отправки. Для конверсии учитываются только открытия с полным учётом. Рядом с процентом указано, сколько открытий вошло в расчёт из общего числа.</p>
  ${sources(channels, data.utm, data.openings, search, searchForm)}`;
}
export function dashboardHtml(
  data: Awaited<ReturnType<typeof loadDashboard>>,
  metrika: Awaited<ReturnType<typeof metrikaReport>>,
  from: string,
  to: string,
  today: string,
  rsya: Awaited<ReturnType<typeof rsyaReport>>,
  partner: Awaited<ReturnType<typeof travelpayoutsReport>>,
  extra: {
    economics: Awaited<ReturnType<typeof readEconomics>>;
    channels: Breakdown;
    visible: number | null;
    activity: Breakdown;
    previous: Dashboard | null;
    prior: { from: string; to: string } | null;
  },
) {
  const { channels, activity, previous, prior, visible, economics } = extra;
  const { demand, technical, providers, routes, aviasales } = data;
  const classified = aviasales.direct + aviasales.partner;
  const tracked = aviasales.started !== null && to >= aviasales.started;
  const links = providers.find((row) => row.provider === 'travelpayouts');
  const start = escape(aviasales.started ?? '—');
  const updated = partner?.updated.toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' });
  const partnerReport = partner
    ? `<dl>${metric('Клики Travelpayouts', partner.clicks)}${metric('Учтённые переходы', partner.redirects)}${metric('Подтверждённые бронирования', partner.paid)}${metric('В обработке', partner.processing)}${metric('Отменённые', partner.cancelled)}${metric('Подтверждённая комиссия', partner.confirmed, ' ₽')}${metric('Ожидаемая комиссия', partner.pending, ' ₽')}</dl>
    <p>Период Travelpayouts ${escape(from)} — ${escape(to)}. Обновлено ${updated} (мск). Данные могут поступать с задержкой.</p>`
    : '<p role="status">Статистика Travelpayouts недоступна.</p>';
  const calls = providers.reduce((sum, row) => sum + row.calls, 0);
  const availability = technical.samples
    ? 100 * (1 - technical.failures / technical.samples)
    : null;
  const expectedSamples = (1 + (Date.parse(to) - Date.parse(from)) / 86400000) * 1440;
  const complete = to !== today && technical.samples === expectedSamples;
  const airhint =
    to === today
      ? `<p>${monthLabel(today)} · AirHint: ${number(technical.airhintMonth)} из 5 000 вызовов.</p>
  <meter value="${Math.min(technical.airhintMonth, 5000)}" max="5000"></meter>`
      : '';
  const dates = data.daily.map((row) => row.day);
  const activityChart = trend(
    'Визиты и открытия по дням',
    dates,
    dates.map((day) => activity?.find((row) => row.name === day)?.visits ?? null),
    '',
    data.daily.map((row) => row.opens),
  );
  const coverage = demand.checks ? (100 * demand.advice) / demand.checks : null;
  const priorCoverage = previous?.demand.checks
    ? (100 * previous.demand.advice) / previous.demand.checks
    : null;
  const priorAvailability = previous?.technical.samples
    ? 100 * (1 - previous.technical.failures / previous.technical.samples)
    : null;
  const delta = (current: number | null, base: number | null) =>
    current == null || base == null ? 'Нет сравнения' : number(current - base, ' п.п.');
  const funnel = visitFunnel(from, metrika?.visits, activity, visible, metrika?.users);
  const checks = `<article><h3>Проверки · Чекбилет</h3>
  ${bars(
    [
      ['Все проверки', demand.checks],
      ['С советом', demand.advice],
      ['Без совета', demand.noAdvice],
      ['Недоступно', demand.unavailable],
      ['Дневной лимит', demand.limited],
      ...(demand.cancelled ? [['Прервано', demand.cancelled] as [string, number]] : []),
    ],
    demand.checks,
  )}
  <p>Учитываем все проверки цены, включая повторы и кеш. Из них ${number(demand.dailyTotal)} в дневных итогах без подробной истории.</p>
  <p>Прерванные запросы учитываются отдельно только в новых данных. Ранее они могли попадать в «Недоступно».</p></article>`;
  const outcomes = `<div class="grid equal">${checks}${funnel}</div>`;
  const total = (key: 'buy' | 'wait' | 'oneWay' | 'roundTrip') =>
    data.forecast.reduce((sum, row) => sum + row[key], 0);
  const adviceTypes = total('buy') + total('wait');
  const fares = total('oneWay') + total('roundTrip');
  const demandChart = trend(
    'Проверки цены по дням',
    dates,
    data.daily.map((r) => r.checks),
  );
  const providerRows = providers
    .map(
      (row) =>
        `<tr><th scope="row">${escape(row.provider)}</th><td>${row.calls}</td><td>${row.errors}</td><td>${row.limited}</td></tr>`,
    )
    .join('');
  const routeRows = routes
    .map(
      (row) =>
        `<tr><th scope="row">${escape(row.route)}</th><td><meter value="${row.checks}" max="${routes[0].checks}"></meter></td><td>${row.checks}</td></tr>`,
    )
    .join('');
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Аналитика · Чекбилет</title><link rel="stylesheet" href="/analytics.css?v=12"><link rel="stylesheet" href="/calendar.css"><script type="module" src="/analytics-calendar.js"></script><script type="module" src="/analytics-sources.js"></script></head>
<body><div class="hero"><strong>ЧЕКБИЛЕТ</strong><h1>Аналитика</h1></div><main><header>
<nav aria-label="Разделы аналитики"><a id="overview" href="#overview">Обзор</a><a id="product" href="#product">Продукт</a><a id="business" href="#business">Бизнес</a><a id="service" href="#service">Сервис</a></nav>
<details class="period"><summary>${from.split('-').reverse().join('.')} – ${to.split('-').reverse().join('.')}</summary>
<form><div class="periods">
${periods
  .map((period) => {
    const { key, label } = period;
    const range = rangeFor(today, period);
    const active = range.from === from && range.to === to;
    return `<button name="period" value="${key}" formnovalidate aria-pressed="${active}">${label}</button>`;
  })
  .join('')}</div>
<label>С <input type="date" name="from" required value="${from}" max="${today}"></label>
<label>По <input type="date" name="to" required value="${to}" max="${today}"></label>
<div class="date-fields" hidden>
  <button type="button" aria-label="Начало периода" data-field="from">С <span></span></button>
  <button type="button" aria-label="Конец периода" data-field="to">По <span></span></button>
</div>
<div class="calendar" hidden>
  <div class="month-controls"><button type="button" aria-label="Предыдущий месяц">‹</button><h3 aria-live="polite"></h3><button type="button" aria-label="Следующий месяц">›</button></div>
  <div class="flight-date-grid flight-date-weekdays" aria-hidden="true"></div>
  <div class="flight-date-grid flight-date-days"></div>
</div>
<button>Показать</button></form></details></header>
${prior ? '<p class="period-note">Сравнение с ' + prior.from + ' – ' + prior.to + '</p>' : ''}
<section aria-labelledby="overview">
<dl class="metrics">
<div><dt>Визиты с советом после собственной проверки</dt><dd>${number(visible)}</dd><small>${to < adviceTrackingStart ? 'Сбор с 30 декабря 2026' : visible === null ? 'Нет данных Метрики' : from <= adviceTrackingStart ? 'Метрика · с 30 декабря 2026' : 'По данным Метрики'}</small></div>
<div><dt>Проверки с советом</dt><dd>${number(coverage, ' %')}</dd><small>${demand.advice} из ${demand.checks} · ${delta(coverage, priorCoverage)}</small></div>
<div><dt>Финансовый результат</dt><dd>${number(economics?.profit, ' ₽')}</dd><small>${economics?.profit == null ? 'Нужны расходы и доходы за весь период' : 'Комиссия и РСЯ за вычетом расходов'}</small></div>
<div><dt>Доступность /health</dt><dd>${number(availability, ' %')}</dd><small>${technical.samples} проб · ${complete && previous?.technical.samples === expectedSamples ? delta(availability, priorAvailability) : 'Неполный период'}</small></div></dl>
${outcomes}
<div class="grid">${activityChart}<article><h3>Доходы и расходы</h3><a href="#business">Подробнее</a>
<p>Доход РСЯ: ${number(rsya?.income, ' ₽')}</p><p>Комиссия Чекбилета: ${number(economics?.commission, ' ₽')} · Расходы: ${number(economics?.expenses, ' ₽')}</p></article></div>
<article><h3>Состояние сервиса</h3><a href="#service">Подробнее</a>
<p>Запросы: ${number(technical.requests)} · ${change(technical.requests, previous?.technical.requests)}</p>
<p>Ошибки 5xx: ${technical.errors} · P95: ${number(technical.p95, ' мс')}</p></article>
<a href="#product">Подробнее о продукте</a></section>
<section aria-labelledby="product"><h2>Продукт</h2>
${journeyFunnel(data.events)}
${process.env.ENABLE_FUNNEL === '1' ? funnelReport(data.funnel, data.funnel[0]?.start) : ''}
${activityChart}<article><h3>Источники трафика</h3>${utmReport(data, from, to, channels)}</article>
<details class="diagnostics"><summary>Проверки Чекбилета и визиты Метрики</summary>${outcomes}</details>
${demandChart}
<div class="grid equal"><article><h3>Рекомендации и тип билета</h3>
${
  adviceTypes
    ? bars(
        [
          ['Купить сейчас', total('buy')],
          ['Подождать', total('wait')],
        ],
        adviceTypes,
      )
    : '<p>Нет данных о типе совета.</p>'
}
${
  fares
    ? bars(
        [
          ['В одну сторону', total('oneWay')],
          ['Туда и обратно', total('roundTrip')],
        ],
        fares,
      )
    : ''
}
<p>История с согласием на аналитику. Тип билета · ${number(fares)} из ${number(demand.checks)} проверок. Рекомендации · ${number(adviceTypes)} из ${number(demand.advice)} советов.</p></article>
<article><h3>Дней до вылета</h3>${
    fares
      ? bars(
          data.forecast.map((row) => [row.depth, row.checks]),
          fares,
        )
      : '<p>Нет данных о датах вылета.</p>'
  }</article></div>
<p>Для повторных визитов и возвратов после совета нужны когортные данные Метрики.</p>
<article><p>Проверки цены: ${number(demand.checks)} · Из кеша: ${number(demand.cached)}</p>
<h3>Популярные направления</h3>${routeRows ? '<table><tbody>' + routeRows + '</tbody></table>' : '<p>За этот период проверок нет.</p>'}
<p>Учитываем дневные итоги и подробную историю. Исключаем обновления ссылок и проверки с метками qa / analytics.</p></article></section>
<section aria-labelledby="business">
<div class="grid equal"><article><h3>Экономика Чекбилета</h3>
<dl>${metric('API', economics?.api, ' ₽')}${metric('Инфраструктура', economics?.hosting, ' ₽')}${metric('Продвижение', economics?.promotion, ' ₽')}${metric('Прочие расходы', economics?.other, ' ₽')}${metric('Всего расходов', economics?.expenses, ' ₽')}${metric('Расходы на один совет', economics?.costPerAdvice, ' ₽')}${metric('Комиссия проекта', economics?.commission, ' ₽')}${metric('Доход от рекламы без НДС', rsya?.income, ' ₽')}${metric('Финансовый результат', economics?.profit, ' ₽')}</dl>
<p>Расходы делим на ${number(demand.advice)} проверок с советом, включая кеш. Для расчёта нужны суммы за каждый день периода. Комиссия учитывается только по Чекбилету.</p></article>
<article><h3>Переходы к покупке</h3><p>Клики по кнопке в Чекбилете: ${number(data.events.purchases)}</p>
<p>Клики в Метрике: ${number(metrika?.clicks)} · Доля визитов: ${number(metrika?.clickConversion, ' %')}</p>
<p>Тип ссылки учитываем с ${start}. Включены тестовые клики.</p>${
    tracked && classified
      ? bars(
          [
            ['Партнёрские', aviasales.partner],
            ['Обычные', aviasales.direct],
          ],
          classified,
        )
      : '<p>Нет данных о типах кликов.</p>'
  }<p>Для конверсии в бронь нужны переходы и подтверждённые брони одной когорты Чекбилета.</p></article></div>
<div class="grid equal"><article><h3>Travelpayouts · Авиасейлс</h3><p>Все ссылки Авиасейлс по аккаунту, включая другие проекты и инструменты.</p>${partnerReport}
</article><article><h3>РСЯ · Чекбилет</h3>
<p>Баннер в прогнозе. Доход без НДС.</p>
${process.env.ENABLE_FORECAST_ADS === '1' ? '' : '<p>Показ баннера отключён.</p>'}
${rsya ? '' : '<p role="status">Статистика РСЯ недоступна.</p>'}
<dl>${metric('Запросы рекламы', rsya?.requests)}${metric('Показы', rsya?.shows)}${metric('Видимые показы', rsya?.visible)}${metric('Клики', rsya?.clicks)}${metric('CTR', rsya?.ctr, ' %')}${metric('Доход РСЯ', rsya?.income, ' ₽')}${metric('Доход за 1000 видимых показов', rsya?.cpmv, ' ₽')}</dl>
</article></div></section>
<section aria-labelledby="service">
<div class="grid equal"><article><h3>Доступность</h3>
<strong class="big-number">${number(availability, ' %')}</strong>
<p>Сбои /health · ${number(technical.failures)} из ${number(technical.samples)} проверок</p>
<p>${to === today ? 'Данные за сегодня предварительные.' : 'Получено ' + number(technical.samples) + ' из ' + number(expectedSamples) + ' минутных проб.'}</p>
</article><article><h3>Запросы к сервису</h3>
<strong class="big-number">${number(technical.requests)}</strong>
<p>Ошибки 5xx · ${number(technical.errors)} &nbsp; Блокировки 429 · ${number(technical.blocked)}</p>
<p>Время ответа P95: ${number(technical.p95, ' мс')}</p></article></div>
<div class="grid equal">${trend(
    'Доступность по дням',
    dates,
    data.daily.map((r) => r.uptime),
    ' %',
  )}${trend(
    'Запросы по дням',
    dates,
    data.daily.map((r) => r.requests),
  )}${trend(
    'Время ответа P95',
    dates,
    data.daily.map((r) => r.p95),
    ' мс',
  )}${trend(
    'Ошибки 5xx',
    dates,
    data.daily.map((r) => r.errors),
  )}</div>
<div class="grid equal">
${trend(
  'Средняя загрузка CPU по дням',
  dates,
  data.daily.map((r) => r.cpuMean),
  ' %',
)}
${trend(
  'Среднее использование памяти по дням',
  dates,
  data.daily.map((r) => r.ramMean),
  ' %',
)}
</div>
<div class="grid equal"><article><h3>Ресурсы сервера</h3>
<table class="resources">
<thead><tr><th>За период</th><th>CPU</th><th>Память</th></tr></thead>
<tbody>
<tr><th>Замеры</th><td>${number(technical.cpuSamples)}</td><td>${number(technical.ramSamples)}</td></tr>
<tr><th>P95</th><td>${number(technical.cpuP95, ' %')}</td><td>${number(technical.ramP95, ' %')}</td></tr>
<tr><th>Пик</th><td>${number(technical.cpu, ' %')}</td><td>${number(technical.ram, ' %')}</td></tr>
<tr><th>Порог</th><td>85 %</td><td>90 %</td></tr>
<tr><th>Дольше всего выше порога</th><td>${number(technical.cpuSamples ? technical.cpuRun : null, ' мин')}</td><td>${number(technical.ramSamples ? technical.ramRun : null, ' мин')}</td></tr>
</tbody></table>
<p>P95 — уровень, который нагрузка не превышала в 95% замеров. Пропущенные минуты прерывают отсчёт.</p>
<p>Свободно на диске по последнему замеру: ${number(technical.disk, ' ГиБ')}</p></article><article><h3>Лимиты и мониторинг</h3>${airhint}
<p>Достигли дневного лимита AirHint: ${number(from === today ? technical.limited : null)}</p><p>AirHint: 20 попыток на IP в сутки. История лимитов удаляется при очистке.</p><p>Для контроля резервных копий, базы и сертификатов нужны данные мониторинга инфраструктуры.</p></article></div>
<div class="grid equal"><article><h3>Запросы по поставщикам</h3>
<p>Запросы к API: ${number(calls)}. Включены тесты.</p>
${providerRows ? '<table><thead><tr><th>API</th><th>Запросы</th><th>Ошибки</th><th>Из них 429</th></tr></thead><tbody>' + providerRows + '</tbody></table>' : '<p>За этот период запросов к API нет.</p>'}</article>
<article><h3>Генерация ссылок Travelpayouts</h3>
<dl>${metric('Запросы', tracked ? (links?.calls ?? 0) : null)}${metric('Успешные генерации', tracked ? aviasales.success : null)}${metric('Ошибки генерации', tracked ? (links?.errors ?? 0) : null)}${metric('Ответы 429', tracked ? (links?.limited ?? 0) : null)}${metric('Таймауты', tracked ? aviasales.timeouts : null)}${metric('Пропуски по лимиту', tracked ? aviasales.skipped : null)}${metric('Пропуски без токена', tracked ? aviasales.missingToken : null)}${metric('Медиана', aviasales.median, ' мс')}${metric('P95', aviasales.p95, ' мс')}</dl>
<p>Сбор с ${start} (мск). Пропуски не входят в число запросов. Ошибки включают ответы без пригодной ссылки.</p></article></div></section>

</main></body></html>`;
}
