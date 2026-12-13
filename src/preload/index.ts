import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { PTY_CHANNELS } from '../shared/ptyTypes';
import type {
  PtyCreateOptions,
  PtyCreateResult,
  PtyDataEvent,
  PtyExitEvent
} from '../shared/ptyTypes';
import { WINDOW_CHANNELS, type WindowMaximizeChangeEvent, type WindowNotifyPayload } from '../shared/windowTypes';
import { THEME_CHANNELS } from '../shared/themeTypes';
import type { BitigTheme } from '../shared/themeTypes';
import { SETTINGS_CHANNELS } from '../shared/settingsTypes';
import type { BitigSettings, BitigSettingsPatch } from '../shared/settingsTypes';
import { FONT_CHANNELS } from '../shared/fontTypes';
import { SNIPPET_CHANNELS, type BitigSnippet } from '../shared/snippetTypes';
import { HISTORY_CHANNELS, type HistoryChange, type HistoryEntry } from '../shared/historyTypes';
import { COCKPIT_CHANNELS } from '../shared/cockpitTypes';
import { COMPLETION_CHANNELS, type CompletionContext, type DirEntriesResult } from '../shared/completionTypes';
import { GIT_CHANNELS, type GitStatus } from '../shared/gitTypes';
import { QUAKE_CHANNELS } from '../shared/quakeTypes';
import {
  AI_CHANNELS,
  type AiPromptRequest,
  type AiPromptResponse,
  type AiExplainErrorRequest
} from '../shared/aiTypes';
import {
  PLUGIN_CHANNELS,
  type PluginState,
  type PluginContributions
} from '../shared/pluginTypes';
import {
  WORKSPACE_CHANNELS,
  type BitigWorkspace
} from '../shared/workspaceTypes';
import {
  UPDATER_CHANNELS,
  type UpdateStatus
} from '../shared/updaterTypes';

// nodeIntegration kapali, contextIsolation acik: renderer'a sadece bu daralmis
// API yuzeyi contextBridge ile sunulur, dogrudan Node/Electron erisimi verilmez.
const ptyApi = {
  ready: (id: string): void => ipcRenderer.send(PTY_CHANNELS.ready, id),
  acknowledge: (id: string, count: number): void => ipcRenderer.send(PTY_CHANNELS.ack, id, count),
  filePath: (file: File): string => webUtils.getPathForFile(file),
  create: (options: PtyCreateOptions): Promise<PtyCreateResult> =>
    ipcRenderer.invoke(PTY_CHANNELS.create, options),

  write: (id: string, data: string): void => {
    ipcRenderer.send(PTY_CHANNELS.write, { id, data });
  },

  resize: (id: string, cols: number, rows: number): void => {
    ipcRenderer.send(PTY_CHANNELS.resize, { id, cols, rows });
  },

  dispose: (id: string): void => {
    ipcRenderer.send(PTY_CHANNELS.dispose, { id });
  },

  onData: (listener: (event: PtyDataEvent) => void): (() => void) => {
    const subscription = (_event: Electron.IpcRendererEvent, payload: PtyDataEvent): void =>
      listener(payload);
    ipcRenderer.on(PTY_CHANNELS.data, subscription);
    return () => void ipcRenderer.removeListener(PTY_CHANNELS.data, subscription);
  },

  onExit: (listener: (event: PtyExitEvent) => void): (() => void) => {
    const subscription = (_event: Electron.IpcRendererEvent, payload: PtyExitEvent): void =>
      listener(payload);
    ipcRenderer.on(PTY_CHANNELS.exit, subscription);
    return () => void ipcRenderer.removeListener(PTY_CHANNELS.exit, subscription);
  }
};

const windowApi = {
  minimize: (): void => {
    ipcRenderer.send(WINDOW_CHANNELS.minimize);
  },

  toggleMaximize: (): void => {
    ipcRenderer.send(WINDOW_CHANNELS.toggleMaximize);
  },

  close: (): void => {
    ipcRenderer.send(WINDOW_CHANNELS.close);
  },

  isMaximized: (): Promise<boolean> => ipcRenderer.invoke(WINDOW_CHANNELS.isMaximized),

  /** package.json surumu (app.getVersion). */
  appVersion: (): Promise<string> => ipcRenderer.invoke(WINDOW_CHANNELS.appVersion),

  /** Tamamen bagimsiz yeni bir Bitig penceresi acar. */
  newWindow: (): void => {
    ipcRenderer.send(WINDOW_CHANNELS.newWindow);
  },

  notify: (payload: WindowNotifyPayload): void => {
    ipcRenderer.send(WINDOW_CHANNELS.notify, payload);
  },

  onMaximizeChange: (listener: (event: WindowMaximizeChangeEvent) => void): (() => void) => {
    const subscription = (
      _event: Electron.IpcRendererEvent,
      payload: WindowMaximizeChangeEvent
    ): void => listener(payload);
    ipcRenderer.on(WINDOW_CHANNELS.maximizeChange, subscription);
    return () => void ipcRenderer.removeListener(WINDOW_CHANNELS.maximizeChange, subscription);
  }
};

const themeApi = {
  list: (): Promise<BitigTheme[]> => ipcRenderer.invoke(THEME_CHANNELS.list),

  onListChanged: (listener: () => void): (() => void) => {
    const subscription = (): void => listener();
    ipcRenderer.on(THEME_CHANNELS.listChanged, subscription);
    return () => void ipcRenderer.removeListener(THEME_CHANNELS.listChanged, subscription);
  }
};

const settingsApi = {
  refreshProfiles: (): Promise<void> => ipcRenderer.invoke(SETTINGS_CHANNELS.refreshProfiles),
  get: (): Promise<BitigSettings> => ipcRenderer.invoke(SETTINGS_CHANNELS.get),

  set: (patch: BitigSettingsPatch): void => {
    ipcRenderer.send(SETTINGS_CHANNELS.set, patch);
  },

  readBackgroundImage: (): Promise<string | null> =>
    ipcRenderer.invoke(SETTINGS_CHANNELS.readBackgroundImage),

  pickBackgroundImage: (): Promise<string | null> =>
    ipcRenderer.invoke(SETTINGS_CHANNELS.pickBackgroundImage),

  reset: (): void => {
    ipcRenderer.send(SETTINGS_CHANNELS.reset);
  },

  onChanged: (listener: (settings: BitigSettings) => void): (() => void) => {
    const subscription = (_event: Electron.IpcRendererEvent, settings: BitigSettings): void =>
      listener(settings);
    ipcRenderer.on(SETTINGS_CHANNELS.changed, subscription);
    return () => void ipcRenderer.removeListener(SETTINGS_CHANNELS.changed, subscription);
  }
};

const fontsApi = {
  list: (): Promise<string[]> => ipcRenderer.invoke(FONT_CHANNELS.list)
};

const snippetsApi = {
  list: (): Promise<BitigSnippet[]> => ipcRenderer.invoke(SNIPPET_CHANNELS.list),
  save: (snippet: BitigSnippet): Promise<BitigSnippet[]> =>
    ipcRenderer.invoke(SNIPPET_CHANNELS.save, snippet),
  delete: (id: string): Promise<BitigSnippet[]> =>
    ipcRenderer.invoke(SNIPPET_CHANNELS.delete, id),
  reset: (): Promise<BitigSnippet[]> => ipcRenderer.invoke(SNIPPET_CHANNELS.reset)
};

const historyApi = {
  list: (): Promise<HistoryEntry[]> => ipcRenderer.invoke(HISTORY_CHANNELS.list),
  add: (payload: { command: string; cwd?: string; durationMs?: number; exitCode?: number }): Promise<void> =>
    ipcRenderer.invoke(HISTORY_CHANNELS.add, payload),
  clear: (): Promise<HistoryEntry[]> => ipcRenderer.invoke(HISTORY_CHANNELS.clear),
  onChanged: (listener: (change: HistoryChange | null) => void): (() => void) => {
    const subscription = (_event: Electron.IpcRendererEvent, change: HistoryChange | null): void => listener(change);
    ipcRenderer.on(HISTORY_CHANNELS.changed, subscription);
    return () => void ipcRenderer.removeListener(HISTORY_CHANNELS.changed, subscription);
  }
};

const cockpitApi = {
  openUrl: (url: string): Promise<boolean> => ipcRenderer.invoke(COCKPIT_CHANNELS.openUrl, url),
  openFile: (payload: { filePath: string; line?: number; column?: number }): Promise<boolean> =>
    ipcRenderer.invoke(COCKPIT_CHANNELS.openFile, payload),
  /** Var olan bir klasoru Explorer'da acar (dosya yollari reddedilir). */
  openFolder: (dirPath: string): Promise<boolean> => ipcRenderer.invoke(COCKPIT_CHANNELS.openFolder, dirPath)
};

const gitApi = {
  /** Calisma dizininin git dali ve kirli durumu; depo degilse null. */
  status: (cwd: string): Promise<GitStatus | null> => ipcRenderer.invoke(GIT_CHANNELS.status, cwd)
};

const completionApi = {
  /** Verilen calisma dizini icin proje farkindalikli tamamlama baglami. */
  context: (cwd: string): Promise<CompletionContext> =>
    ipcRenderer.invoke(COMPLETION_CHANNELS.context, cwd),
  /** Verilen calisma dizini ve hedef yol icin alt dizin ve dosya listesi. */
  dirEntries: (cwd: string | undefined, targetPath: string): Promise<DirEntriesResult> =>
    ipcRenderer.invoke(COMPLETION_CHANNELS.dirEntries, { cwd, targetPath })
};

const quakeApi = {
  /** Quake HUD penceresini goster/gizle. Yeni gorünürlük durumunu (boolean) doner. */
  toggle: (): Promise<boolean> => ipcRenderer.invoke(QUAKE_CHANNELS.toggle),
  /** Global kisayolu guncelle. Kayit basarili ise true doner. */
  setHotkey: (hotkey: string): Promise<boolean> =>
    ipcRenderer.invoke(QUAKE_CHANNELS.setHotkey, hotkey)
};

const aiApi = {
  prompt: (request: AiPromptRequest): Promise<AiPromptResponse> =>
    ipcRenderer.invoke(AI_CHANNELS.prompt, request),
  explainError: (request: AiExplainErrorRequest): Promise<AiPromptResponse> =>
    ipcRenderer.invoke(AI_CHANNELS.explainError, request),
  testConnection: (): Promise<{ success: boolean; message: string }> =>
    ipcRenderer.invoke(AI_CHANNELS.testConnection)
};

const pluginsApi = {
  list: (): Promise<PluginState[]> => ipcRenderer.invoke(PLUGIN_CHANNELS.list),
  getContributions: (): Promise<PluginContributions> =>
    ipcRenderer.invoke(PLUGIN_CHANNELS.getContributions),
  toggle: (id: string, enabled: boolean): Promise<PluginState[]> =>
    ipcRenderer.invoke(PLUGIN_CHANNELS.toggle, { id, enabled }),
  reload: (): Promise<PluginState[]> => ipcRenderer.invoke(PLUGIN_CHANNELS.reload),
  openDir: (): void => {
    ipcRenderer.send(PLUGIN_CHANNELS.openDir);
  },
  executeAction: (actionId: string): void => {
    ipcRenderer.send('plugin:execute-action', { actionId });
  },
  onContributions: (listener: (contributions: PluginContributions) => void): (() => void) => {
    const subscription = (
      _event: Electron.IpcRendererEvent,
      contributions: PluginContributions
    ): void => listener(contributions);
    ipcRenderer.on(PLUGIN_CHANNELS.contributions, subscription);
    return () => void ipcRenderer.removeListener(PLUGIN_CHANNELS.contributions, subscription);
  }
};

const workspaceApi = {
  list: (): Promise<BitigWorkspace[]> => ipcRenderer.invoke(WORKSPACE_CHANNELS.list),
  get: (id: string): Promise<BitigWorkspace | null> =>
    ipcRenderer.invoke(WORKSPACE_CHANNELS.get, id),
  save: (workspace: BitigWorkspace): Promise<BitigWorkspace> =>
    ipcRenderer.invoke(WORKSPACE_CHANNELS.save, workspace),
  delete: (id: string): Promise<boolean> =>
    ipcRenderer.invoke(WORKSPACE_CHANNELS.delete, id),
  loadFile: (path: string): Promise<BitigWorkspace | null> =>
    ipcRenderer.invoke(WORKSPACE_CHANNELS.loadFile, path),
  registerContextMenu: (enable: boolean): Promise<boolean> =>
    ipcRenderer.invoke(WORKSPACE_CHANNELS.registerContextMenu, enable),
  isContextMenuRegistered: (): Promise<boolean> =>
    ipcRenderer.invoke(WORKSPACE_CHANNELS.isContextMenuRegistered)
};

const updaterApi = {
  check: (): Promise<UpdateStatus> => ipcRenderer.invoke(UPDATER_CHANNELS.check),
  download: (): Promise<void> => ipcRenderer.invoke(UPDATER_CHANNELS.download),
  install: (): Promise<void> => ipcRenderer.invoke(UPDATER_CHANNELS.install),
  getStatus: (): Promise<UpdateStatus> => ipcRenderer.invoke(UPDATER_CHANNELS.getStatus),
  onStatusChanged: (listener: (status: UpdateStatus) => void): (() => void) => {
    const subscription = (_event: Electron.IpcRendererEvent, status: UpdateStatus): void =>
      listener(status);
    ipcRenderer.on(UPDATER_CHANNELS.statusChanged, subscription);
    return () => void ipcRenderer.removeListener(UPDATER_CHANNELS.statusChanged, subscription);
  }
};

export type BitigApi = {
  pty: typeof ptyApi;
  windowControls: typeof windowApi;
  theme: typeof themeApi;
  settings: typeof settingsApi;
  fonts: typeof fontsApi;
  snippets: typeof snippetsApi;
  history: typeof historyApi;
  cockpit: typeof cockpitApi;
  completion: typeof completionApi;
  git: typeof gitApi;
  quake: typeof quakeApi;
  ai: typeof aiApi;
  plugins: typeof pluginsApi;
  workspace: typeof workspaceApi;
  updater: typeof updaterApi;
};

const bitigApi: BitigApi = {
  pty: ptyApi,
  windowControls: windowApi,
  theme: themeApi,
  settings: settingsApi,
  fonts: fontsApi,
  snippets: snippetsApi,
  history: historyApi,
  cockpit: cockpitApi,
  completion: completionApi,
  git: gitApi,
  quake: quakeApi,
  ai: aiApi,
  plugins: pluginsApi,
  workspace: workspaceApi,
  updater: updaterApi
};

contextBridge.exposeInMainWorld('bitig', bitigApi);
