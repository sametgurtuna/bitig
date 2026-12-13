import '@xterm/xterm/css/xterm.css';
import { initTitleBar } from './titlebar';
import { TabStore } from './tabs';
import { AppearanceController } from './appearance';
import { KeybindingManager } from './keybindings';
import { TerminalContextMenu } from './contextMenu';
import { ConfirmModal } from './confirmModal';
import { StatusBar } from './statusBar';
import { SessionManager } from './sessionManager';
import { PluginRuntime } from './pluginRuntime';
import { initI18n, t } from './i18n';
import { icon } from './icons';
import { kbdKeys } from './modal';
import type { ActionId } from '../../shared/actionTypes';
import type { SettingsPanel } from './settingsPanel';

// Share an in-flight import, but let a later click retry if loading failed.
function lazy<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => pending ??= load().catch((error) => {
    pending = undefined;
    throw error;
  });
}

/**
 * Uygulama girisi: title bar davranisini baglar, gorunum (tema/opaklik/
 * arkaplan) kontrolcusunu, ayarlar panelini, baglam menusunu, durum cubugunu
 * ve sekme yonetimini (TabStore) baslatir.
 */
async function bootstrap(): Promise<void> {
  // Dil, herhangi bir bilesen metin uretmeden once cozulmeli.
  const [settings, themes] = await Promise.all([window.bitig.settings.get(), window.bitig.theme.list()]);
  initI18n(settings.language);
  initTitleBar();

  const rootEl = document.getElementById('terminal-root');
  const tabbarListEl = document.getElementById('tabbar-list');
  const newTabBtn = document.getElementById('new-tab-btn');
  const terminalShellEl = document.getElementById('terminal-shell');
  const settingsPanelEl = document.getElementById('settings-panel');
  const settingsBtn = document.getElementById('settings-btn') as HTMLButtonElement | null;
  const newTabDropdownBtn = document.getElementById('new-tab-dropdown-btn') as HTMLButtonElement | null;
  const profileMenuEl = document.getElementById('profile-dropdown-menu');
  const appEl = document.getElementById('app') || document.body;
  if (!rootEl || !tabbarListEl || !newTabBtn || !terminalShellEl || !settingsPanelEl || !settingsBtn || !newTabDropdownBtn || !profileMenuEl) {
    throw new Error('Required DOM elements for tabs/settings were not found');
  }

  const appearance = new AppearanceController();
  const keybindings = new KeybindingManager();
  const contextMenu = new TerminalContextMenu(appEl);
  const confirmModal = new ConfirmModal(appEl);
  const sessionManager = new SessionManager();

  let tabStore: TabStore;
  let settingsPanel: SettingsPanel | undefined;
  const getBilgeModal = lazy(async () => new (await import('./bilgeModal')).BilgeModal(appEl, tabStore));
  const openBilge = (): void => void getBilgeModal().then((modal) => modal.open());
  const statusBar = new StatusBar(appEl, {
    onOpenPort: (port) => void window.bitig.cockpit.openUrl(`http://localhost:${port}`),
    onToggleBroadcast: () => tabStore.toggleBroadcast(),
    onOpenBilge: openBilge
  });

  const pluginRuntime = new PluginRuntime(statusBar, keybindings);

  tabStore = new TabStore(
    rootEl,
    tabbarListEl,
    keybindings,
    undefined,
    () => appearance.cycleTheme(),
    contextMenu,
    confirmModal,
    statusBar,
    sessionManager,
    openBilge,
    () => settingsPanel?.close()
  );

  const getSettingsPanel = lazy(async () => {
    const { SettingsPanel } = await import('./settingsPanel');
    settingsPanel = new SettingsPanel(
      settingsPanelEl, terminalShellEl, settingsBtn, appearance, keybindings,
      () => tabStore.focusActivePane()
    );
    return settingsPanel;
  });
  const getBetikModal = lazy(async () => new (await import('./betikModal')).BetikModal(appEl, tabStore));
  const getHistoryModal = lazy(async () => new (await import('./historyModal')).HistoryModal(appEl, tabStore));
  const getOtagModal = lazy(async () => new (await import('./otagModal')).OtagModal(appEl, tabStore));
  const getCommandPalette = lazy(async () => {
    const { CommandPalette } = await import('./commandPalette');
    return new CommandPalette(
      appEl, tabStore, appearance, keybindings,
      (snippet) => void getBetikModal().then((modal) => modal.openSnippet(snippet)),
      pluginRuntime
    );
  });

  const toggleSettings = (): void => void getSettingsPanel().then((panel) => panel.toggle());
  settingsBtn.setAttribute('aria-expanded', 'false');
  settingsBtn.addEventListener('click', toggleSettings);
  keybindings.registerAction('settings.toggle', toggleSettings);
  keybindings.registerAction('palette.toggle', () => void getCommandPalette().then((palette) => palette.toggle()));
  keybindings.registerAction('betik.toggle', () => void getBetikModal().then((modal) => modal.toggle()));
  keybindings.registerAction('history.search', () => void getHistoryModal().then((modal) => modal.toggle()));
  keybindings.registerAction('workspace.manage', () => void getOtagModal().then((modal) => modal.toggle()));
  keybindings.registerAction('ai.prompt', () => void getBilgeModal().then((modal) => modal.toggle()));

  // Ilk sekme acilmadan once aktif tema/opaklik/arkaplan uygulanmis olsun;
  // TabStore.createTab() zaten guncel temayla (currentTerminalTheme) acar.
  appearance.init(tabStore, settings, themes);

  // CLI veya Explorer'dan gelen CWD argumanini URL query'den oku
  const urlParams = new URLSearchParams(window.location.search);
  const cliCwd = urlParams.get('cwd');

  let restored = false;
  if (cliCwd) {
    await tabStore.createTab(undefined, cliCwd);
    restored = true;
  } else {
    // Oturum Kurtarma (Session Restore) kontrolu
    const currentSettings = appearance.getState()?.settings;
    if (currentSettings?.terminal.restoreSession) {
      const savedSession = sessionManager.loadSession();
      if (savedSession && savedSession.tabs.length > 0) {
        for (const tabInfo of savedSession.tabs) {
          await tabStore.createTabFromSaved(tabInfo);
        }
        if (savedSession.activeTabIndex >= 0 && savedSession.activeTabIndex < tabStore.getTabsInfo().length) {
          const tabsInfo = tabStore.getTabsInfo();
          tabStore.switchToTab(tabsInfo[savedSession.activeTabIndex].id);
        }
        restored = true;
      }
    }
  }

  if (!restored) {
    void tabStore.createTab();
  }

  newTabBtn.addEventListener('click', () => void tabStore.createTab());

  // Profil dropdown menusu
  const toggleProfileMenu = (): void => {
    const isHidden = profileMenuEl.classList.contains('hidden');
    if (isHidden) {
      renderProfileMenu();
      profileMenuEl.classList.remove('hidden');
      newTabDropdownBtn.classList.add('active');
      newTabDropdownBtn.setAttribute('aria-expanded', 'true');
      // Gizliyken odak verilemez; menu gorunur olduktan sonra ilk ogeye odaklan.
      (profileMenuEl.querySelector('.profile-dropdown-item') as HTMLElement | null)?.focus();
    } else {
      closeProfileMenu();
    }
  };

  const closeProfileMenu = (): void => {
    profileMenuEl.classList.add('hidden');
    newTabDropdownBtn.classList.remove('active');
    newTabDropdownBtn.setAttribute('aria-expanded', 'false');
  };

  const buildProfileMenuItem = (label: string, iconName: string, onClick: () => void): HTMLButtonElement => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'profile-dropdown-item';
    item.setAttribute('role', 'menuitem');
    const iconEl = document.createElement('span');
    iconEl.className = 'profile-dropdown-icon';
    iconEl.innerHTML = icon(iconName);
    const nameEl = document.createElement('span');
    nameEl.className = 'profile-dropdown-name';
    nameEl.textContent = label;
    item.append(iconEl, nameEl);
    item.addEventListener('click', () => {
      closeProfileMenu();
      onClick();
    });
    return item;
  };

  const renderProfileMenu = (): void => {
    profileMenuEl.replaceChildren();
    profileMenuEl.setAttribute('role', 'menu');
    const profiles = tabStore.getProfiles();
    profiles.forEach((profile, index) => {
      const item = buildProfileMenuItem(profile.name, 'terminal', () => void tabStore.createTab(profile.id));
      if (profile.color) item.style.setProperty('--profile-color', profile.color);
      const shortcut = index < 9 ? keybindings.getBinding(`profile.open${index + 1}` as ActionId) : '';
      if (shortcut) {
        const shortcutEl = kbdKeys(shortcut);
        shortcutEl.classList.add('profile-dropdown-shortcut');
        item.appendChild(shortcutEl);
      }
      profileMenuEl.appendChild(item);
    });

    const separator = document.createElement('div');
    separator.className = 'profile-dropdown-separator';
    separator.setAttribute('role', 'separator');
    profileMenuEl.append(
      separator,
      buildProfileMenuItem(t('profileMenu.settings'), 'pencil', () => {
        void getSettingsPanel().then((panel) => panel.openGroup('terminal'));
      })
    );
  };

  newTabDropdownBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleProfileMenu();
  });

  document.addEventListener('click', (e) => {
    if (!profileMenuEl.contains(e.target as Node) && e.target !== newTabDropdownBtn) {
      closeProfileMenu();
    }
  });

  profileMenuEl.addEventListener('keydown', (e) => {
    const items = Array.from(profileMenuEl.querySelectorAll<HTMLElement>('.profile-dropdown-item'));
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      closeProfileMenu();
      newTabDropdownBtn.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      items[(index + step + items.length) % items.length]?.focus();
    }
  });

  window.addEventListener('beforeunload', () => tabStore.disposeAll());
}

void bootstrap();
