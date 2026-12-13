import os from 'node:os';
import { randomUUID } from 'node:crypto';
import * as pty from 'node-pty';
import type { IPty } from 'node-pty';
import { applyShellIntegration } from './shellIntegration';

// Measured in UTF-16 code units on both sides of IPC. Include queued IPC and
// unparsed xterm writes so a slow or minimized renderer cannot grow unbounded.
const HIGH_WATER = 256 * 1024;
const LOW_WATER = 64 * 1024;
const BATCH_SIZE = 32 * 1024;

interface PtySession {
  id: string;
  ready: boolean;
  paused: boolean;
  outstanding: number;
  pending: string;
  timer?: NodeJS.Timeout;
  exitCode?: number;
  onData: (id: string, data: string) => void;
  onExit: (id: string, exitCode: number) => void;
  process: IPty;
  /** Bu oturumu acan pencerenin webContents.id'si; pencere kapaninca
   *  yalnizca o pencereye ait PTY'ler oldurulur (coklu pencere destegi). */
  ownerId: number;
}

export interface PtyCreateArgs {
  cols: number;
  rows: number;
  command?: string;
  args?: string[];
  cwd?: string;
  ownerId: number;
  /** Kabuk entegrasyonu (OSC 7 ile canli CWD yayini) enjekte edilsin mi? */
  shellIntegration?: boolean;
}

/**
 * Aktif PTY (proses) instance'larini id -> IPty eslemesiyle tutan yonetici.
 * Her sekme/pane bir PTY'ye karsilik gelir; her oturum onu acan pencereye
 * (ownerId) baglidir.
 */
export class PtyManager {
  private readonly sessions = new Map<string, PtySession>();

  create(
    options: PtyCreateArgs,
    onData: PtySession['onData'],
    onExit: PtySession['onExit']
  ): string {
    const id = randomUUID();
    const shell = options.command && options.command.trim() !== '' ? options.command : this.resolveShell();
    const spawnArgs = Array.isArray(options.args) ? options.args : [];
    const resolvedCwd = this.resolveCwd(options.cwd);
    const baseEnv = process.env as Record<string, string>;

    const integrated =
      options.shellIntegration === false
        ? { args: spawnArgs, env: baseEnv }
        : applyShellIntegration(shell, spawnArgs, baseEnv);

    const shellProcess = pty.spawn(shell, integrated.args, {
      name: 'xterm-256color',
      cols: options.cols,
      rows: options.rows,
      cwd: resolvedCwd,
      env: integrated.env
    });

    const session: PtySession = {
      id, process: shellProcess, ownerId: options.ownerId, onData, onExit,
      ready: false, paused: false, outstanding: 0, pending: ''
    };
    this.sessions.set(id, session);
    shellProcess.onData((data) => {
      if (!this.sessions.has(id)) return;
      session.pending += data;
      session.outstanding += data.length;
      if (!session.paused && session.outstanding >= HIGH_WATER) {
        session.paused = true;
        shellProcess.pause();
      }
      if (!session.ready) return;
      if (session.pending.length >= BATCH_SIZE) this.flush(session);
      else session.timer ??= setTimeout(() => this.flush(session), 3);
    });
    shellProcess.onExit(({ exitCode }) => {
      if (!this.sessions.has(id)) return;
      session.exitCode = exitCode ?? 0;
      this.flush(session);
    });
    return id;
  }

  private flush(session: PtySession): void {
    if (!session.ready) return;
    if (session.timer) clearTimeout(session.timer);
    session.timer = undefined;
    if (session.pending) {
      session.onData(session.id, session.pending);
      session.pending = '';
    }
    if (session.exitCode !== undefined) {
      this.sessions.delete(session.id);
      session.onExit(session.id, session.exitCode);
    }
  }

  // Restoring a split layout may take several IPC round trips. Hold the
  // initial prompt until the renderer has mapped this PTY to its pane.
  ready(id: string, ownerId: number): void {
    const session = this.sessions.get(id);
    if (!session || session.ownerId !== ownerId) return;
    session.ready = true;
    this.flush(session);
  }

  acknowledge(id: string, count: number, ownerId: number): void {
    const session = this.sessions.get(id);
    if (!session || session.ownerId !== ownerId || !Number.isSafeInteger(count) || count <= 0) return;
    session.outstanding = Math.max(0, session.outstanding - count);
    if (session.paused && session.outstanding <= LOW_WATER) {
      session.paused = false;
      session.process.resume();
    }
  }

  write(id: string, data: string, ownerId: number): void {
    const session = this.sessions.get(id);
    if (session?.ownerId === ownerId && session.exitCode === undefined) session.process.write(data);
  }

  resize(id: string, cols: number, rows: number, ownerId: number): void {
    if (cols <= 0 || rows <= 0) return;
    const session = this.sessions.get(id);
    if (session?.ownerId !== ownerId || session.exitCode !== undefined) return;
    try {
      session.process.resize(cols, rows);
    } catch (error) {
      // ConPTY may already have exited while node-pty drains the final output.
      console.warn('[Bitig] Unable to resize terminal', error);
    }
  }

  dispose(id: string, ownerId?: number): void {
    const session = this.sessions.get(id);
    if (!session || (ownerId !== undefined && session.ownerId !== ownerId)) return;
    this.sessions.delete(id);
    if (session.timer) clearTimeout(session.timer);
    try {
      if (session.paused) session.process.resume();
      session.process.kill();
    } catch {
      // The process may have already exited.
    }
  }

  /** Belirtilen pencereye ait tum PTY'leri sonlandirir. */
  disposeByOwner(ownerId: number): void {
    for (const [id, session] of Array.from(this.sessions.entries())) {
      if (session.ownerId === ownerId) this.dispose(id);
    }
  }

  disposeAll(): void {
    const ids = Array.from(this.sessions.keys());
    for (const id of ids) {
      this.dispose(id);
    }
  }

  private resolveShell(): string {
    return 'powershell.exe';
  }

  private resolveCwd(cwd?: string): string {
    if (!cwd || cwd.trim() === '') return os.homedir();
    if (cwd === '~' || cwd === '%USERPROFILE%') return os.homedir();
    let expanded = cwd.replace(/%([^%]+)%/g, (_, n) => process.env[n] || '');
    return expanded || os.homedir();
  }
}
