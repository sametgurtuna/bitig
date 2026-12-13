/// <reference path="./bitig.d.ts" />
import { Terminal, type ITheme } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { SearchAddon } from '@xterm/addon-search';
import type { WebglAddon } from '@xterm/addon-webgl';
import type { SavedPaneNode, SavedPaneLeaf } from '../../shared/workspaceTypes';
import { registerSmartLinks } from './smartLinks';

export type SplitDirection = 'row' | 'column';

export interface PaneLeaf {
  kind: 'leaf';
  id: string; // PTY session id
  terminal: Terminal;
  fitAddon: FitAddon;
  searchAddon: SearchAddon;
  webglAddon?: WebglAddon;
  webglTimer?: number;
  webglDisposed?: boolean;
  container: HTMLDivElement;
  resizeObserver: ResizeObserver;
  cwd?: string;
  title?: string;
  /** Bu pane'e bagli ghost-text oneri katmani (varsa). */
  suggestions?: InlineSuggestionHost;
  /** Bu pane'de en son biten komut (durum cubugunda gosterilir). */
  lastCommand?: { command: string; durationMs: number; exitCode?: number };
}

export interface PaneSplit {
  kind: 'split';
  direction: SplitDirection;
  ratio: number; // 0..1, ilk cocugun payi
  children: [PaneNode, PaneNode];
}

export type PaneNode = PaneLeaf | PaneSplit;

export interface TerminalFontOptions {
  /** Yedek zinciri eklenmis, hazir CSS font-family degeri. */
  fontFamily: string;
  fontSize: number;
}

export interface CreatePaneLeafOptions {
  command?: string;
  args?: string[];
  cwd?: string;
  onInput?: (data: string) => void;
  onWrite?: (leafId: string, data: string) => void;
  onContextMenu?: (event: MouseEvent, leaf: PaneLeaf) => void;
  /** Kabuk calisma dizinini degistirdiginde (OSC 7 / OSC 9;9) tetiklenir. */
  onCwdChange?: (leafId: string, cwd: string) => void;
  /** Kabuk entegrasyonu OSC 133;D ile onceki komutun bittigini ve cikis kodunu bildirdiginde. */
  onCommandFinished?: (leafId: string, exitCode: number | undefined) => void;
  copyOnSelect?: boolean;
  pasteOnRightClick?: boolean;
  scrollback?: number;
  /** WebGL GPU donanim hizlandirmali render etkin mi? (default: true). */
  webglRenderer?: boolean;
  /** Ghost-text oneri katmani; Tab/Ok tuslarini kabul icin yakalayabilir. */
  inlineSuggestions?: InlineSuggestionHost;
}

const WEBGL_VISIBILITY_RETRY_MS = 1000;

/** autocomplete.ts'teki InlineSuggestions'in panes.ts'in ihtiyac duydugu yuzeyi. */
export interface InlineSuggestionHost {
  attach(leaf: PaneLeaf): void;
  /** true donerse tus olayi shell'e iletilmez (oneri kabul/reddedildi). */
  handleKeyEvent(event: KeyboardEvent): boolean;
  handleInput(data: string): void;
  dispose(): void;
}

/**
 * OSC 7/9;9 ile gelen yolu Windows'ta kullanilabilir mutlak bir yola cevirir.
 * Kabul edilen bicimler: `file:///C:/yol`, `file://host/C:/yol`, `/C:/yol`,
 * `C:\yol`. Bos ya da cozulemeyen degerler icin bos metin doner.
 */
export function normalizeCwd(raw: string): string {
  let value = raw.trim();
  if (!value) return '';

  if (value.startsWith('file://')) {
    try {
      const url = new URL(value);
      value = decodeURIComponent(url.pathname);
    } catch {
      value = value.replace(/^file:\/\/[^/]*/, '');
      try {
        value = decodeURIComponent(value);
      } catch {
        // yuzde kodlamasi bozuksa ham hali kullan
      }
    }
  }

  // "/C:/Users/..." -> "C:/Users/..."
  if (/^\/[A-Za-z]:/.test(value)) value = value.slice(1);
  // Ters egik cizgileri normalize et, sondaki ayraci at (kok haric)
  value = value.replace(/\//g, '\\');
  if (value.length > 3 && value.endsWith('\\')) value = value.slice(0, -1);
  return value;
}

export async function createPaneLeaf(
  isReservedShortcut: (event: KeyboardEvent) => boolean,
  terminalTheme: ITheme,
  font: TerminalFontOptions,
  options?: CreatePaneLeafOptions
): Promise<PaneLeaf> {
  const { id } = await window.bitig.pty.create({
    cols: 80,
    rows: 24,
    command: options?.command,
    args: options?.args,
    cwd: options?.cwd
  });

  const container = document.createElement('div');
  container.className = 'pane-leaf';

  const terminal = new Terminal({
    cursorBlink: true,
    cursorStyle: 'bar',
    fontFamily: font.fontFamily,
    fontSize: font.fontSize,
    lineHeight: 1.2,
    letterSpacing: 0,
    rescaleOverlappingGlyphs: true,
    scrollback: options?.scrollback ?? 10000,
    allowTransparency: true,
    // Arama eslesme dekorasyonlari (registerDecoration) "proposed" API'dir;
    // bu bayrak olmadan SearchAddon.findNext hata firlatip hicbir sey bulmuyordu.
    allowProposedApi: true,
    theme: terminalTheme
  });

  const fitAddon = new FitAddon();
  const searchAddon = new SearchAddon();
  terminal.loadAddon(fitAddon);
  terminal.loadAddon(searchAddon);
  terminal.loadAddon(new WebLinksAddon());

  terminal.open(container);

  // Drag & Drop: Explorer'dan dosya/klasor suruklendiginde yolunu tirnaklayarak yapistir
  container.addEventListener('dragover', (event) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    container.classList.add('pane-drag-over');
  });

  container.addEventListener('dragleave', () => {
    container.classList.remove('pane-drag-over');
  });

  container.addEventListener('drop', (event) => {
    event.preventDefault();
    container.classList.remove('pane-drag-over');

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      const paths: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        let filePath = (file as any).path || file.name;
        if (filePath.includes(' ') && !filePath.startsWith('"')) {
          filePath = `"${filePath}"`;
        }
        paths.push(filePath);
      }
      if (paths.length > 0) {
        terminal.paste(paths.join(' '));
      }
    }
  });

  terminal.attachCustomKeyEventHandler((event) => {
    // Tab'in tarayici varsayilani odagi bir sonraki butona tasir (title bar,
    // durum cubugu). Terminalde bu asla istenmez: tusu xterm isleyecekse zaten
    // kendi preventDefault'unu yapar, ama biz olayi yuttugumuzda (return false)
    // o adim atlanir ve odak terminalden kacardi.
    if (event.type === 'keydown' && event.key === 'Tab') event.preventDefault();
    if (isReservedShortcut(event)) return false;
    // Ghost-text onerisi aktifse Tab/ArrowRight/End/Esc'i once oneri katmani
    // gorur; oneri yoksa tus dokunulmadan shell'e gider (kabugun kendi
    // tamamlamasi bozulmaz).
    if (options?.inlineSuggestions?.handleKeyEvent(event)) return false;
    return true;
  });
  terminal.onData((data) => {
    options?.inlineSuggestions?.handleInput(data);
    options?.onInput?.(data);
    if (options?.onWrite) {
      options.onWrite(id, data);
    } else {
      window.bitig.pty.write(id, data);
    }
  });

  // Metin secildiginde otomatik kopyalama (copyOnSelect)
  terminal.onSelectionChange(() => {
    if (options?.copyOnSelect && terminal.hasSelection()) {
      const selectedText = terminal.getSelection();
      if (selectedText) {
        void navigator.clipboard.writeText(selectedText);
      }
    }
  });

  const leaf: PaneLeaf = {
    kind: 'leaf',
    id,
    terminal,
    fitAddon,
    searchAddon,
    container,
    resizeObserver: null as unknown as ResizeObserver,
    cwd: options?.cwd
  };

  // Sag tik menusu ya da dogrudan yapistirma (pasteOnRightClick)
  container.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (options?.pasteOnRightClick) {
      void navigator.clipboard.readText().then((clipText) => {
        if (clipText) {
          terminal.paste(clipText);
        }
      });
    } else {
      options?.onContextMenu?.(event, leaf);
    }
  });

  registerSmartLinks(terminal, () => leaf.cwd);

  // Calisma dizini (CWD) takibi: OSC 7 (standart) ve OSC 9;9 (ConEmu/Windows
  // Terminal uyumlulugu). Kabuk entegrasyonu bu diziyi her prompt'ta yayar
  // (bkz. src/main/pty/shellIntegration.ts).
  const applyCwd = (raw: string): void => {
    const normalized = normalizeCwd(raw);
    if (!normalized || normalized === leaf.cwd) return;
    leaf.cwd = normalized;
    options?.onCwdChange?.(id, normalized);
  };

  try {
    terminal.parser.registerOscHandler(7, (data) => {
      applyCwd(data);
      return true;
    });
  } catch {
    // OSC 7 parser desteklenmiyorsa sessizce gec
  }

  try {
    terminal.parser.registerOscHandler(9, (data) => {
      // ConEmu formati: "9;<path>"; yalnizca dizin bildirimini isliyoruz.
      if (data.startsWith('9;')) applyCwd(data.slice(2));
      return true;
    });
  } catch {
    // OSC 9 parser desteklenmiyorsa sessizce gec
  }

  // OSC 133 (FinalTerm): su an yalnizca D (komut bitti; ";<kod>") isleniyor.
  // A/B/C isaretleri ileride komut bloklari (Damga) icin kullanilacak;
  // simdilik yutuluyor ki terminale ham metin olarak dusmesin.
  try {
    terminal.parser.registerOscHandler(133, (data) => {
      if (data === 'D' || data.startsWith('D;')) {
        const code = Number.parseInt(data.slice(2), 10);
        options?.onCommandFinished?.(id, Number.isFinite(code) ? code : undefined);
      }
      return true;
    });
  } catch {
    // OSC 133 parser desteklenmiyorsa sessizce gec
  }

  if (options?.inlineSuggestions) {
    leaf.suggestions = options.inlineSuggestions;
    options.inlineSuggestions.attach(leaf);
  }

  let resizePending = false;
  const resizeObserver = new ResizeObserver(() => {
    if (resizePending) return;
    resizePending = true;
    requestAnimationFrame(() => {
      resizePending = false;
      if (container.clientWidth === 0 || container.clientHeight === 0) return;
      fitAddon.fit();
      window.bitig.pty.resize(id, terminal.cols, terminal.rows);
    });
  });
  resizeObserver.observe(container);
  leaf.resizeObserver = resizeObserver;

  // WebGL can take noticeable time to initialize on some GPU drivers. Let the
  // terminal's first DOM-rendered frame appear before loading and compiling it.
  // Hidden restored tabs wait until they become visible, avoiding work for
  // terminals the user has not opened yet.
  if (options?.webglRenderer !== false) {
    const loadWebglWhenVisible = (): void => {
      if (leaf.webglDisposed) return;
      if (
        document.visibilityState === 'hidden' ||
        !leaf.container.isConnected ||
        leaf.container.getClientRects().length === 0
      ) {
        leaf.webglTimer = window.setTimeout(loadWebglWhenVisible, WEBGL_VISIBILITY_RETRY_MS);
        return;
      }

      void import('@xterm/addon-webgl')
        .then(({ WebglAddon: WebglAddonClass }) => {
          if (leaf.webglDisposed) return;
          if (
            document.visibilityState === 'hidden' ||
            !leaf.container.isConnected ||
            leaf.container.getClientRects().length === 0
          ) {
            leaf.webglTimer = window.setTimeout(loadWebglWhenVisible, WEBGL_VISIBILITY_RETRY_MS);
            return;
          }
          const addon = new WebglAddonClass();
          addon.onContextLoss(() => {
            addon.dispose();
            if (leaf.webglAddon === addon) leaf.webglAddon = undefined;
          });
          terminal.loadAddon(addon);
          leaf.webglAddon = addon;
        })
        .catch((error: unknown) => {
          console.warn('[Bitig] WebGL addon could not be initialized, using standard renderer:', error);
        });
    };
    leaf.webglTimer = window.setTimeout(loadWebglWhenVisible, 250);
  }

  return leaf;
}

export function disposePaneLeaf(leaf: PaneLeaf): void {
  leaf.suggestions?.dispose();
  leaf.resizeObserver.disconnect();
  leaf.webglDisposed = true;
  if (leaf.webglTimer) window.clearTimeout(leaf.webglTimer);
  leaf.webglAddon?.dispose();
  window.bitig.pty.dispose(leaf.id);
  leaf.terminal.dispose();
  leaf.container.remove();
}

/** targetId'li leaf'i, yaninda newLeaf olacak sekilde bir split node'a cevirir. */
export function splitLeaf(
  root: PaneNode,
  targetId: string,
  direction: SplitDirection,
  newLeaf: PaneLeaf
): PaneNode {
  if (root.kind === 'leaf') {
    if (root.id !== targetId) return root;
    return { kind: 'split', direction, ratio: 0.5, children: [root, newLeaf] };
  }
  const [a, b] = root.children;
  return {
    ...root,
    children: [splitLeaf(a, targetId, direction, newLeaf), splitLeaf(b, targetId, direction, newLeaf)]
  };
}

/**
 * targetId'li leaf'i agactan cikarir. Ebeveyni split node'du ve tek cocuk
 * kaldiysa, kalan kardes yukari tasinir. Kok leaf kapatiliyorsa null doner.
 */
export function closeLeafFromTree(root: PaneNode, targetId: string): PaneNode | null {
  if (root.kind === 'leaf') return root.id === targetId ? null : root;

  const [a, b] = root.children;
  if (a.kind === 'leaf' && a.id === targetId) return b;
  if (b.kind === 'leaf' && b.id === targetId) return a;

  return {
    ...root,
    children: [closeLeafFromTree(a, targetId) ?? a, closeLeafFromTree(b, targetId) ?? b]
  };
}

export function collectLeaves(root: PaneNode): PaneLeaf[] {
  if (root.kind === 'leaf') return [root];
  return [...collectLeaves(root.children[0]), ...collectLeaves(root.children[1])];
}

export function findLeaf(root: PaneNode, id: string): PaneLeaf | undefined {
  if (root.kind === 'leaf') return root.id === id ? root : undefined;
  return findLeaf(root.children[0], id) ?? findLeaf(root.children[1], id);
}

/**
 * Yonsel pane odaklama (Alt+Left/Right/Up/Down).
 * Ekranda cizili pane'lerin merkez koordinatlarini karsilastirarak
 * istenen yondeki en yakin komsu leaf'in id'sini bulur.
 */
export function navigateDirection(
  root: PaneNode,
  activeLeafId: string,
  direction: 'left' | 'right' | 'up' | 'down'
): string | null {
  const leaves = collectLeaves(root);
  if (leaves.length < 2) return null;

  const activeLeaf = leaves.find((l) => l.id === activeLeafId);
  if (!activeLeaf) return null;

  const activeRect = activeLeaf.container.getBoundingClientRect();
  const activeCenter = {
    x: activeRect.left + activeRect.width / 2,
    y: activeRect.top + activeRect.height / 2
  };

  let bestId: string | null = null;
  let bestScore = Infinity;

  for (const candidate of leaves) {
    if (candidate.id === activeLeafId) continue;
    const rect = candidate.container.getBoundingClientRect();
    const center = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    };

    const dx = center.x - activeCenter.x;
    const dy = center.y - activeCenter.y;

    let isMatch = false;
    let primaryDist = 0;
    let crossDist = 0;

    switch (direction) {
      case 'left':
        if (dx < -5) {
          isMatch = true;
          primaryDist = -dx;
          crossDist = Math.abs(dy);
        }
        break;
      case 'right':
        if (dx > 5) {
          isMatch = true;
          primaryDist = dx;
          crossDist = Math.abs(dy);
        }
        break;
      case 'up':
        if (dy < -5) {
          isMatch = true;
          primaryDist = -dy;
          crossDist = Math.abs(dx);
        }
        break;
      case 'down':
        if (dy > 5) {
          isMatch = true;
          primaryDist = dy;
          crossDist = Math.abs(dx);
        }
        break;
    }

    if (isMatch) {
      // Birincil eksen mesafesi + capraz eksen agirligi
      const score = primaryDist + crossDist * 1.5;
      if (score < bestScore) {
        bestScore = score;
        bestId = candidate.id;
      }
    }
  }

  return bestId;
}

/**
 * Pane agacindan DOM alt-agaci uretir.
 * isZoomed true ise sadece aktif leaf gorunur, digerleri gizlenir.
 */
export function renderPaneTree(
  root: PaneNode,
  activeLeafId: string,
  highlightActive: boolean,
  onFocusLeaf: (id: string) => void,
  isZoomed = false
): HTMLElement {
  if (isZoomed) {
    const activeLeaf = findLeaf(root, activeLeafId) || collectLeaves(root)[0];
    if (activeLeaf) {
      activeLeaf.container.classList.remove('pane-leaf-zoomed-hidden');
      activeLeaf.container.classList.add('pane-leaf-zoomed');
      activeLeaf.container.classList.remove('pane-leaf-active');
      activeLeaf.container.onmousedown = () => onFocusLeaf(activeLeaf.id);
      return activeLeaf.container;
    }
  }

  return renderPaneNodeInternal(root, activeLeafId, highlightActive, onFocusLeaf);
}

function refitLeaves(node: PaneNode): void {
  for (const leaf of collectLeaves(node)) {
    if (leaf.container.clientWidth === 0 || leaf.container.clientHeight === 0) continue;
    try {
      leaf.fitAddon.fit();
      window.bitig.pty.resize(leaf.id, leaf.terminal.cols, leaf.terminal.rows);
    } catch {}
  }
}

function renderPaneNodeInternal(
  node: PaneNode,
  activeLeafId: string,
  highlightActive: boolean,
  onFocusLeaf: (id: string) => void
): HTMLElement {
  if (node.kind === 'leaf') {
    node.container.classList.remove('pane-leaf-zoomed');
    node.container.classList.remove('pane-leaf-zoomed-hidden');
    node.container.classList.toggle('pane-leaf-active', highlightActive && node.id === activeLeafId);
    node.container.onmousedown = () => onFocusLeaf(node.id);
    return node.container;
  }

  const wrapper = document.createElement('div');
  wrapper.className = `pane-split pane-split-${node.direction}`;

  const [a, b] = node.children;

  const aSlot = document.createElement('div');
  aSlot.className = 'pane-slot';
  aSlot.style.flex = `${node.ratio} ${node.ratio} 0px`;
  aSlot.appendChild(renderPaneNodeInternal(a, activeLeafId, highlightActive, onFocusLeaf));

  const bSlot = document.createElement('div');
  bSlot.className = 'pane-slot';
  bSlot.style.flex = `${1 - node.ratio} ${1 - node.ratio} 0px`;
  bSlot.appendChild(renderPaneNodeInternal(b, activeLeafId, highlightActive, onFocusLeaf));

  const divider = document.createElement('div');
  divider.className = `pane-divider pane-divider-${node.direction}`;
  wirePaneDivider(divider, wrapper, node, aSlot, bSlot);

  wrapper.append(aSlot, divider, bSlot);
  return wrapper;
}

function wirePaneDivider(
  divider: HTMLDivElement,
  wrapper: HTMLDivElement,
  splitNode: PaneSplit,
  aSlot: HTMLDivElement,
  bSlot: HTMLDivElement
): void {
  const MIN_FRACTION = 0.08;

  divider.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const isRow = splitNode.direction === 'row';
    const rect = wrapper.getBoundingClientRect();
    const totalSize = isRow ? rect.width : rect.height;
    if (totalSize <= 0) return;

    divider.classList.add('dragging');
    document.body.classList.add(isRow ? 'pane-resizing-row' : 'pane-resizing-col');

    let moveRafId: number | null = null;

    const onMouseMove = (moveEvent: MouseEvent): void => {
      const pos = isRow ? moveEvent.clientX - rect.left : moveEvent.clientY - rect.top;
      const ratio = Math.min(1 - MIN_FRACTION, Math.max(MIN_FRACTION, pos / totalSize));
      splitNode.ratio = ratio;
      aSlot.style.flex = `${ratio} ${ratio} 0px`;
      bSlot.style.flex = `${1 - ratio} ${1 - ratio} 0px`;

      if (moveRafId === null) {
        moveRafId = requestAnimationFrame(() => {
          moveRafId = null;
          refitLeaves(splitNode);
        });
      }
    };

    const onMouseUp = (): void => {
      divider.classList.remove('dragging');
      document.body.classList.remove('pane-resizing-row', 'pane-resizing-col');
      if (moveRafId !== null) {
        cancelAnimationFrame(moveRafId);
        moveRafId = null;
      }
      refitLeaves(splitNode);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  });
}

export function serializePaneTree(node: PaneNode, profileId?: string): SavedPaneNode {
  if (node.kind === 'leaf') {
    return {
      kind: 'leaf',
      profileId,
      cwd: node.cwd,
      title: node.title
    };
  }
  return {
    kind: 'split',
    direction: node.direction,
    ratio: node.ratio,
    children: [
      serializePaneTree(node.children[0], profileId),
      serializePaneTree(node.children[1], profileId)
    ]
  };
}

export async function deserializePaneTree(
  savedNode: SavedPaneNode,
  createLeafFn: (savedLeaf: SavedPaneLeaf) => Promise<PaneLeaf>
): Promise<PaneNode> {
  if (savedNode.kind === 'leaf') {
    return await createLeafFn(savedNode);
  }
  const [leftSaved, rightSaved] = savedNode.children;
  const leftNode = await deserializePaneTree(leftSaved, createLeafFn);
  const rightNode = await deserializePaneTree(rightSaved, createLeafFn);
  return {
    kind: 'split',
    direction: savedNode.direction,
    ratio: savedNode.ratio,
    children: [leftNode, rightNode]
  };
}
