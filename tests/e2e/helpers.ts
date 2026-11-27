// Shared helpers for driving Kairo with Playwright's Electron support.
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../..');

/**
 * Which build to test:
 *  - default: the packaged app in release/win-unpacked/Kairo.exe
 *  - KAIRO_EXE=<path>: any Kairo.exe (e.g. the installed copy)
 *  - KAIRO_EXE=dev: the unpackaged build (dist/) run with the local Electron
 */
export function target(): { executablePath: string; baseArgs: string[] } {
  const env = process.env.KAIRO_EXE;
  if (env === 'dev') {
    const exe = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
    return { executablePath: exe, baseArgs: [ROOT] };
  }
  return { executablePath: env || path.join(ROOT, 'release', 'win-unpacked', 'Kairo.exe'), baseArgs: [] };
}

export function tempDataDir(name: string): string {
  const dir = path.join(os.tmpdir(), 'kairo-e2e', `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export interface Launched {
  app: ElectronApplication;
  page: Page;
}

export async function launch(dataDir: string, extraArgs: string[] = []): Promise<Launched> {
  const t = target();
  const app = await electron.launch({
    executablePath: t.executablePath,
    args: [...t.baseArgs, '--e2e', `--data-dir=${dataDir}`, ...extraArgs],
    timeout: 60_000,
  });
  const page = await app.firstWindow();
  await page.waitForSelector('[data-testid="today"]', { timeout: 30_000 });
  return { app, page };
}

export async function quit(app: ElectronApplication) {
  await app.evaluate(() => (globalThis as any).__kairo.quit()).catch(() => undefined);
  await app.close().catch(() => undefined);
}

export async function setWindowSize(app: ElectronApplication, width: number, height: number) {
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      const win = BrowserWindow.getAllWindows()[0];
      if (win.isMaximized()) win.unmaximize();
      win.setContentSize(w, h);
      win.center();
    },
    [width, height] as const,
  );
}

export async function nav(page: Page, label: string) {
  await page.getByRole('navigation').getByRole('button', { name: label, exact: true }).click();
}
