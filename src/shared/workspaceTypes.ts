import type { SplitDirection } from '../renderer/src/panes';

export const WORKSPACE_CHANNELS = {
  list: 'workspace:list',
  get: 'workspace:get',
  save: 'workspace:save',
  delete: 'workspace:delete',
  loadFile: 'workspace:load-file',
  registerContextMenu: 'workspace:register-context-menu',
  isContextMenuRegistered: 'workspace:is-context-menu-registered'
} as const;

export interface SavedPaneLeaf {
  kind: 'leaf';
  profileId?: string;
  cwd?: string;
  title?: string;
  command?: string;
  args?: string[];
}

export interface SavedPaneSplit {
  kind: 'split';
  direction: SplitDirection;
  ratio: number;
  children: [SavedPaneNode, SavedPaneNode];
}

export type SavedPaneNode = SavedPaneLeaf | SavedPaneSplit;

export interface SavedTabSession {
  id?: string;
  title: string;
  profileId?: string;
  isCustomTitle?: boolean;
  root: SavedPaneNode;
}

export interface BitigWorkspace {
  id: string;
  name: string;
  description?: string;
  color?: string;
  icon?: string;
  tabs: SavedTabSession[];
  startupCommands?: Record<string, string>; // tab/leaf id veya index -> komut
  env?: Record<string, string>;
  createdAt: number;
  updatedAt: number;
}
