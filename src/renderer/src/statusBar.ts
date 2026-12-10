/**
 * Alt durum cubugu.
 *
 * Sol: kabuk profili · calisma dizini (tikla -> Explorer) · git dali (+ kirli
 * isareti, ileride/geride). Orta: dinlenen portlar, yayin modu. Sag: son
 * komutun sonucu (tik/carpi + sure), pane bilgisi (2+ pane'de), guncelleme,
 * eklenti widget'lari, Bilge.
 *
 * Tum metinler i18n'den gelir; renkler yalnizca tema token'larindan.
 */

import type { StatusBarWidgetContribution } from '../../shared/pluginTypes';
import type { GitStatus } from '../../shared/gitTypes';
import { icon } from './icons';
import { formatDuration, t } from './i18n';

export interface StatusBarCallbacks {
  onOpenPort: (port: number) => void;
  onToggleBroadcast: () => void;
  onOpenBilge: () => void;
}

export interface LastCommandInfo {
  command: string;
  durationMs: number;
  exitCode?: number;
}

/** `C:\Users\ad\projeler\bitig\src` -> `~\projeler\bitig\src`; cok uzunsa ortasi kisalir. */
export function shortenPath(fullPath: string): string {
  let display = fullPath.replace(/^[A-Za-z]:\\Users\\[^\\]+(?=\\|$)/i, '~');
  const sep = display.includes('\\') ? '\\' : '/';
  const parts = display.split(/[\\/]/).filter((p, i) => p !== '' || i === 0);
  if (parts.length > 4) {
    display = [parts[0], '\u2026', ...parts.slice(-2)].join(sep);
  }
  return display;
}

function item(tag: 'div' | 'button', className: string): HTMLElement {
  const el = document.createElement(tag);
  el.className = `status-bar-item ${className}`;
  if (el instanceof HTMLButtonElement) el.type = 'button';
  return el;
}

function iconSpan(name: string, className = 'status-icon'): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = className;
  span.innerHTML = icon(name);
  return span;
}

export class StatusBar {
  private readonly el: HTMLElement;
  private readonly profileEl: HTMLElement;
  private readonly profileNameEl: HTMLElement;
  private readonly cwdEl: HTMLButtonElement;
  private readonly cwdTextEl: HTMLElement;
  private readonly gitEl: HTMLElement;
  private readonly gitBranchEl: HTMLElement;
  private readonly gitSyncEl: HTMLElement;
  private readonly portsEl: HTMLElement;
  private readonly broadcastEl: HTMLButtonElement;
  private readonly lastCmdEl: HTMLElement;
  private readonly paneEl: HTMLElement;
  private readonly updateEl: HTMLButtonElement;
  private readonly pluginsEl: HTMLElement;

  private currentCwd: string | undefined;
  private gitRequestId = 0;

  constructor(
    private readonly container: HTMLElement,
    private readonly callbacks: StatusBarCallbacks
  ) {
    this.el = document.createElement('footer');
    this.el.id = 'status-bar';
    this.el.className = 'bitig-status-bar';

    // --- Sol ---
    this.profileEl = item('div', 'status-profile');
    this.profileEl.title = t('status.profile');
    this.profileNameEl = document.createElement('span');
    this.profileNameEl.className = 'status-text';
    this.profileEl.append(iconSpan('terminal', 'status-icon status-profile-icon'), this.profileNameEl);

    this.cwdEl = item('button', 'status-cwd hidden') as HTMLButtonElement;
    this.cwdTextEl = document.createElement('span');
    this.cwdTextEl.className = 'status-text';
    this.cwdEl.append(iconSpan('folder'), this.cwdTextEl);
    this.cwdEl.addEventListener('click', () => {
      if (this.currentCwd) void window.bitig.cockpit.openFolder(this.currentCwd);
    });

    this.gitEl = item('div', 'status-git hidden');
    this.gitBranchEl = document.createElement('span');
    this.gitBranchEl.className = 'status-text';
    this.gitSyncEl = document.createElement('span');
    this.gitSyncEl.className = 'status-git-sync';
    const dirtyDot = document.createElement('span');
    dirtyDot.className = 'status-git-dirty';
    this.gitEl.append(iconSpan('branch'), this.gitBranchEl, dirtyDot, this.gitSyncEl);

    const left = document.createElement('div');
    left.className = 'status-bar-left';
    left.append(this.profileEl, this.cwdEl, this.gitEl);

    // --- Orta ---
    this.portsEl = document.createElement('div');
    this.portsEl.className = 'status-bar-ports hidden';

    this.broadcastEl = item('button', 'status-broadcast hidden') as HTMLButtonElement;
    this.broadcastEl.title = t('status.broadcastTitle');
    const broadcastDot = document.createElement('span');
    broadcastDot.className = 'status-broadcast-dot';
    const broadcastText = document.createElement('span');
    broadcastText.textContent = t('status.broadcast');
    this.broadcastEl.append(broadcastDot, broadcastText);
    this.broadcastEl.addEventListener('click', () => this.callbacks.onToggleBroadcast());

    const center = document.createElement('div');
    center.className = 'status-bar-center';
    center.append(this.portsEl, this.broadcastEl);

    // --- Sag ---
    this.lastCmdEl = item('div', 'status-last hidden');
    this.paneEl = item('div', 'status-pane hidden');

    this.updateEl = item('button', 'status-update hidden') as HTMLButtonElement;
    this.updateEl.title = t('status.updateTitle');
    this.updateEl.addEventListener('click', () => window.bitig.updater.install());
    window.bitig.updater.onStatusChanged((status) => {
      if (status.status !== 'downloaded') return;
      this.updateEl.replaceChildren(iconSpan('refresh'));
      const text = document.createElement('span');
      text.textContent = t('status.updateReady', { version: status.version ?? '' });
      this.updateEl.appendChild(text);
      this.updateEl.classList.remove('hidden');
    });

    this.pluginsEl = document.createElement('div');
    this.pluginsEl.className = 'status-bar-plugins';

    const bilgeEl = item('button', 'status-bilge');
    bilgeEl.title = t('status.bilgeTitle');
    const bilgeText = document.createElement('span');
    bilgeText.textContent = t('status.bilge');
    bilgeEl.append(iconSpan('sparkle'), bilgeText);
    bilgeEl.addEventListener('click', () => this.callbacks.onOpenBilge());

    const right = document.createElement('div');
    right.className = 'status-bar-right';
    right.append(this.lastCmdEl, this.paneEl, this.updateEl, this.pluginsEl, bilgeEl);

    this.el.append(left, center, right);
    this.container.appendChild(this.el);

    // Kullanici editorde dosya degistirip geri donmus olabilir.
    window.addEventListener('focus', () => this.refreshGit());
  }

  updatePluginWidgets(widgets: StatusBarWidgetContribution[]): void {
    this.pluginsEl.replaceChildren();
    for (const w of widgets) {
      const widgetEl = item('div', 'status-plugin-widget');
      if (w.tooltip) widgetEl.title = w.tooltip;
      if (w.color) widgetEl.style.color = w.color;
      widgetEl.textContent = w.label;
      this.pluginsEl.appendChild(widgetEl);
    }
  }

  updateProfile(name: string, color?: string): void {
    this.profileNameEl.textContent = name;
    if (color) this.profileEl.style.setProperty('--status-profile-color', color);
    else this.profileEl.style.removeProperty('--status-profile-color');
  }

  /** Aktif pane'in calisma dizini; degistiyse git durumu yeniden sorulur. */
  updateCwd(cwd: string | undefined): void {
    if (cwd === this.currentCwd) return;
    this.currentCwd = cwd;
    this.cwdEl.classList.toggle('hidden', !cwd);
    if (cwd) {
      this.cwdTextEl.textContent = shortenPath(cwd);
      this.cwdEl.title = t('status.cwdOpen', { path: cwd });
    }
    this.refreshGit();
  }

  /** Git durumunu aktif dizin icin tazeler (komut bitince, pencere odaklaninca). */
  refreshGit(): void {
    const cwd = this.currentCwd;
    const requestId = ++this.gitRequestId;
    if (!cwd) {
      this.renderGit(null);
      return;
    }
    void window.bitig.git
      .status(cwd)
      .then((status) => {
        if (requestId === this.gitRequestId) this.renderGit(status);
      })
      .catch(() => {
        if (requestId === this.gitRequestId) this.renderGit(null);
      });
  }

  private renderGit(status: GitStatus | null): void {
    this.gitEl.classList.toggle('hidden', !status);
    if (!status) return;
    this.gitBranchEl.textContent = status.branch;
    this.gitEl.classList.toggle('is-dirty', status.dirty);

    const sync: string[] = [];
    if (status.ahead) sync.push(`\u2191${status.ahead}`);
    if (status.behind) sync.push(`\u2193${status.behind}`);
    this.gitSyncEl.textContent = sync.join(' ');

    const lines = [
      status.detached ? t('status.gitDetached') : t('status.gitBranch', { branch: status.branch }),
      status.dirty ? t('status.gitDirty') : t('status.gitClean')
    ];
    if (status.ahead) lines.push(t('status.gitAhead', { n: status.ahead }));
    if (status.behind) lines.push(t('status.gitBehind', { n: status.behind }));
    this.gitEl.title = lines.join('\n');
  }

  /** Aktif pane'de son biten komut; yoksa gizlenir. */
  updateLastCommand(info: LastCommandInfo | undefined): void {
    this.lastCmdEl.classList.toggle('hidden', !info);
    if (!info) return;

    const duration = formatDuration(info.durationMs);
    const failed = info.exitCode !== undefined && info.exitCode !== 0;
    const known = info.exitCode !== undefined;
    this.lastCmdEl.dataset.result = failed ? 'error' : known ? 'success' : 'unknown';

    const text = document.createElement('span');
    text.className = 'status-text';
    text.textContent = failed ? `${info.exitCode} \u00b7 ${duration}` : duration;
    this.lastCmdEl.replaceChildren(iconSpan(failed ? 'x' : known ? 'check' : 'clock'), text);

    this.lastCmdEl.title = failed
      ? t('status.lastFailed', { code: info.exitCode ?? '', duration, cmd: info.command })
      : known
        ? t('status.lastOk', { duration, cmd: info.command })
        : t('status.lastDone', { duration, cmd: info.command });
  }

  /** Pane gostergesi yalnizca bolunmus sekmede anlamli; tek pane'de gizlenir. */
  updatePanes(activePaneIndex: number, totalPanes: number, isZoomed = false): void {
    this.paneEl.classList.toggle('hidden', totalPanes < 2);
    if (totalPanes < 2) return;
    const params = { active: activePaneIndex + 1, total: totalPanes };
    const text = document.createElement('span');
    text.className = 'status-text';
    text.textContent = `${params.active}/${params.total}`;
    this.paneEl.replaceChildren(iconSpan(isZoomed ? 'expand' : 'splitH'), text);
    this.paneEl.title = isZoomed ? t('status.paneZoomed', params) : t('status.panes', params);
  }

  updatePorts(ports: number[]): void {
    this.portsEl.replaceChildren();
    this.portsEl.classList.toggle('hidden', ports.length === 0);
    for (const port of ports) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'status-port-badge';
      btn.title = t('tab.openPort', { url: `http://localhost:${port}` });
      const dot = document.createElement('span');
      dot.className = 'status-port-dot';
      const label = document.createElement('span');
      label.textContent = `:${port}`;
      btn.append(dot, label);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onOpenPort(port);
      });
      this.portsEl.appendChild(btn);
    }
  }

  updateBroadcast(isActive: boolean): void {
    this.broadcastEl.classList.toggle('hidden', !isActive);
  }

  setVisible(visible: boolean): void {
    this.el.classList.toggle('hidden', !visible);
  }
}
