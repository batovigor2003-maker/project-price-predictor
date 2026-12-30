import { validSegment } from '@/lib/funnel';
import { classify } from './traffic';

type Row = { mode: string; segment: string; stage: string; count: number };
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

export function funnelReport(rows: Row[], start?: string | null) {
  const valid = rows.filter((row) => validSegment(row.segment));
  const stages = ['view', 'click', 'open', 'submit', 'advice', 'buy'];
  const labels = ['Лендинг', 'Переход', 'Приложение', 'Отправка', 'Совет', 'Купить'];
  const table = (mode: string) => {
    const data = valid.filter((row) => row.mode === mode);
    if (!data.length) return '<p>Нет данных за выбранный период.</p>';
    const groups = new Map<string, number[]>();
    for (const row of data) {
      const index = stages.indexOf(row.stage);
      if (index < 0) continue;
      const counts = groups.get(row.segment) ?? stages.map(() => 0);
      counts[index] += row.count;
      groups.set(row.segment, counts);
    }
    const body = [...groups].map(([key, counts]) => {
      const fields = key.split('.');
      const campaign = fields.pop();
      const medium = fields.pop();
      const source = fields.join('.');
      const { channel, platform } = classify(source, medium);
      const cells = counts.map((count, index) => {
        const base = counts[index - 1];
        const rate =
          base && count <= base && !(mode === 'daily' && index === 2)
            ? ' · ' + number.format((100 * count) / base) + ' %'
            : '';
        return (
          '<td>' + (mode === 'linked' && index === 0 ? '—' : number.format(count) + rate) + '</td>'
        );
      });
      return (
        '<tr><th>' +
        channel +
        ' · ' +
        platform +
        ' · ' +
        (campaign === 'other' ? 'Другие или без метки' : campaign) +
        '</th>' +
        cells.join('') +
        '</tr>'
      );
    });
    return (
      '<div class="utm-table"><table><thead><tr><th>Источник</th>' +
      labels.map((label) => '<th>' + label + '</th>').join('') +
      '</tr></thead><tbody>' +
      body.join('') +
      '</tbody></table></div>'
    );
  };
  return `<article><h3>Воронка по источникам</h3>
  ${start ? `<p>Первые данные с ${start.split('-').reverse().join('.')}. За более ранние дни данных нет.</p>` : ''}
  <h4>Дневные итоги</h4><p>Все переходы с лендинга, включая повторы. Открытия приложения учитываются отдельно. Проценты от предыдущего этапа.</p>${table('daily')}
  <h4>Переходы с согласием</h4><p>От нажатия на лендинге до клика «Купить билет». Считаем по дню перехода. Проценты от предыдущего этапа.</p>${table('linked')}</article>`;
}
