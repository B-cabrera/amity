// Expo Router writes its typed routes only while the dev server runs, so typecheck starts one briefly.
import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const TYPES_FILE = new URL('../.expo/types/router.d.ts', import.meta.url);
const TIMEOUT_MS = 60_000;

const modifiedAt = () => {
  try {
    return statSync(TYPES_FILE).mtimeMs;
  } catch {
    return 0;
  }
};

const before = modifiedAt();
const server = spawn('expo', ['start', '--port', '0'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, CI: '1' },
  stdio: 'ignore',
  detached: true,
});

const deadline = Date.now() + TIMEOUT_MS;
while (modifiedAt() === before && Date.now() < deadline) await sleep(250);

process.kill(-server.pid);

if (modifiedAt() === before) {
  console.error('Timed out waiting for Expo to generate typed routes.');
  process.exit(1);
}
