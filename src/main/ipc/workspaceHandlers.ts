import { ipcMain } from 'electron';
import { WORKSPACE_CHANNELS, type BitigWorkspace } from '../../shared/workspaceTypes';
import type { WorkspaceStore } from '../workspace/workspaceStore';

export function registerWorkspaceHandlers(store: WorkspaceStore): void {
  ipcMain.handle(WORKSPACE_CHANNELS.list, () => {
    return store.list();
  });

  ipcMain.handle(WORKSPACE_CHANNELS.get, (_event, id: string) => {
    return store.get(id);
  });

  ipcMain.handle(WORKSPACE_CHANNELS.save, (_event, workspace: BitigWorkspace) => {
    return store.save(workspace);
  });

  ipcMain.handle(WORKSPACE_CHANNELS.delete, (_event, id: string) => {
    return store.delete(id);
  });

  ipcMain.handle(WORKSPACE_CHANNELS.loadFile, (_event, path: string) => {
    return store.loadFromFile(path);
  });

  ipcMain.handle(WORKSPACE_CHANNELS.registerContextMenu, (_event, enable: boolean) => {
    return store.registerContextMenu(enable);
  });

  ipcMain.handle(WORKSPACE_CHANNELS.isContextMenuRegistered, () => {
    return store.isContextMenuRegistered();
  });
}
