import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/consent/route';
import { consentVersion, settingsVersion } from '@/lib/consent';
import { recordDemand } from '@/lib/analytics';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { expect, test } from 'vitest';

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'legacy inserts remain valid and new checks can reference only an existing private history key',
  async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const grant = await client.query(
        "INSERT INTO analytics_consents (version, expires_at) VALUES ('test', now() + interval '1 day') RETURNING id, history_key",
      );
      const { id, history_key: key } = grant.rows[0];
      expect(key).toBeTruthy();
      expect(key).not.toEqual(id);
      const fields =
        'origin_code, destination_code, airline, departure_date, amount_rub, source, outcome, utm';
      const values = "'SVO', 'AER', 'SU', current_date + 1, 1000, 'check', 'advice', '{}'";
      const legacy = await client.query(
        `INSERT INTO price_checks (${fields}) VALUES (${values}) RETURNING history_key`,
      );
      expect(legacy.rows[0].history_key).toBeNull();
      const linked = await client.query(
        `INSERT INTO price_checks (${fields}, history_key) VALUES (${values}, $1) RETURNING history_key`,
        [key],
      );
      expect(linked.rows[0].history_key).toEqual(key);
      await expect(
        client.query(`INSERT INTO price_checks (${fields}, history_key) VALUES (${values}, $1)`, [
          randomUUID(),
        ]),
      ).rejects.toMatchObject({ code: '23503' });
    } finally {
      await client.query('ROLLBACK');
      client.release();
      await pool.end();
    }
  },
);

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'withdrawal during calculation blocks stale writes and preserves another visitor and the ad deadline',
  async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const request = (id: string, body?: object) =>
      new NextRequest('https://app.checkbilet.ru/api/consent', {
        headers: {
          cookie: 'checkbilet-consent=' + id,
          'sec-fetch-site': 'same-origin',
          'content-type': 'application/json',
        },
        method: body ? 'POST' : 'GET',
        body: body && JSON.stringify(body),
      });
    const ids = [randomUUID(), randomUUID()];
    const fare = {
      originCode: 'SVO',
      destinationCode: 'AER',
      airline: 'SU',
      departureDate: '2027-01-18',
      returnDate: null,
      amount: 9500,
    };
    try {
      const grants = await pool.query(
        "INSERT INTO analytics_consents (id, version, expires_at) SELECT unnest($1::uuid[]), $2, now() + interval '20 days' RETURNING history_key",
        [ids, consentVersion],
      );
      const keys = grants.rows.map((row) => row.history_key);
      const state = await (await GET(request(ids[0]))).json();
      await Promise.all(ids.map((id) => recordDemand(fare, null, 'check', {}, id)));
      const linked = await pool.query(
        'SELECT history_key FROM price_checks WHERE history_key = ANY($1::uuid[])',
        [keys],
      );
      expect(linked.rowCount).toBe(2);
      const calculation = recordDemand(fare, null, 'cache', {}, ids[0]);
      const response = await POST(
        request(ids[0], {
          analytics: false,
          revision: state.revision,
          version: settingsVersion,
        }),
      );
      await calculation;
      expect(response.status).toBe(200);
      const next = await response.json();
      expect(next.adsUntil).toEqual(state.adsUntil);
      expect(next.analyticsUntil).toBeNull();
      expect((await (await GET(request(ids[0]))).json()).analyticsUntil).toBeNull();
      const stale = await POST(request(ids[0], { choice: 'accepted', version: consentVersion }));
      expect(stale.status).toBe(409);
      const before = await pool.query('SELECT count(*) FROM price_checks WHERE history_key = $1', [
        keys[0],
      ]);
      await recordDemand(fare, null, 'cache', {}, ids[0]);
      const after = await pool.query('SELECT count(*) FROM price_checks WHERE history_key = $1', [
        keys[0],
      ]);
      expect(after.rows).toEqual(before.rows);
      const visible = await pool.query(
        'SELECT analytics_consents.id FROM price_checks JOIN analytics_consents USING (history_key) WHERE analytics_consents.id = ANY($1::uuid[]) AND revoked_at IS NULL',
        [ids],
      );
      expect(visible.rows).toEqual([{ id: ids[1] }]);
      const daily = await pool.query(
        "SELECT count FROM daily_checks WHERE origin_code='SVO' AND destination_code='AER' AND source='cache' AND outcome='unavailable'",
      );
      expect(daily.rowCount).toBeGreaterThan(0);
    } finally {
      await pool.end();
    }
  },
);

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'email withdrawal is limited to the verified grant without a browser code',
  async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const grants = await pool.query(
        "INSERT INTO analytics_consents (version, expires_at) SELECT $1, now() + interval '1 day' FROM generate_series(1,2) RETURNING id, history_key",
        [consentVersion],
      );
      const [first, second] = grants.rows;
      const read = async (id: string) =>
        (
          await GET(
            new NextRequest('https://app.checkbilet.ru/api/consent', {
              headers: { cookie: 'checkbilet-consent=' + id },
            }),
          )
        ).json();
      expect(await read(first.id)).not.toHaveProperty('withdrawalCode');
      const { withdrawVerifiedConsent } = await import('../src/lib/withdrawal.ts');
      expect(await withdrawVerifiedConsent(pool, randomUUID())).toBe(false);
      expect(await withdrawVerifiedConsent(pool, first.history_key)).toBe(true);
      expect(await withdrawVerifiedConsent(pool, first.history_key)).toBe(false);
      expect((await read(first.id)).analyticsUntil).toBeNull();
      expect((await read(second.id)).analyticsUntil).toBeTruthy();
    } finally {
      await pool.end();
    }
  },
);

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'history cleanup records each destruction once and retains the evidence for three years',
  async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const grant = await client.query(
        "INSERT INTO analytics_consents (version,expires_at,revoked_at) VALUES ('test',now()+interval '1 day',now()) RETURNING history_key",
      );
      const key = grant.rows[0].history_key;
      await client.query(
        "INSERT INTO price_checks (origin_code,destination_code,airline,departure_date,amount_rub,source,outcome,utm,history_key) VALUES ('SVO','AER','SU',current_date,1000,'check','advice','{}',$1)",
        [key],
      );
      const { cleanHistory, destructionDocuments } = await import('../src/lib/history-cleanup.ts');
      await client.query('SAVEPOINT cleanup_attempt');
      await client.query(
        'ALTER TABLE destruction_log ADD CONSTRAINT test_failure CHECK (false) NOT VALID',
      );
      await expect(cleanHistory(client)).rejects.toMatchObject({ code: '23514' });
      await client.query('ROLLBACK TO SAVEPOINT cleanup_attempt');
      expect(
        (await client.query('SELECT id FROM price_checks WHERE history_key=$1', [key])).rowCount,
      ).toBe(1);
      await cleanHistory(client);
      await cleanHistory(client);
      const deleted = await client.query('SELECT id FROM price_checks WHERE history_key=$1', [key]);
      expect(deleted.rowCount).toBe(0);
      const evidence = await client.query(
        "SELECT * FROM destruction_log WHERE subject_ref=$1 AND destroyed_at + interval '3 years' > now()",
        [key],
      );
      expect(evidence.rowCount).toBe(1);
      const { act, journal } = destructionDocuments(evidence.rows[0]);
      expect(act).toContain('Батов Игорь Николаевич');
      expect(act).toContain('Подпись');
      expect(journal).toContain('Отзыв согласия');
      expect(journal).not.toContain('SVO');
      const aged = await client.query(
        "INSERT INTO analytics_consents (version,expires_at) VALUES ('test', now()+interval '1 day') RETURNING history_key",
      );
      const agedKey = aged.rows[0].history_key;
      await client.query(
        "INSERT INTO price_checks (created_at,origin_code,destination_code,airline,departure_date,amount_rub,source,outcome,utm,history_key) VALUES (now()-interval '12 months','SVO','AER','SU',current_date,1000,'check','advice','{}',$1)",
        [agedKey],
      );
      await cleanHistory(client);
      const expired = await client.query(
        'SELECT reason FROM destruction_log WHERE subject_ref=$1',
        [agedKey],
      );
      expect(expired.rows).toEqual([{ reason: 'Истечение срока хранения' }]);
      await client.query(
        "UPDATE destruction_log SET destroyed_at=now()-interval '3 years 1 day' WHERE subject_ref=$1",
        [key],
      );
      await cleanHistory(client);
      expect(
        (await client.query('SELECT id FROM destruction_log WHERE subject_ref=$1', [key])).rowCount,
      ).toBe(0);
    } finally {
      await client.query('ROLLBACK');
      client.release();
      await pool.end();
    }
  },
);

test.runIf(process.env.DATABASE_URL?.endsWith('/checkbilet_test'))(
  'a SmartCaptcha consent receipt can be consumed only once and expires after fifteen minutes',
  async () => {
    const { registerCaptchaConsent, consumeCaptchaConsent } =
      await import('@/lib/captcha-consent-server');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const first = await registerCaptchaConsent();
      const second = await registerCaptchaConsent();
      const uses = await Promise.all([consumeCaptchaConsent(first), consumeCaptchaConsent(first)]);
      expect(uses.sort()).toEqual([false, true]);
      await pool.query(
        "UPDATE captcha_consents SET created_at=now()-interval '15 minutes' WHERE id=$1",
        [second],
      );
      expect(await consumeCaptchaConsent(second)).toBe(false);
    } finally {
      await pool.end();
    }
  },
);
