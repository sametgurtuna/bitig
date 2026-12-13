import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { HistoryChange, HistoryEntry } from '../../shared/historyTypes';

const MAX_HISTORY_ENTRIES = 5000;

/**
 * Hassas API anahtarlarini, token'lari ve parolalari gecmise kaydolmadan once maskeler.
 */
export function maskSecrets(input: string): string {
  let res = input;
  // GitHub PAT
  res = res.replace(/ghp_[a-zA-Z0-9]{36}/g, 'ghp_************************************');
  res = res.replace(/github_pat_[a-zA-Z0-9_]{82}/g, 'github_pat_**********************************************************************************');
  // OpenAI API Key
  res = res.replace(/sk-(?:proj-)?[a-zA-Z0-9_-]{20,}/g, (match) => match.slice(0, 5) + '****************');
  // AWS Access Key
  res = res.replace(/AKIA[0-9A-Z]{16}/g, 'AKIA****************');
  // Bearer token
  res = res.replace(/(bearer\s+)[a-zA-Z0-9_\-.]{20,}/gi, '$1****************');
  // Generic password in flags
  res = res.replace(/(--password|-p|password=)([\s=])([^\s&]+)/gi, '$1$2********');
  return res;
}

/**
 * Oturumlar arasi calistirilan komutlari kaydeden ve frecency (yenilik + siklik)
 * puanlamasiyla sunan gecmis magazasi.
 */
export class HistoryStore {
  private readonly filePath = path.join(app.getPath('userData'), 'history.json');
  private entries: HistoryEntry[] = [];
  private cachedSorted: HistoryEntry[] | null = null;
  private persistTimer: NodeJS.Timeout | null = null;
  private isPersisting = false;

  load(): void {
    this.entries = this.readFromDisk();
    this.cachedSorted = null;
  }

  list(): HistoryEntry[] {
    if (this.cachedSorted) return this.cachedSorted;

    // Frecency puanlamasina gore sirala: Yenilik (timestamp) + Kullanilma sikligi (count)
    this.cachedSorted = [...this.entries].sort((a, b) => {
      const scoreA = a.timestamp + a.count * 60_000;
      const scoreB = b.timestamp + b.count * 60_000;
      return scoreB - scoreA;
    });
    return this.cachedSorted;
  }

  add(command: string, cwd?: string, durationMs?: number, exitCode?: number): HistoryChange | undefined {
    const sanitized = maskSecrets(command.trim());
    if (!sanitized) return;

    const existingIndex = this.entries.findIndex((e) => e.command === sanitized);
    const now = Date.now();

    let entry = this.entries[existingIndex];
    if (entry) {
      entry.count += 1;
      entry.timestamp = now;
      if (cwd) entry.cwd = cwd;
      if (durationMs !== undefined) entry.lastDurationMs = durationMs;
      if (exitCode !== undefined) entry.exitCode = exitCode;
    } else {
      entry = {
        id: `h-${crypto.randomUUID().slice(0, 8)}`,
        command: sanitized,
        timestamp: now,
        count: 1,
        cwd,
        lastDurationMs: durationMs,
        exitCode
      };
      this.entries.push(entry);
    }

    const removedId = this.entries.length > MAX_HISTORY_ENTRIES ? this.entries.shift()?.id : undefined;
    this.cachedSorted = null;
    this.schedulePersist();
    return { entry, removedId };
  }

  clear(): HistoryEntry[] {
    this.entries = [];
    this.cachedSorted = [];
    this.schedulePersist(true);
    return [];
  }

  /** Uygulama kapanirken bekleyen veriyi senkron/guvenli diske yazar */
  flushSync(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.entries, null, 2), 'utf-8');
    } catch (error) {
      console.error(`[Bitig] history.json flushSync hatasi: ${String(error)}`);
    }
  }

  private readFromDisk(): HistoryEntry[] {
    try {
      if (!fs.existsSync(this.filePath)) {
        return [];
      }
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((e) => typeof e?.command === 'string').slice(-MAX_HISTORY_ENTRIES);
      }
      return [];
    } catch (error) {
      console.error(`[Bitig] history.json okunamadi: ${String(error)}`);
      return [];
    }
  }

  private schedulePersist(immediate = false): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }

    const doPersist = async (): Promise<void> => {
      if (this.isPersisting) {
        this.schedulePersist();
        return;
      }
      this.isPersisting = true;
      try {
        await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
        const json = JSON.stringify(this.entries, null, 2);
        await fs.promises.writeFile(this.filePath, json, 'utf-8');
      } catch (error) {
        console.error(`[Bitig] history.json asenkron kaydedilemedi: ${String(error)}`);
      } finally {
        this.isPersisting = false;
      }
    };

    if (immediate) {
      void doPersist();
    } else {
      this.persistTimer = setTimeout(() => {
        this.persistTimer = null;
        void doPersist();
      }, 500);
    }
  }
}
