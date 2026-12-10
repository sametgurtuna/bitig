import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { ipcMain } from 'electron';
import { GIT_CHANNELS, type GitStatus } from '../../shared/gitTypes';

/**
 * git:status - verilen calisma dizini icin dal + kirli durumu.
 *
 * `git --no-optional-locks status --porcelain=v1 -b` ile tek cagride hem dal
 * (`## main...origin/main [ahead 1]`) hem degisiklik listesi alinir.
 * `--no-optional-locks` arka planda calisan bu sorgunun kullanicinin kendi git
 * komutlariyla index.lock icin yarismasini onler. Git kurulu degilse, dizin bir
 * depo degilse ya da sorgu zaman asimina ugrarsa `null` doner.
 *
 * Sonuclar kisa bir sure onbelleklenir ve ayni dizin icin es zamanli istekler
 * tek bir git prosesinde birlestirilir (durum cubugu her prompt'ta sorar).
 */

const CACHE_TTL_MS = 1500;
const TIMEOUT_MS = 2500;
const MAX_ENTRIES = 64;

const cache = new Map<string, { at: number; value: GitStatus | null }>();
const inflight = new Map<string, Promise<GitStatus | null>>();

export function parsePorcelainStatus(output: string): GitStatus | null {
  const lines = output.split(/\r?\n/);
  const header = lines[0];
  if (!header?.startsWith('## ')) return null;
  const info = header.slice(3);

  let branch = info;
  let detached = false;
  let ahead = 0;
  let behind = 0;

  if (info.startsWith('No commits yet on ')) {
    branch = info.slice('No commits yet on '.length);
  } else if (info.startsWith('HEAD (no branch)')) {
    detached = true;
    branch = 'HEAD';
  } else {
    const trackMatch = /\[(.+)\]$/.exec(info);
    if (trackMatch) {
      ahead = Number(/ahead (\d+)/.exec(trackMatch[1])?.[1] ?? 0);
      behind = Number(/behind (\d+)/.exec(trackMatch[1])?.[1] ?? 0);
    }
    branch = info.replace(/\s*\[.+\]$/, '').split('...')[0];
  }

  const dirty = lines.slice(1).some((line) => line.trim().length > 0);
  return { branch, detached, dirty, ahead, behind };
}

function runGitStatus(cwd: string): Promise<GitStatus | null> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['--no-optional-locks', 'status', '--porcelain=v1', '-b'],
      { cwd, timeout: TIMEOUT_MS, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          resolve(null);
          return;
        }
        resolve(parsePorcelainStatus(stdout));
      }
    );
  });
}

async function getGitStatus(cwd: string): Promise<GitStatus | null> {
  const cached = cache.get(cwd);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  const pending = inflight.get(cwd);
  if (pending) return pending;

  const promise = (async () => {
    try {
      const stat = await fs.stat(cwd);
      if (!stat.isDirectory()) return null;
    } catch {
      return null;
    }
    return runGitStatus(cwd);
  })();

  inflight.set(cwd, promise);
  try {
    const value = await promise;
    if (cache.size >= MAX_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(cwd, { at: Date.now(), value });
    return value;
  } finally {
    inflight.delete(cwd);
  }
}

export function registerGitHandlers(): void {
  ipcMain.handle(GIT_CHANNELS.status, async (_event, cwd: unknown) => {
    if (typeof cwd !== 'string' || cwd.length === 0) return null;
    return getGitStatus(cwd);
  });
}
