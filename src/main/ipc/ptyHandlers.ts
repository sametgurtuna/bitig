import { ipcMain } from 'electron';
import { PTY_CHANNELS } from '../../shared/ptyTypes';
import type {
  PtyCreateOptions,
  PtyCreateResult,
  PtyDisposePayload,
  PtyResizePayload,
  PtyWritePayload
} from '../../shared/ptyTypes';
import type { PtyManager } from '../pty/ptyManager';
import type { SettingsStore } from '../settings/settingsStore';

/**
 * pty:* IPC kanallarini PtyManager'a baglar. Renderer -> main yonundeki
 * cagrilari dinler ve main -> renderer yonunde pty:data / pty:exit event'lerini gonderir.
 *
 * Handler'lar uygulama basina bir kez kaydedilir; hedef pencere her cagrida
 * `event.sender` uzerinden cozulur. Boylece birden fazla ana pencere ayni
 * kanallari paylasabilir (bkz. CLAUDE.md "Coklu Pencere").
 */
export function registerPtyHandlers(ptyManager: PtyManager, settingsStore: SettingsStore): void {
  ipcMain.handle(PTY_CHANNELS.create, (event, options: PtyCreateOptions): PtyCreateResult => {
    const sender = event.sender;
    const settings = settingsStore.get();
    const fallback = options.command?.trim() ? undefined :
      settings.profiles.find((p) => p.id === settings.defaultProfileId);
    const id = ptyManager.create(
      {
        cols: options.cols,
        rows: options.rows,
        command: fallback?.command ?? options.command,
        args: options.args ?? fallback?.args,
        cwd: options.cwd ?? fallback?.startingDirectory,
        ownerId: sender.id,
        shellIntegration: settings.terminal.shellIntegration !== false
      },
      (id, data) => {
        if (!sender.isDestroyed()) sender.send(PTY_CHANNELS.data, { id, data });
      },
      (id, exitCode) => {
        if (!sender.isDestroyed()) sender.send(PTY_CHANNELS.exit, { id, exitCode });
      }
    );
    return { id };
  });

  ipcMain.on(PTY_CHANNELS.ready, (event, id: string) => {
    ptyManager.ready(id, event.sender.id);
  });

  ipcMain.on(PTY_CHANNELS.ack, (event, id: string, count: number) => {
    ptyManager.acknowledge(id, count, event.sender.id);
  });

  ipcMain.on(PTY_CHANNELS.write, (event, payload: PtyWritePayload) => {
    ptyManager.write(payload.id, payload.data, event.sender.id);
  });

  ipcMain.on(PTY_CHANNELS.resize, (event, payload: PtyResizePayload) => {
    ptyManager.resize(payload.id, payload.cols, payload.rows, event.sender.id);
  });

  ipcMain.on(PTY_CHANNELS.dispose, (event, payload: PtyDisposePayload) => {
    ptyManager.dispose(payload.id, event.sender.id);
  });
}
