import { ipcMain } from 'electron';
import { UPDATER_CHANNELS } from '../../shared/updaterTypes';
import type { UpdaterManager } from '../updater/updaterManager';

export function registerUpdaterHandlers(manager: UpdaterManager): void {
  ipcMain.handle(UPDATER_CHANNELS.check, () => {
    return manager.check();
  });

  ipcMain.handle(UPDATER_CHANNELS.download, () => {
    return manager.download();
  });

  ipcMain.handle(UPDATER_CHANNELS.install, () => {
    manager.install();
  });

  ipcMain.handle(UPDATER_CHANNELS.getStatus, () => {
    return manager.getStatus();
  });
}
