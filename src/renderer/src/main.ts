import '@xterm/xterm/css/xterm.css';
import { initTitleBar } from './titlebar';
import { TabStore } from './tabs';
import { AppearanceController } from './appearance';
import { SettingsPanel } from './settingsPanel';
import { KeybindingManager } from './keybindings';
import { CommandPalette } from './commandPalette';
import { BetikModal } from './betikModal';
import { HistoryModal } from './historyModal';
import { BilgeModal } from './bilgeModal';
import { TerminalContextMenu } from './contextMenu';
import { ConfirmModal } from './confirmModal';
import { StatusBar } from './statusBar';
import { SessionManager } from './sessionManager';
import { PluginRuntime } from './pluginRuntime';
import { OtagModal } from './otagModal';
import { initI18n, t } from './i18n';
import { icon } from './icons';
import { kbdKeys } from './modal';
import type { ActionId } from '../../shared/actionTypes';

/**
 * Uygulama girisi: title bar davranisini baglar, gorunum (tema/opaklik/
 * arkaplan) kontrolcusunu, ayarlar panelini, baglam menusunu, durum cubugunu
 * ve sekme yonetimini (TabStore) baslatir.
 */
async function bootstrap(): Promise<void> {
  // Dil, herhangi bir bilesen metin uretmeden once cozulmeli.
  try {
    initI18n((await window.bitig.settings.get()).language);
  } catch {
    initI18n('auto');
  }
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

  let bilgeModalInstance: BilgeModal;

  const statusBar = new StatusBar(appEl, {
    onOpenPort: (port) => void window.bitig.cockpit.openUrl(`http://localhost:${port}`),
    onToggleBroadcast: () => tabStore.toggleBroadcast(),
    onOpenBilge: () => bilgeModalInstance.open()
  });

  const pluginRuntime = new PluginRuntime(statusBar, keybindings);

  const tabStore = new TabStore(
    rootEl,
    tabbarListEl,
    keybindings,
    undefined,
    () => appearance.cycleTheme(),
    contextMenu,
    confirmModal,
    statusBar,
    sessionManager,
    () => bilgeModalInstance.open()
  );

  const settingsPanel = new SettingsPanel(settingsPanelEl, terminalShellEl, settingsBtn, appearance, keybindings);
  const betikModal = new BetikModal(appEl, tabStore);
  const historyModal = new HistoryModal(appEl, tabStore);
  const otagModal = new OtagModal(appEl, tabStore);
  bilgeModalInstance = new BilgeModal(appEl, tabStore);

  const commandPalette = new CommandPalette(
    appEl,
    tabStore,
    appearance,
    keybindings,
    (snippet) => void betikModal.openSnippet(snippet),
    pluginRuntime
  );

  keybindings.registerAction('settings.toggle', () => settingsPanel.toggle());
  keybindings.registerAction('palette.toggle', () => commandPalette.toggle());
  keybindings.registerAction('betik.toggle', () => betikModal.toggle());
  keybindings.registerAction('history.search', () => historyModal.toggle());
  keybindings.registerAction('workspace.manage', () => otagModal.toggle());
  keybindings.registerAction('ai.prompt', () => bilgeModalInstance.toggle());

  // Ilk sekme acilmadan once aktif tema/opaklik/arkaplan uygulanmis olsun;
  // TabStore.createTab() zaten guncel temayla (currentTerminalTheme) acar.
  await appearance.init(tabStore);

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
      buildProfileMenuItem(t('profileMenu.settings'), 'pencil', () => settingsPanel.openGroup('terminal'))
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
