import { BrowserWindow, ipcMain } from 'electron';
import { HISTORY_CHANNELS, type HistoryChange } from '../../shared/historyTypes';
import type { HistoryStore } from '../history/historyStore';

export function registerHistoryHandlers(store: HistoryStore): void {
  const notify = (change: HistoryChange | null): void => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.webContents.isDestroyed()) win.webContents.send(HISTORY_CHANNELS.changed, change);
    }
  };

  ipcMain.handle(HISTORY_CHANNELS.list, () => {
    return store.list();
  });

  ipcMain.handle(
    HISTORY_CHANNELS.add,
    (
      _event,
      payload: { command: string; cwd?: string; durationMs?: number; exitCode?: number }
    ) => {
      const change = store.add(payload.command, payload.cwd, payload.durationMs, payload.exitCode);
      if (change) notify(change);
    }
  );

  ipcMain.handle(HISTORY_CHANNELS.clear, () => {
    const entries = store.clear();
    notify(null);
    return entries;
  });
}
