/**
 * Terminal ve sekmelerde sag tiklandiginda acilan baglam menusu.
 * Klavye: ok tuslari/Home/End gezinir, Enter/Space secer, Esc kapatir ve
 * odagi menuyu acan ogeye geri verir.
 */

export interface ContextMenuItem {
  id: string;
  label: string;
  /** Hazir SVG isaretlemesi (icons.ts > icon()). */
  icon?: string;
  shortcut?: string;
  disabled?: boolean;
  action: () => void;
}

export class TerminalContextMenu {
  private readonly menuEl: HTMLElement;
  private isOpen = false;
  private restoreFocusTo: HTMLElement | null = null;

  constructor(private readonly container: HTMLElement) {
    this.menuEl = document.createElement('div');
    this.menuEl.className = 'bitig-context-menu hidden';
    this.menuEl.setAttribute('role', 'menu');
    this.container.appendChild(this.menuEl);

    document.addEventListener('mousedown', (e) => {
      if (this.isOpen && !this.menuEl.contains(e.target as Node)) {
        this.close(false);
      }
    });

    this.menuEl.addEventListener('keydown', (e) => this.handleKeydown(e));

    window.addEventListener('resize', () => this.close(false));
    window.addEventListener('blur', () => this.close(false));
  }

  show(x: number, y: number, items: ContextMenuItem[]): void {
    this.menuEl.replaceChildren();
    this.restoreFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    for (const item of items) {
      if (item.id === 'separator') {
        const sep = document.createElement('div');
        sep.className = 'bitig-context-menu-separator';
        sep.setAttribute('role', 'separator');
        this.menuEl.appendChild(sep);
        continue;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bitig-context-menu-item';
      btn.setAttribute('role', 'menuitem');
      btn.tabIndex = -1;
      if (item.disabled) {
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
      }

      const left = document.createElement('span');
      left.className = 'context-menu-left';
      const iconEl = document.createElement('span');
      iconEl.className = 'context-menu-icon';
      if (item.icon) iconEl.innerHTML = item.icon;
      const label = document.createElement('span');
      label.className = 'context-menu-label';
      label.textContent = item.label;
      left.append(iconEl, label);
      btn.appendChild(left);

      if (item.shortcut) {
        const shortcut = document.createElement('span');
        shortcut.className = 'context-menu-shortcut';
        shortcut.textContent = item.shortcut;
        btn.appendChild(shortcut);
      }

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.close(true);
        item.action();
      });
      btn.addEventListener('mousemove', () => {
        if (!btn.disabled && document.activeElement !== btn) btn.focus({ preventScroll: true });
      });

      this.menuEl.appendChild(btn);
    }

    this.menuEl.style.left = `${x}px`;
    this.menuEl.style.top = `${y}px`;
    this.menuEl.classList.remove('hidden');
    this.isOpen = true;

    // Ekran sinirlarina sigdir, sonra ilk etkin ogeye odaklan.
    requestAnimationFrame(() => {
      const rect = this.menuEl.getBoundingClientRect();
      const posX = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
      const posY = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
      this.menuEl.style.left = `${posX}px`;
      this.menuEl.style.top = `${posY}px`;
      this.enabledItems()[0]?.focus({ preventScroll: true });
    });
  }

  /** restoreFocus: secim ya da Esc sonrasi odagi menuyu acan ogeye geri ver. */
  close(restoreFocus = true): void {
    if (!this.isOpen) return;
    this.menuEl.classList.add('hidden');
    this.isOpen = false;
    if (restoreFocus) this.restoreFocusTo?.focus({ preventScroll: true });
    this.restoreFocusTo = null;
  }

  private enabledItems(): HTMLButtonElement[] {
    return Array.from(this.menuEl.querySelectorAll<HTMLButtonElement>('.bitig-context-menu-item:not(:disabled)'));
  }

  private handleKeydown(e: KeyboardEvent): void {
    const items = this.enabledItems();
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let next: HTMLButtonElement | undefined;
    switch (e.key) {
      case 'ArrowDown':
        next = items[(index + 1) % items.length];
        break;
      case 'ArrowUp':
        next = items[(index - 1 + items.length) % items.length];
        break;
      case 'Home':
        next = items[0];
        break;
      case 'End':
        next = items[items.length - 1];
        break;
      case 'Escape':
      case 'Tab':
        e.preventDefault();
        e.stopPropagation();
        this.close(true);
        return;
      default:
        return;
    }
    e.preventDefault();
    next?.focus({ preventScroll: true });
  }
}
