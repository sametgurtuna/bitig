import { buildFontStack, type AppearanceController } from './appearance';
import { loadUsableFonts, type FontInfo } from './fonts';
import type { UpdateStatus } from '../../shared/updaterTypes';
import type { BitigTheme } from '../../shared/themeTypes';
import type { BackgroundImageFit, BitigSettings } from '../../shared/settingsTypes';
import {
  ACTION_DEFINITIONS,
  normalizeKeyCombo,
  type ActionCategory,
  type ActionId
} from '../../shared/actionTypes';
import { DEFAULT_AI_SETTINGS, type AiProviderType } from '../../shared/aiTypes';
import type { KeybindingManager } from './keybindings';
import { icon } from './icons';
import { actionDescription, actionName, currentLanguage, t } from './i18n';
import { kbdKeys } from './modal';
import type { MessageKey } from '../../shared/i18n/en';
import type { UiLanguage } from '../../shared/settingsTypes';

const FIT_LABELS: Record<BackgroundImageFit, MessageKey> = {
  cover: 'bg.fit.cover',
  contain: 'bg.fit.contain',
  center: 'bg.fit.center',
  tile: 'bg.fit.tile'
};

/** Sample Nerd Font icons shown in the preview (Powerline + Devicons). */
const NERD_FONT_SAMPLE_ICONS = '\uE0B0  \uE706  \uF09B  \uF07B  \uE62B  \uF120';

/**
 * A settings panel similar to Windows Terminal's own: opened via the gear
 * button in the title bar, replaces #terminal-shell in place. Covers
 * Appearance, Shell Profiles, Font, and Keyboard Shortcuts sections.
 */
/** Left-rail navigation groups; order here is the order shown in the sidebar. */
const NAV_GROUPS: { id: string; label: MessageKey; icon: string }[] = [
  { id: 'appearance', label: 'nav.appearance', icon: icon('palette') },
  { id: 'terminal', label: 'nav.terminal', icon: icon('terminal') },
  { id: 'keyboard', label: 'nav.keyboard', icon: icon('keyboard') },
  { id: 'ai', label: 'nav.ai', icon: icon('sparkle') },
  { id: 'cockpit', label: 'nav.cockpit', icon: icon('radar') },
  { id: 'notifications', label: 'nav.notifications', icon: icon('bell') },
  { id: 'plugins', label: 'nav.plugins', icon: icon('plug') },
  { id: 'about', label: 'nav.about', icon: icon('bitig') }
];

const LANGUAGE_OPTIONS: { value: UiLanguage; label: () => string }[] = [
  { value: 'auto', label: () => t('lang.auto') },
  { value: 'en', label: () => 'English' },
  { value: 'tr', label: () => 'Türkçe' }
];

export class SettingsPanel {
  private isOpen = false;
  private unsubscribeUpdater?: () => void;
  // The font list requires spawning PowerShell + hundreds of canvas
  // measurements; it's loaded once on first open, not on every render.
  private fonts: FontInfo[] | null = null;
  private fontsLoading = false;
  private recordingActionId: ActionId | null = null;
  // Which nav group is showing; persists across re-renders (theme changes,
  // slider drags, etc.) so the panel doesn't jump back to the top.
  private activeGroup: string = NAV_GROUPS[0].id;
  private searchQuery: string = '';

  constructor(
    private readonly panelEl: HTMLElement,
    private readonly terminalShellEl: HTMLElement,
    private readonly toggleBtn: HTMLButtonElement,
    private readonly appearance: AppearanceController,
    private readonly keybindings: KeybindingManager,
    private readonly onClose: () => void
  ) {
    this.appearance.onChange(() => {
      if (this.isOpen) this.render();
    });
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(): void {
    this.isOpen = true;
    this.recordingActionId = null;
    this.terminalShellEl.classList.add('hidden');
    this.panelEl.classList.remove('hidden');
    this.toggleBtn.classList.add('active');
    this.toggleBtn.setAttribute('aria-expanded', 'true');
    document.addEventListener('keydown', this.handleKeydown, true);
    this.render();
    this.panelEl.querySelector<HTMLInputElement>('.settings-search-input')?.focus();
  }

  /** Loads the font list once; re-renders the panel when done. */
  private async ensureFontsLoaded(): Promise<void> {
    if (this.fonts || this.fontsLoading) return;
    this.fontsLoading = true;
    try {
      const selected = this.appearance.getState()?.settings.terminal.fontFamily;
      this.fonts = await loadUsableFonts(selected);
    } catch (error) {
      console.error(`[Bitig] Failed to load font list: ${String(error)}`);
      this.fonts = [];
    } finally {
      this.fontsLoading = false;
      if (this.isOpen && (this.activeGroup === 'appearance' || this.searchQuery.trim())) this.render();
    }
  }

  /** Ayarlari belirli bir grupla acar (or. profil menusundeki "Profilleri duzenle"). */
  openGroup(groupId: string): void {
    this.activeGroup = groupId;
    this.searchQuery = '';
    if (this.isOpen) this.render();
    else this.open();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.searchQuery = '';
    this.unsubscribeUpdater?.();
    this.unsubscribeUpdater = undefined;
    this.panelEl.replaceChildren();
    this.toggleBtn.setAttribute('aria-expanded', 'false');
    this.recordingActionId = null;
    this.panelEl.classList.add('hidden');
    this.terminalShellEl.classList.remove('hidden');
    this.toggleBtn.classList.remove('active');
    document.removeEventListener('keydown', this.handleKeydown, true);
    this.onClose();
  }

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    // If a shortcut key is currently being recorded
    if (this.recordingActionId) {
      event.preventDefault();
      event.stopPropagation();

      // Escape alone cancels the recording
      if (event.key === 'Escape' && !event.ctrlKey && !event.altKey && !event.shiftKey) {
        this.recordingActionId = null;
        this.render();
        return;
      }

      const combo = normalizeKeyCombo(event);
      if (combo) {
        const actionId = this.recordingActionId;
        this.recordingActionId = null;
        window.bitig.settings.set({
          keybindings: { [actionId]: combo }
        });
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (this.searchQuery) {
        this.searchQuery = '';
        this.render();
      } else this.close();
    }
  };

  private render(): void {
    const state = this.appearance.getState();
    if (!state) return;
    const { themes, settings } = state;

    this.unsubscribeUpdater?.();
    this.unsubscribeUpdater = undefined;
    const searching = Boolean(this.searchQuery.trim());
    if (searching || this.activeGroup === 'appearance') void this.ensureFontsLoaded();
    const groupSections: Record<string, () => HTMLElement[]> = {
      appearance: () => [
        this.buildLanguageSection(settings),
        this.buildThemeSection(themes, settings),
        this.buildFontSection(settings),
        this.buildOpacitySection(settings),
        this.buildBackgroundImageSection(settings)
      ],
      terminal: () => [this.buildProfileSection(settings), this.buildTerminalAdvancedSection(settings)],
      keyboard: () => [this.buildKeybindingsSection(settings)],
      ai: () => [this.buildBilgeAiSection(settings)],
      cockpit: () => [this.buildCockpitSection(settings)],
      notifications: () => [this.buildTelemetrySection(settings)],
      plugins: () => [this.buildPluginsSection()],
      about: () => [this.buildAboutSection()]
    };

    const content = document.createElement('div');
    content.className = 'settings-content';
    for (const group of NAV_GROUPS) {
      if (!searching && group.id !== this.activeGroup) continue;
      const groupEl = document.createElement('div');
      groupEl.className = 'settings-group';
      groupEl.dataset.group = group.id;
      if (group.id !== this.activeGroup) groupEl.classList.add('hidden');
      groupEl.append(...groupSections[group.id]());
      content.appendChild(groupEl);
    }
    content.appendChild(this.buildResetSection());

    const body = document.createElement('div');
    body.className = 'settings-body';
    body.append(this.buildNav(), content);

    // Keep the search field mounted across filtering, font loading and preference updates.
    const previous = this.panelEl.querySelector('.settings-body');
    if (previous) {
      const input = this.panelEl.querySelector<HTMLInputElement>('.settings-search-input');
      if (input && input.value !== this.searchQuery) input.value = this.searchQuery;
      const oldContent = previous.querySelector('.settings-content');
      const scrollTop = oldContent?.scrollTop ?? 0;
      const samePage = oldContent?.firstElementChild?.getAttribute('data-group') === this.activeGroup;
      previous.replaceWith(body);
      if (samePage && !searching) content.scrollTop = scrollTop;
    } else this.panelEl.replaceChildren(this.buildHeader(), body);
    if (searching) this.applySearchFilter();
  }

  private buildNav(): HTMLElement {
    const nav = document.createElement('nav');
    nav.className = 'settings-nav';
    for (const group of NAV_GROUPS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'settings-nav-item' + (group.id === this.activeGroup ? ' active' : '');
      btn.innerHTML = `<span class="settings-nav-icon">${group.icon}</span>`;
      const navLabel = document.createElement('span');
      navLabel.className = 'settings-nav-label';
      navLabel.textContent = t(group.label);
      btn.appendChild(navLabel);
      if (group.id === this.activeGroup) btn.setAttribute('aria-current', 'page');
      btn.addEventListener('click', () => {
        if (this.activeGroup === group.id) return;
        this.activeGroup = group.id;
        this.render();
      });
      nav.appendChild(btn);
    }
    return nav;
  }

  private buildHeader(): HTMLElement {
    const header = document.createElement('div');
    header.className = 'settings-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'settings-header-title-group';

    const title = document.createElement('h2');
    title.textContent = t('settings.title');
    titleGroup.appendChild(title);

    const searchWrap = document.createElement('div');
    searchWrap.className = 'settings-search-wrap';
    searchWrap.innerHTML = `<span class="settings-search-icon">${icon('search')}</span>`;

    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'settings-search-input';
    searchInput.placeholder = t('settings.searchPlaceholder');
    searchInput.setAttribute('aria-label', t('settings.searchPlaceholder'));
    searchInput.value = this.searchQuery;
    searchInput.spellcheck = false;

    searchInput.addEventListener('input', () => {
      const wasSearching = Boolean(this.searchQuery.trim());
      this.searchQuery = searchInput.value;
      if (wasSearching !== Boolean(this.searchQuery.trim())) this.render();
      else this.applySearchFilter();
    });

    searchWrap.appendChild(searchInput);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'settings-close-btn';
    closeBtn.type = 'button';
    closeBtn.title = t('settings.close');
    closeBtn.setAttribute('aria-label', t('settings.close'));
    closeBtn.innerHTML = icon('x');
    closeBtn.addEventListener('click', () => this.close());

    header.append(titleGroup, searchWrap, closeBtn);
    return header;
  }

  private applySearchFilter(): void {
    const query = this.searchQuery.trim().toLowerCase();
    const groups = this.panelEl.querySelectorAll('.settings-group') as NodeListOf<HTMLElement>;
    const nav = this.panelEl.querySelector('.settings-nav') as HTMLElement | null;

    if (!query) {
      if (nav) nav.style.display = '';
      groups.forEach((groupEl) => {
        const isCurrent = groupEl.dataset.group === this.activeGroup;
        groupEl.classList.toggle('hidden', !isCurrent);
        const sections = groupEl.querySelectorAll('.settings-section') as NodeListOf<HTMLElement>;
        sections.forEach((s) => {
          s.style.display = '';
        });
      });
      const emptyEl = this.panelEl.querySelector('.settings-search-empty');
      emptyEl?.remove();
      return;
    }

    if (nav) nav.style.display = 'none';
    let matchCount = 0;

    groups.forEach((groupEl) => {
      let groupHasMatch = false;
      const sections = groupEl.querySelectorAll('.settings-section') as NodeListOf<HTMLElement>;
      sections.forEach((sec) => {
        const text = (sec.textContent || '').toLowerCase();
        const matches = text.includes(query);
        sec.style.display = matches ? '' : 'none';
        if (matches) {
          groupHasMatch = true;
          matchCount++;
        }
      });
      groupEl.classList.toggle('hidden', !groupHasMatch);
    });

    let emptyEl = this.panelEl.querySelector('.settings-search-empty') as HTMLElement | null;
    if (matchCount === 0) {
      if (!emptyEl) {
        emptyEl = document.createElement('div');
        emptyEl.className = 'settings-search-empty';
        const emptyIcon = document.createElement('div');
        emptyIcon.className = 'settings-empty-icon';
        emptyIcon.innerHTML = icon('search');
        const emptyTitle = document.createElement('div');
        emptyTitle.className = 'settings-empty-title';
        const emptyDesc = document.createElement('div');
        emptyDesc.className = 'settings-empty-desc';
        emptyDesc.textContent = t('settings.noMatch.desc');
        emptyEl.append(emptyIcon, emptyTitle, emptyDesc);
        const content = this.panelEl.querySelector('.settings-content');
        content?.appendChild(emptyEl);
      }
      const emptyTitle = emptyEl?.querySelector('.settings-empty-title');
      if (emptyTitle) emptyTitle.textContent = t('settings.noMatch.title', { query: this.searchQuery.trim() });
    } else {
      emptyEl?.remove();
    }
  }

  /** Arayuz dili: degisiklik yeni pencerelerde uygulanir (bkz. i18n.ts). */
  private buildLanguageSection(settings: BitigSettings): HTMLElement {
    const section = this.buildSection(t('lang.title'));

    const desc = document.createElement('p');
    desc.className = 'settings-desc';
    desc.textContent = t('lang.desc');

    const row = document.createElement('div');
    row.className = 'settings-row';
    const label = document.createElement('label');
    label.className = 'settings-label';
    label.textContent = t('lang.label');
    label.htmlFor = 'settings-language-select';

    const select = document.createElement('select');
    select.id = 'settings-language-select';
    select.className = 'settings-select';
    const current = settings.language ?? 'auto';
    for (const option of LANGUAGE_OPTIONS) {
      const opt = document.createElement('option');
      opt.value = option.value;
      opt.textContent = option.label();
      opt.selected = option.value === current;
      select.appendChild(opt);
    }

    const newWindowBtn = document.createElement('button');
    newWindowBtn.type = 'button';
    newWindowBtn.className = 'settings-btn-secondary';
    newWindowBtn.textContent = t('lang.openWindow');
    newWindowBtn.addEventListener('click', () => window.bitig.windowControls.newWindow());

    // Secilen dil bu pencerede zaten etkinse yeni pencere dugmesi gereksiz.
    const syncButton = (value: string): void => {
      const effective = value === 'auto' ? undefined : value;
      newWindowBtn.hidden = effective === undefined || effective === currentLanguage();
    };
    syncButton(current);
    select.addEventListener('change', () => {
      window.bitig.settings.set({ language: select.value as UiLanguage });
      syncButton(select.value);
    });

    row.append(label, select, newWindowBtn);
    section.append(desc, row);
    return section;
  }

  private buildProfileSection(settings: BitigSettings): HTMLElement {
    const section = this.buildSection(t('profiles.title'));

    const desc = document.createElement('p');
    desc.className = 'settings-desc';
    desc.textContent = t('profiles.desc');

    const row = document.createElement('div');
    row.className = 'settings-row';

    const label = document.createElement('label');
    label.className = 'settings-label';
    label.textContent = t('profiles.default');
    label.htmlFor = 'settings-default-profile-select';

    const select = document.createElement('select');
    select.id = 'settings-default-profile-select';
    select.className = 'settings-select';

    const profiles = settings.profiles || [];
    for (const profile of profiles) {
      const option = document.createElement('option');
      option.value = profile.id;
      option.textContent = profile.name;
      if (profile.id === settings.defaultProfileId) {
        option.selected = true;
      }
      select.appendChild(option);
    }

    select.addEventListener('change', () => {
      window.bitig.settings.set({ defaultProfileId: select.value });
    });

    row.append(label, select);

    const profileList = document.createElement('div');
    profileList.className = 'profile-badge-list';
    for (const p of profiles) {
      const badge = document.createElement('div');
      badge.className = 'profile-badge';
      if (p.color) badge.style.setProperty('--profile-color', p.color);
      const badgeIcon = document.createElement('span');
      badgeIcon.className = 'profile-badge-icon';
      badgeIcon.innerHTML = icon('terminal');
      const badgeName = document.createElement('span');
      badgeName.className = 'profile-badge-name';
      badgeName.textContent = p.name;
      const badgeCmd = document.createElement('span');
      badgeCmd.className = 'profile-badge-cmd';
      badgeCmd.textContent = p.command;
      badge.append(badgeIcon, badgeName, badgeCmd);
      profileList.appendChild(badge);
    }

    const refresh = document.createElement('button');
    refresh.type = 'button';
    refresh.className = 'settings-btn-secondary';
    refresh.textContent = t('profiles.refresh');
    refresh.addEventListener('click', async () => {
      refresh.disabled = true;
      try {
        await window.bitig.settings.refreshProfiles();
      } finally {
        refresh.disabled = false;
      }
    });
    section.append(desc, row, profileList);
    if (!profiles.some((p) => /(?:^|[\\/])pwsh(?:\.exe)?$/i.test(p.command))) {
      const tip = document.createElement('p');
      tip.className = 'settings-desc';
      const command = document.createElement('code');
      command.textContent = 'winget install --id Microsoft.PowerShell --source winget';
      tip.append(t('profiles.install'), ' ', command);
      section.appendChild(tip);
    }
    section.appendChild(refresh);
    return section;
  }

  private buildToggleRow(
    label: string,
    checked: boolean,
    onChange: (checked: boolean) => void
  ): HTMLElement {
    const row = document.createElement('div');
    row.className = 'settings-row settings-toggle-row';

    const lbl = document.createElement('label');
    lbl.className = 'settings-label';
    lbl.textContent = label;

    const switchLabel = document.createElement('label');
    switchLabel.className = 'bitig-switch';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.setAttribute('role', 'switch');
    input.setAttribute('aria-label', label);

    const slider = document.createElement('span');
    slider.className = 'bitig-switch-slider';

    input.addEventListener('change', () => {
      onChange(input.checked);
    });

    lbl.addEventListener('click', () => {
      input.checked = !input.checked;
      onChange(input.checked);
    });

    switchLabel.append(input, slider);
    row.append(lbl, switchLabel);
    return row;
  }

  private buildTerminalAdvancedSection(settings: BitigSettings): HTMLElement {
    const section = this.buildSection(t('term.title'));

    const desc = document.createElement('p');
    desc.className = 'settings-desc';
    desc.textContent = t('term.desc');

    // 1. Copy on Select
    const copyRow = this.buildToggleRow(
      t('term.copyOnSelect'),
      Boolean(settings.terminal.copyOnSelect),
      (checked) => {
        window.bitig.settings.set({ terminal: { copyOnSelect: checked } });
      }
    );

    // 2. Paste on Right Click
    const pasteRow = this.buildToggleRow(
      t('term.pasteOnRightClick'),
      Boolean(settings.terminal.pasteOnRightClick),
      (checked) => {
        window.bitig.settings.set({ terminal: { pasteOnRightClick: checked } });
      }
    );

    // 3. Confirm Before Close
    const confirmRow = this.buildToggleRow(
      t('term.confirmClose'),
      settings.terminal.confirmBeforeClose !== false,
      (checked) => {
        window.bitig.settings.set({ terminal: { confirmBeforeClose: checked } });
      }
    );

    // 4. Restore Session on Launch
    const restoreRow = this.buildToggleRow(
      t('term.restoreSession'),
      Boolean(settings.terminal.restoreSession),
      (checked) => {
        window.bitig.settings.set({ terminal: { restoreSession: checked } });
      }
    );

    // 5. Show Status Bar
    const statusRow = this.buildToggleRow(
      t('term.statusBar'),
      settings.terminal.showStatusBar !== false,
      (checked) => {
        window.bitig.settings.set({ terminal: { showStatusBar: checked } });
      }
    );

    // 6. Scrollback Buffer
    const scrollRow = document.createElement('div');
    scrollRow.className = 'settings-row';
    const scrollLabel = document.createElement('label');
    scrollLabel.className = 'settings-label';
    scrollLabel.textContent = t('term.scrollback');
    const scrollSelect = document.createElement('select');
    scrollSelect.className = 'settings-select';
    const scrollOptions = [1000, 2000, 5000, 10000, 20000, 50000];
    const currentScroll = settings.terminal.scrollback ?? 10000;
    for (const val of scrollOptions) {
      const opt = document.createElement('option');
      opt.value = String(val);
      opt.textContent = t('term.lines', { n: val.toLocaleString(currentLanguage()) });
      if (val === currentScroll) opt.selected = true;
      scrollSelect.appendChild(opt);
    }
    scrollSelect.addEventListener('change', () => {
      window.bitig.settings.set({ terminal: { scrollback: Number(scrollSelect.value) } });
    });
    scrollRow.append(scrollLabel, scrollSelect);

    // 7. Inline Suggestions (ghost text)
    const suggestRow = this.buildToggleRow(
      t('term.suggestions'),
      settings.terminal.inlineSuggestions !== false,
      (checked) => {
        window.bitig.settings.set({ terminal: { inlineSuggestions: checked } });
      }
    );

    // 8. Shell Integration (OSC 7 -> live tab titles)
    const shellIntRow = this.buildToggleRow(
      t('term.shellIntegration'),
      settings.terminal.shellIntegration !== false,
      (checked) => {
        window.bitig.settings.set({ terminal: { shellIntegration: checked } });
      }
    );

    // 9. WebGL Hardware Acceleration
    const webglRow = this.buildToggleRow(
      t('term.webgl'),
      settings.terminal.webglRenderer !== false,
      (checked) => {
        window.bitig.settings.set({ terminal: { webglRenderer: checked } });
      }
    );

    // 10. Windows Explorer Context Menu
    const contextMenuRow = document.createElement('div');
    contextMenuRow.className = 'settings-row';
    const contextMenuLabel = document.createElement('label');
    contextMenuLabel.className = 'settings-label';
    contextMenuLabel.textContent = t('term.explorer');
    const contextMenuBtn = document.createElement('button');
    contextMenuBtn.type = 'button';
    contextMenuBtn.className = 'settings-btn-secondary';
    contextMenuBtn.textContent = t('term.explorerChecking');

    const checkContextStatus = async (): Promise<void> => {
      try {
        const isRegistered = await window.bitig.workspace.isContextMenuRegistered();
        contextMenuBtn.textContent = isRegistered ? t('term.explorerRemove') : t('term.explorerAdd');
        contextMenuBtn.onclick = async () => {
          contextMenuBtn.disabled = true;
          await window.bitig.workspace.registerContextMenu(!isRegistered);
          await checkContextStatus();
          contextMenuBtn.disabled = false;
        };
      } catch {
        contextMenuBtn.textContent = t('term.explorerAdd');
      }
    };
    void checkContextStatus();
    contextMenuRow.append(contextMenuLabel, contextMenuBtn);

    section.append(
      desc,
      copyRow,
      pasteRow,
      confirmRow,
      restoreRow,
      statusRow,
      scrollRow,
      suggestRow,
      shellIntRow,
      webglRow,
      contextMenuRow
    );
    return section;
  }

  private buildAboutSection(): HTMLElement {
    const section = this.buildSection(t('about.title'));

    // Kimlik: logo, ad, surum, tek satirlik tanim ve ismin kokeni.
    const hero = document.createElement('div');
    hero.className = 'about-hero';
    const logo = document.createElement('span');
    logo.className = 'about-logo';
    logo.innerHTML = icon('bitig');
    const heroText = document.createElement('div');
    heroText.className = 'about-hero-text';
    const nameRow = document.createElement('div');
    nameRow.className = 'about-name-row';
    const name = document.createElement('span');
    name.className = 'about-name';
    name.textContent = 'Bitig';
    const versionBadge = document.createElement('span');
    versionBadge.className = 'bx-badge bx-badge--accent about-version';
    void window.bitig.windowControls.appVersion().then((v) => {
      versionBadge.textContent = `v${v}`;
    });
    nameRow.append(name, versionBadge);
    const tagline = document.createElement('p');
    tagline.className = 'about-tagline';
    tagline.textContent = t('about.tagline');
    const origin = document.createElement('p');
    origin.className = 'about-origin';
    origin.textContent = t('about.nameOrigin');
    heroText.append(nameRow, tagline, origin);
    hero.append(logo, heroText);

    // Guncelleme karti
    const updater = document.createElement('div');
    updater.className = 'about-card about-updater';
    const updaterText = document.createElement('div');
    updaterText.className = 'about-card-text';
    const titleText = document.createElement('span');
    titleText.className = 'about-card-title';
    titleText.textContent = t('about.update.title');
    const descText = document.createElement('span');
    descText.className = 'about-card-desc';
    descText.textContent = t('about.update.idle');
    updaterText.append(titleText, descText);
    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'bx-btn bx-btn--secondary';
    const progressWrap = document.createElement('div');
    progressWrap.className = 'about-progress hidden';
    const progressBar = document.createElement('div');
    progressBar.className = 'about-progress-bar';
    progressWrap.appendChild(progressBar);
    updater.append(updaterText, checkBtn, progressWrap);

    const setButton = (label: string, iconName: string): void => {
      checkBtn.innerHTML = icon(iconName);
      const span = document.createElement('span');
      span.textContent = label;
      checkBtn.appendChild(span);
    };
    const setState = (title: string, desc: string): void => {
      titleText.textContent = title;
      descText.textContent = desc;
    };
    const runCheck = async (): Promise<void> => {
      checkBtn.disabled = true;
      setState(t('about.update.checking'), t('about.update.idle'));
      try {
        const res = await window.bitig.updater.check();
        checkBtn.disabled = false;
        if (res.status === 'available') {
          setState(t('about.update.available', { version: res.version ?? '' }), t('about.update.availableDesc'));
          setButton(t('about.update.download'), 'play');
          checkBtn.onclick = async () => {
            checkBtn.disabled = true;
            await window.bitig.updater.download();
          };
        } else if (res.status === 'not-available') {
          setState(t('about.update.upToDate'), t('about.update.upToDateDesc'));
          setButton(t('about.update.checkAgain'), 'refresh');
        } else if (res.status === 'error') {
          setState(t('about.update.failed'), res.error || t('about.update.failedDesc'));
          setButton(t('about.update.retry'), 'refresh');
        }
      } catch (err) {
        checkBtn.disabled = false;
        setState(t('about.update.failed'), (err as Error).message);
        setButton(t('about.update.retry'), 'refresh');
      }
    };
    setButton(t('about.update.check'), 'refresh');
    checkBtn.onclick = () => void runCheck();

    const showUpdate = (status: UpdateStatus): void => {
      if (status.status === 'downloading' && status.progress) {
        progressWrap.classList.remove('hidden');
        progressBar.style.width = `${status.progress.percent}%`;
        setState(
          t('about.update.downloading', { percent: Math.round(status.progress.percent) }),
          t('about.update.downloadingDesc', {
            done: (status.progress.transferred / (1024 * 1024)).toFixed(1),
            total: (status.progress.total / (1024 * 1024)).toFixed(1)
          })
        );
        checkBtn.disabled = true;
      } else if (status.status === 'downloaded') {
        progressWrap.classList.add('hidden');
        setState(t('about.update.ready'), t('about.update.readyDesc'));
        checkBtn.disabled = false;
        setButton(t('about.update.restart'), 'refresh');
        checkBtn.className = 'bx-btn bx-btn--primary';
        checkBtn.onclick = () => window.bitig.updater.install();
      } else if (status.status === 'error') {
        progressWrap.classList.add('hidden');
        setState(t('about.update.error'), status.error || t('about.update.errorDesc'));
        checkBtn.disabled = false;
        setButton(t('about.update.retry'), 'refresh');
        checkBtn.onclick = () => void runCheck();
      }
    };
    let receivedEvent = false;
    this.unsubscribeUpdater = window.bitig.updater.onStatusChanged((status) => {
      receivedEvent = true;
      showUpdate(status);
    });
    void window.bitig.updater.getStatus().then((status) => {
      if (!receivedEvent && checkBtn.isConnected) showUpdate(status);
    });

    // Baglantilar
    const links = document.createElement('div');
    links.className = 'about-links';
    const linkCard = (title: string, sub: string, iconName: string, url: string): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'about-card about-link';
      const iconEl = document.createElement('span');
      iconEl.className = 'about-link-icon';
      iconEl.innerHTML = icon(iconName);
      const text = document.createElement('span');
      text.className = 'about-card-text';
      const tl = document.createElement('span');
      tl.className = 'about-card-title';
      tl.textContent = title;
      const sl = document.createElement('span');
      sl.className = 'about-card-desc';
      sl.textContent = sub;
      text.append(tl, sl);
      btn.append(iconEl, text);
      btn.addEventListener('click', () => void window.bitig.cockpit.openUrl(url));
      return btn;
    };
    links.append(
      linkCard(t('about.links.repo'), 'github.com/sametgurtuna/bitig', 'code', 'https://github.com/sametgurtuna/bitig'),
      linkCard(
        t('about.links.issues'),
        t('about.links.issuesDesc'),
        'alert',
        'https://github.com/sametgurtuna/bitig/issues'
      )
    );

    const footer = document.createElement('p');
    footer.className = 'about-footer';
    footer.textContent = t('about.footer');

    section.append(hero, updater, links, footer);
    return section;
  }

  private buildPluginsSection(): HTMLElement {
    const section = this.buildSection(t('plugins.title'));

    const desc = document.createElement('p');
    desc.className = 'settings-desc';
    desc.textContent = t('plugins.desc');

    const actionRow = document.createElement('div');
    actionRow.className = 'settings-actions-row';

    const openDirBtn = document.createElement('button');
    openDirBtn.type = 'button';
    openDirBtn.className = 'settings-btn-secondary';
    openDirBtn.innerHTML = icon('folder');
    openDirBtn.append(t('plugins.openDir'));
    openDirBtn.addEventListener('click', () => {
      window.bitig.plugins.openDir();
    });

    const reloadBtn = document.createElement('button');
    reloadBtn.type = 'button';
    reloadBtn.className = 'settings-btn-secondary';
    reloadBtn.innerHTML = icon('refresh');
    reloadBtn.append(t('plugins.reload'));

    actionRow.append(openDirBtn, reloadBtn);

    const pluginListContainer = document.createElement('div');
    pluginListContainer.className = 'plugin-list-container';
    const loadingEl = document.createElement('span');
    loadingEl.className = 'plugin-loading';
    loadingEl.textContent = t('plugins.loading');
    pluginListContainer.appendChild(loadingEl);

    const renderPlugins = async (): Promise<void> => {
      try {
        const plugins = await window.bitig.plugins.list();
        pluginListContainer.replaceChildren();

        if (plugins.length === 0) {
          const emptyEl = document.createElement('span');
          emptyEl.className = 'plugin-empty';
          emptyEl.textContent = t('plugins.empty');
          pluginListContainer.appendChild(emptyEl);
          return;
        }

        for (const p of plugins) {
          const card = document.createElement('div');
          card.className = 'plugin-card';
          if (!p.enabled) card.classList.add('disabled');

          const left = document.createElement('div');
          left.className = 'plugin-card-left';

          const titleWrap = document.createElement('div');
          titleWrap.className = 'plugin-title-wrap';

          const name = document.createElement('span');
          name.className = 'plugin-name';
          name.textContent = p.manifest.name;

          const ver = document.createElement('span');
          ver.className = 'plugin-version';
          ver.textContent = `v${p.manifest.version}`;

          titleWrap.append(name, ver);

          const descEl = document.createElement('p');
          descEl.className = 'plugin-desc';
          descEl.textContent = p.manifest.description || t('plugins.noDesc');

          const meta = document.createElement('div');
          meta.className = 'plugin-meta';

          if (p.manifest.author) {
            const author = document.createElement('span');
            author.className = 'plugin-author';
            author.textContent = t('plugins.author', { author: p.manifest.author });
            meta.appendChild(author);
          }

          if (p.manifest.permissions && p.manifest.permissions.length > 0) {
            for (const perm of p.manifest.permissions) {
              const pill = document.createElement('span');
              pill.className = 'plugin-perm-pill';
              pill.textContent = perm;
              meta.appendChild(pill);
            }
          }

          if (p.error) {
            const errEl = document.createElement('span');
            errEl.className = 'plugin-error-badge';
            errEl.title = p.error;
            errEl.innerHTML = icon('alert');
            const errText = document.createElement('span');
            errText.textContent = p.error;
            errEl.appendChild(errText);
            meta.appendChild(errEl);
          }

          left.append(titleWrap, descEl, meta);

          const right = document.createElement('div');
          right.className = 'plugin-card-right';

          const switchLabel = document.createElement('label');
          switchLabel.className = 'bitig-switch';

          const toggle = document.createElement('input');
          toggle.type = 'checkbox';
          toggle.checked = p.enabled;
          toggle.setAttribute('role', 'switch');
          toggle.setAttribute('aria-label', p.manifest.name);

          const slider = document.createElement('span');
          slider.className = 'bitig-switch-slider';

          toggle.addEventListener('change', async () => {
            toggle.disabled = true;
            await window.bitig.plugins.toggle(p.id, toggle.checked);
            await renderPlugins();
          });

          switchLabel.append(toggle, slider);
          right.appendChild(switchLabel);
          card.append(left, right);
          pluginListContainer.appendChild(card);
        }
      } catch (err) {
        const errorEl = document.createElement('span');
        errorEl.className = 'plugin-error';
        errorEl.textContent = t('plugins.loadFailed', { error: String(err) });
        pluginListContainer.replaceChildren(errorEl);
      }
    };

    reloadBtn.addEventListener('click', async () => {
      reloadBtn.disabled = true;
      reloadBtn.textContent = t('plugins.reloading');
      await window.bitig.plugins.reload();
      await renderPlugins();
      reloadBtn.disabled = false;
      reloadBtn.innerHTML = icon('refresh');
      reloadBtn.append(t('plugins.reload'));
    });

    void renderPlugins();

    section.append(desc, actionRow, pluginListContainer);
    return section;
  }

  private buildKeybindingsSection(settings: BitigSettings): HTMLElement {
    const section = this.buildSection(t('kb.title'));

    const desc = document.createElement('p');
    desc.className = 'settings-desc';
    desc.textContent = t('kb.desc');

    section.appendChild(desc);

    const categories: ActionCategory[] = ['Tabs', 'Panes', 'View & Search', 'Application'];

    for (const cat of categories) {
      const catActions = ACTION_DEFINITIONS.filter((a) => a.category === cat);
      if (catActions.length === 0) continue;

      const catHeader = document.createElement('h4');
      catHeader.className = 'keybinding-cat-title';
      catHeader.textContent = t(`actionCategory.${cat}` as MessageKey);
      section.appendChild(catHeader);

      const table = document.createElement('div');
      table.className = 'keybinding-table';

      for (const def of catActions) {
        const currentKey = settings.keybindings?.[def.id] || def.defaultKeys;
        const isRecording = this.recordingActionId === def.id;
        const conflict = this.keybindings.findConflict(def.id, currentKey);

        const row = document.createElement('div');
        row.className = 'keybinding-row';
        if (isRecording) row.classList.add('recording-row');

        const info = document.createElement('div');
        info.className = 'keybinding-info';

        const name = document.createElement('span');
        name.className = 'keybinding-name';
        name.textContent = actionName(def);

        const actionDesc = document.createElement('span');
        actionDesc.className = 'keybinding-desc';
        actionDesc.textContent = actionDescription(def);

        info.append(name, actionDesc);

        const controls = document.createElement('div');
        controls.className = 'keybinding-controls';

        if (conflict) {
          const conflictBadge = document.createElement('span');
          conflictBadge.className = 'keybinding-conflict-badge';
          const conflictText = t('kb.conflict', { name: actionName(conflict) });
          conflictBadge.title = conflictText;
          conflictBadge.innerHTML = icon('alert');
          const conflictSpan = document.createElement('span');
          conflictSpan.textContent = conflictText;
          conflictBadge.appendChild(conflictSpan);
          controls.appendChild(conflictBadge);
        }

        const keyBtn = document.createElement('button');
        keyBtn.type = 'button';
        keyBtn.className = `keybinding-btn ${isRecording ? 'recording' : ''}`;
        keyBtn.title = isRecording ? t('kb.recordHint') : t('kb.changeHint');

        if (isRecording) {
          keyBtn.innerHTML = '<span class="recording-pulse"></span>';
          keyBtn.append(t('kb.recording'));
        } else {
          keyBtn.appendChild(kbdKeys(currentKey));
        }

        keyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.recordingActionId = isRecording ? null : def.id;
          this.render();
        });

        controls.appendChild(keyBtn);

        // Reset-to-default button
        if (currentKey !== def.defaultKeys) {
          const resetBtn = document.createElement('button');
          resetBtn.type = 'button';
          resetBtn.className = 'keybinding-reset-btn';
          resetBtn.title = t('kb.reset', { keys: def.defaultKeys });
          resetBtn.setAttribute('aria-label', resetBtn.title);
          resetBtn.innerHTML = icon('undo');
          resetBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            window.bitig.settings.set({
              keybindings: { [def.id]: def.defaultKeys }
            });
          });
          controls.appendChild(resetBtn);
        }

        row.append(info, controls);
        table.appendChild(row);
      }

      section.appendChild(table);
    }

    return section;
  }

  private buildThemeSection(themes: BitigTheme[], settings: BitigSettings): HTMLElement {
    const section = this.buildSection(t('theme.title'));

    const grid = document.createElement('div');
    grid.className = 'theme-grid';

    for (const theme of themes) {
      const card = document.createElement('button');
      card.className = 'theme-card';
      card.classList.toggle('active', theme.id === settings.activeTheme);
      card.type = 'button';
      card.setAttribute('aria-pressed', String(theme.id === settings.activeTheme));

      const swatch = document.createElement('span');
      swatch.className = 'theme-swatch';
      swatch.style.background = theme.terminal.background;
      swatch.style.borderColor = theme.ui.border;
      const dot = document.createElement('span');
      dot.className = 'theme-swatch-dot';
      dot.style.background = theme.ui.accent;
      swatch.appendChild(dot);

      const label = document.createElement('span');
      label.className = 'theme-card-label';
      label.textContent = theme.name;

      card.append(swatch, label);
      card.addEventListener('click', () => {
        window.bitig.settings.set({ activeTheme: theme.id });
      });

      grid.appendChild(card);
    }

    section.appendChild(grid);
    return section;
  }

  private buildFontSection(settings: BitigSettings): HTMLElement {
    const section = this.buildSection(t('font.title'));
    const { fontFamily, fontSize } = settings.terminal;

    const familyRow = document.createElement('div');
    familyRow.className = 'settings-row';
    const familyLabel = document.createElement('label');
    familyLabel.textContent = t('font.family');

    if (!this.fonts) {
      const loading = document.createElement('span');
      loading.className = 'settings-path-label';
      loading.textContent = t('font.loading');
      familyRow.append(familyLabel, loading);
      section.appendChild(familyRow);
      return section;
    }

    const select = document.createElement('select');
    select.className = 'settings-select';
    if (this.fonts.length === 0) {
      const option = document.createElement('option');
      option.textContent = t('font.none');
      select.appendChild(option);
      select.disabled = true;
    }
    for (const font of this.fonts) {
      const option = document.createElement('option');
      option.value = font.family;
      // Flag Nerd Fonts right in the list, so the user can see which
      // options support icons before picking one.
      option.textContent = font.hasNerdGlyphs ? `${font.family}  (Nerd Font)` : font.family;
      option.selected = font.family === fontFamily;
      select.appendChild(option);
    }
    select.addEventListener('change', () => {
      window.bitig.settings.set({ terminal: { fontFamily: select.value } });
    });
    familyRow.append(familyLabel, select);
    section.appendChild(familyRow);

    const { row: sizeRow } = this.buildSlider({
      min: 8,
      max: 32,
      step: 1,
      value: fontSize,
      formatValue: (v) => `${v}px`,
      // Font size isn't a cheap CSS change like opacity - every step would
      // re-measure every terminal and send a PTY resize. So there's no
      // live preview, only applied once the drag ends.
      onInput: () => undefined,
      onCommit: (value) => window.bitig.settings.set({ terminal: { fontSize: value } })
    });
    const sizeLabel = document.createElement('label');
    sizeLabel.textContent = t('font.size');
    sizeRow.prepend(sizeLabel);
    section.appendChild(sizeRow);

    section.appendChild(this.buildFontPreview(fontFamily, fontSize));
    return section;
  }

  /**
   * Live preview: sample text plus common Nerd Font icons rendered in the
   * selected font. If the icons render as tofu boxes, the user sees that
   * right here in settings instead of discovering it in a broken prompt.
   */
  private buildFontPreview(family: string, size: number): HTMLElement {
    const preview = document.createElement('div');
    preview.className = 'font-preview';
    preview.style.fontFamily = buildFontStack(family);
    preview.style.fontSize = `${size}px`;

    const textLine = document.createElement('div');
    textLine.textContent = 'PS C:\\Users\\dev> git status --short';

    const iconLine = document.createElement('div');
    iconLine.className = 'font-preview-icons';
    iconLine.textContent = NERD_FONT_SAMPLE_ICONS;

    preview.append(textLine, iconLine);

    const selected = this.fonts?.find((font) => font.family === family);
    if (selected && !selected.hasNerdGlyphs) {
      const notice = document.createElement('p');
      notice.className = 'font-notice';
      notice.textContent = t('font.nerdNotice');
      const link = document.createElement('a');
      link.href = 'https://www.nerdfonts.com/';
      link.textContent = 'nerdfonts.com';
      // Without target="_blank" the click would navigate the renderer
      // itself away from the app; this way main's setWindowOpenHandler
      // kicks in and opens the link in the default browser (see main/index.ts).
      link.target = '_blank';
      link.rel = 'noreferrer';
      notice.append(link, document.createTextNode('.'));
      preview.appendChild(notice);
    }

    return preview;
  }

  private buildOpacitySection(settings: BitigSettings): HTMLElement {
    const section = this.buildSection(t('opacity.title'));

    const { row } = this.buildSlider({
      min: 0.3,
      max: 1,
      step: 0.01,
      value: settings.appearance.opacity,
      formatValue: (v) => `${Math.round(v * 100)}%`,
      onInput: (value) => this.appearance.previewOpacity(value),
      onCommit: (value) => window.bitig.settings.set({ appearance: { opacity: value } })
    });

    section.appendChild(row);
    return section;
  }

  private buildBackgroundImageSection(settings: BitigSettings): HTMLElement {
    const section = this.buildSection(t('bg.title'));
    const { backgroundImage, backgroundImageOpacity, backgroundImageFit } = settings.appearance;

    const pathRow = document.createElement('div');
    pathRow.className = 'settings-row settings-path-row';

    const pathLabel = document.createElement('span');
    pathLabel.className = 'settings-path-label';
    pathLabel.textContent = backgroundImage ?? t('bg.none');
    pathLabel.title = backgroundImage ?? '';

    const browseBtn = document.createElement('button');
    browseBtn.className = 'settings-btn-secondary';
    browseBtn.type = 'button';
    browseBtn.textContent = t('bg.browse');
    browseBtn.addEventListener('click', () => void this.browseBackgroundImage());

    const clearBtn = document.createElement('button');
    clearBtn.className = 'settings-btn-secondary';
    clearBtn.type = 'button';
    clearBtn.textContent = t('bg.clear');
    clearBtn.disabled = !backgroundImage;
    clearBtn.addEventListener('click', () => {
      window.bitig.settings.set({ appearance: { backgroundImage: null } });
    });

    pathRow.append(pathLabel, browseBtn, clearBtn);
    section.appendChild(pathRow);

    const { row: opacityRow } = this.buildSlider({
      min: 0,
      max: 1,
      step: 0.01,
      value: backgroundImageOpacity,
      formatValue: (v) => `${Math.round(v * 100)}%`,
      onInput: (value) => this.appearance.previewBackgroundImageStyle(value, backgroundImageFit),
      onCommit: (value) => window.bitig.settings.set({ appearance: { backgroundImageOpacity: value } })
    });
    const imageOpacityLabel = document.createElement('label');
    imageOpacityLabel.textContent = t('bg.opacity');
    opacityRow.prepend(imageOpacityLabel);
    section.appendChild(opacityRow);

    const fitRow = document.createElement('div');
    fitRow.className = 'settings-row';
    const fitLabel = document.createElement('label');
    fitLabel.textContent = t('bg.fit');
    const fitSelect = document.createElement('select');
    fitSelect.className = 'settings-select';
    for (const [value, label] of Object.entries(FIT_LABELS)) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = t(label);
      option.selected = value === backgroundImageFit;
      fitSelect.appendChild(option);
    }
    fitSelect.addEventListener('change', () => {
      const fit = fitSelect.value as BackgroundImageFit;
      window.bitig.settings.set({ appearance: { backgroundImageFit: fit } });
    });
    fitRow.append(fitLabel, fitSelect);
    section.appendChild(fitRow);

    return section;
  }

  private buildResetSection(): HTMLElement {
    const section = document.createElement('div');
    section.className = 'settings-section settings-reset-section';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'settings-btn-secondary settings-btn-danger';
    resetBtn.textContent = t('settings.reset');
    resetBtn.title = t('settings.resetConfirmMessage');
    // Iki adimli onay: ilk tik silahlandirir, 3 sn icinde ikinci tik sifirlar.
    let armTimer: ReturnType<typeof setTimeout> | undefined;
    resetBtn.addEventListener('click', () => {
      if (armTimer) {
        clearTimeout(armTimer);
        armTimer = undefined;
        window.bitig.settings.reset();
        return;
      }
      resetBtn.classList.add('is-armed');
      resetBtn.textContent = t('settings.resetConfirmTitle');
      armTimer = setTimeout(() => {
        armTimer = undefined;
        resetBtn.classList.remove('is-armed');
        resetBtn.textContent = t('settings.reset');
      }, 3000);
    });

    section.appendChild(resetBtn);
    return section;
  }

  private buildSection(title: string): HTMLElement {
    const section = document.createElement('div');
    section.className = 'settings-section';
    const heading = document.createElement('h3');
    heading.textContent = title;
    section.appendChild(heading);
    return section;
  }

  /**
   * A min/max slider plus a live value label. `onInput` fires on every
   * drag frame (for live preview), `onCommit` only once the drag ends
   * (to persist) - so dragging a slider doesn't write settings.json on
   * every frame.
   */
  private buildSlider(options: {
    min: number;
    max: number;
    step: number;
    value: number;
    formatValue: (value: number) => string;
    onInput: (value: number) => void;
    onCommit: (value: number) => void;
  }): { row: HTMLElement } {
    const row = document.createElement('div');
    row.className = 'settings-row settings-slider-row';

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(options.min);
    input.max = String(options.max);
    input.step = String(options.step);
    input.value = String(options.value);
    input.className = 'settings-slider';

    const valueLabel = document.createElement('span');
    valueLabel.className = 'settings-slider-value';
    valueLabel.textContent = options.formatValue(options.value);

    input.addEventListener('input', () => {
      const value = Number(input.value);
      valueLabel.textContent = options.formatValue(value);
      options.onInput(value);
    });
    input.addEventListener('change', () => {
      options.onCommit(Number(input.value));
    });

    row.append(input, valueLabel);
    return { row };
  }

  private buildTelemetrySection(settings: BitigSettings): HTMLElement {
    const section = this.buildSection(t('notify.title'));

    const desc = document.createElement('p');
    desc.className = 'settings-desc';
    desc.textContent = t('notify.desc');

    const enableRow = this.buildToggleRow(
      t('notify.enable'),
      settings.telemetry?.enableNotifications ?? true,
      (checked) => {
        window.bitig.settings.set({
          telemetry: { enableNotifications: checked }
        });
      }
    );

    const thresholdRow = document.createElement('div');
    thresholdRow.className = 'settings-row';

    const thresholdLabel = document.createElement('label');
    thresholdLabel.className = 'settings-label';
    thresholdLabel.textContent = t('notify.threshold');

    const thresholdSelect = document.createElement('select');
    thresholdSelect.className = 'settings-select';

    const thresholds = [
      { ms: 3000, label: t('notify.seconds', { n: 3 }) },
      { ms: 5000, label: t('notify.default', { label: t('notify.seconds', { n: 5 }) }) },
      { ms: 10000, label: t('notify.seconds', { n: 10 }) },
      { ms: 30000, label: t('notify.seconds', { n: 30 }) },
      { ms: 60000, label: t('notify.minute') }
    ];

    const currentThreshold = settings.telemetry?.notificationThresholdMs ?? 5000;
    for (const threshold of thresholds) {
      const opt = document.createElement('option');
      opt.value = String(threshold.ms);
      opt.textContent = threshold.label;
      if (threshold.ms === currentThreshold) opt.selected = true;
      thresholdSelect.appendChild(opt);
    }

    thresholdSelect.addEventListener('change', () => {
      window.bitig.settings.set({
        telemetry: { notificationThresholdMs: Number(thresholdSelect.value) }
      });
    });

    thresholdRow.append(thresholdLabel, thresholdSelect);
    section.append(desc, enableRow, thresholdRow);
    return section;
  }

  private buildCockpitSection(settings: BitigSettings): HTMLElement {
    const section = this.buildSection(t('cockpit.title'));

    const desc = document.createElement('p');
    desc.className = 'settings-desc';
    desc.textContent = t('cockpit.desc');

    // 1. Live Port Sniffer
    const portRow = this.buildToggleRow(
      t('cockpit.ports'),
      settings.cockpit?.enablePortSniffer ?? true,
      (checked) => {
        window.bitig.settings.set({
          cockpit: { enablePortSniffer: checked }
        });
      }
    );

    // 2. Secret Shield
    const shieldRow = this.buildToggleRow(
      t('cockpit.shield'),
      settings.cockpit?.enableSecretShield ?? true,
      (checked) => {
        window.bitig.settings.set({
          cockpit: { enableSecretShield: checked }
        });
      }
    );

    // 3. Open in Editor
    const editorRow = this.buildToggleRow(
      t('cockpit.editor'),
      settings.cockpit?.openLinksInEditor ?? true,
      (checked) => {
        window.bitig.settings.set({
          cockpit: { openLinksInEditor: checked }
        });
      }
    );

    section.append(desc, portRow, shieldRow, editorRow);
    return section;
  }

  private buildBilgeAiSection(settings: BitigSettings): HTMLElement {
    const section = this.buildSection(t('ai.title'));

    const desc = document.createElement('p');
    desc.className = 'settings-desc';
    desc.textContent = t('ai.desc');

    const ai = settings.ai || DEFAULT_AI_SETTINGS;

    // 1. Enable
    const enableRow = this.buildToggleRow(
      t('ai.enable'),
      ai.enabled,
      (checked) => {
        window.bitig.settings.set({ ai: { enabled: checked } });
      }
    );

    // 2. Provider selection
    const providerRow = document.createElement('div');
    providerRow.className = 'settings-row';
    const providerLabel = document.createElement('label');
    providerLabel.className = 'settings-label';
    providerLabel.textContent = t('ai.provider');

    const providerSelect = document.createElement('select');
    providerSelect.className = 'settings-select';

    const providers: { id: AiProviderType; name: string }[] = [
      { id: 'ollama', name: t('ai.provider.ollama') },
      { id: 'openai', name: 'OpenAI (GPT-4o / GPT-4o-mini)' },
      { id: 'anthropic', name: 'Anthropic (Claude 3.5 Haiku / Sonnet)' },
      { id: 'gemini', name: 'Google Gemini (Gemini 1.5 Flash)' },
      { id: 'deepseek', name: 'DeepSeek (DeepSeek Coder / Chat)' },
      { id: 'custom', name: t('ai.provider.custom') }
    ];

    for (const p of providers) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      if (p.id === ai.provider) opt.selected = true;
      providerSelect.appendChild(opt);
    }

    providerSelect.addEventListener('change', () => {
      const provider = providerSelect.value as AiProviderType;
      let defaultEndpoint = ai.endpoint;
      let defaultModel = ai.model;

      if (provider === 'ollama') {
        defaultEndpoint = 'http://localhost:11434';
        defaultModel = 'llama3.2';
      } else if (provider === 'openai') {
        defaultEndpoint = 'https://api.openai.com/v1';
        defaultModel = 'gpt-4o-mini';
      } else if (provider === 'anthropic') {
        defaultEndpoint = 'https://api.anthropic.com/v1';
        defaultModel = 'claude-3-5-haiku-20241022';
      } else if (provider === 'gemini') {
        defaultEndpoint = 'https://generativelanguage.googleapis.com/v1beta';
        defaultModel = 'gemini-1.5-flash';
      } else if (provider === 'deepseek') {
        defaultEndpoint = 'https://api.deepseek.com/v1';
        defaultModel = 'deepseek-chat';
      }

      window.bitig.settings.set({
        ai: { provider, endpoint: defaultEndpoint, model: defaultModel }
      });
    });

    providerRow.append(providerLabel, providerSelect);

    // 3. Endpoint
    const endpointRow = document.createElement('div');
    endpointRow.className = 'settings-row';
    const endpointLabel = document.createElement('label');
    endpointLabel.className = 'settings-label';
    endpointLabel.textContent = t('ai.endpoint');
    const endpointInput = document.createElement('input');
    endpointInput.type = 'text';
    endpointInput.className = 'settings-input';
    endpointInput.value = ai.endpoint;
    endpointInput.placeholder = t('ai.endpointPlaceholder');
    endpointInput.addEventListener('change', () => {
      window.bitig.settings.set({ ai: { endpoint: endpointInput.value.trim() } });
    });
    endpointRow.append(endpointLabel, endpointInput);

    // 4. API Key (BYOK)
    const keyRow = document.createElement('div');
    keyRow.className = 'settings-row';
    const keyLabel = document.createElement('label');
    keyLabel.className = 'settings-label';
    keyLabel.textContent = t('ai.key');
    const keyInput = document.createElement('input');
    keyInput.type = 'password';
    keyInput.className = 'settings-input';
    keyInput.value = ai.apiKey;
    keyInput.placeholder = ai.provider === 'ollama' ? t('ai.keyNone') : 'sk-...';
    keyInput.disabled = ai.provider === 'ollama';
    keyInput.addEventListener('change', () => {
      window.bitig.settings.set({ ai: { apiKey: keyInput.value.trim() } });
    });
    keyRow.append(keyLabel, keyInput);
    const keyHint = document.createElement('p');
    keyHint.className = 'settings-desc settings-hint-tight';
    keyHint.textContent = t('ai.keyHint');

    // 5. Model name
    const modelRow = document.createElement('div');
    modelRow.className = 'settings-row';
    const modelLabel = document.createElement('label');
    modelLabel.className = 'settings-label';
    modelLabel.textContent = t('ai.model');
    const modelInput = document.createElement('input');
    modelInput.type = 'text';
    modelInput.className = 'settings-input';
    modelInput.value = ai.model;
    modelInput.placeholder = 'llama3.2, gpt-4o-mini, gemini-1.5-flash...';
    modelInput.addEventListener('change', () => {
      window.bitig.settings.set({ ai: { model: modelInput.value.trim() } });
    });
    modelRow.append(modelLabel, modelInput);

    // 6. Temperature
    const { row: temperatureRow } = this.buildSlider({
      min: 0,
      max: 1,
      step: 0.05,
      value: ai.temperature ?? DEFAULT_AI_SETTINGS.temperature,
      formatValue: (v) => v.toFixed(2),
      onInput: () => undefined,
      onCommit: (value) => window.bitig.settings.set({ ai: { temperature: value } })
    });
    const temperatureLabel = document.createElement('label');
    temperatureLabel.textContent = t('ai.temperature');
    temperatureRow.prepend(temperatureLabel);

    // 7. Test button
    const testRow = document.createElement('div');
    testRow.className = 'settings-row';
    const testBtn = document.createElement('button');
    testBtn.type = 'button';
    testBtn.className = 'settings-btn-secondary';
    testBtn.innerHTML = icon('zap');
    testBtn.append(t('ai.test'));

    const testResult = document.createElement('span');
    testResult.className = 'ai-test-result';

    testBtn.addEventListener('click', async () => {
      testBtn.disabled = true;
      testResult.textContent = t('ai.testing');
      testResult.className = 'ai-test-result loading';
      try {
        const res = await window.bitig.ai.testConnection();
        testBtn.disabled = false;
        testResult.textContent = res.message;
        testResult.className = `ai-test-result ${res.success ? 'success' : 'error'}`;
      } catch (err) {
        testBtn.disabled = false;
        testResult.textContent = t('ai.testError', { message: (err as Error).message });
        testResult.className = 'ai-test-result error';
      }
    });

    testRow.append(testBtn, testResult);

    section.append(desc, enableRow, providerRow, endpointRow, keyRow, keyHint, modelRow, temperatureRow, testRow);
    return section;
  }

  private async browseBackgroundImage(): Promise<void> {
    const picked = await window.bitig.settings.pickBackgroundImage();
    if (picked) {
      window.bitig.settings.set({ appearance: { backgroundImage: picked } });
    }
  }
}
