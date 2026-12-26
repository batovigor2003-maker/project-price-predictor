import { randomBytes, randomUUID } from 'node:crypto';
import { linkSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function publishKey(path: string) {
  const temporary = path + '.' + randomUUID();
  writeFileSync(temporary, randomBytes(32), { flag: 'wx', mode: 0o600 });
  try {
    // Publish a complete key without replacing a concurrent writer's key.
    linkSync(temporary, path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  } finally {
    unlinkSync(temporary);
  }
}

export function loadLimitKey() {
  const directory =
    process.env.AIRHINT_LIMIT_KEY_DIR || join(homedir(), '.local', 'share', 'checkbilet');
  const path = join(directory, 'daily-limit.key');
  let key: Buffer;
  try {
    key = readFileSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    publishKey(path);
    key = readFileSync(path);
  }
  if (key.length !== 32) throw new Error('Invalid AirHint limit key');
  return key;
}
