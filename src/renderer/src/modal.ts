import { icon, type IconName } from './icons';
import { t } from './i18n';

/**
 * Ortak modal iskeleti: Palet, Otağ, Betik, Bilge, Geçmiş ve onay
 * pencerelerinin hepsi ayni yapiyi, ayni gorsel dili ve ayni klavye
 * davranisini paylasir:
 *
 *  - backdrop (tiklayinca kapanir) + .bx-modal kart
 *  - opsiyonel baslik (ikon, baslik, alt baslik, sag eylemler, kapat)
 *  - govde (cagiranin icerigi)
 *  - opsiyonel footer: klavye ipuclari (solda) + ek icerik (sagda)
 *  - Esc ile kapanma (ic bilesen Esc'i kendisi isleyip preventDefault
 *    ettiyse kapanmaz - or. Betik'in "forma geri don" davranisi)
 *  - odak tuzagi: Tab/Shift+Tab modalin icinde doner, disari kacmaz
 *  - kapaninca odak, acilmadan onceki ogeye (genelde terminal) geri doner
 */

export type ModalHint = [keys: string[], label: string];

export interface ModalShellOptions {
  /** Aile sinifi (or. 'otag-modal'); bilesene ozgu yerlesim kurallari icin. */
  className: string;
  title?: string;
  subtitle?: string;
  icon?: IconName;
  size?: 'sm' | 'md' | 'lg';
  /** 'top' = paletteki gibi ustte, 'center' = dikey ortada. */
  placement?: 'top' | 'center';
  hints?: ModalHint[];
  /** Kapanmadan hemen once cagrilir. */
  onClose?: () => void;
  /** Acik bir modal varken baska modal acilirsa ust uste binmesin diye z-index katmani. */
  layer?: 'base' | 'overlay';
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export class ModalShell {
  readonly backdrop: HTMLDivElement;
  readonly modal: HTMLDivElement;
  readonly header: HTMLDivElement | null = null;
  readonly headerActions: HTMLDivElement | null = null;
  readonly body: HTMLDivElement;
  readonly footer: HTMLDivElement | null = null;
  readonly footerEnd: HTMLDivElement | null = null;
  private readonly titleEl: HTMLElement | null = null;
  private readonly subtitleEl: HTMLElement | null = null;
  private previouslyFocused: HTMLElement | null = null;
  private openState = false;

  constructor(
    rootEl: HTMLElement,
    private readonly options: ModalShellOptions
  ) {
    this.backdrop = document.createElement('div');
    this.backdrop.className = [
      'bx-backdrop',
      'hidden',
      options.placement === 'center' ? 'bx-backdrop--center' : '',
      options.layer === 'overlay' ? 'bx-backdrop--overlay' : ''
    ]
      .filter(Boolean)
      .join(' ');

    this.modal = document.createElement('div');
    this.modal.className = `bx-modal bx-modal--${options.size ?? 'md'} ${options.className}`;
    this.modal.setAttribute('role', 'dialog');
    this.modal.setAttribute('aria-modal', 'true');

    if (options.title !== undefined) {
      const header = document.createElement('div');
      header.className = 'bx-modal-header';

      const titles = document.createElement('div');
      titles.className = 'bx-modal-titles';

      const title = document.createElement('h2');
      title.className = 'bx-modal-title';
      title.id = `bx-title-${Math.random().toString(36).slice(2, 9)}`;
      this.modal.setAttribute('aria-labelledby', title.id);
      this.titleEl = title;
      this.setTitle(options.title, options.icon);
      titles.appendChild(title);

      if (options.subtitle) {
        const subtitle = document.createElement('p');
        subtitle.className = 'bx-modal-subtitle';
        subtitle.textContent = options.subtitle;
        this.subtitleEl = subtitle;
        titles.appendChild(subtitle);
      }

      const actions = document.createElement('div');
      actions.className = 'bx-modal-actions';

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'bx-icon-btn';
      closeBtn.title = `${t('common.close')} (Esc)`;
      closeBtn.setAttribute('aria-label', t('common.close'));
      closeBtn.innerHTML = icon('x');
      closeBtn.addEventListener('click', () => this.close());
      actions.appendChild(closeBtn);

      header.append(titles, actions);
      this.modal.appendChild(header);
      this.header = header;
      this.headerActions = actions;
    }

    this.body = document.createElement('div');
    this.body.className = 'bx-modal-body';
    this.modal.appendChild(this.body);

    if (options.hints) {
      const footer = document.createElement('div');
      footer.className = 'bx-modal-footer';
      footer.appendChild(renderHints(options.hints));
      const end = document.createElement('div');
      end.className = 'bx-modal-footer-end';
      footer.appendChild(end);
      this.modal.appendChild(footer);
      this.footer = footer;
      this.footerEnd = end;
    }

    this.backdrop.appendChild(this.modal);
    rootEl.appendChild(this.backdrop);

    this.backdrop.addEventListener('mousedown', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    this.modal.addEventListener('keydown', (e) => this.handleKeydown(e));
  }

  get isOpen(): boolean {
    return this.openState;
  }

  setTitle(text: string, iconName?: IconName): void {
    if (!this.titleEl) return;
    this.titleEl.innerHTML = iconName ? icon(iconName) : '';
    const span = document.createElement('span');
    span.textContent = text;
    this.titleEl.appendChild(span);
  }

  /** Footer'daki klavye ipuclarini degistirir (alt gorunumler icin). */
  setHints(hints: ModalHint[]): void {
    const current = this.footer?.querySelector('.bx-hints');
    current?.replaceWith(renderHints(hints));
  }

  setSubtitle(text: string): void {
    if (this.subtitleEl) this.subtitleEl.textContent = text;
  }

  /** Modali acar; `focusTarget` verilirse oraya, yoksa ilk odaklanabilir ogeye odaklanir. */
  open(focusTarget?: HTMLElement): void {
    if (!this.openState) {
      const active = document.activeElement;
      this.previouslyFocused = active instanceof HTMLElement ? active : null;
    }
    this.openState = true;
    this.backdrop.classList.remove('hidden');
    const target = focusTarget ?? this.modal.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus();
  }

  close(): void {
    if (!this.openState) return;
    this.options.onClose?.();
    this.openState = false;
    this.backdrop.classList.add('hidden');
    // Odak terminale (ya da modal acilmadan onceki ogeye) geri doner; aksi
    // halde klavye girdisi gorunmez bir yere duser.
    const previous = this.previouslyFocused;
    this.previouslyFocused = null;
    if (previous && previous.isConnected) previous.focus();
  }

  private handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      // Ic bilesen Esc'i kendi islediyse (or. alt gorunumden geri donme)
      // modal kapanmaz.
      if (event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    if (event.key === 'Tab' && !event.defaultPrevented) this.trapFocus(event);
  }

  private trapFocus(event: KeyboardEvent): void {
    const focusables = Array.from(this.modal.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.offsetParent !== null
    );
    event.preventDefault();
    if (focusables.length === 0) return;
    const index = focusables.indexOf(document.activeElement as HTMLElement);
    const next = event.shiftKey
      ? focusables[(index - 1 + focusables.length) % focusables.length]
      : focusables[(index + 1) % focusables.length];
    next.focus();
  }
}

const KEY_LABELS: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Escape: 'Esc',
  Delete: 'Del',
  ' ': 'Space'
};

/** Tus kombinasyonunu ('Ctrl+Shift+ArrowLeft') tek tek <kbd> ogelerine cevirir. */
export function kbdKeys(combo: string): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = 'bx-kbd-group';
  // '+' tusunun kendisi ('Ctrl++') bos parca birakir; onu geri koy.
  const parts = combo.split('+').map((p, i, arr) => (p === '' && i === arr.length - 1 ? '+' : p)).filter(Boolean);
  for (const key of parts) {
    const kbd = document.createElement('kbd');
    kbd.className = 'bx-kbd';
    kbd.textContent = KEY_LABELS[key] ?? key;
    wrap.appendChild(kbd);
  }
  return wrap;
}

/** Footer'daki klavye ipuclari: <kbd>Enter</kbd> Calistir · <kbd>Esc</kbd> Kapat */
export function renderHints(hints: ModalHint[]): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'bx-hints';
  for (const [keys, label] of hints) {
    const hint = document.createElement('span');
    hint.className = 'bx-hint';
    for (const key of keys) {
      const kbd = document.createElement('kbd');
      kbd.className = 'bx-kbd';
      kbd.textContent = key;
      hint.appendChild(kbd);
    }
    const text = document.createElement('span');
    text.textContent = label;
    hint.appendChild(text);
    wrap.appendChild(hint);
  }
  return wrap;
}

/** Ortak buton fabrikasi: tum modallerde ayni buton dili. */
export function button(
  label: string,
  variant: 'primary' | 'secondary' | 'ghost' | 'danger' = 'secondary',
  iconName?: IconName,
  size: 'sm' | 'md' = 'md'
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `bx-btn bx-btn--${variant}${size === 'sm' ? ' bx-btn--sm' : ''}`;
  setButtonContent(btn, label, iconName);
  return btn;
}

export function setButtonContent(btn: HTMLButtonElement, label: string, iconName?: IconName): void {
  btn.innerHTML = iconName ? icon(iconName) : '';
  const span = document.createElement('span');
  span.textContent = label;
  btn.appendChild(span);
}

/** Ikonlu arama/girdi kutusu: <label class="bx-field"><svg/><input/></label> */
export function searchField(placeholder: string, iconName: IconName = 'search'): {
  wrap: HTMLLabelElement;
  input: HTMLInputElement;
} {
  const wrap = document.createElement('label');
  wrap.className = 'bx-field';
  wrap.innerHTML = icon(iconName);
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'bx-field-input';
  input.placeholder = placeholder;
  input.spellcheck = false;
  input.autocomplete = 'off';
  wrap.appendChild(input);
  return { wrap, input };
}

/**
 * Bos durum: kucuk bir Orhun motifi (bitig'in "yazi" anlamina selam) +
 * baslik + aciklama.
 */
export function emptyState(title: string, description?: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'bx-empty';
  el.innerHTML = ORHUN_MOTIF_SVG;
  const titleEl = document.createElement('div');
  titleEl.className = 'bx-empty-title';
  titleEl.textContent = title;
  el.appendChild(titleEl);
  if (description) {
    const descEl = document.createElement('div');
    descEl.className = 'bx-empty-desc';
    descEl.textContent = description;
    el.appendChild(descEl);
  }
  return el;
}

/**
 * Orhun yazitlarindaki kelime ayiricisi (iki nokta ust uste, ":") ve
 * etrafindaki ince cizgi - bos durumlar ve ayraclar icin sessiz bir motif.
 */
const ORHUN_MOTIF_SVG =
  '<svg class="bx-motif" viewBox="0 0 64 16" aria-hidden="true">' +
  '<path d="M2 8h22M40 8h22" stroke="currentColor" stroke-width="1" stroke-linecap="round" opacity=".5"/>' +
  '<circle cx="32" cy="4.5" r="1.8" fill="currentColor"/><circle cx="32" cy="11.5" r="1.8" fill="currentColor"/>' +
  '</svg>';

/** Fuzzy eslesen karakterleri <mark> ile vurgulayan metin dugumu uretir. */
export function highlight(text: string, indices: number[]): DocumentFragment {
  const frag = document.createDocumentFragment();
  if (indices.length === 0) {
    frag.append(text);
    return frag;
  }
  const set = new Set(indices);
  let buffer = '';
  let marking = false;
  const flush = (): void => {
    if (!buffer) return;
    if (marking) {
      const mark = document.createElement('mark');
      mark.textContent = buffer;
      frag.appendChild(mark);
    } else {
      frag.append(buffer);
    }
    buffer = '';
  };
  for (let i = 0; i < text.length; i++) {
    const hit = set.has(i);
    if (hit !== marking) {
      flush();
      marking = hit;
    }
    buffer += text[i];
  }
  flush();
  return frag;
}
