import type { TabStore } from './tabs';
import type { AiPromptResponse } from '../../shared/aiTypes';
import { ModalShell, button, setButtonContent } from './modal';
import { t } from './i18n';

/**
 * Bilge (Ctrl+I): dogal dilden komut uretimi ve hata aciklamasi.
 * Gizlilik oncelikli: tamamen yerel (Ollama) ya da BYOK
 * (OpenAI/Anthropic/Gemini/DeepSeek).
 *
 * Akis: yaz -> Enter (uret) -> Enter (calistir) | Tab (satira yaz, duzenle).
 * Uretilen komut gorunurken metin degistirilirse onizleme dusurulur; bir
 * sonraki Enter eski komutu degil yeni istegi gonderir.
 */
export class BilgeModal {
  private readonly shell: ModalShell;
  private readonly inputEl: HTMLInputElement;
  private readonly statusEl: HTMLSpanElement;
  private readonly errorEl: HTMLParagraphElement;
  private readonly previewEl: HTMLDivElement;
  private readonly commandEl: HTMLElement;
  private readonly explanationEl: HTMLDivElement;
  private readonly runBtn: HTMLButtonElement;
  private readonly insertBtn: HTMLButtonElement;
  private readonly copyBtn: HTMLButtonElement;

  private isLoading = false;
  private currentResponse: AiPromptResponse | null = null;
  /** Her gonderimde artar; gec gelen eski bir yanit yenisinin uzerine yazmasin. */
  private requestGeneration = 0;

  constructor(rootEl: HTMLElement, private readonly tabStore: TabStore) {
    this.shell = new ModalShell(rootEl, {
      className: 'bilge-modal',
      size: 'md',
      title: t('bilge.title'),
      subtitle: t('bilge.subtitle'),
      icon: 'sparkle',
      hints: [
        [['Enter'], t('bilge.hint.send')],
        [['Tab'], t('bilge.hint.edit')],
        [['Esc'], t('common.close')]
      ],
      onClose: () => {
        // Kapanan modalin gec yanitlari yok sayilsin.
        this.requestGeneration++;
        this.setLoadingState(false);
      }
    });

    this.statusEl = document.createElement('span');
    this.statusEl.className = 'bx-badge bilge-status';
    this.shell.headerActions?.prepend(this.statusEl);

    this.inputEl = document.createElement('input');
    this.inputEl.type = 'text';
    this.inputEl.className = 'bx-input';
    this.inputEl.placeholder = t('bilge.placeholder');
    this.inputEl.spellcheck = false;
    this.inputEl.setAttribute('aria-label', t('bilge.subtitle'));

    this.errorEl = document.createElement('p');
    this.errorEl.className = 'bilge-error hidden';
    this.errorEl.setAttribute('role', 'alert');

    this.previewEl = document.createElement('div');
    this.previewEl.className = 'bilge-preview hidden';
    this.commandEl = document.createElement('code');
    this.commandEl.className = 'bx-code';
    this.explanationEl = document.createElement('div');
    this.explanationEl.className = 'bilge-explanation';
    this.previewEl.append(this.commandEl, this.explanationEl);

    this.shell.body.append(this.inputEl, this.errorEl, this.previewEl);

    this.copyBtn = button(t('common.copy'), 'ghost', 'copy', 'sm');
    this.insertBtn = button(t('bilge.insert'), 'secondary', 'pencil', 'sm');
    this.runBtn = button(t('common.run'), 'primary', 'play', 'sm');
    this.shell.footerEnd?.append(this.copyBtn, this.insertBtn, this.runBtn);
    this.setResultActionsVisible(false);

    this.copyBtn.addEventListener('click', () => {
      if (!this.currentResponse?.command) return;
      void navigator.clipboard.writeText(this.currentResponse.command);
      setButtonContent(this.copyBtn, t('common.copied'), 'check');
      setTimeout(() => setButtonContent(this.copyBtn, t('common.copy'), 'copy'), 1500);
    });
    this.insertBtn.addEventListener('click', () => this.inject(false));
    this.runBtn.addEventListener('click', () => this.inject(true));

    this.inputEl.addEventListener('keydown', (e) => this.handleKeydown(e));
    this.inputEl.addEventListener('input', () => {
      if (this.currentResponse) this.clearResult();
    });
  }

  toggle(): void {
    if (this.shell.isOpen) this.close();
    else void this.open();
  }

  async open(initialQuery?: string): Promise<void> {
    this.clearResult();
    this.errorEl.classList.add('hidden');
    this.inputEl.value = initialQuery || '';
    this.shell.open(this.inputEl);
    await this.updateStatus();
    if (initialQuery) void this.submitQuery();
  }

  close(): void {
    this.shell.close();
  }

  private async updateStatus(): Promise<void> {
    try {
      const { ai } = await window.bitig.settings.get();
      if (!ai?.enabled) {
        this.statusEl.className = 'bx-badge bilge-status';
        this.statusEl.textContent = t('bilge.status.disabled');
      } else {
        this.statusEl.className = 'bx-badge bx-badge--accent bilge-status';
        this.statusEl.textContent = `${ai.provider} · ${ai.model || t('bilge.defaultModel')}`;
      }
    } catch {
      this.statusEl.className = 'bx-badge bilge-status';
      this.statusEl.textContent = t('bilge.status.default');
    }
  }

  private handleKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (this.isLoading) return;
      if (this.currentResponse?.command) this.inject(true);
      else if (this.inputEl.value.trim()) void this.submitQuery();
      return;
    }
    if (e.key === 'Tab' && this.currentResponse?.command) {
      e.preventDefault();
      this.inject(false);
    }
  }

  private setLoadingState(loading: boolean): void {
    this.isLoading = loading;
    this.inputEl.readOnly = loading;
    if (loading) {
      this.statusEl.className = 'bx-badge bx-badge--warning bilge-status';
      this.statusEl.innerHTML = '<span class="bx-spinner"></span>';
      this.statusEl.append(t('bilge.status.thinking'));
    }
  }

  private setResultActionsVisible(visible: boolean): void {
    for (const btn of [this.copyBtn, this.insertBtn, this.runBtn]) btn.classList.toggle('hidden', !visible);
  }

  private clearResult(): void {
    this.currentResponse = null;
    this.previewEl.classList.add('hidden');
    this.setResultActionsVisible(false);
  }

  private showError(message: string): void {
    this.errorEl.textContent = message;
    this.errorEl.classList.remove('hidden');
    this.clearResult();
  }

  private async submitQuery(): Promise<void> {
    const query = this.inputEl.value.trim();
    if (!query || this.isLoading) return;

    const generation = ++this.requestGeneration;
    this.errorEl.classList.add('hidden');
    this.setLoadingState(true);

    const context = this.tabStore.getActiveShellContext();
    try {
      const res = await window.bitig.ai.prompt({
        userQuery: query,
        shellType: context.shellType,
        cwd: context.cwd
      });
      if (generation !== this.requestGeneration || !this.shell.isOpen) return;
      this.setLoadingState(false);
      await this.updateStatus();

      if (!res.success || !res.command) {
        this.showError(res.error || t('bilge.error.generic'));
        return;
      }

      this.currentResponse = res;
      this.commandEl.textContent = res.command;
      this.explanationEl.textContent = res.explanation || '';
      this.explanationEl.classList.toggle('hidden', !res.explanation);
      this.previewEl.classList.remove('hidden');
      this.setResultActionsVisible(true);
    } catch (err) {
      if (generation !== this.requestGeneration || !this.shell.isOpen) return;
      this.setLoadingState(false);
      await this.updateStatus();
      this.showError(t('bilge.error.prefix', { message: (err as Error).message || String(err) }));
    }
  }

  private inject(autoEnter: boolean): void {
    const cmd = this.currentResponse?.command;
    if (!cmd) return;
    this.close();
    this.tabStore.writeToActivePane(autoEnter ? `${cmd}\r` : cmd);
  }
}
