import { fields } from '@/lib/attribution';
import { periods, rangeFor } from './periods';
import type { loadDashboard } from '@/lib/dashboard';
import type { metrikaReport, metrikaBreakdown } from '@/lib/metrika-report';
import { adviceTrackingStart } from '@/lib/metrika-report';
import type { travelpayoutsReport } from '@/lib/travelpayouts-report';
import type { rsyaReport } from '@/lib/rsya-report';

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
function sources(channels: Breakdown) {
  if (!channels) return '<p>Разбивка Метрики по источникам недоступна.</p>';
  if (!channels.length) return '<p>За этот период визитов нет.</p>';
  const groups = new Map<string, NonNullable<Breakdown>>();
  for (const row of channels) {
    const group = groups.get(row.name) ?? [];
    group.push(row);
    groups.set(row.name, group);
  }
  const totals = Array.from(groups, ([name, rows]) => ({
    name,
    rows,
    visits: rows.reduce((sum, r) => sum + r.visits, 0),
    submitted: rows.reduce((sum, r) => sum + r.submitted, 0),
  })).sort((a, b) => b.visits - a.visits);
  const cells = (visits: number, submitted: number) =>
    `<td>${number(visits)}</td><td>${number(submitted)}</td><td>${number(visits ? (submitted * 100) / visits : null, ' %')}</td>`;
  return `<p>Метрика определяет источник по последнему переходу. Конверсия показывает, в какой доле визитов отправили форму.</p>
  <div class="utm-table"><table><thead><tr><th>Источник</th><th>Визиты</th><th>С отправкой</th><th>Конверсия</th></tr></thead><tbody>${totals
    .map((group) => {
      const details = group.rows.filter((row) => row.detail && row.detail !== group.name);
      const label = escape(group.name);
      const description =
        group.name === 'Прямые заходы'
          ? 'Переходы по введённому адресу, из закладок или без данных об источнике.'
          : group.name === 'Внутренние переходы'
            ? 'Метрика зафиксировала начало визита на странице самого сайта.'
            : '';
      const title =
        details.length || description
          ? `<details><summary>${label}</summary>${description ? '<p>' + description + '</p>' : ''}${details.length ? group.rows.map((row) => `<p>${escape(row.detail || 'Без уточнения')} · ${number(row.visits)}</p>`).join('') : ''}</details>`
          : label;
      return `<tr><th>${title}</th>${cells(group.visits, group.submitted)}</tr>`;
    })
    .join('')}</tbody></table></div>`;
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
function utmReport(data: Awaited<ReturnType<typeof loadDashboard>>, from: string, to: string) {
  const { search, selected } = data.utmFilter;
  const rows = data.utm.map(({ utm, openings, checks, lastOpening }) => {
    const tags = fields
      .filter((field) => utm[field])
      .map((field) => `<div>${field} · ${escape(utm[field])}</div>`)
      .join('');
    return `<tr><th scope="row">${tags}</th><td>${number(openings)}</td><td>${number(checks)}</td><td>${lastOpening?.split('-').reverse().join('.') ?? '—'}</td></tr>`;
  });
  const group = (title: string, internal: boolean) => {
    const matches = rows.filter(
      (_, index) => (data.utm[index].utm.utm_medium === 'internal') === internal,
    );
    if (!matches.length) return '';
    return `<h4>${title}</h4><div class="utm-table"><table><thead><tr><th>Метки</th><th>Открытия</th><th>Проверки цены</th><th>Последнее открытие</th></tr></thead><tbody>${matches.join('')}</tbody></table></div>`;
  };
  return `<h3 id="utm">Переходы по UTM</h3>
  <form action="#utm">
  <input type="hidden" name="from" value="${from}"><input type="hidden" name="to" value="${to}">
  <label>Поиск по меткам <input type="search" name="utmSearch" maxlength="128" value="${escape(search ?? '').replaceAll('"', '&quot;')}"></label>
  <label><input type="checkbox" name="utmPeriod" value="selected" ${selected ? 'checked' : ''}> Только за выбранные даты</label>
  <button>Найти</button></form>
  <p>${selected ? from + ' — ' + to : 'За всё время'} · Комбинаций меток — ${rows.length}</p>
  <p>Открытия считаем с запуска отчёта, включая повторы и обновления страницы. Проверки цены включают доступную историю с согласия на аналитику.</p>
  ${group('Входящие переходы', false)}${group('Внутренние ссылки', true)}
  ${rows.length ? '' : '<p>По этим условиям меток нет.</p>'}`;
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
    channels: Breakdown;
    visible: number | null;
    activity: Breakdown;
    previous: Dashboard | null;
    prior: { from: string; to: string } | null;
  },
) {
  const { channels, activity, previous, prior, visible } = extra;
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
      ? `<p>В этом месяце: ${number(technical.airhintMonth)} из 5 000 вызовов AirHint.</p>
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
  const stages =
    metrika?.visits &&
    activity &&
    activity.reduce((sum, row) => sum + row.visits, 0) === metrika.visits
      ? bars(
          [
            ['Все визиты', metrika.visits],
            ['Отправили форму', activity.reduce((sum, row) => sum + row.submitted, 0)],
          ],
          metrika.visits,
        )
      : '<p>Нет данных о визитах.</p>';
  const funnel = `<article><h3>От визита до совета</h3>${stages}
  ${metrika?.visits && visible != null && visible <= metrika.visits ? bars([['Увидели совет', visible]], metrika.visits) : '<p>Увидели совет: ' + number(visible) + '</p>'}
  <p>Метрика учитывает визиты с согласием на аналитику. Повторный показ в одном визите не увеличивает итог.</p></article>`;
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
<title>Аналитика · Чекбилет</title><link rel="stylesheet" href="/analytics.css?v=6"></head>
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
<label>По <input type="date" name="to" required value="${to}" max="${today}"></label><button>Показать</button></form></details></header>
${prior ? '<p class="period-note">Сравнение с ' + prior.from + ' – ' + prior.to + '</p>' : ''}
<section aria-labelledby="overview">
<dl class="metrics">
<div><dt>Визиты с советом после собственной проверки</dt><dd>${number(visible)}</dd><small>${to < adviceTrackingStart ? 'Сбор с 30 декабря 2026' : visible === null ? 'Нет данных Метрики' : from <= adviceTrackingStart ? 'Метрика · с 30 декабря 2026' : 'По данным Метрики'}</small></div>
<div><dt>Проверки с советом</dt><dd>${number(coverage, ' %')}</dd><small>${demand.advice} из ${demand.checks} · ${delta(coverage, priorCoverage)}</small></div>
<div><dt>Финансовый результат</dt><dd>—</dd><small>Нет данных о расходах</small></div>
<div><dt>Доступность /health</dt><dd>${number(availability, ' %')}</dd><small>${technical.samples} проб · ${complete && previous?.technical.samples === expectedSamples ? delta(availability, priorAvailability) : 'Неполный период'}</small></div></dl>
<div class="grid">${activityChart}${funnel}</div>
<div class="grid equal"><article><h3>Доходы и расходы</h3><a href="#business">Подробнее</a>
<p>Доход РСЯ: ${number(rsya?.income, ' ₽')}</p><p>Комиссия Чекбилета и расходы: нет данных.</p></article>
<article><h3>Состояние сервиса</h3><a href="#service">Подробнее</a>
<p>Запросы: ${number(technical.requests)} · ${change(technical.requests, previous?.technical.requests)}</p>
<p>Ошибки 5xx: ${technical.errors} · P95: ${number(technical.p95, ' мс')}</p></article></div>
<a href="#product">Подробнее о продукте</a></section>
<section aria-labelledby="product"><h2>Продукт</h2>
<div class="grid">${activityChart}${funnel}</div>
<article><h3>Источники трафика</h3>${sources(channels)}</article>
<div class="grid equal"><article><h3>Аудитория</h3>
${metrika ? `<p>Посетители: ${number(metrika.users)} · Визиты: ${number(metrika.visits)}</p>` : '<p>Метрика недоступна.</p>'}
<p>Открытия страниц в Чекбилете: ${number(data.events.opens)}. Повторные открытия тоже учитываются.</p>
</article><article><h3>Действия в Метрике</h3>
<p>Отправки формы: ${number(metrika?.submitted)} · Результаты: ${number(metrika?.results)}</p>
<p>Ошибки: ${number(metrika?.errors)} · Поделились прогнозом: ${number(metrika?.shared)}</p>
<p>Доля визитов с результатом: ${number(metrika?.resultConversion, ' %')}</p></article></div>
<article>${utmReport(data, from, to)}
</article>
<div class="grid">${demandChart}<article><h3>Результаты проверок</h3>${bars(
    [
      ['С советом', demand.advice],
      ['Без совета', demand.noAdvice],
      ['Недоступно', demand.unavailable],
      ['Дневной лимит', demand.limited],
    ],
    demand.checks,
  )}</article></div>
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
<p>Только история с согласием на аналитику.</p></article>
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
<div class="grid equal"><article><h3>Экономика Чекбилета</h3><p>Доход РСЯ: ${number(rsya?.income, ' ₽')} · Расходы: —</p><p>Для расчёта результата и себестоимости нужны расходы по статьям и комиссия по проекту.</p><p>Для оценки каналов нужны затраты и доходы по кампаниям.</p></article>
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
<p>${number(availability, ' %')} · ${number(technical.failures)} сбоев из ${number(technical.samples)} проверок /health</p>
<p>${to === today ? 'Данные за сегодня предварительные.' : 'Получено ' + number(technical.samples) + ' из ' + number(expectedSamples) + ' минутных проб.'}</p>
</article><article><h3>Запросы к сервису</h3>
<p>${number(technical.requests)} запросов · ${number(technical.errors)} ошибок 5xx · ${number(technical.blocked)} блокировок 429</p>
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
<div class="grid equal"><article><h3>Ресурсы сервера</h3>${[
    ['CPU', technical.cpu],
    ['Память', technical.ram],
  ]
    .map(
      ([name, value]) =>
        `<p>${name} · ${number(value as number | null, ' %')}</p>${value == null ? '' : `<meter max="100" value="${value}"></meter>`}`,
    )
    .join(
      '',
    )}<p>Свободно на диске: ${number(technical.disk, ' ГиБ')}</p></article><article><h3>Лимиты и мониторинг</h3>${airhint}
<p>Достигли дневного лимита AirHint: ${number(from === today ? technical.limited : null)}</p><p>AirHint: 20 попыток на IP в сутки. История лимитов удаляется при очистке.</p><p>Для контроля резервных копий, базы и сертификатов нужны данные мониторинга инфраструктуры.</p></article></div>
<div class="grid equal"><article><h3>Запросы по поставщикам</h3>
<p>Запросы к API: ${number(calls)}. Включены тесты.</p>
${providerRows ? '<table><thead><tr><th>API</th><th>Запросы</th><th>Ошибки</th><th>Из них 429</th></tr></thead><tbody>' + providerRows + '</tbody></table>' : '<p>За этот период запросов к API нет.</p>'}</article>
<article><h3>Генерация ссылок Travelpayouts</h3>
<dl>${metric('Запросы', tracked ? (links?.calls ?? 0) : null)}${metric('Успешные генерации', tracked ? aviasales.success : null)}${metric('Ошибки генерации', tracked ? (links?.errors ?? 0) : null)}${metric('Ответы 429', tracked ? (links?.limited ?? 0) : null)}${metric('Таймауты', tracked ? aviasales.timeouts : null)}${metric('Пропуски по лимиту', tracked ? aviasales.skipped : null)}${metric('Пропуски без токена', tracked ? aviasales.missingToken : null)}${metric('Медиана', aviasales.median, ' мс')}${metric('P95', aviasales.p95, ' мс')}</dl>
<p>Сбор с ${start} (мск). Пропуски не входят в число запросов. Ошибки включают ответы без пригодной ссылки.</p></article></div></section>

</main></body></html>`;
}
