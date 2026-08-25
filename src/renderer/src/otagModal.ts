import type { TabStore } from './tabs';
import type { BitigWorkspace } from '../../shared/workspaceTypes';
import { icon } from './icons';
import { fuzzyScore } from './fuzzy';

/**
 * Otağ (Workspace Manager - Ctrl+Shift+O):
 * Save, restore, and manage complex multi-tab and split-pane developer workspaces.
 */
export class OtagModal {
  private isOpen = false;
  private readonly backdropEl: HTMLDivElement;
  private readonly modalEl: HTMLDivElement;
  private readonly searchInputEl: HTMLInputElement;
  private readonly listContainerEl: HTMLDivElement;
  private readonly createSectionEl: HTMLDivElement;
  private readonly nameInputEl: HTMLInputElement;
  private readonly descInputEl: HTMLInputElement;
  private readonly saveBtnEl: HTMLButtonElement;

  private workspaces: BitigWorkspace[] = [];
  private filteredWorkspaces: BitigWorkspace[] = [];
  private selectedIndex = 0;

  constructor(
    private readonly rootEl: HTMLElement,
    private readonly tabStore: TabStore
  ) {
    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'otag-backdrop hidden';

    this.modalEl = document.createElement('div');
    this.modalEl.className = 'otag-modal';

    // Header
    const header = document.createElement('div');
    header.className = 'otag-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'otag-title-wrap';
    titleWrap.innerHTML = `
      <span class="otag-icon">${icon('splitH')}</span>
      <span class="otag-title">Otağ · Workspaces</span>
    `;

    const closeBtn = document.createElement('button');
    closeBtn.className = 'otag-close-btn';
    closeBtn.title = 'Close (Esc)';
    closeBtn.innerHTML = icon('x');
    closeBtn.addEventListener('click', () => this.close());

    header.append(titleWrap, closeBtn);

    // Create New Workspace Form
    this.createSectionEl = document.createElement('div');
    this.createSectionEl.className = 'otag-save-box';
    this.createSectionEl.innerHTML = `
      <div class="otag-save-header">
        <span>Save Current Window as New Workspace</span>
      </div>
      <div class="otag-save-inputs">
        <input type="text" class="otag-input otag-name-input" placeholder="Workspace name (e.g. Microservices Dev, Frontend Cluster)" spellcheck="false" />
        <input type="text" class="otag-input otag-desc-input" placeholder="Description (optional)" spellcheck="false" />
        <button type="button" class="btn btn-primary otag-save-btn">
          ${icon('plus')} Save Workspace
        </button>
      </div>
    `;

    this.nameInputEl = this.createSectionEl.querySelector('.otag-name-input')!;
    this.descInputEl = this.createSectionEl.querySelector('.otag-desc-input')!;
    this.saveBtnEl = this.createSectionEl.querySelector('.otag-save-btn')!;

    this.saveBtnEl.addEventListener('click', () => void this.handleSaveCurrent());

    // Search bar
    const searchWrap = document.createElement('div');
    searchWrap.className = 'otag-search-wrap';
    this.searchInputEl = document.createElement('input');
    this.searchInputEl.type = 'text';
    this.searchInputEl.className = 'otag-search-input';
    this.searchInputEl.placeholder = 'Search workspaces (Type to filter, Enter to load)...';
    this.searchInputEl.spellcheck = false;
    searchWrap.appendChild(this.searchInputEl);

    // List container
    this.listContainerEl = document.createElement('div');
    this.listContainerEl.className = 'otag-list-container';

    this.modalEl.append(header, this.createSectionEl, searchWrap, this.listContainerEl);
    this.backdropEl.appendChild(this.modalEl);
    this.rootEl.appendChild(this.backdropEl);

    this.wireEvents();
  }

  private wireEvents(): void {
    this.backdropEl.addEventListener('click', (e) => {
      if (e.target === this.backdropEl) this.close();
    });

    this.searchInputEl.addEventListener('input', () => this.filterWorkspaces());

    this.searchInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.selectIndex(this.selectedIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.selectIndex(this.selectedIndex - 1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (this.filteredWorkspaces[this.selectedIndex]) {
          void this.applyWorkspace(this.filteredWorkspaces[this.selectedIndex]);
        }
      }
    });

    this.nameInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void this.handleSaveCurrent();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      }
    });
  }

  async open(): Promise<void> {
    this.isOpen = true;
    this.backdropEl.classList.remove('hidden');
    this.nameInputEl.value = '';
    this.descInputEl.value = '';
    this.searchInputEl.value = '';

    await this.refreshWorkspaces();
    this.searchInputEl.focus();
  }

  close(): void {
    this.isOpen = false;
    this.backdropEl.classList.add('hidden');
  }

  toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      void this.open();
    }
  }

  private async refreshWorkspaces(): Promise<void> {
    try {
      this.workspaces = await window.bitig.workspace.list();
    } catch {
      this.workspaces = [];
    }
    this.filterWorkspaces();
  }

  private filterWorkspaces(): void {
    const query = this.searchInputEl.value.trim().toLowerCase();
    if (!query) {
      this.filteredWorkspaces = [...this.workspaces];
    } else {
      this.filteredWorkspaces = this.workspaces
        .map((w) => {
          const r1 = fuzzyScore(query, w.name.toLowerCase());
          const r2 = fuzzyScore(query, (w.description || '').toLowerCase());
          const score = Math.max(r1.matches ? r1.score : -1, r2.matches ? r2.score : -1);
          return { workspace: w, score };
        })
        .filter((item) => item.score >= 0)
        .sort((a, b) => b.score - a.score)
        .map((item) => item.workspace);
    }
    this.selectedIndex = 0;
    this.renderList();
  }

  private selectIndex(index: number): void {
    if (this.filteredWorkspaces.length === 0) return;
    this.selectedIndex = Math.max(0, Math.min(index, this.filteredWorkspaces.length - 1));
    const items = this.listContainerEl.querySelectorAll('.otag-item');
    items.forEach((item, i) => {
      item.classList.toggle('selected', i === this.selectedIndex);
      if (i === this.selectedIndex) {
        item.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  private renderList(): void {
    this.listContainerEl.replaceChildren();

    if (this.filteredWorkspaces.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'otag-empty';
      empty.textContent = 'No workspaces found. Save your current window layout above!';
      this.listContainerEl.appendChild(empty);
      return;
    }

    this.filteredWorkspaces.forEach((w, index) => {
      const item = document.createElement('div');
      item.className = `otag-item ${index === this.selectedIndex ? 'selected' : ''}`;

      const tabCount = w.tabs?.length || 0;
      let totalPanes = 0;
      for (const t of w.tabs || []) {
        totalPanes += this.countPanes(t.root);
      }

      item.innerHTML = `
        <div class="otag-item-main">
          <div class="otag-item-header">
            <span class="otag-item-name">${this.escapeHtml(w.name)}</span>
            <span class="otag-item-badge">${tabCount} tab${tabCount > 1 ? 's' : ''} · ${totalPanes} pane${totalPanes > 1 ? 's' : ''}</span>
          </div>
          ${w.description ? `<div class="otag-item-desc">${this.escapeHtml(w.description)}</div>` : ''}
        </div>
        <div class="otag-item-actions">
          <button type="button" class="btn btn-sm btn-primary otag-apply-btn" title="Launch Workspace">
            Launch
          </button>
          <button type="button" class="btn btn-sm btn-danger otag-delete-btn" title="Delete Workspace">
            ${icon('x')}
          </button>
        </div>
      `;

      item.querySelector('.otag-apply-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        void this.applyWorkspace(w);
      });

      item.querySelector('.otag-delete-btn')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        await window.bitig.workspace.delete(w.id);
        await this.refreshWorkspaces();
      });

      item.addEventListener('click', () => {
        this.selectedIndex = index;
        void this.applyWorkspace(w);
      });

      this.listContainerEl.appendChild(item);
    });
  }

  private countPanes(node: any): number {
    if (!node) return 0;
    if (node.kind === 'leaf') return 1;
    if (node.kind === 'split' && Array.isArray(node.children)) {
      return this.countPanes(node.children[0]) + this.countPanes(node.children[1]);
    }
    return 1;
  }

  private async handleSaveCurrent(): Promise<void> {
    const name = this.nameInputEl.value.trim();
    if (!name) {
      this.nameInputEl.focus();
      return;
    }
    const description = this.descInputEl.value.trim();
    const workspace = this.tabStore.getCurrentWorkspaceState(name, description);
    await window.bitig.workspace.save(workspace);
    this.nameInputEl.value = '';
    this.descInputEl.value = '';
    await this.refreshWorkspaces();
  }

  private async applyWorkspace(workspace: BitigWorkspace): Promise<void> {
    this.close();
    await this.tabStore.applyWorkspace(workspace);
  }

  private escapeHtml(text: string): string {
    const el = document.createElement('div');
    el.textContent = text;
    return el.innerHTML;
  }
}
