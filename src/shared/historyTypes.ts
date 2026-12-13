export const HISTORY_CHANNELS = {
  list: 'history:list',
  add: 'history:add',
  clear: 'history:clear',
  changed: 'history:changed'
} as const;

export interface HistoryEntry {
  id: string;
  command: string;
  timestamp: number;
  count: number;
  cwd?: string;
  lastDurationMs?: number;
  exitCode?: number;
}

/** A null notification clears all suggestions in every open window. */
export interface HistoryChange {
  entry: HistoryEntry;
  removedId?: string;
}
