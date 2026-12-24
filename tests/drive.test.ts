import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';
import { driveScript } from '../src/lib/drive';

test('loads the project script only on the public app domain', () => {
  const scripts: HTMLScriptElement[] = [];
  const document = {
    createElement: () => ({ setAttribute: () => {} }),
    head: { appendChild: (script: HTMLScriptElement) => scripts.push(script) },
  };
  const run = (location: { hostname: string }) =>
    runInNewContext(driveScript, { location, document });
  run({ hostname: 'localhost' });
  run({ hostname: 'checkbilet.ru' });
  expect(scripts).toHaveLength(0);
  run({ hostname: 'app.checkbilet.ru' });
  expect(scripts).toHaveLength(1);
  expect(scripts[0].src).toBe('https://emrld.ltd/NjIxOTMy.js?t=621932');
  expect(scripts[0].async).toBe(true);
});
