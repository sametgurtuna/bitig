import type { HistoryEntry, HistoryChange } from '../../shared/historyTypes';

function normalizePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function indexEntry(entry: HistoryEntry) {
  return {
    key: entry.command.toLowerCase(),
    cwd: entry.cwd && normalizePath(entry.cwd),
    weight: 500 + Math.min(80, Math.log2(entry.count + 1) * 24) - (entry.exitCode ? 70 : 0),
    entry
  };
}

/** One sorted row per command. All matches for a prefix are contiguous. */
export class HistoryIndex {
  private rows: ReturnType<typeof indexEntry>[] = [];

  load(entries: HistoryEntry[]): void {
    this.rows = entries.map(indexEntry).sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  }

  apply(change: HistoryChange | null): void {
    if (!change) {
      this.rows = [];
      return;
    }
    if (change.removedId) {
      const removed = this.rows.findIndex(({ entry }) => entry.id === change.removedId);
      if (removed >= 0) this.rows.splice(removed, 1);
    }
    const row = indexEntry(change.entry);
    let i = this.lowerBound(row.key);
    while (this.rows[i]?.key === row.key) {
      if (this.rows[i].entry.id === row.entry.id) {
        this.rows[i] = row;
        return;
      }
      i++;
    }
    this.rows.splice(i, 0, row);
  }

  forPrefix(lower: string, cwd: string | undefined, add: (text: string, weight: number) => void): void {
    const now = Date.now();
    const directory = cwd && normalizePath(cwd);
    for (let i = this.lowerBound(lower); i < this.rows.length; i++) {
      const row = this.rows[i];
      if (!row.key.startsWith(lower)) break;
      const hours = (now - row.entry.timestamp) / 3_600_000;
      const recency = hours < 1 ? 140 : hours < 24 ? 100 : hours < 168 ? 55 : 15;
      const local = directory && directory === row.cwd ? 90 : 0;
      add(row.entry.command, row.weight + recency + local);
    }
  }

  private lowerBound(key: string): number {
    let low = 0;
    let high = this.rows.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (this.rows[mid].key < key) low = mid + 1;
      else high = mid;
    }
    return low;
  }
}

let shared: HistoryIndex | undefined;

export function sharedHistory(): HistoryIndex {
  if (shared) return shared;
  const index = shared = new HistoryIndex();
  // Subscribe before requesting the snapshot. Applying a change twice is idempotent.
  let pending: (HistoryChange | null)[] | undefined = [];
  window.bitig.history.onChanged((change) => {
    if (pending) pending.push(change);
    else index.apply(change);
  });
  void window.bitig.history.list().then((entries) => index.load(entries))
    .catch((error) => console.warn('[Bitig] History unavailable', error))
    .finally(() => {
      pending?.forEach((change) => index.apply(change));
      pending = undefined;
    });
  return index;
}
