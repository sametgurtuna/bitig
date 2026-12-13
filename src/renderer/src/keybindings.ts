import {
  ACTION_DEFINITIONS,
  DEFAULT_KEYBINDINGS,
  normalizeKeyCombo,
  type ActionDefinition,
  type ActionId
} from '../../shared/actionTypes';

/**
 * Tum klavye kisayollarini tek bir merkezden cozen ve eylemlere yonlendiren yonetici.
 * xterm.js ile isletim sistemi/uygulama kisayollari arasindaki cakismalari onler.
 */
export class KeybindingManager {
  private bindings: Record<string, string> = { ...DEFAULT_KEYBINDINGS };
  private readonly actionsByKey = new Map<string, ActionId>();
  private readonly handlers = new Map<ActionId, () => void | Promise<void>>();

  constructor() {
    this.setBindings();
    window.addEventListener('keydown', (event) => this.handleKeydown(event));
    // Tab ile DOM odak gezintisi bir terminal uygulamasinda istenmez: odak
    // sessizce title bar / durum cubugu butonlarina kayiyor ve sonraki Enter
    // (or. yayin modu butonu) yanlislikla tetikleniyordu. Yalniz gercek metin
    // alanlarinda (modal girdileri, ayarlar formu) varsayilan davranis korunur.
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Tab' || event.defaultPrevented) return;
        if (isTextEntry(event.target)) return;
        // Modal ve ayarlar paneli icinde klavyeyle gezinme serbest (modal
        // kendi odak tuzagini uygular); yasak yalnizca krom butonlari icin.
        if (event.target instanceof Element && event.target.closest('.bx-modal, #settings-panel')) return;
        event.preventDefault();
      },
      true
    );
  }

  setBindings(customBindings?: Record<string, string>): void {
    this.bindings = { ...DEFAULT_KEYBINDINGS, ...(customBindings || {}) };
    this.actionsByKey.clear();
    for (const [id, key] of Object.entries(this.bindings)) {
      if (!key) continue;
      const combo = key.toLowerCase();
      if (!this.actionsByKey.has(combo)) this.actionsByKey.set(combo, id as ActionId);
    }
  }

  getBindings(): Record<string, string> {
    return { ...this.bindings };
  }

  getBinding(actionId: ActionId): string {
    return this.bindings[actionId] || DEFAULT_KEYBINDINGS[actionId] || '';
  }

  registerAction(actionId: ActionId, handler: () => void | Promise<void>): void {
    this.handlers.set(actionId, handler);
  }

  /** Komut paleti gibi kisayol disi tetikleyiciler icin kayitli eylem isleyicisi. */
  getHandler(actionId: ActionId): (() => void | Promise<void>) | undefined {
    return this.handlers.get(actionId);
  }

  /**
   * Belirtilen tus kombinasyonunun baska bir eylem tarafindan kullanilip
   * kullanilmadigini kontrol eder.
   */
  findConflict(actionId: ActionId, keyCombo: string): ActionDefinition | null {
    if (!keyCombo) return null;
    const normalizedTarget = keyCombo.toLowerCase();

    for (const def of ACTION_DEFINITIONS) {
      if (def.id === actionId) continue;
      const current = (this.bindings[def.id] || def.defaultKeys || '').toLowerCase();
      if (current === normalizedTarget) {
        return def;
      }
    }
    return null;
  }

  /**
   * xterm.attachCustomKeyEventHandler icin:
   * Eger tus kombinasyonu Bitig'in kayitli bir kisayoluysa true doner
   * ve terminalin bu tusu duz metin olarak yutmasini onler.
   */
  isReserved(event: KeyboardEvent): boolean {
    return event.type === 'keydown' && this.resolve(event) !== undefined;
  }

  private resolve(event: KeyboardEvent): (() => void | Promise<void>) | undefined {
    const combo = normalizeKeyCombo(event);
    const id = combo && this.actionsByKey.get(combo.toLowerCase());
    return id ? this.handlers.get(id) : undefined;
  }

  private handleKeydown(event: KeyboardEvent): void {
    const handler = this.resolve(event);
    if (!handler) return;
    event.preventDefault();
    void handler();
  }
}

/** Tab'in dogal davranisini koruyacak gercek metin girdisi mi? */
function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}
