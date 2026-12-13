import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ipcMain } from 'electron';
import {
  COMPLETION_CHANNELS,
  EMPTY_COMPLETION_CONTEXT,
  EMPTY_DIR_ENTRIES,
  type CompletionContext,
  type DirEntriesResult
} from '../../shared/completionTypes';

/**
 * completion:context - verilen calisma dizini icin "proje farkindaligi" uretir:
 * package.json script'leri, Makefile hedefleri ve dizin/dosya adlari.
 *
 * completion:dirEntries - verilen calisma dizini ve goreli/mutlak hedef yol icin
 * alt klasor ve dosya listesini dondurur. Cok kademeli (cd dir/subdir/) tamamlama
 * icin kullanilir.
 *
 * Sonuclar dizin mtime'i ile onbelleklenir ve tum dosya islemleri asenkron yapilarak
 * ana surecin bloklanmasi onlenir.
 */

interface CacheEntry {
  signature: string;
  value: CompletionContext;
}

interface DirCacheEntry {
  signature: number;
  value: DirEntriesResult;
}

const contextCache = new Map<string, CacheEntry>();
const dirCache = new Map<string, DirCacheEntry>();
function cacheResult<T>(cache: Map<string, T>, key: string, value: T): void {
  cache.delete(key);
  if (cache.size >= 48) cache.delete(cache.keys().next().value!);
  cache.set(key, value);
}

async function safeMtime(target: string): Promise<number> {
  try {
    const stat = await fs.promises.stat(target);
    return stat.mtimeMs;
  } catch {
    return 0;
  }
}

async function resolvePathSafely(cwd: string | undefined, targetPath: string): Promise<string | null> {
  if (!targetPath && !cwd) return null;
  const raw = (targetPath || '').trim();

  let resolved: string;
  if (raw === '~' || raw.startsWith('~/') || raw.startsWith('~\\')) {
    resolved = path.join(os.homedir(), raw.slice(1));
  } else if (path.isAbsolute(raw)) {
    resolved = path.resolve(raw);
  } else {
    resolved = path.resolve(cwd && cwd.trim() ? cwd : os.homedir(), raw);
  }

  try {
    const stat = await fs.promises.stat(resolved);
    if (!stat.isDirectory()) return null;
    return resolved;
  } catch {
    return null;
  }
}

async function readScripts(cwd: string): Promise<string[]> {
  const pkgPath = path.join(cwd, 'package.json');
  try {
    const raw = await fs.promises.readFile(pkgPath, 'utf-8');
    const parsed = JSON.parse(raw) as { scripts?: Record<string, string> };
    if (!parsed.scripts) return [];
    return Object.keys(parsed.scripts).map((name) => `npm run ${name}`);
  } catch {
    return [];
  }
}

async function readMakeTargets(cwd: string): Promise<string[]> {
  const makefile = path.join(cwd, 'Makefile');
  try {
    const raw = await fs.promises.readFile(makefile, 'utf-8');
    const targets: string[] = [];
    for (const line of raw.split(/\r?\n/)) {
      const match = /^([A-Za-z0-9_.-]+)\s*:(?!=)/.exec(line);
      if (match && !targets.includes(match[1])) targets.push(`make ${match[1]}`);
    }
    return targets;
  } catch {
    return [];
  }
}

async function readEntries(cwd: string): Promise<{ directories: string[]; files: string[] }> {
  try {
    const entries = await fs.promises.readdir(cwd, { withFileTypes: true });
    const directories: string[] = [];
    const files: string[] = [];
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      if (entry.isDirectory()) directories.push(entry.name);
      else files.push(entry.name);
      if (directories.length + files.length > 500) break;
    }
    return { directories, files };
  } catch {
    return { directories: [], files: [] };
  }
}

async function buildContext(cwd: string): Promise<CompletionContext> {
  const [entries, scripts, makeTargets] = await Promise.all([
    readEntries(cwd),
    readScripts(cwd),
    readMakeTargets(cwd)
  ]);

  return {
    cwd,
    scripts,
    makeTargets,
    directories: entries.directories,
    files: entries.files
  };
}

export function registerCompletionHandlers(): void {
  ipcMain.handle(COMPLETION_CHANNELS.context, async (_event, cwd: unknown): Promise<CompletionContext> => {
    if (typeof cwd !== 'string' || cwd.trim() === '') return EMPTY_COMPLETION_CONTEXT;

    let resolved: string;
    try {
      resolved = path.resolve(cwd);
      const stat = await fs.promises.stat(resolved);
      if (!stat.isDirectory()) return EMPTY_COMPLETION_CONTEXT;
    } catch {
      return EMPTY_COMPLETION_CONTEXT;
    }

    const [cwdMtime, pkgMtime] = await Promise.all([
      safeMtime(resolved),
      safeMtime(path.join(resolved, 'package.json'))
    ]);
    const signature = `${cwdMtime}:${pkgMtime}`;
    const cached = contextCache.get(resolved);
    if (cached && cached.signature === signature) return cached.value;

    const value = await buildContext(resolved);
    cacheResult(contextCache, resolved, { signature, value });
    return value;
  });

  ipcMain.handle(
    COMPLETION_CHANNELS.dirEntries,
    async (_event, payload: { cwd?: string; targetPath: string }): Promise<DirEntriesResult> => {
      if (!payload || typeof payload.targetPath !== 'string') return EMPTY_DIR_ENTRIES;

      const resolved = await resolvePathSafely(payload.cwd, payload.targetPath);
      if (!resolved) return EMPTY_DIR_ENTRIES;

      const mtime = await safeMtime(resolved);
      const cached = dirCache.get(resolved);
      if (cached && cached.signature === mtime) return cached.value;

      const { directories, files } = await readEntries(resolved);
      const value: DirEntriesResult = {
        resolvedDir: resolved,
        directories,
        files
      };

      cacheResult(dirCache, resolved, { signature: mtime, value });
      return value;
    }
  );
}
