import { spawn } from 'node:child_process';
const child = spawn(
  process.execPath,
  [
    '--import',
    './scripts/test-character.mjs',
    '--import',
    'tsx',
    '--test',
    'apps/server/test/mysql.test.ts',
    'apps/server/test/device-identity-mysql.test.ts',
    'apps/server/test/feed-mysql.test.ts',
    'apps/server/test/durable-tasks-mysql.test.ts',
    'apps/server/test/ai-mysql.test.ts',
    'apps/server/test/read-batches-mysql.test.ts',
    'apps/server/test/memories-mysql.test.ts',
    'apps/server/test/daily-mysql.test.ts',
    'apps/server/test/journal-mysql.test.ts',
    'apps/server/test/journal-replies-mysql.test.ts',
  ],
  { stdio: 'inherit', env: { ...process.env, TEST_MYSQL: '1' }, windowsHide: true },
);
child.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
