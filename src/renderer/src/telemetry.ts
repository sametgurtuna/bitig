import type { BitigSettings } from '../../shared/settingsTypes';
import { formatDuration, t } from './i18n';

interface PendingCommand {
  command: string;
  startTime: number;
  timerId?: ReturnType<typeof setTimeout>;
}

export interface FinishedCommand {
  command: string;
  durationMs: number;
  /** Kabuk entegrasyonu (OSC 133;D) ya da proses cikisi biliniyorsa. */
  exitCode?: number;
}

type StartListener = (paneId: string, command: string) => void;
type FinishListener = (paneId: string, info: FinishedCommand) => void;

/** Cikti akisi bu kadar susunca komut bitti sayilir (yalnizca OSC 133 yoksa). */
const QUIET_FINISH_MS = 600;

/**
 * Komut sure telemetrisi ve arka plan bildirim kontrolcusu.
 *
 * Komutun bittigini iki yoldan anlar:
 * - Kesin: kabuk entegrasyonu OSC 133;D ile bildirir (cikis koduyla birlikte).
 *   Bir pane bu sinyali bir kez gonderdiyse o pane icin sezgi kapatilir.
 * - Sezgisel: OSC 133 yoksa (cmd) cikti akisi 600ms susunca.
 */
export class ExecutionTelemetry {
  private settings: BitigSettings | null = null;
  private readonly pendingCommands = new Map<string, PendingCommand>();
  private readonly inputBuffers = new Map<string, string>();
  /** OSC 133;D gonderen pane'ler; bunlarda sessizlik sezgisi kullanilmaz. */
  private readonly precisePanes = new Set<string>();
  private readonly startListeners = new Set<StartListener>();
  private readonly finishListeners = new Set<FinishListener>();
  /** Komutun calistirildigi dizini cozer; gecmise cwd ile kaydedilir. */
  private cwdResolver: ((paneId: string) => string | undefined) | null = null;

  constructor() {
    void window.bitig.settings.get().then((s) => {
      this.settings = s;
    });

    window.bitig.settings.onChanged((s) => {
      this.settings = s;
    });
  }

  /** TabStore acilista pane -> cwd cozucusunu baglar. */
  setCwdResolver(resolver: (paneId: string) => string | undefined): void {
    this.cwdResolver = resolver;
  }

  onCommandStart(listener: StartListener): () => void {
    this.startListeners.add(listener);
    return () => this.startListeners.delete(listener);
  }

  onCommandFinish(listener: FinishListener): () => void {
    this.finishListeners.add(listener);
    return () => this.finishListeners.delete(listener);
  }

  isRunning(paneId: string): boolean {
    return this.pendingCommands.has(paneId);
  }

  runningCommand(paneId: string): string | undefined {
    return this.pendingCommands.get(paneId)?.command;
  }

  /** Pane kapaninca tum izleme durumunu birakir. */
  clearPane(paneId: string): void {
    const pending = this.pendingCommands.get(paneId);
    if (pending?.timerId) clearTimeout(pending.timerId);
    this.pendingCommands.delete(paneId);
    this.inputBuffers.delete(paneId);
    this.precisePanes.delete(paneId);
  }

  /**
   * Terminale gonderilen karakterleri izler ve Enter'da komutu kaydeder.
   */
  handleTerminalInput(paneId: string, data: string): void {
    if (data === '\r' || data === '\n') {
      const trimmed = (this.inputBuffers.get(paneId) ?? '').trim();
      if (trimmed) {
        this.startCommand(paneId, trimmed);
      }
      this.inputBuffers.set(paneId, '');
    } else if (data === '\x7f' || data === '\b') {
      const curr = this.inputBuffers.get(paneId) ?? '';
      this.inputBuffers.set(paneId, curr.slice(0, -1));
    } else if (data === '\x03') {
      // Ctrl+C: yazilan satir iptal
      this.inputBuffers.set(paneId, '');
    } else {
      // Tek karakter ya da yapistirilan parca (bracketed paste isaretleri
      // ayiklanir). Kontrol dizileri (ok tuslari vb.) satira eklenmez.
      const text = data.replace(/\x1b\[20[01]~/g, '');
      if (text && !/[\x00-\x1f\x7f]/.test(text)) {
        this.inputBuffers.set(paneId, (this.inputBuffers.get(paneId) ?? '') + text);
      }
    }
  }

  /**
   * Programatik olarak bir komut calistirildiginda (Betik, Gecmis, Palet) baslatir.
   */
  startCommand(paneId: string, command: string): void {
    const trimmed = command.trim();
    if (!trimmed) return;

    // Onceki yarim kalan komut varsa bitir
    if (this.pendingCommands.has(paneId)) {
      this.finishCommand(paneId);
    }

    this.pendingCommands.set(paneId, {
      command: trimmed,
      startTime: Date.now()
    });
    for (const listener of this.startListeners) listener(paneId, trimmed);
  }

  /**
   * PTY ciktisi geldiginde komutun bittigini sezgisel olarak tespit eder.
   */
  handleTerminalOutput(paneId: string, _data: string): void {
    if (this.precisePanes.has(paneId)) return;
    const pending = this.pendingCommands.get(paneId);
    if (!pending) return;

    if (pending.timerId) {
      clearTimeout(pending.timerId);
    }
    pending.timerId = setTimeout(() => this.finishCommand(paneId), QUIET_FINISH_MS);
  }

  /** Kabuk OSC 133;D gonderdi: komut kesin olarak bitti. */
  handleShellCommandFinished(paneId: string, exitCode: number | undefined): void {
    this.precisePanes.add(paneId);
    this.finishCommand(paneId, exitCode);
  }

  finishCommand(paneId: string, exitCode?: number): void {
    const pending = this.pendingCommands.get(paneId);
    if (!pending) return;

    this.pendingCommands.delete(paneId);
    if (pending.timerId) {
      clearTimeout(pending.timerId);
    }

    const durationMs = Date.now() - pending.startTime;
    const cmd = pending.command;

    void window.bitig.history.add({
      command: cmd,
      cwd: this.cwdResolver?.(paneId),
      durationMs,
      exitCode
    });

    const info: FinishedCommand = { command: cmd, durationMs, exitCode };
    for (const listener of this.finishListeners) listener(paneId, info);

    this.maybeNotify(info);
  }

  /** Uzun suren komut arka planda bittiyse Windows bildirimi gonderir. */
  private maybeNotify(info: FinishedCommand): void {
    const telemetrySettings = this.settings?.telemetry;
    const enableNotifications = telemetrySettings?.enableNotifications ?? true;
    const thresholdMs = telemetrySettings?.notificationThresholdMs ?? 5000;
    if (!enableNotifications || info.durationMs < thresholdMs) return;
    if (!document.hidden && document.hasFocus()) return;

    const failed = info.exitCode !== undefined && info.exitCode !== 0;
    const cmd = info.command.length > 40 ? info.command.slice(0, 37) + '...' : info.command;
    window.bitig.windowControls.notify({
      title: failed
        ? t('telemetry.notifyFailed', { code: String(info.exitCode) })
        : t('telemetry.notifyFinished'),
      body: `"${cmd}" · ${formatDuration(info.durationMs)}`
    });
  }
}
