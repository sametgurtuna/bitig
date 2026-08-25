/**
 * Oturum Kurtarma (Session Restore) Yoneticisi.
 *
 * Acilista onceki acik sekme profilleri, basliklari, calisma dizinleri ve
 * tam split pane ikili agaclarini (PaneNode) geri yukler ve kapanirken
 * otomatik olarak yerel depolamaya (localStorage) kaydeder.
 */

import type { SavedTabSession } from '../../shared/workspaceTypes';

export interface SavedSessionState {
  tabs: SavedTabSession[];
  activeTabIndex: number;
}

const SESSION_STORAGE_KEY = 'bitig:session_state_v2';
const LEGACY_STORAGE_KEY = 'bitig:session_state';

export class SessionManager {
  saveSession(tabs: SavedTabSession[], activeTabIndex: number): void {
    try {
      const state: SavedSessionState = {
        tabs,
        activeTabIndex: Math.max(0, Math.min(activeTabIndex, tabs.length - 1))
      };
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('[Bitig] Oturum kaydedilemedi:', e);
    }
  }

  loadSession(): SavedSessionState | null {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedSessionState;
        if (Array.isArray(parsed.tabs) && parsed.tabs.length > 0) {
          return parsed;
        }
      }

      // Legacy fallback
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const parsedLegacy = JSON.parse(legacyRaw) as { tabs: Array<{ profileId: string; title: string; cwd?: string }>; activeTabIndex: number };
        if (Array.isArray(parsedLegacy.tabs) && parsedLegacy.tabs.length > 0) {
          return {
            activeTabIndex: parsedLegacy.activeTabIndex,
            tabs: parsedLegacy.tabs.map((t) => ({
              title: t.title,
              profileId: t.profileId,
              root: {
                kind: 'leaf' as const,
                profileId: t.profileId,
                title: t.title,
                cwd: t.cwd
              }
            }))
          };
        }
      }

      return null;
    } catch {
      return null;
    }
  }

  clearSession(): void {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // sessizce gec
    }
  }
}
