// Misst die Abdeckung von Logik- und Browser-Tests zusammen und bricht unter dem Mindestwert ab.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';

rmSync('coverage', { recursive: true, force: true });
const run = (cmd, args, env = {}) => { const { status } = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, ...env } }); if (status) process.exit(status); };
run(process.execPath, ['--test', 'test/unit/*.test.js'], { NODE_V8_COVERAGE: 'coverage/tmp' });
run(process.execPath, ['--test', '--test-concurrency=2', 'test/ui/*.test.js'], { UI_COVERAGE: 'coverage/tmp' });
run('npx', ['c8', 'report', '--temp-directory', 'coverage/tmp', '--all', '--src', 'www/js', '--include', 'www/js/**', '--reporter', 'text', '--reporter', 'html',
  '--check-coverage', '--lines', '95', '--statements', '95', '--functions', '95', '--branches', '90']);
