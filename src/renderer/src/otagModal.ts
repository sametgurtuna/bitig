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
  private readonly countBadgeEl: HTMLSpanElement;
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

    // 1. Header with Icon Badge, Titles and ESC shortcut tag
    const header = document.createElement('div');
    header.className = 'otag-header';
    header.innerHTML = `
      <div class="otag-title-wrap">
        <div class="otag-icon-badge">
          ${icon('splitH', 18)}
        </div>
        <div class="otag-title-col">
          <div class="otag-title-row">
            <span class="otag-title">Otağ · Workspaces</span>
            <span class="otag-version-badge">v1.1.4</span>
          </div>
          <span class="otag-subtitle">Save, restore, and organize multi-tab & split-pane developer layouts</span>
        </div>
      </div>
      <div class="otag-header-actions">
        <span class="otag-kbd-hint">ESC</span>
        <button type="button" class="otag-close-btn" title="Close (Esc)">
          ${icon('x', 14)}
        </button>
      </div>
    `;

    header.querySelector('.otag-close-btn')?.addEventListener('click', () => this.close());

    // 2. Create New Workspace Floating Card
    this.createSectionEl = document.createElement('div');
    this.createSectionEl.className = 'otag-save-card';
    this.createSectionEl.innerHTML = `
      <div class="otag-save-card-header">
        <div class="otag-save-indicator"></div>
        <span class="otag-save-title">Save Current Window Layout</span>
      </div>
      <div class="otag-save-grid">
        <div class="otag-input-wrap otag-name-wrap">
          <span class="otag-input-icon">${icon('terminal', 13)}</span>
          <input type="text" class="otag-input otag-name-input" placeholder="Workspace name (e.g. Backend API, Fullstack Dev, Docker Cluster)" spellcheck="false" />
        </div>
        <div class="otag-input-wrap otag-desc-wrap">
          <span class="otag-input-icon">${icon('pencil', 13)}</span>
          <input type="text" class="otag-input otag-desc-input" placeholder="Description or tags (optional)" spellcheck="false" />
        </div>
        <button type="button" class="otag-save-btn">
          <span class="otag-btn-icon">${icon('plus', 13)}</span>
          <span class="otag-btn-text">Save Workspace</span>
        </button>
      </div>
    `;

    this.nameInputEl = this.createSectionEl.querySelector('.otag-name-input')!;
    this.descInputEl = this.createSectionEl.querySelector('.otag-desc-input')!;
    this.saveBtnEl = this.createSectionEl.querySelector('.otag-save-btn')!;
    this.saveBtnEl.addEventListener('click', () => void this.handleSaveCurrent());

    // 3. Search Bar with Quick Filter Count
    const searchSection = document.createElement('div');
    searchSection.className = 'otag-search-section';

    const searchWrap = document.createElement('div');
    searchWrap.className = 'otag-search-input-wrap';
    searchWrap.innerHTML = `
      <span class="otag-search-icon">${icon('search')}</span>
    `;

    this.searchInputEl = document.createElement('input');
    this.searchInputEl.type = 'text';
    this.searchInputEl.className = 'otag-search-input';
    this.searchInputEl.placeholder = 'Search workspaces (Use ↑↓ to navigate, Enter to launch)...';
    this.searchInputEl.spellcheck = false;
    searchWrap.appendChild(this.searchInputEl);

    this.countBadgeEl = document.createElement('span');
    this.countBadgeEl.className = 'otag-count-badge';
    this.countBadgeEl.textContent = '0 Workspaces';

    searchSection.append(searchWrap, this.countBadgeEl);

    // 4. List container
    this.listContainerEl = document.createElement('div');
    this.listContainerEl.className = 'otag-list-container';

    // 5. Footer Quick Tip
    const footer = document.createElement('div');
    footer.className = 'otag-footer';
    footer.innerHTML = `
      <div class="otag-footer-tip">
        <span><kbd>Enter</kbd> Launch Selected</span>
        <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
        <span><kbd>Esc</kbd> Close</span>
      </div>
      <div class="otag-footer-stats">
        <span>💾 %APPDATA%/Bitig/workspaces.json</span>
      </div>
    `;

    this.modalEl.append(header, this.createSectionEl, searchSection, this.listContainerEl, footer);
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

    this.descInputEl.addEventListener('keydown', (e) => {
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

    this.countBadgeEl.textContent = `${this.filteredWorkspaces.length} Workspace${this.filteredWorkspaces.length !== 1 ? 's' : ''}`;
    this.selectedIndex = 0;
    this.renderList();
  }

  private selectIndex(index: number): void {
    if (this.filteredWorkspaces.length === 0) return;
    this.selectedIndex = Math.max(0, Math.min(index, this.filteredWorkspaces.length - 1));
    const items = this.listContainerEl.querySelectorAll('.otag-card');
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
      empty.className = 'otag-empty-state';
      empty.innerHTML = `
        <div class="otag-empty-icon">${icon('splitH')}</div>
        <div class="otag-empty-title">No Saved Workspaces Found</div>
        <div class="otag-empty-desc">
          Save your current multi-tab and split-pane layout using the form above to easily restore it later.
        </div>
      `;
      this.listContainerEl.appendChild(empty);
      return;
    }

    this.filteredWorkspaces.forEach((w, index) => {
      const item = document.createElement('div');
      item.className = `otag-card ${index === this.selectedIndex ? 'selected' : ''}`;

      const tabCount = w.tabs?.length || 0;
      let totalPanes = 0;
      const profileIds = new Set<string>();

      for (const t of w.tabs || []) {
        totalPanes += this.countPanes(t.root);
        if (t.profileId) profileIds.add(t.profileId);
      }

      // Date formatting
      const dateStr = w.updatedAt ? this.formatDate(w.updatedAt) : '';

      item.innerHTML = `
        <div class="otag-card-glow"></div>
        <div class="otag-card-content">
          <div class="otag-card-header">
            <div class="otag-card-title-group">
              <span class="otag-card-name">${this.escapeHtml(w.name)}</span>
              ${dateStr ? `<span class="otag-card-date">${dateStr}</span>` : ''}
            </div>
            <div class="otag-card-badges">
              <span class="otag-badge otag-badge-tabs" title="Number of tabs">
                ${icon('terminal', 12)} ${tabCount} Tab${tabCount !== 1 ? 's' : ''}
              </span>
              <span class="otag-badge otag-badge-panes" title="Number of split panes">
                ${icon('splitH', 12)} ${totalPanes} Pane${totalPanes !== 1 ? 's' : ''}
              </span>
            </div>
          </div>
          ${w.description ? `<div class="otag-card-desc">${this.escapeHtml(w.description)}</div>` : ''}
        </div>
        <div class="otag-card-actions">
          <button type="button" class="otag-btn-launch" title="Launch this Workspace (Enter)">
            <span class="otag-btn-icon">${icon('sparkle', 12)}</span> Launch
          </button>
          <button type="button" class="otag-btn-delete" title="Delete Workspace">
            ${icon('x', 12)}
          </button>
        </div>
      `;

      item.querySelector('.otag-btn-launch')?.addEventListener('click', (e) => {
        e.stopPropagation();
        void this.applyWorkspace(w);
      });

      item.querySelector('.otag-btn-delete')?.addEventListener('click', async (e) => {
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

  private formatDate(timestamp: number): string {
    const diffMs = Date.now() - timestamp;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMin / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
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
