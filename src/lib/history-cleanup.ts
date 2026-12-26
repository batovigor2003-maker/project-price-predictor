import type { PoolClient } from 'pg';

type Destruction = {
  id: string;
  subject_ref: string;
  reason: string;
  category: string;
  destroyed_at: Date;
};

export async function cleanForecasts(client: PoolClient, day: string) {
  await client.query(
    `
    WITH removed AS (
      DELETE FROM shared_forecasts WHERE managed_cleanup AND fare->>'departureDate' < $1
      RETURNING id
    )
    INSERT INTO destruction_log (subject_ref, category, reason)
    SELECT id, 'Параметры билета и прогноз', 'Дата вылета прошла' FROM removed
  `,
    [day],
  );
}

export async function cleanLimits(client: PoolClient, day: string) {
  await client.query(
    `
    WITH removed AS (
      DELETE FROM airhint_usage WHERE managed_cleanup AND day < $1::date RETURNING day
    )
    INSERT INTO destruction_log (subject_ref, category, reason)
    SELECT gen_random_uuid(), 'Суточный идентификатор за ' || day, 'Окончание суток' FROM removed
  `,
    [day],
  );
}

export async function cleanHistory(client: PoolClient) {
  await client.query(`
    WITH removed AS (
      DELETE FROM price_checks p USING analytics_consents c
      WHERE p.history_key = c.history_key
        AND (c.revoked_at IS NOT NULL OR p.created_at <= now() - interval '12 months'
             OR coalesce(c.analytics_until, c.expires_at) <= now())
      RETURNING p.history_key, c.revoked_at
    )
    INSERT INTO destruction_log (subject_ref, category, reason)
    SELECT DISTINCT history_key, 'История проверок и метки UTM',
           CASE WHEN revoked_at IS NOT NULL THEN 'Отзыв согласия' ELSE 'Истечение срока хранения' END
    FROM removed
  `);
  await client.query(`
    WITH removed AS (
      DELETE FROM analytics_consents c
      WHERE expires_at <= now() AND NOT EXISTS (
        SELECT 1 FROM price_checks WHERE history_key = c.history_key
      )
      RETURNING history_key
    )
    INSERT INTO destruction_log (subject_ref, category, reason)
    SELECT history_key, 'Сведения о согласии', 'Истечение срока хранения' FROM removed
  `);
  await client.query(`
    WITH removed AS (
      DELETE FROM captcha_consents WHERE created_at <= now() - interval '30 days' RETURNING id
    )
    INSERT INTO destruction_log (subject_ref, category, reason)
    SELECT id, 'Согласие на проверку СмартКапчей', 'Истечение срока хранения' FROM removed
  `);
  await client.query(
    "DELETE FROM destruction_log WHERE destroyed_at <= now() - interval '3 years'",
  );
}

export function destructionDocuments(entry: Destruction) {
  const date = entry.destroyed_at.toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' });
  const journal = [
    'Запись ' + entry.id,
    'Сведения о субъекте — ' + entry.subject_ref,
    'Категории — ' + entry.category,
    'Система — Чекбилет, PostgreSQL',
    'Причина — ' + entry.reason,
    'Дата и время по Москве — ' + date,
  ].join('\n');
  const act = [
    'Акт об уничтожении персональных данных',
    'Оператор — ИП Батов Игорь Николаевич, 620085, Екатеринбург, б-р Самоцветный, д. 6',
    journal,
    'Способ — удаление записей из базы данных',
    'Ответственный — индивидуальный предприниматель Батов Игорь Николаевич',
    'Подпись ____________________',
  ].join('\n');
  return { act, journal };
}
