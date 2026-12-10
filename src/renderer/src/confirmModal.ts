import { ModalShell, button } from './modal';
import { icon } from './icons';
import { t } from './i18n';

/**
 * Sekme/pencere kapatma gibi geri alinamaz eylemler icin onay penceresi.
 * Ortak modal iskeletini kullanir; baslik ve mesaj her zaman textContent ile
 * yazilir (sekme basligi kabuktan gelebilir - HTML olarak yorumlanmamali).
 */
export class ConfirmModal {
  private readonly shell: ModalShell;
  private readonly iconEl: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly messageEl: HTMLParagraphElement;
  private readonly okBtn: HTMLButtonElement;
  private readonly cancelBtn: HTMLButtonElement;
  private resolveCb: ((value: boolean) => void) | null = null;

  constructor(container: HTMLElement) {
    this.shell = new ModalShell(container, {
      className: 'confirm-modal',
      size: 'sm',
      placement: 'center',
      layer: 'overlay',
      onClose: () => this.settle(false)
    });

    this.iconEl = document.createElement('div');
    this.iconEl.className = 'confirm-icon';
    this.iconEl.innerHTML = icon('alert');

    const text = document.createElement('div');
    text.className = 'confirm-text';
    this.titleEl = document.createElement('h2');
    this.messageEl = document.createElement('p');
    text.append(this.titleEl, this.messageEl);
    this.shell.body.append(this.iconEl, text);

    const actions = document.createElement('div');
    actions.className = 'confirm-actions';
    this.cancelBtn = button(t('common.cancel'), 'secondary');
    this.okBtn = button(t('common.close'), 'primary');
    actions.append(this.cancelBtn, this.okBtn);
    this.shell.modal.appendChild(actions);

    this.cancelBtn.addEventListener('click', () => this.shell.close());
    this.okBtn.addEventListener('click', () => {
      this.settle(true);
      this.shell.close();
    });
  }

  confirm(title: string, message: string, confirmLabel = t('common.close'), danger = true): Promise<boolean> {
    // Onceki bekleyen bir soru varsa reddedilmis say.
    this.settle(false);
    return new Promise((resolve) => {
      this.resolveCb = resolve;
      this.titleEl.textContent = title;
      this.messageEl.textContent = message;
      this.iconEl.className = `confirm-icon ${danger ? 'danger' : 'warning'}`;
      this.okBtn.className = `bx-btn ${danger ? 'bx-btn--danger is-solid' : 'bx-btn--primary'}`;
      const label = this.okBtn.querySelector('span');
      if (label) label.textContent = confirmLabel;
      this.shell.open(this.okBtn);
    });
  }

  private settle(result: boolean): void {
    const cb = this.resolveCb;
    this.resolveCb = null;
    cb?.(result);
  }
}
