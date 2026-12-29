import { fields } from '@/lib/attribution';
import { periods, rangeFor } from './periods';
import type { loadDashboard } from '@/lib/dashboard';
import type { metrikaReport } from '@/lib/metrika-report';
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
) {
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
<title>Аналитика · Чекбилет</title><link rel="stylesheet" href="/analytics.css?v=3"></head>
<body><main><header><h1>Аналитика Чекбилета</h1>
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
<label>По <input type="date" name="to" required value="${to}" max="${today}"></label><button>Показать</button></form></header>
<nav aria-label="Разделы аналитики"><a id="product" href="#product">Продукт</a><a id="business" href="#business">Бизнес</a><a id="service" href="#service">Сервис</a></nav>
<section aria-labelledby="product"><h2>Продукт</h2>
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
<dl>${metric('Проверки цены', demand.checks)}${metric('С советом', demand.advice)}${metric('Без совета', demand.noAdvice)}${metric('Недоступно', demand.unavailable)}${metric('Дневной лимит', demand.limited)}${metric('Из кеша', demand.cached)}</dl>
<h3>Популярные направления</h3>${routeRows ? '<table><tbody>' + routeRows + '</tbody></table>' : '<p>За этот период проверок нет.</p>'}
<p>Учитываем дневные итоги и подробную историю. Исключаем обновления ссылок и проверки с метками qa / analytics.</p></section>
<section aria-labelledby="business"><h2>Бизнес</h2><dl>${metric('Клики на Авиасейлз · Метрика', metrika?.clicks)}${metric('Запросы к API', calls)}${metric('Комиссия Авиасейлс', partner?.confirmed, ' ₽')}${metric('Расходы', null)}</dl>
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
<section aria-labelledby="service"><h2>Сервис</h2><dl>${metric('Доступность', availability, ' %')}${metric('Проверки /health', technical.samples)}${metric('Сбоев /health', technical.failures)}${metric('Запросы к сервису', technical.requests)}${metric('Время ответа P95', technical.p95, ' мс')}${metric('Ошибки 5xx', technical.errors)}${metric('Блокировки 429', technical.blocked)}${metric('Достигли лимита AirHint, клиент-дни', technical.limited)}${metric('Пик CPU', technical.cpu, ' %')}${metric('Пик памяти', technical.ram, ' %')}${metric('Свободно на диске', technical.disk, ' ГиБ')}</dl>
<p>Доступность по выполненным проверкам. P95 — время, за которое завершились 95 % запросов на проверку цены и обновление прогноза. Время московское.</p><h3>Генерация ссылок Travelpayouts</h3>
<dl>${metric('Запросы', tracked ? (links?.calls ?? 0) : null)}${metric('Успешные генерации', tracked ? aviasales.success : null)}${metric('Ошибки генерации', tracked ? (links?.errors ?? 0) : null)}${metric('Ответы 429', tracked ? (links?.limited ?? 0) : null)}${metric('Таймауты', tracked ? aviasales.timeouts : null)}${metric('Пропуски по лимиту', tracked ? aviasales.skipped : null)}${metric('Пропуски без токена', tracked ? aviasales.missingToken : null)}${metric('Медиана', aviasales.median, ' мс')}${metric('P95', aviasales.p95, ' мс')}</dl>
<p>Сбор с ${start} (мск). Пропуски не входят в число запросов. Ошибки включают ответы без пригодной ссылки.</p></section>

</main></body></html>`;
}
