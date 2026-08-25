import type { Terminal } from '@xterm/xterm';
import type { SearchAddon, ISearchOptions } from '@xterm/addon-search';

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
    this.input.placeholder = 'Search terminal...';
    this.input.className = 'search-input';

    this.matchCountEl = document.createElement('span');
    this.matchCountEl.className = 'search-match-count';

    this.caseSensitiveBtn = this.createToggleBtn('Aa', 'Case Sensitive');
    this.regexBtn = this.createToggleBtn('.*', 'Regular Expression');
    this.wholeWordBtn = this.createToggleBtn('\\b', 'Whole Word');
    this.allPanesBtn = this.createToggleBtn('◫ Panes', 'Search Across All Split Panes');

    this.prevBtn = this.createIconButton(
      '<svg viewBox="0 0 10 10"><path d="M5 2L1 7h8z" fill="currentColor"/></svg>',
      'Previous (Shift+Enter)'
    );
    this.nextBtn = this.createIconButton(
      '<svg viewBox="0 0 10 10"><path d="M5 8L1 3h8z" fill="currentColor"/></svg>',
      'Next (Enter)'
    );
    this.closeBtn = this.createIconButton(
      '<svg viewBox="0 0 10 10"><path d="M1 1l8 8M9 1L1 9" stroke="currentColor" stroke-width="1.5"/></svg>',
      'Close (Escape)'
    );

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
    return btn;
  }

  private createIconButton(svgHtml: string, title: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'search-btn search-icon-btn';
    btn.innerHTML = svgHtml;
    btn.title = title;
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
      this.matchCountEl.textContent = 'Invalid Regex';
      this.matchCountEl.classList.add('search-count-error');
      return false;
    }
  }

  private getOptions(): ISearchOptions {
    return {
      caseSensitive: this.caseSensitive,
      regex: this.useRegex,
      wholeWord: this.wholeWord,
      decorations: {
        matchBackground: '#e3b34144',
        matchBorder: '#e3b341',
        matchOverviewRuler: '#e3b341',
        activeMatchBackground: '#7dd3fc66',
        activeMatchBorder: '#7dd3fc',
        activeMatchColorOverviewRuler: '#7dd3fc'
      }
    };
  }

  open(terminal: Terminal, addon: SearchAddon): void {
    this.currentTerminal = terminal;
    this.currentAddon = addon;
    this.isOpen = true;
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

  close(): void {
    this.isOpen = false;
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

    this.matchCountEl.textContent = anyFound ? 'Match found' : 'No results';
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

    this.matchCountEl.textContent = anyFound ? 'Match found' : 'No results';
  }
}
