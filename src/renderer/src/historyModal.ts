import type { HistoryEntry } from '../../shared/historyTypes';
import { fuzzyScore } from './fuzzy';
import type { TabStore } from './tabs';
import { ModalShell, button, emptyState, highlight, setButtonContent } from './modal';
import { formatDuration, relativeTime, t } from './i18n';

interface ScoredEntry {
  entry: HistoryEntry;
  indices: number[];
}

/**
 * Ctrl+R: oturumlar arasi komut gecmisinde fuzzy arama.
 * Enter calistirir, Shift+Enter komutu calistirmadan satira yazar.
 */
export class HistoryModal {
  private readonly shell: ModalShell;
  private readonly inputEl: HTMLInputElement;
  private readonly listEl: HTMLDivElement;
  private readonly clearBtn: HTMLButtonElement;
  private entries: HistoryEntry[] = [];
  private filtered: ScoredEntry[] = [];
  private selectedIndex = 0;
  private clearArmedTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(rootEl: HTMLElement, private readonly tabStore: TabStore) {
    this.shell = new ModalShell(rootEl, {
      className: 'history-modal',
      size: 'md',
      hints: [
        [['↑', '↓'], t('common.navigate')],
        [['Enter'], t('history.hint.run')],
        [['Shift', 'Enter'], t('history.hint.insert')],
        [['Esc'], t('common.close')]
      ],
      onClose: () => {
        this.disarmClear();
        this.entries = [];
        this.filtered = [];
        this.inputEl.value = '';
        this.listEl.replaceChildren();
      }
    });

    const searchRow = document.createElement('div');
    searchRow.className = 'bx-search-row';
    const prompt = document.createElement('span');
    prompt.className = 'history-prompt';
    prompt.textContent = '❯';
    this.inputEl = document.createElement('input');
    this.inputEl.type = 'text';
    this.inputEl.placeholder = t('history.placeholder');
    this.inputEl.spellcheck = false;
    this.inputEl.setAttribute('aria-label', t('history.placeholder'));
    searchRow.append(prompt, this.inputEl);

    this.listEl = document.createElement('div');
    this.listEl.className = 'bx-list';
    this.listEl.setAttribute('role', 'listbox');

    this.shell.body.append(searchRow, this.listEl);

    this.clearBtn = button(t('history.clear'), 'ghost', 'trash', 'sm');
    this.clearBtn.addEventListener('click', () => void this.handleClear());
    this.shell.footerEnd?.appendChild(this.clearBtn);

    this.inputEl.addEventListener('input', () => this.filterEntries());
    this.inputEl.addEventListener('keydown', (e) => this.handleKeydown(e));
  }

  toggle(): void {
    if (this.shell.isOpen) this.shell.close();
    else void this.open();
  }

  async open(): Promise<void> {
    this.entries = await window.bitig.history.list();
    this.inputEl.value = '';
    this.filterEntries();
    this.shell.open(this.inputEl);
  }

  close(): void {
    this.shell.close();
  }

  private filterEntries(): void {
    const query = this.inputEl.value.trim();
    if (!query) {
      this.filtered = this.entries.slice(0, 200).map((entry) => ({ entry, indices: [] }));
    } else {
      const scored: (ScoredEntry & { score: number })[] = [];
      for (const entry of this.entries) {
        const res = fuzzyScore(query, entry.command);
        if (res.matches) scored.push({ entry, indices: res.highlightIndices, score: res.score });
      }
      scored.sort((a, b) => b.score - a.score);
      this.filtered = scored.slice(0, 200);
    }
    this.selectedIndex = 0;
    this.renderList();
  }

  private handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (this.filtered.length === 0) return;
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      this.selectedIndex = (this.selectedIndex + delta + this.filtered.length) % this.filtered.length;
      this.renderSelection();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const selected = this.filtered[this.selectedIndex];
      if (selected) this.submit(selected.entry, !event.shiftKey);
    }
  }

  private submit(entry: HistoryEntry, run: boolean): void {
    this.shell.close();
    this.tabStore.writeToActivePane(run ? `${entry.command}\r` : entry.command);
  }

  private renderList(): void {
    this.listEl.replaceChildren();

    if (this.filtered.length === 0) {
      this.listEl.appendChild(emptyState(t('history.empty'), t('history.emptyDesc')));
      return;
    }

    // Cok uzun gecmislerde DOM'u sismemek icin ilk 200 sonuc yeterli.
    this.filtered.forEach(({ entry, indices }, index) => {
      const row = document.createElement('div');
      row.className = 'bx-row';
      row.setAttribute('role', 'option');

      const main = document.createElement('div');
      main.className = 'bx-row-main';
      const title = document.createElement('div');
      title.className = 'bx-row-title';
      title.appendChild(highlight(entry.command, indices));
      main.appendChild(title);

      const meta = document.createElement('div');
      meta.className = 'bx-row-meta';

      if (entry.exitCode !== undefined && entry.exitCode !== 0) {
        meta.appendChild(badge(t('history.exitFailed', { code: entry.exitCode }), 'danger'));
      }
      if (entry.lastDurationMs !== undefined && entry.lastDurationMs >= 500) {
        meta.appendChild(badge(formatDuration(entry.lastDurationMs), 'accent'));
      }
      if (entry.count > 1) {
        const count = badge(`${entry.count}×`);
        count.title = t('history.runCount', { n: entry.count });
        meta.appendChild(count);
      }
      if (entry.cwd) {
        const cwd = document.createElement('span');
        cwd.className = 'history-cwd';
        cwd.textContent = folderName(entry.cwd);
        cwd.title = entry.cwd;
        meta.appendChild(cwd);
      }
      const time = document.createElement('span');
      time.textContent = relativeTime(entry.timestamp);
      meta.appendChild(time);

      row.append(main, meta);
      row.addEventListener('mousemove', () => {
        if (this.selectedIndex === index) return;
        this.selectedIndex = index;
        this.renderSelection(false);
      });
      row.addEventListener('click', (e) => this.submit(entry, !e.shiftKey));
      this.listEl.appendChild(row);
    });
    this.renderSelection();
  }

  private renderSelection(scroll = true): void {
    const rows = this.listEl.querySelectorAll<HTMLElement>('.bx-row');
    rows.forEach((el, idx) => {
      const active = idx === this.selectedIndex;
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-selected', String(active));
      if (active && scroll) el.scrollIntoView({ block: 'nearest' });
    });
  }

  /** Iki adimli temizleme: ilk tik "emin misin" durumuna gecer, 3 sn icinde ikinci tik siler. */
  private async handleClear(): Promise<void> {
    if (!this.clearArmedTimer) {
      setButtonContent(this.clearBtn, t('history.clearConfirm'), 'alert');
      this.clearBtn.classList.replace('bx-btn--ghost', 'bx-btn--danger');
      this.clearArmedTimer = setTimeout(() => this.disarmClear(), 3000);
      return;
    }
    this.disarmClear();
    this.entries = await window.bitig.history.clear();
    this.filterEntries();
    this.inputEl.focus();
  }

  private disarmClear(): void {
    if (this.clearArmedTimer) clearTimeout(this.clearArmedTimer);
    this.clearArmedTimer = null;
    setButtonContent(this.clearBtn, t('history.clear'), 'trash');
    this.clearBtn.classList.replace('bx-btn--danger', 'bx-btn--ghost');
  }
}

function badge(text: string, tone?: 'accent' | 'danger'): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = tone ? `bx-badge bx-badge--${tone}` : 'bx-badge';
  el.textContent = text;
  return el;
}

function folderName(cwd: string): string {
  const parts = cwd.replace(/[\\/]+$/, '').split(/[\\/]/);
  return parts[parts.length - 1] || cwd;
}

