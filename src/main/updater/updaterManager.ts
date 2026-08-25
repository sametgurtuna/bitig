import { autoUpdater } from 'electron-updater';
import { BrowserWindow, app } from 'electron';
import type { UpdateStatus } from '../../shared/updaterTypes';
import { UPDATER_CHANNELS } from '../../shared/updaterTypes';

export class UpdaterManager {
  private currentStatus: UpdateStatus = { status: 'idle' };

  constructor() {
    // Otomatik indirmeyi kapat; kullaniciya sorulsun
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    this.setupListeners();
  }

  private setStatus(status: UpdateStatus): void {
    this.currentStatus = status;
    this.broadcastStatus();
  }

  private broadcastStatus(): void {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send(UPDATER_CHANNELS.statusChanged, this.currentStatus);
      }
    }
  }

  private setupListeners(): void {
    autoUpdater.on('checking-for-update', () => {
      this.setStatus({ status: 'checking' });
    });

    autoUpdater.on('update-available', (info) => {
      this.setStatus({
        status: 'available',
        version: info.version,
        releaseNotes: typeof info.releaseNotes === 'string' ? info.releaseNotes : undefined
      });
    });

    autoUpdater.on('update-not-available', () => {
      this.setStatus({ status: 'not-available' });
    });

    autoUpdater.on('error', (err) => {
      this.setStatus({
        status: 'error',
        error: err?.message || 'Update check failed'
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      this.setStatus({
        status: 'downloading',
        progress: {
          bytesPerSecond: progress.bytesPerSecond,
          percent: Math.round(progress.percent),
          total: progress.total,
          transferred: progress.transferred
        }
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      this.setStatus({
        status: 'downloaded',
        version: info.version
      });
    });
  }

  async check(): Promise<UpdateStatus> {
    if (!app.isPackaged) {
      this.setStatus({
        status: 'not-available',
        error: 'Updates are disabled in development mode'
      });
      return this.currentStatus;
    }

    try {
      this.setStatus({ status: 'checking' });
      await autoUpdater.checkForUpdates();
    } catch (err: any) {
      this.setStatus({
        status: 'error',
        error: err?.message || 'Failed to check for updates'
      });
    }
    return this.currentStatus;
  }

  async download(): Promise<void> {
    if (!app.isPackaged) return;
    try {
      this.setStatus({ status: 'downloading' });
      await autoUpdater.downloadUpdate();
    } catch (err: any) {
      this.setStatus({
        status: 'error',
        error: err?.message || 'Failed to download update'
      });
    }
  }

  install(): void {
    if (this.currentStatus.status === 'downloaded') {
      autoUpdater.quitAndInstall(false, true);
    }
  }

  getStatus(): UpdateStatus {
    return this.currentStatus;
  }
}
