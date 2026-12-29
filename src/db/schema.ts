import {
  primaryKey,
  real,
  doublePrecision,
  index,
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  date,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { PriceCheckResult } from '@/lib/price-check';
import type { CheckedFare } from '@/lib/price-check-service';

export const tickets = pgTable('tickets', {
  id: serial('id').primaryKey(),
  originCode: text('origin_code').notNull(),
  destinationCode: text('destination_code').notNull(),
  departureDate: date('departure_date').notNull(),
  returnDate: date('return_date'),
  adults: integer('adults').notNull(),
  children: integer('children').notNull(),
  infants: integer('infants').notNull(),
  cabinClass: text('cabin_class').notNull(),
  currentPriceRub: integer('current_price_rub').notNull(),
  predictedPriceRub: integer('predicted_price_rub'),
  changePercent: integer('change_percent'),
  direction: text('direction'),
  advice: text('advice'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export type Ticket = typeof tickets.$inferSelect;

export const dailyEvents = pgTable(
  'daily_events',
  {
    day: date('day').notNull(),
    event: text('event').notNull(),
    count: integer('count').notNull(),
  },
  (table) => [primaryKey({ columns: [table.day, table.event] })],
);

export const dailyUtmOpenings = pgTable(
  'daily_utm_openings',
  {
    day: date('day').notNull(),
    utm: jsonb('utm').notNull(),
    count: integer('count').notNull(),
  },
  (table) => [primaryKey({ columns: [table.day, table.utm] })],
);

export const dailyChecks = pgTable(
  'daily_checks',
  {
    day: date('day').notNull(),
    originCode: text('origin_code').notNull(),
    destinationCode: text('destination_code').notNull(),
    source: text('source').notNull(),
    outcome: text('outcome').notNull(),
    count: integer('count').notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.day, table.originCode, table.destinationCode, table.source, table.outcome],
    }),
  ],
);

export const analyticsConsents = pgTable('analytics_consents', {
  id: uuid('id').primaryKey().defaultRandom(),
  historyKey: uuid('history_key').defaultRandom().notNull().unique(),
  version: text('version').notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  analyticsUntil: timestamp('analytics_until', { withTimezone: true }),
  adsUntil: timestamp('ads_until', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
});

export const sharedForecasts = pgTable('shared_forecasts', {
  id: uuid('id').primaryKey().defaultRandom(),
  fare: jsonb('fare').$type<CheckedFare>().notNull(),
  originalResult: jsonb('original_result').$type<PriceCheckResult>().notNull(),
  latestResult: jsonb('latest_result').$type<PriceCheckResult>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  sharedAt: timestamp('shared_at', { withTimezone: true }),
  refreshedAt: timestamp('refreshed_at', { withTimezone: true }),
  managedCleanup: boolean('managed_cleanup').notNull().default(true),
});
export const airhintUsage = pgTable(
  'airhint_usage',
  {
    client: text('client').notNull(),
    day: date('day').notNull(),
    attempts: integer('attempts').notNull(),
    managedCleanup: boolean('managed_cleanup').notNull().default(true),
  },
  (table) => [primaryKey({ columns: [table.client, table.day] })],
);
export const apiUsage = pgTable(
  'api_usage',
  {
    provider: text('provider').notNull(),
    period: date('period').notNull(),
    kind: text('kind').notNull(),
    total: integer('total').notNull(),
  },
  (table) => [primaryKey({ columns: [table.provider, table.period, table.kind] })],
);

export const apiAlerts = pgTable(
  'api_alerts',
  {
    provider: text('provider').notNull(),
    period: date('period').notNull(),
    kind: text('kind').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.provider, table.period, table.kind] })],
);

export const reportDays = pgTable('report_days', {
  day: date('day').primaryKey(),
  captcha: integer('captcha').notNull().default(0),
  captcha429: integer('captcha_429').notNull().default(0),
  sentAt: timestamp('sent_at', { withTimezone: true }),
});

export const monitorSamples = pgTable('monitor_samples', {
  minute: timestamp('minute', { withTimezone: true }).primaryKey(),
  healthy: boolean('healthy'),
  cpu: real('cpu'),
  ram: real('ram'),
  disk: real('disk'),
});

export const monitorRequests = pgTable(
  'monitor_requests',
  {
    id: serial('id').primaryKey(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull(),
    route: text('route').notNull(),
    status: integer('status').notNull(),
    duration: integer('duration').notNull(),
  },
  (table) => [index('monitor_requests_time').on(table.recordedAt)],
);

export const destructionLog = pgTable('destruction_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  subjectRef: uuid('subject_ref').notNull(),
  category: text('category').notNull(),
  reason: text('reason').notNull(),
  destroyedAt: timestamp('destroyed_at', { withTimezone: true }).defaultNow().notNull(),
});

export const priceChecks = pgTable(
  'price_checks',
  {
    id: serial('id').primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    originCode: text('origin_code').notNull(),
    destinationCode: text('destination_code').notNull(),
    airline: text('airline').notNull(),
    departureDate: date('departure_date').notNull(),
    returnDate: date('return_date'),
    amount: doublePrecision('amount_rub').notNull(),
    source: text('source').notNull(),
    outcome: text('outcome').notNull(),
    suggestion: text('suggestion'),
    probability: real('drop_probability'),
    minPrice: doublePrecision('min_price_rub'),
    maxPrice: doublePrecision('max_price_rub'),
    utm: jsonb('utm').notNull(),
    historyKey: uuid('history_key').references(() => analyticsConsents.historyKey),
  },
  (t) => [
    index('price_checks_created_at').on(t.createdAt),
    index('price_checks_history_key').on(t.historyKey),
  ],
);

export const apiCalls = pgTable(
  'api_calls',
  {
    id: serial('id').primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    provider: text('provider').notNull(),
    status: integer('http_status'),
    durationMs: integer('duration_ms'),
    outcome: text('outcome'),
    cost: real('cost'),
    currency: text('currency'),
  },
  (t) => [index('api_calls_created_at').on(t.createdAt)],
);

export const captchaConsents = pgTable('captcha_consents', {
  id: uuid('id').primaryKey().defaultRandom(),
  version: text('version').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  usedAt: timestamp('used_at', { withTimezone: true }),
});
