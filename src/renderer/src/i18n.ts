import { en, type MessageKey } from '../../shared/i18n/en';
import { tr } from '../../shared/i18n/tr';
import type { UiLanguage } from '../../shared/settingsTypes';
import type { ActionDefinition } from '../../shared/actionTypes';

/**
 * Hafif i18n katmani: tek seferlik dil secimi + duz anahtar sozlugu.
 *
 * Dil acilista bir kez cozulur (bkz. main.ts bootstrap). Calisan bir
 * pencerede dili degistirmek tum bilesenleri yeniden kurmayi gerektirirdi;
 * bunun yerine ayar yeni pencerelerde ve yeniden baslatmada uygulanir
 * (VS Code'un "display language" davranisi gibi).
 */

export type ResolvedLanguage = 'en' | 'tr';

const DICTIONARIES: Record<ResolvedLanguage, Record<MessageKey, string>> = { en, tr };

let current: ResolvedLanguage = 'en';

export function resolveLanguage(setting: UiLanguage | undefined): ResolvedLanguage {
  if (setting === 'en' || setting === 'tr') return setting;
  return navigator.language.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

export function initI18n(setting: UiLanguage | undefined): void {
  current = resolveLanguage(setting);
  document.documentElement.lang = current;
}

export function currentLanguage(): ResolvedLanguage {
  return current;
}

/** Anahtari aktif dilde cozer; `{ad}` yer tutucularini params'tan doldurur. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const template = DICTIONARIES[current][key] ?? en[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match
  );
}

/** Eylem adi/aciklamasi: sozlukte karsiligi varsa onu, yoksa tanimdakini dondurur. */
export function actionName(def: Pick<ActionDefinition, 'id' | 'name'>): string {
  const key = `action.${def.id}.name` as MessageKey;
  return key in en ? t(key) : def.name;
}

export function actionDescription(def: Pick<ActionDefinition, 'id' | 'description'>): string {
  const key = `action.${def.id}.desc` as MessageKey;
  return key in en ? t(key) : def.description;
}

/** Yerel saat/sure bicimlendirme icin BCP-47 etiketi. */
export function locale(): string {
  return current === 'tr' ? 'tr-TR' : 'en-US';
}

/** "az once", "5 dk", "3 sa", "2 g" gibi kisa goreli zaman. */
export function relativeTime(timestamp: number): string {
  const sec = Math.floor(Math.max(0, Date.now() - timestamp) / 1000);
  if (sec < 60) return t('time.justNow');
  const min = Math.floor(sec / 60);
  if (min < 60) return t('time.minutes', { n: min });
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return t('time.hours', { n: hrs });
  const days = Math.floor(hrs / 24);
  if (days < 7) return t('time.days', { n: days });
  return new Date(timestamp).toLocaleDateString(locale(), { month: 'short', day: 'numeric' });
}

/** Komut suresi: 840ms, 1.2s, 3m 05s. */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(sec < 10 ? 1 : 0)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}m ${String(s).padStart(2, '0')}s`;
}
