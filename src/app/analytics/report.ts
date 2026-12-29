import { fields } from '@/lib/attribution';
import { periods, rangeFor } from './periods';
import type { loadDashboard } from '@/lib/dashboard';
import type { metrikaReport, metrikaBreakdown } from '@/lib/metrika-report';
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
function trend(title: string, dates: string[], values: (number | null)[], unit = '') {
  const known = values.filter((value): value is number => value !== null);
  if (!known.length) return `<article><h3>${title}</h3><p>Нет данных за этот период.</p></article>`;
  const max = Math.max(1, ...known);
  const points = values.map((v, i) =>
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
      return `<circle cx="${x}" cy="${y}" r="3"><title>${dates[i]} · ${number(values[i], unit)}</title></circle>`;
    })
    .join('');
  return `<article><h3>${title}</h3><small>${number(max, unit)}</small>
  <svg class="trend" viewBox="-5 0 610 150" role="img" aria-label="${title}">${segments}${dots}</svg>
  <div class="axis"><span>${dates[0]}</span><span>${dates.at(-1)}</span></div>
  <details><summary>По дням</summary><table><tbody>${dates.map((day, i) => `<tr><th>${day}</th><td>${number(values[i], unit)}</td></tr>`).join('')}</tbody></table></details></article>`;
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
  return `<div class="utm-table"><table><thead><tr><th>Источник</th><th>Визиты</th><th>С отправкой</th><th>Конверсия</th></tr></thead><tbody>${channels
    .sort((a, b) => b.visits - a.visits)
    .map(
      (r) =>
        `<tr><th>${escape(r.name)}</th><td>${number(r.visits)}</td><td>${number(r.submitted)}</td><td>${number(r.visits ? (r.submitted * 100) / r.visits : null, ' %')}</td></tr>`,
    )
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
    activity: Breakdown;
    previous: Dashboard | null;
    prior: { from: string; to: string } | null;
  },
) {
  const { channels, activity, previous, prior } = extra;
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
    'Визиты по дням',
    dates,
    dates.map((day) => activity?.find((row) => row.name === day)?.visits ?? null),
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
  <p>Визиты с советом после собственной проверки: —</p><p>Для этого показателя нужно событие показа совета. Отправки и результаты в Метрике могут повторяться.</p></article>`;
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
<title>Аналитика · Чекбилет</title><link rel="stylesheet" href="/analytics.css?v=4"></head>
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
<p class="period-note">${prior ? 'Сравнение с ' + prior.from + ' – ' + prior.to : 'Сегодняшний день не завершён. Сравнение недоступно.'} · Москва</p>
<section aria-labelledby="overview">
<dl class="metrics">
<div><dt>Визиты с советом после собственной проверки</dt><dd>—</dd><small>Нет события показа</small></div>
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
<h3>События на сайте</h3>
<dl>${metric('Открытия страниц', data.events.opens)}${metric('Клики по кнопке покупки', data.events.purchases)}</dl>
<p>Считаем события без идентификаторов. Повторные открытия и клики учитываются отдельно.</p>
<h3>Яндекс Метрика</h3>
${metrika ? '' : '<p role="status">Данные Метрики временно недоступны. Показатели посещаемости и целей отмечены прочерком.</p>'}
<dl>${metric('Посетители', metrika?.users)}${metric('Визиты', metrika?.visits)}${metric('Отправки формы', metrika?.submitted)}${metric('Показы результата', metrika?.results)}${metric('Ошибки проверки', metrika?.errors)}${metric('Поделились прогнозом', metrika?.shared)}</dl>
<h3>Доля визитов с достижением цели</h3>
<dl>${metric('Отправка формы', metrika?.submitConversion, ' %')}${metric('Результат проверки', metrika?.resultConversion, ' %')}${metric('Клик на Авиасейлз', metrika?.clickConversion, ' %')}</dl>
<p>Метрика учитывает действия посетителей, разрешивших аналитику. Один посетитель может выполнить действие несколько раз.</p>
${utmReport(data, from, to)}
<h3>Все проверки на сервере</h3>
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
<dl>${metric('Проверки цены', demand.checks)}${metric('С советом', demand.advice)}${metric('Без совета', demand.noAdvice)}${metric('Недоступно', demand.unavailable)}${metric('Дневной лимит', demand.limited)}${metric('Из кеша', demand.cached)}</dl>
<h3>Популярные направления</h3>${routeRows ? '<table><tbody>' + routeRows + '</tbody></table>' : '<p>За этот период проверок нет.</p>'}
<p>Учитываем дневные итоги и подробную историю. Исключаем обновления ссылок и проверки с метками qa / analytics.</p></section>
<section aria-labelledby="business"><h2>Бизнес</h2><dl>${metric('Клики на Авиасейлз · Метрика', metrika?.clicks)}${metric('Запросы к API', calls)}${metric('Комиссия Авиасейлс по аккаунту', partner?.confirmed, ' ₽')}${metric('Расходы', null)}</dl>
<div class="grid equal"><article><h3>Экономика Чекбилета</h3><p>Для расчёта результата и себестоимости нужны расходы по статьям и комиссия по проекту.</p><p>Для оценки каналов нужны затраты и доходы по кампаниям.</p></article>
<article><h3>Переходы к покупке</h3>${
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
<p>Учитываем подтверждённую комиссию по всему аккаунту. Для расчёта расходов нужны тарифы API. Запросы включают тестовый трафик.</p>
<h3>Клики по кнопке покупки в Чекбилете</h3>
<dl>${metric('Партнёрские клики', tracked ? aviasales.partner : null)}${metric('Обычные клики', tracked ? aviasales.direct : null)}${metric('Доля обычных кликов', classified ? (aviasales.direct * 100) / classified : null, ' %')}</dl>
<p>Тип ссылки фиксируется при нажатии. Включены тестовые клики. Сбор с ${start} (мск). Доля рассчитана по кликам с известным типом ссылки.</p>
<h3>Travelpayouts · Авиасейлс</h3><p>Все ссылки Авиасейлс по аккаунту, включая другие проекты и инструменты.</p>${partnerReport}
<h3>РСЯ · Чекбилет</h3>
<p>Баннер в прогнозе. Доход без НДС.</p>
${process.env.ENABLE_FORECAST_ADS === '1' ? '' : '<p>Показ баннера отключён.</p>'}
${rsya ? '' : '<p role="status">Статистика РСЯ недоступна.</p>'}
<dl>${metric('Запросы рекламы', rsya?.requests)}${metric('Показы', rsya?.shows)}${metric('Видимые показы', rsya?.visible)}${metric('Клики', rsya?.clicks)}${metric('CTR', rsya?.ctr, ' %')}${metric('Доход РСЯ', rsya?.income, ' ₽')}${metric('Доход за 1000 видимых показов', rsya?.cpmv, ' ₽')}</dl>
<h3>Запросы по поставщикам</h3>
${providerRows ? '<table><thead><tr><th>API</th><th>Запросы</th><th>Ошибки</th><th>Из них 429</th></tr></thead><tbody>' + providerRows + '</tbody></table>' : '<p>За этот период запросов к API нет.</p>'}</section>
<section aria-labelledby="service"><h2>Сервис</h2><dl>${metric('Доступность', availability, ' %')}${metric('Проверки /health', technical.samples)}${metric('Сбоев /health', technical.failures)}${metric('Запросы к сервису', technical.requests)}${metric('Время ответа P95', technical.p95, ' мс')}${metric('Ошибки 5xx', technical.errors)}${metric('Блокировки 429', technical.blocked)}${metric('Достигли лимита AirHint, клиент-дни', from === today ? technical.limited : null)}${metric('Пик CPU', technical.cpu, ' %')}${metric('Пик памяти', technical.ram, ' %')}${metric('Свободно на диске', technical.disk, ' ГиБ')}</dl>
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
    .join('')}</article>
<article><h3>Лимиты и мониторинг</h3>${airhint}<p>AirHint: 20 попыток на IP в сутки. История лимитов удаляется при очистке.</p><p>Для контроля резервных копий, базы и сертификатов нужны данные мониторинга инфраструктуры.</p></article></div>
<p>${to === today ? 'День ещё не завершён.' : 'Получено ' + number(technical.samples) + ' из ' + number(expectedSamples) + ' минутных проб.'} ${!complete ? 'Доступность рассчитана только по выполненным проверкам.' : ''}</p>
<p>Доступность по выполненным проверкам. P95 — время, за которое завершились 95 % запросов на проверку цены и обновление прогноза. Время московское.</p><h3>Генерация ссылок Travelpayouts</h3>
<dl>${metric('Запросы', tracked ? (links?.calls ?? 0) : null)}${metric('Успешные генерации', tracked ? aviasales.success : null)}${metric('Ошибки генерации', tracked ? (links?.errors ?? 0) : null)}${metric('Ответы 429', tracked ? (links?.limited ?? 0) : null)}${metric('Таймауты', tracked ? aviasales.timeouts : null)}${metric('Пропуски по лимиту', tracked ? aviasales.skipped : null)}${metric('Пропуски без токена', tracked ? aviasales.missingToken : null)}${metric('Медиана', aviasales.median, ' мс')}${metric('P95', aviasales.p95, ' мс')}</dl>
<p>Сбор с ${start} (мск). Пропуски не входят в число запросов. Ошибки включают ответы без пригодной ссылки.</p></section>

</main></body></html>`;
}
