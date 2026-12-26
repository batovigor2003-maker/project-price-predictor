import { expect, test } from 'vitest';
import { mayLoadAnalytics } from '../src/lib/consent';

test('only an affirmative choice on the public app permits analytics', () => {
  for (const choice of [null, 'declined'] as const) {
    expect(mayLoadAnalytics('app.checkbilet.ru', choice)).toBe(false);
  }
  expect(mayLoadAnalytics('localhost', 'accepted')).toBe(false);
  expect(mayLoadAnalytics('app.checkbilet.ru', 'accepted')).toBe(true);
});

import { permissions, consentVersion, settingsVersion, mayLoadAds } from '../src/lib/consent';

test('legacy grants keep their original deadline, expired and revoked grants give no permissions', () => {
  const expiresAt = new Date('2027-01-01');
  const grant = {
    version: consentVersion,
    expiresAt,
    analyticsUntil: null,
    adsUntil: null,
    revokedAt: null,
  };
  expect(permissions(grant, new Date('2026-12-27'))).toEqual({
    analyticsUntil: expiresAt,
    adsUntil: expiresAt,
  });
  expect(permissions(grant, expiresAt)).toBeNull();
  expect(permissions({ ...grant, revokedAt: new Date() }, new Date('2026-12-27'))).toBeNull();
  expect(
    permissions(
      { ...grant, version: settingsVersion, adsUntil: expiresAt },
      new Date('2026-12-27'),
    ),
  ).toEqual({ analyticsUntil: null, adsUntil: expiresAt, separate: true });
});

test.each([
  [false, false],
  [false, true],
  [true, false],
  [true, true],
])('independent analytics %s and ads %s', (analytics, ads) => {
  expect(mayLoadAnalytics('app.checkbilet.ru', analytics ? 'accepted' : 'declined')).toBe(
    analytics,
  );
  expect(mayLoadAds('app.checkbilet.ru', ads, false)).toBe(false);
  expect(mayLoadAds('app.checkbilet.ru', ads, true)).toBe(ads);
});
