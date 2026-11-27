import type { ThemeName } from '@shared/types';

export const THEMES: Array<{ id: ThemeName; name: string; swatch: [string, string, string] }> = [
  { id: 'light', name: 'Light', swatch: ['#ffffff', '#f4f4f5', '#17171a'] },
  { id: 'dark', name: 'Dark', swatch: ['#000000', '#151518', '#f2f2f3'] },
  { id: 'sage', name: 'Sage', swatch: ['#f2f4ef', '#e5eadf', '#3b5a42'] },
  { id: 'slate', name: 'Slate', swatch: ['#151a21', '#1f2731', '#a9c4e6'] },
  { id: 'sand', name: 'Sand', swatch: ['#f7f3ec', '#efe7da', '#6b4a2b'] },
  { id: 'system', name: 'System', swatch: ['#ffffff', '#000000', '#62626b'] },
];

export function resolveTheme(theme: ThemeName): Exclude<ThemeName, 'system'> {
  if (theme !== 'system') return theme;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
