import {
  primaryKey,
  real,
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

export const sharedForecasts = pgTable('shared_forecasts', {
  id: uuid('id').primaryKey().defaultRandom(),
  fare: jsonb('fare').$type<CheckedFare>().notNull(),
  originalResult: jsonb('original_result').$type<PriceCheckResult>().notNull(),
  latestResult: jsonb('latest_result').$type<PriceCheckResult>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  sharedAt: timestamp('shared_at', { withTimezone: true }),
  refreshedAt: timestamp('refreshed_at', { withTimezone: true }),
});
export const airhintUsage = pgTable(
  'airhint_usage',
  {
    client: text('client').notNull(),
    day: date('day').notNull(),
    attempts: integer('attempts').notNull(),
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
