import { expect, test } from 'vitest';
import { mayLoadAnalytics } from '../src/lib/consent';

test('only an affirmative choice on the public app permits analytics', () => {
  for (const choice of [null, 'declined'] as const) {
    expect(mayLoadAnalytics('app.checkbilet.ru', choice)).toBe(false);
  }
  expect(mayLoadAnalytics('localhost', 'accepted')).toBe(false);
  expect(mayLoadAnalytics('app.checkbilet.ru', 'accepted')).toBe(true);
});
