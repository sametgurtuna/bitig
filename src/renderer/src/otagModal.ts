import type { TabStore } from './tabs';
import type { BitigWorkspace, SavedPaneNode } from '../../shared/workspaceTypes';
import { icon } from './icons';
import { fuzzyScore } from './fuzzy';
import { ModalShell, button, emptyState, highlight, searchField } from './modal';
import { relativeTime, t } from './i18n';

interface ScoredWorkspace {
  workspace: BitigWorkspace;
  indices: number[];
}

/**
 * Otağ (Ctrl+Shift+O): cok sekmeli / bolunmus panelli calisma alanlarini
 * kaydeder, arar ve tek tusla geri yukler.
 */
export class OtagModal {
  private readonly shell: ModalShell;
  private readonly searchInputEl: HTMLInputElement;
  private readonly listEl: HTMLDivElement;
  private readonly countEl: HTMLSpanElement;
  private readonly nameInputEl: HTMLInputElement;
  private readonly descInputEl: HTMLInputElement;

  private workspaces: BitigWorkspace[] = [];
  private filtered: ScoredWorkspace[] = [];
  private selectedIndex = 0;

  constructor(rootEl: HTMLElement, private readonly tabStore: TabStore) {
    this.shell = new ModalShell(rootEl, {
      className: 'otag-modal',
      size: 'md',
      title: t('otag.title'),
      subtitle: t('otag.subtitle'),
      icon: 'window',
      hints: [
        [['↑', '↓'], t('common.navigate')],
        [['Enter'], t('otag.hint.launch')],
        [['Esc'], t('common.close')]
      ]
    });

    // 1. Mevcut duzeni kaydet
    const save = document.createElement('div');
    save.className = 'otag-save';
    const name = searchField(t('otag.namePlaceholder'), 'plus');
    const desc = searchField(t('otag.descPlaceholder'), 'pencil');
    this.nameInputEl = name.input;
    this.descInputEl = desc.input;
    const saveBtn = button(t('otag.save'), 'primary', 'check');
    saveBtn.addEventListener('click', () => void this.handleSaveCurrent());
    save.append(name.wrap, desc.wrap, saveBtn);

    // 2. Arama + sayac
    const toolbar = document.createElement('div');
    toolbar.className = 'otag-toolbar';
    const search = searchField(t('otag.searchPlaceholder'));
    this.searchInputEl = search.input;
    this.countEl = document.createElement('span');
    this.countEl.className = 'bx-badge';
    toolbar.append(search.wrap, this.countEl);

    // 3. Liste
    this.listEl = document.createElement('div');
    this.listEl.className = 'otag-list';
    this.listEl.setAttribute('role', 'listbox');

    this.shell.body.append(save, toolbar, this.listEl);

    const path = document.createElement('span');
    path.className = 'otag-path';
    path.innerHTML = icon('folder');
    path.append('%APPDATA%/Bitig/workspaces.json');
    this.shell.footerEnd?.appendChild(path);

    this.wireEvents();
  }

  private wireEvents(): void {
    this.searchInputEl.addEventListener('input', () => this.filterWorkspaces());
    this.searchInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        this.selectIndex(this.selectedIndex + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const selected = this.filtered[this.selectedIndex];
        if (selected) void this.applyWorkspace(selected.workspace);
      }
    });

    const saveOnEnter = (e: KeyboardEvent): void => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void this.handleSaveCurrent();
      }
    };
    this.nameInputEl.addEventListener('keydown', saveOnEnter);
    this.descInputEl.addEventListener('keydown', saveOnEnter);
    this.nameInputEl.addEventListener('input', () =>
      this.nameInputEl.closest('.bx-field')?.classList.remove('is-invalid')
    );
  }

  async open(): Promise<void> {
    this.nameInputEl.value = '';
    this.descInputEl.value = '';
    this.searchInputEl.value = '';
    await this.refreshWorkspaces();
    // Kayitli alan yoksa en olasi niyet "kaydetmek"; varsa "acmak".
    this.shell.open(this.workspaces.length === 0 ? this.nameInputEl : this.searchInputEl);
  }

  close(): void {
    this.shell.close();
  }

  toggle(): void {
    if (this.shell.isOpen) this.close();
    else void this.open();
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
    const query = this.searchInputEl.value.trim();
    if (!query) {
      this.filtered = this.workspaces.map((workspace) => ({ workspace, indices: [] }));
    } else {
      this.filtered = this.workspaces
        .map((workspace) => {
          const byName = fuzzyScore(query, workspace.name);
          const byDesc = fuzzyScore(query, workspace.description || '');
          const score = Math.max(byName.matches ? byName.score + 5 : -1, byDesc.matches ? byDesc.score : -1);
          return { workspace, indices: byName.matches ? byName.highlightIndices : [], score };
        })
        .filter((item) => item.score >= 0)
        .sort((a, b) => b.score - a.score);
    }

    this.countEl.textContent = t('otag.count', { n: this.filtered.length });
    this.selectedIndex = 0;
    this.renderList();
  }

  private selectIndex(index: number, scroll = true): void {
    if (this.filtered.length === 0) return;
    this.selectedIndex = Math.max(0, Math.min(index, this.filtered.length - 1));
    this.listEl.querySelectorAll<HTMLElement>('.bx-row').forEach((row, i) => {
      const active = i === this.selectedIndex;
      row.classList.toggle('is-active', active);
      row.setAttribute('aria-selected', String(active));
      if (active && scroll) row.scrollIntoView({ block: 'nearest' });
    });
  }

  private renderList(): void {
    this.listEl.replaceChildren();

    if (this.filtered.length === 0) {
      const isSearching = this.searchInputEl.value.trim().length > 0;
      this.listEl.appendChild(
        isSearching
          ? emptyState(t('common.noResults'))
          : emptyState(t('otag.emptyTitle'), t('otag.emptyDesc'))
      );
      return;
    }

    this.filtered.forEach(({ workspace: w, indices }, index) => {
      const row = document.createElement('div');
      row.className = 'bx-row';
      row.setAttribute('role', 'option');

      const tabCount = w.tabs?.length || 0;
      const paneCount = (w.tabs || []).reduce((sum, tab) => sum + countPanes(tab.root), 0);

      const rowIcon = document.createElement('span');
      rowIcon.className = 'bx-row-icon';
      rowIcon.innerHTML = icon('window');

      const main = document.createElement('div');
      main.className = 'bx-row-main';
      const title = document.createElement('div');
      title.className = 'bx-row-title';
      title.appendChild(highlight(w.name, indices));
      main.appendChild(title);
      if (w.description) {
        const sub = document.createElement('div');
        sub.className = 'bx-row-sub';
        sub.textContent = w.description;
        main.appendChild(sub);
      }

      const meta = document.createElement('div');
      meta.className = 'bx-row-meta';
      const tabsBadge = document.createElement('span');
      tabsBadge.className = 'bx-badge bx-badge--accent';
      tabsBadge.innerHTML = icon('terminal');
      tabsBadge.append(String(tabCount));
      tabsBadge.title = t('otag.tabs', { n: tabCount });
      const panesBadge = document.createElement('span');
      panesBadge.className = 'bx-badge bx-badge--gold';
      panesBadge.innerHTML = icon('splitH');
      panesBadge.append(String(paneCount));
      panesBadge.title = t('otag.panes', { n: paneCount });
      meta.append(tabsBadge, panesBadge);
      if (w.updatedAt) {
        const date = document.createElement('span');
        date.textContent = relativeTime(w.updatedAt);
        meta.appendChild(date);
      }

      const actions = document.createElement('div');
      actions.className = 'otag-row-actions';
      const launchBtn = button(t('otag.launch'), 'secondary', 'play', 'sm');
      launchBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        void this.applyWorkspace(w);
      });
      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'bx-icon-btn is-danger';
      deleteBtn.title = t('otag.delete');
      deleteBtn.setAttribute('aria-label', t('otag.delete'));
      deleteBtn.innerHTML = icon('trash');
      deleteBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await window.bitig.workspace.delete(w.id);
        await this.refreshWorkspaces();
        this.searchInputEl.focus();
      });
      actions.append(launchBtn, deleteBtn);

      row.append(rowIcon, main, meta, actions);
      row.addEventListener('mousemove', () => {
        if (this.selectedIndex !== index) this.selectIndex(index, false);
      });
      row.addEventListener('click', () => void this.applyWorkspace(w));
      this.listEl.appendChild(row);
    });
    this.selectIndex(this.selectedIndex);
  }

  private async handleSaveCurrent(): Promise<void> {
    const name = this.nameInputEl.value.trim();
    if (!name) {
      this.nameInputEl.closest('.bx-field')?.classList.add('is-invalid');
      this.nameInputEl.focus();
      return;
    }
    const description = this.descInputEl.value.trim();
    const workspace = this.tabStore.getCurrentWorkspaceState(name, description);
    await window.bitig.workspace.save(workspace);
    this.nameInputEl.value = '';
    this.descInputEl.value = '';
    await this.refreshWorkspaces();
    this.searchInputEl.focus();
  }

  private async applyWorkspace(workspace: BitigWorkspace): Promise<void> {
    this.close();
    await this.tabStore.applyWorkspace(workspace);
  }
}

function countPanes(node: SavedPaneNode | undefined): number {
  if (!node) return 0;
  if (node.kind === 'split' && Array.isArray(node.children)) {
    return countPanes(node.children[0]) + countPanes(node.children[1]);
  }
  return 1;
}
