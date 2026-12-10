import { ACTION_DEFINITIONS, type ActionCategory } from '../../shared/actionTypes';
import type { BitigSnippet } from '../../shared/snippetTypes';
import type { MessageKey } from '../../shared/i18n/en';
import { fuzzyScore } from './fuzzy';
import type { TabStore } from './tabs';
import type { AppearanceController } from './appearance';
import type { KeybindingManager } from './keybindings';
import type { PluginRuntime } from './pluginRuntime';
import { icon, type IconName } from './icons';
import { ModalShell, emptyState, highlight, kbdKeys } from './modal';
import { actionDescription, actionName, t } from './i18n';

type PaletteGroup = 'recent' | 'commands' | 'tabs' | 'profiles' | 'themes' | 'betik';

export interface PaletteItem {
  id: string;
  title: string;
  subtitle?: string;
  group: Exclude<PaletteGroup, 'recent'>;
  icon: IconName;
  shortcut?: string;
  /** Aramada baslikla birlikte eslenen ek metin (aciklama, komut vb.). */
  keywords?: string;
  action: () => void | Promise<void>;
}

interface Scope {
  prefix: string;
  group: Exclude<PaletteGroup, 'recent'>;
  label: MessageKey;
}

/**
 * Onekler paleti tek giris noktasina cevirir: sekmeler, profiller, temalar
 * ve Betik sablonlari ayri modallere gitmeden buradan bulunur.
 */
const SCOPES: Scope[] = [
  { prefix: '>', group: 'commands', label: 'palette.group.commands' },
  { prefix: '@', group: 'tabs', label: 'palette.group.tabs' },
  { prefix: '!', group: 'profiles', label: 'palette.group.profiles' },
  { prefix: '~', group: 'themes', label: 'palette.group.themes' },
  { prefix: '#', group: 'betik', label: 'palette.group.betik' }
];

const GROUP_ORDER: Exclude<PaletteGroup, 'recent'>[] = ['commands', 'tabs', 'profiles', 'betik', 'themes'];
const CATEGORY_ICONS: Record<ActionCategory, IconName> = {
  Tabs: 'terminal',
  Panes: 'splitH',
  'View & Search': 'search',
  Application: 'zap'
};
const RECENT_KEY = 'bitig.palette.recent';
const MAX_RECENT = 6;
const MAX_RESULTS = 80;

interface RenderEntry {
  item: PaletteItem;
  indices: number[];
}

/**
 * Evrensel Komut Paleti (Ctrl+Shift+P).
 */
export class CommandPalette {
  private readonly shell: ModalShell;
  private readonly inputEl: HTMLInputElement;
  private readonly scopeEl: HTMLSpanElement;
  private readonly listEl: HTMLDivElement;
  private items: PaletteItem[] = [];
  private visible: RenderEntry[] = [];
  private selectedIndex = 0;
  private snippets: BitigSnippet[] = [];

  constructor(
    rootEl: HTMLElement,
    private readonly tabStore: TabStore,
    private readonly appearance: AppearanceController,
    private readonly keybindings: KeybindingManager,
    private readonly onOpenSnippet: (snippet: BitigSnippet) => void,
    private readonly pluginRuntime?: PluginRuntime
  ) {
    this.shell = new ModalShell(rootEl, {
      className: 'palette-modal',
      size: 'md',
      hints: [
        [['↑', '↓'], t('common.navigate')],
        [['Enter'], t('common.run')],
        [['>', '@', '!', '#', '~'], t('palette.hint.scopes')]
      ]
    });

    const searchRow = document.createElement('div');
    searchRow.className = 'bx-search-row';
    searchRow.innerHTML = icon('search');
    this.scopeEl = document.createElement('span');
    this.scopeEl.className = 'palette-scope hidden';
    this.inputEl = document.createElement('input');
    this.inputEl.type = 'text';
    this.inputEl.placeholder = t('palette.placeholder');
    this.inputEl.spellcheck = false;
    this.inputEl.setAttribute('aria-label', t('palette.placeholder'));
    searchRow.append(this.scopeEl, this.inputEl);

    this.listEl = document.createElement('div');
    this.listEl.className = 'bx-list';
    this.listEl.setAttribute('role', 'listbox');

    this.shell.body.append(searchRow, this.listEl);

    this.inputEl.addEventListener('input', () => this.refresh());
    this.inputEl.addEventListener('keydown', (e) => this.handleKeydown(e));
  }

  toggle(): void {
    if (this.shell.isOpen) this.shell.close();
    else void this.open();
  }

  /** `prefix` verilirse palet o kapsamla acilir (or. '@' sekme listesi). */
  async open(prefix = ''): Promise<void> {
    try {
      this.snippets = await window.bitig.snippets.list();
    } catch {
      this.snippets = [];
    }
    this.collectItems();
    this.inputEl.value = prefix;
    this.refresh();
    this.shell.open(this.inputEl);
  }

  close(): void {
    this.shell.close();
  }

  // ---------------------------------------------------------------------
  // Ogeler
  // ---------------------------------------------------------------------

  private collectItems(): void {
    const items: PaletteItem[] = [];

    for (const def of ACTION_DEFINITIONS) {
      // Palet kendini, profil kisayollari da (asagida "profiller" grubunda) tekrar listelemesin.
      if (def.id === 'palette.toggle' || def.id.startsWith('profile.open')) continue;
      const handler = this.keybindings.getHandler(def.id);
      if (!handler) continue;
      items.push({
        id: `action:${def.id}`,
        title: actionName(def),
        subtitle: actionDescription(def),
        group: 'commands',
        icon: CATEGORY_ICONS[def.category],
        shortcut: this.keybindings.getBinding(def.id) || def.defaultKeys,
        action: handler
      });
    }

    for (const pa of this.pluginRuntime?.getActions() ?? []) {
      items.push({
        id: `plugin:${pa.actionId}`,
        title: pa.name,
        subtitle: pa.description || t('palette.pluginAction'),
        group: 'commands',
        icon: 'plug',
        shortcut: pa.defaultKeys,
        action: () => window.bitig.plugins.executeAction(pa.actionId)
      });
    }

    for (const tab of this.tabStore.getTabsInfo()) {
      items.push({
        id: `tab:${tab.id}`,
        title: tab.title,
        subtitle: tab.active ? t('palette.tab.active') : t('palette.tab.switch'),
        group: 'tabs',
        icon: 'window',
        action: () => this.tabStore.switchToTab(tab.id)
      });
    }

    this.tabStore.getProfiles().forEach((profile, index) => {
      items.push({
        id: `profile:${profile.id}`,
        title: t('palette.profile.open', { name: profile.name }),
        subtitle: profile.command,
        group: 'profiles',
        icon: 'terminal',
        shortcut: index < 9 ? `Ctrl+Shift+${index + 1}` : undefined,
        keywords: profile.name,
        action: () => this.tabStore.createTab(profile.id)
      });
    });

    const state = this.appearance.getState();
    for (const theme of state?.themes ?? []) {
      const isActive = state?.settings.activeTheme === theme.id;
      items.push({
        id: `theme:${theme.id}`,
        title: theme.name,
        subtitle: isActive ? t('palette.theme.active') : theme.author,
        group: 'themes',
        icon: 'palette',
        action: () => window.bitig.settings.set({ activeTheme: theme.id })
      });
    }

    for (const snippet of this.snippets) {
      items.push({
        id: `betik:${snippet.id}`,
        title: snippet.name,
        subtitle: snippet.template,
        group: 'betik',
        icon: 'book',
        keywords: `${snippet.description} ${(snippet.tags || []).join(' ')}`,
        action: () => this.onOpenSnippet(snippet)
      });
    }

    this.items = items;
  }

  // ---------------------------------------------------------------------
  // Filtreleme
  // ---------------------------------------------------------------------

  private parseQuery(): { scope: Scope | null; query: string } {
    const raw = this.inputEl.value;
    const scope = SCOPES.find((s) => raw.startsWith(s.prefix)) ?? null;
    return { scope, query: (scope ? raw.slice(scope.prefix.length) : raw).trim() };
  }

  private refresh(): void {
    const { scope, query } = this.parseQuery();
    this.scopeEl.classList.toggle('hidden', !scope);
    if (scope) this.scopeEl.textContent = t(scope.label);

    const pool = scope ? this.items.filter((i) => i.group === scope.group) : this.items;
    const sections: { group: PaletteGroup; entries: RenderEntry[] }[] = [];

    if (!query) {
      if (!scope) {
        const recentIds = loadRecent();
        const recent = recentIds
          .map((id) => this.items.find((i) => i.id === id))
          .filter((i): i is PaletteItem => Boolean(i));
        if (recent.length > 0) sections.push({ group: 'recent', entries: recent.map(toEntry) });
        // Kapsamsiz bos sorguda betik/tema listesi kalabalik yapmasin: yalnizca komutlar.
        const recentSet = new Set(recentIds);
        sections.push({
          group: 'commands',
          entries: pool.filter((i) => i.group === 'commands' && !recentSet.has(i.id)).map(toEntry)
        });
      } else {
        sections.push({ group: scope.group, entries: pool.map(toEntry) });
      }
    } else {
      const scored = pool
        .map((item) => {
          const byTitle = fuzzyScore(query, item.title);
          const byRest = fuzzyScore(query, `${item.subtitle ?? ''} ${item.keywords ?? ''}`);
          const score = Math.max(byTitle.matches ? byTitle.score + 8 : -Infinity, byRest.matches ? byRest.score - 6 : -Infinity);
          return { item, indices: byTitle.matches ? byTitle.highlightIndices : [], score };
        })
        .filter((r) => r.score > -Infinity)
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_RESULTS);
      // Sonuclari gruplara dagit ama en iyi eslesmenin grubu once gelsin.
      const groupsByBest: Exclude<PaletteGroup, 'recent'>[] = [];
      for (const r of scored) if (!groupsByBest.includes(r.item.group)) groupsByBest.push(r.item.group);
      for (const g of GROUP_ORDER) if (!groupsByBest.includes(g)) groupsByBest.push(g);
      for (const group of groupsByBest) {
        const entries = scored.filter((r) => r.item.group === group).map(({ item, indices }) => ({ item, indices }));
        if (entries.length > 0) sections.push({ group, entries });
      }
    }

    this.render(sections, Boolean(scope));
  }

  private render(sections: { group: PaletteGroup; entries: RenderEntry[] }[], scoped: boolean): void {
    this.listEl.replaceChildren();
    this.visible = [];
    this.selectedIndex = 0;

    const total = sections.reduce((n, s) => n + s.entries.length, 0);
    if (total === 0) {
      this.listEl.appendChild(emptyState(t('palette.empty'), t('palette.emptyDesc')));
      return;
    }

    for (const section of sections) {
      if (!scoped || sections.length > 1) {
        const header = document.createElement('div');
        header.className = 'bx-list-group';
        header.textContent = t(`palette.group.${section.group}` as MessageKey);
        this.listEl.appendChild(header);
      }
      for (const entry of section.entries) {
        const index = this.visible.length;
        this.visible.push(entry);
        this.listEl.appendChild(this.renderRow(entry, index));
      }
    }
    this.renderSelection();
  }

  private renderRow({ item, indices }: RenderEntry, index: number): HTMLElement {
    const row = document.createElement('div');
    row.className = 'bx-row';
    row.setAttribute('role', 'option');

    const rowIcon = document.createElement('span');
    rowIcon.className = 'bx-row-icon';
    rowIcon.innerHTML = icon(item.icon);

    const main = document.createElement('div');
    main.className = 'bx-row-main';
    const title = document.createElement('div');
    title.className = 'bx-row-title';
    title.appendChild(highlight(item.title, indices));
    main.appendChild(title);
    if (item.subtitle) {
      const sub = document.createElement('div');
      sub.className = 'bx-row-sub';
      sub.textContent = item.subtitle;
      main.appendChild(sub);
    }
    row.append(rowIcon, main);

    if (item.shortcut) {
      const meta = document.createElement('div');
      meta.className = 'bx-row-meta palette-shortcut';
      meta.appendChild(kbdKeys(item.shortcut));
      row.appendChild(meta);
    }

    row.addEventListener('mousemove', () => {
      if (this.selectedIndex === index) return;
      this.selectedIndex = index;
      this.renderSelection(false);
    });
    row.addEventListener('click', () => this.run(item));
    return row;
  }

  private renderSelection(scroll = true): void {
    this.listEl.querySelectorAll<HTMLElement>('.bx-row').forEach((el, idx) => {
      const active = idx === this.selectedIndex;
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-selected', String(active));
      if (active && scroll) el.scrollIntoView({ block: 'nearest' });
    });
  }

  private handleKeydown(event: KeyboardEvent): void {
    const count = this.visible.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (count === 0) return;
      this.selectedIndex = (this.selectedIndex + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
      this.renderSelection();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const selected = this.visible[this.selectedIndex];
      if (selected) this.run(selected.item);
      return;
    }
    // Kapsam cipi gorunurken bos sorguda Backspace kapsami kaldirir.
    if (event.key === 'Backspace' && this.inputEl.value.length === 1 && this.parseQuery().scope) {
      event.preventDefault();
      this.inputEl.value = '';
      this.refresh();
    }
  }

  private run(item: PaletteItem): void {
    saveRecent(item.id);
    this.close();
    void item.action();
  }
}

function toEntry(item: PaletteItem): RenderEntry {
  return { item, indices: [] };
}

function loadRecent(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function saveRecent(id: string): void {
  // Sekme ogeleri gecicidir (kapaninca gecersiz), son kullanilanlara girmesin.
  if (id.startsWith('tab:')) return;
  const next = [id, ...loadRecent().filter((r) => r !== id)].slice(0, MAX_RECENT);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
}
