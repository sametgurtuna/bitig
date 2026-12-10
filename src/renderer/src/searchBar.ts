import type { Terminal } from '@xterm/xterm';
import type { IDisposable } from '@xterm/xterm';
import type { SearchAddon, ISearchOptions } from '@xterm/addon-search';
import { icon } from './icons';
import { t } from './i18n';

const HEX6 = /^#[0-9a-f]{6}$/i;

/** Tema token'ini xterm dekorasyonlarinin istedigi #RRGGBB bicimine cevirir. */
function tokenHex(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return HEX6.test(value) ? value : fallback;
}

/**
 * Terminal uzerinde kayan (floating) cam efektli arama cubugu bileseni.
 * Ctrl+F ile acilir, Enter/Shift+Enter ile arama yapar, Escape ile kapanip
 * terminale odaklanir. Coklu panel arama ve regex dogrulamasi destekler.
 */
export class SearchBar {
  private readonly element: HTMLDivElement;
  private readonly input: HTMLInputElement;
  private readonly matchCountEl: HTMLSpanElement;
  private readonly caseSensitiveBtn: HTMLButtonElement;
  private readonly regexBtn: HTMLButtonElement;
  private readonly wholeWordBtn: HTMLButtonElement;
  private readonly allPanesBtn: HTMLButtonElement;
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;

  private currentTerminal: Terminal | null = null;
  private currentAddon: SearchAddon | null = null;
  private getAllAddonsProvider?: () => SearchAddon[];
  private isOpen = false;
  private resultsListener: IDisposable | null = null;

  private caseSensitive = false;
  private useRegex = false;
  private wholeWord = false;
  private allPanes = false;

  constructor(parentEl: HTMLElement, getAllAddons?: () => SearchAddon[]) {
    this.getAllAddonsProvider = getAllAddons;
    this.element = document.createElement('div');
    this.element.className = 'terminal-search-bar hidden';

    this.input = document.createElement('input');
    this.input.type = 'text';
    this.input.placeholder = t('search.placeholder');
    this.input.spellcheck = false;
    this.input.setAttribute('aria-label', t('search.placeholder'));
    this.input.className = 'search-input';

    this.matchCountEl = document.createElement('span');
    this.matchCountEl.className = 'search-match-count';

    this.caseSensitiveBtn = this.createToggleBtn('Aa', t('search.caseSensitive'));
    this.regexBtn = this.createToggleBtn('.*', t('search.regex'));
    this.wholeWordBtn = this.createToggleBtn('ab', t('search.wholeWord'));
    this.wholeWordBtn.classList.add('search-whole-word');
    this.allPanesBtn = this.createToggleBtn('', t('search.allPanes'));
    this.allPanesBtn.innerHTML = icon('splitH');

    this.prevBtn = this.createIconButton(
      '<svg class="bitig-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10l4-4 4 4"/></svg>',
      t('search.previous')
    );
    this.nextBtn = this.createIconButton(
      '<svg class="bitig-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>',
      t('search.next')
    );
    this.closeBtn = this.createIconButton(icon('x'), t('search.close'));

    const controls = document.createElement('div');
    controls.className = 'search-controls';
    controls.append(
      this.caseSensitiveBtn,
      this.regexBtn,
      this.wholeWordBtn,
      this.allPanesBtn,
      this.prevBtn,
      this.nextBtn,
      this.closeBtn
    );

    this.element.append(this.input, this.matchCountEl, controls);
    parentEl.appendChild(this.element);

    this.wireEvents();
  }

  setAddonsProvider(provider: () => SearchAddon[]): void {
    this.getAllAddonsProvider = provider;
  }

  private createToggleBtn(label: string, title: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'search-btn search-toggle-btn';
    btn.textContent = label;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => {
      btn.setAttribute('aria-pressed', String(btn.classList.contains('active')));
    });
    return btn;
  }

  private createIconButton(svgHtml: string, title: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'search-btn search-icon-btn';
    btn.innerHTML = svgHtml;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    return btn;
  }

  private wireEvents(): void {
    this.input.addEventListener('input', () => this.findNext(true));

    this.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (event.shiftKey) {
          this.findPrevious();
        } else {
          this.findNext();
        }
      } else if (event.key === 'Escape') {
        event.preventDefault();
        this.close();
      }
    });

    this.caseSensitiveBtn.addEventListener('click', () => {
      this.caseSensitive = !this.caseSensitive;
      this.caseSensitiveBtn.classList.toggle('active', this.caseSensitive);
      this.findNext(true);
    });

    this.regexBtn.addEventListener('click', () => {
      this.useRegex = !this.useRegex;
      this.regexBtn.classList.toggle('active', this.useRegex);
      this.findNext(true);
    });

    this.wholeWordBtn.addEventListener('click', () => {
      this.wholeWord = !this.wholeWord;
      this.wholeWordBtn.classList.toggle('active', this.wholeWord);
      this.findNext(true);
    });

    this.allPanesBtn.addEventListener('click', () => {
      this.allPanes = !this.allPanes;
      this.allPanesBtn.classList.toggle('active', this.allPanes);
      this.findNext(true);
    });

    this.prevBtn.addEventListener('click', () => this.findPrevious());
    this.nextBtn.addEventListener('click', () => this.findNext());
    this.closeBtn.addEventListener('click', () => this.close());
  }

  private validateRegex(query: string): boolean {
    if (!this.useRegex || !query) {
      this.input.classList.remove('search-input-error');
      return true;
    }
    try {
      new RegExp(query);
      this.input.classList.remove('search-input-error');
      return true;
    } catch {
      this.input.classList.add('search-input-error');
      this.matchCountEl.textContent = t('search.invalidRegex');
      this.matchCountEl.classList.add('search-count-error');
      return false;
    }
  }

  private getOptions(): ISearchOptions {
    return {
      caseSensitive: this.caseSensitive,
      regex: this.useRegex,
      wholeWord: this.wholeWord,
      // Eslesmeler ikincil aksan (altin), aktif eslesme ana aksan (turkuaz).
      decorations: (() => {
        const match = tokenHex('--bitig-accent-2', '#d9a441');
        const active = tokenHex('--bitig-accent', '#3fc1c9');
        return {
          matchBackground: `${match}40`,
          matchBorder: match,
          matchOverviewRuler: match,
          activeMatchBackground: `${active}66`,
          activeMatchBorder: active,
          activeMatchColorOverviewRuler: active
        };
      })()
    };
  }

  open(terminal: Terminal, addon: SearchAddon): void {
    this.currentTerminal = terminal;
    this.currentAddon = addon;
    this.isOpen = true;
    this.resultsListener?.dispose();
    this.resultsListener = addon.onDidChangeResults(({ resultIndex, resultCount }) => {
      if (this.allPanes || !this.input.value) return;
      this.showCount(resultIndex, resultCount);
    });
    this.element.classList.remove('hidden');

    const selection = terminal.getSelection();
    if (selection && selection.length < 100 && !selection.includes('\n')) {
      this.input.value = selection;
    }

    this.input.focus();
    this.input.select();
    if (this.input.value) {
      this.findNext(true);
    }
  }

  private showCount(resultIndex: number, resultCount: number): void {
    if (resultCount === 0) {
      this.matchCountEl.textContent = t('search.noResults');
    } else if (resultIndex < 0) {
      this.matchCountEl.textContent = t('search.many', { total: resultCount });
    } else {
      this.matchCountEl.textContent = t('search.count', { index: resultIndex + 1, total: resultCount });
    }
  }

  close(): void {
    this.isOpen = false;
    this.resultsListener?.dispose();
    this.resultsListener = null;
    this.element.classList.add('hidden');
    this.input.classList.remove('search-input-error');
    this.matchCountEl.classList.remove('search-count-error');
    
    if (this.getAllAddonsProvider) {
      for (const ad of this.getAllAddonsProvider()) {
        ad.clearDecorations();
      }
    } else if (this.currentAddon) {
      this.currentAddon.clearDecorations();
    }
    this.currentTerminal?.focus();
  }

  toggle(terminal: Terminal, addon: SearchAddon): void {
    if (this.isOpen && this.currentTerminal === terminal) {
      this.close();
    } else {
      this.open(terminal, addon);
    }
  }

  findNext(incremental = false): void {
    const query = this.input.value;
    if (!query || !this.currentAddon) {
      this.matchCountEl.textContent = '';
      this.matchCountEl.classList.remove('search-count-error');
      this.input.classList.remove('search-input-error');
      return;
    }

    if (!this.validateRegex(query)) return;

    this.matchCountEl.classList.remove('search-count-error');

    let anyFound = false;
    const options = { ...this.getOptions(), incremental };

    if (this.allPanes && this.getAllAddonsProvider) {
      const addons = this.getAllAddonsProvider();
      for (const ad of addons) {
        const found = ad.findNext(query, options);
        if (found) anyFound = true;
      }
    } else {
      anyFound = this.currentAddon.findNext(query, options);
    }

    // Tek panelde sayac onDidChangeResults'tan gelir; coklu panelde yalnizca var/yok.
    if (this.allPanes || !anyFound) {
      this.matchCountEl.textContent = anyFound ? t('search.found') : t('search.noResults');
    }
  }

  findPrevious(): void {
    const query = this.input.value;
    if (!query || !this.currentAddon) {
      this.matchCountEl.textContent = '';
      this.matchCountEl.classList.remove('search-count-error');
      this.input.classList.remove('search-input-error');
      return;
    }

    if (!this.validateRegex(query)) return;

    this.matchCountEl.classList.remove('search-count-error');

    let anyFound = false;
    const options = this.getOptions();

    if (this.allPanes && this.getAllAddonsProvider) {
      const addons = this.getAllAddonsProvider();
      for (const ad of addons) {
        const found = ad.findPrevious(query, options);
        if (found) anyFound = true;
      }
    } else {
      anyFound = this.currentAddon.findPrevious(query, options);
    }

    // Tek panelde sayac onDidChangeResults'tan gelir; coklu panelde yalnizca var/yok.
    if (this.allPanes || !anyFound) {
      this.matchCountEl.textContent = anyFound ? t('search.found') : t('search.noResults');
    }
  }
}
