import type { BitigTheme } from '../themeTypes';

/**
 * Bitig'in varsayilan temasi - "Gok": Gokturk mavisi zemin, turkuaz (cini)
 * aksan, altin sir ikincil vurgu. Krom geri planda, terminal on planda
 * kalacak sekilde dusuk kontrastli yuzeyler; vurgular yalnizca durum ve
 * odak icin kullanilir.
 */
export const bitigDark: BitigTheme = {
  schemaVersion: 1,
  id: 'bitig-dark',
  name: 'Bitig Gök',
  author: 'Bitig',
  terminal: {
    background: '#0c1118',
    foreground: '#d6e2ee',
    cursor: '#3fc1c9',
    cursorAccent: '#0c1118',
    selectionBackground: '#22344a',
    black: '#16202b',
    red: '#e5604f',
    green: '#5cc58a',
    yellow: '#d9a441',
    blue: '#5aa9e6',
    magenta: '#c08fd6',
    cyan: '#3fc1c9',
    white: '#c9d6e3',
    brightBlack: '#4a5b6e',
    brightRed: '#f07f70',
    brightGreen: '#7fd9a4',
    brightYellow: '#edc067',
    brightBlue: '#84c2f0',
    brightMagenta: '#d4abe6',
    brightCyan: '#6fd6dc',
    brightWhite: '#f2f7fb'
  },
  ui: {
    background: '#0c1118',
    titlebarBackground: '#0f1620',
    titlebarText: '#7f91a6',
    border: '#1f2b3a',
    accent: '#3fc1c9',
    text: '#e3ecf5',
    accent2: '#d9a441',
    success: '#5cc58a',
    warning: '#d9a441',
    danger: '#e5604f'
  }
};
