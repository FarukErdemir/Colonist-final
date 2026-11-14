import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Doğrudan node ile çalıştır: `npm run dev` sarmalayıcıları (cmd /c) Ctrl+C'de yetim kalıyordu.
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const run = (entry, args, cwd) =>
  spawn(process.execPath, [at(entry), ...args], { cwd: at(cwd), stdio: 'inherit' });

const procs = [
  run('../node_modules/tsx/dist/cli.mjs', ['watch', 'src/index.ts'], '../server'),
  run('../node_modules/vite/bin/vite.js', [], '../client'),
];

const stop = () => {
  for (const p of procs) p.kill();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
