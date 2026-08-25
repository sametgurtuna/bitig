import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { app } from 'electron';
import type { BitigWorkspace } from '../../shared/workspaceTypes';

const execFileAsync = promisify(execFile);

export class WorkspaceStore {
  private readonly filePath: string;
  private workspaces: BitigWorkspace[] = [];

  constructor() {
    const userData = app.getPath('userData');
    this.filePath = path.join(userData, 'workspaces.json');
  }

  load(): void {
    try {
      if (!fs.existsSync(this.filePath)) {
        this.workspaces = this.getDefaultWorkspaces();
        this.persist();
        return;
      }
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as BitigWorkspace[];
      if (Array.isArray(parsed)) {
        this.workspaces = parsed;
      } else {
        this.workspaces = this.getDefaultWorkspaces();
      }
    } catch (e) {
      console.error('[Bitig] Workspaces could not be loaded, using defaults:', e);
      this.workspaces = this.getDefaultWorkspaces();
    }
  }

  private persist(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.workspaces, null, 2), 'utf-8');
    } catch (e) {
      console.error('[Bitig] Failed to persist workspaces.json:', e);
    }
  }

  private getDefaultWorkspaces(): BitigWorkspace[] {
    return [
      {
        id: 'fullstack-dev',
        name: 'Fullstack Dev Cluster',
        description: 'Frontend (Vite) + Backend (Node/Go) + Database split layout',
        color: '#38bdf8',
        icon: 'code',
        tabs: [
          {
            title: 'Development',
            profileId: 'powershell',
            root: {
              kind: 'split',
              direction: 'row',
              ratio: 0.5,
              children: [
                {
                  kind: 'leaf',
                  profileId: 'powershell',
                  title: 'Frontend (Vite)',
                  cwd: process.cwd()
                },
                {
                  kind: 'leaf',
                  profileId: 'powershell',
                  title: 'Backend API',
                  cwd: process.cwd()
                }
              ]
            }
          },
          {
            title: 'Docker & Services',
            profileId: 'powershell',
            root: {
              kind: 'leaf',
              profileId: 'powershell',
              title: 'Services',
              cwd: process.cwd()
            }
          }
        ],
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
    ];
  }

  list(): BitigWorkspace[] {
    return [...this.workspaces];
  }

  get(id: string): BitigWorkspace | null {
    return this.workspaces.find((w) => w.id === id) ?? null;
  }

  save(workspace: BitigWorkspace): BitigWorkspace {
    const existingIndex = this.workspaces.findIndex((w) => w.id === workspace.id);
    const now = Date.now();
    const toSave: BitigWorkspace = {
      ...workspace,
      updatedAt: now,
      createdAt: workspace.createdAt || now
    };

    if (existingIndex >= 0) {
      this.workspaces[existingIndex] = toSave;
    } else {
      this.workspaces.push(toSave);
    }
    this.persist();
    return toSave;
  }

  delete(id: string): boolean {
    const initialLen = this.workspaces.length;
    this.workspaces = this.workspaces.filter((w) => w.id !== id);
    if (this.workspaces.length !== initialLen) {
      this.persist();
      return true;
    }
    return false;
  }

  loadFromFile(targetPath: string): BitigWorkspace | null {
    try {
      let configPath = targetPath;
      if (fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory()) {
        configPath = path.join(targetPath, '.bitig', 'workspace.json');
      }
      if (!fs.existsSync(configPath)) return null;
      const raw = fs.readFileSync(configPath, 'utf-8');
      const parsed = JSON.parse(raw) as BitigWorkspace;
      return parsed;
    } catch {
      return null;
    }
  }

  /**
   * Windows Explorer sag tik menusune "Bitig ile Ac" ekler veya kaldirir.
   */
  async registerContextMenu(enable: boolean): Promise<boolean> {
    const exePath = process.execPath;
    const dirKey = 'HKCU\\Software\\Classes\\Directory\\shell\\Bitig';
    const bgKey = 'HKCU\\Software\\Classes\\Directory\\Background\\shell\\Bitig';

    try {
      if (enable) {
        // Directory shell
        await execFileAsync('reg', ['add', dirKey, '/ve', '/d', 'Open in Bitig Terminal', '/f']);
        await execFileAsync('reg', ['add', dirKey, '/v', 'Icon', '/d', exePath, '/f']);
        await execFileAsync('reg', [
          'add',
          `${dirKey}\\command`,
          '/ve',
          '/d',
          `"${exePath}" "%V"`,
          '/f'
        ]);

        // Background shell
        await execFileAsync('reg', ['add', bgKey, '/ve', '/d', 'Open in Bitig Terminal', '/f']);
        await execFileAsync('reg', ['add', bgKey, '/v', 'Icon', '/d', exePath, '/f']);
        await execFileAsync('reg', [
          'add',
          `${bgKey}\\command`,
          '/ve',
          '/d',
          `"${exePath}" "%V"`,
          '/f'
        ]);
      } else {
        await execFileAsync('reg', ['delete', dirKey, '/f']).catch(() => {});
        await execFileAsync('reg', ['delete', bgKey, '/f']).catch(() => {});
      }
      return true;
    } catch (err) {
      console.error('[Bitig] Failed to update Explorer context menu in registry:', err);
      return false;
    }
  }

  async isContextMenuRegistered(): Promise<boolean> {
    try {
      const { stdout } = await execFileAsync('reg', [
        'query',
        'HKCU\\Software\\Classes\\Directory\\shell\\Bitig'
      ]);
      return stdout.includes('Bitig');
    } catch {
      return false;
    }
  }
}
