// Dev runner: Vite dev server for the UI + esbuild watch for main/preload + Electron.
import { createServer } from 'vite';
import { context } from 'esbuild';
import { spawn } from 'node:child_process';
import electronPath from 'electron';
import { mainBuildOptions } from './main-build-options.mjs';

const server = await createServer({ configFile: 'vite.config.ts' });
await server.listen();
const url = server.resolvedUrls.local[0];

let child = null;
const startElectron = () => {
  if (child) {
    child.removeAllListeners('exit');
    child.kill();
  }
  child = spawn(electronPath, ['.', '--data-dir=.e2e-data/dev'], {
    stdio: 'inherit',
    env: { ...process.env, KAIRO_DEV_URL: url },
  });
  child.on('exit', () => process.exit(0));
};

const ctx = await context({
  ...mainBuildOptions,
  plugins: [{ name: 'restart', setup: (b) => b.onEnd((r) => { if (!r.errors.length) startElectron(); }) }],
});
await ctx.watch();
