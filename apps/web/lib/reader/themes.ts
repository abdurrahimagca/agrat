import type { ReaderSettings, Theme } from '../api'

const theme = (id: string, name: string, background: string, text: string, link: string): Theme => ({
  id,
  name,
  background,
  text,
  link,
  image_id: null,
})

export const PAPER = theme('paper', 'Paper', '#ffffff', '#1c1c1a', '#2f5b94')
export const NIGHT = theme('night', 'Night', '#1a1a19', '#bdbdb5', '#8fb0dc')

export const BUILT_IN: Theme[] = [
  PAPER,
  theme('cream', 'Cream', '#f7f1e1', '#3a3226', '#7a4f1d'),
  theme('sepia', 'Sepia', '#e8dac0', '#47382a', '#7d3f16'),
  theme('sage', 'Sage', '#d8e3d2', '#26311f', '#28603c'),
  theme('stone', 'Stone', '#d6d6d1', '#2a2a28', '#2f5b94'),
  theme('dusk', 'Dusk', '#3b3b38', '#d4d4cc', '#a3c0e6'),
  NIGHT,
  theme('black', 'Black', '#000000', '#a3a39c', '#7f9fca'),
]

/** Paper or Night, like the rest of the app. */
export const autoTheme = (prefersDark: boolean): Theme => (prefersDark ? NIGHT : PAPER)

/** The chosen theme. "auto" isn't in the list, and neither is a theme that was deleted. */
export function currentTheme({ theme, themes }: Required<ReaderSettings>, prefersDark: boolean): Theme {
  return [...BUILT_IN, ...themes].find((t) => t.id === theme) ?? autoTheme(prefersDark)
}

/** Whether a theme's background is dark, so scrollbars and form controls can match. */
export function isDark({ background }: Theme): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16))
  return 0.299 * r! + 0.587 * g! + 0.114 * b! < 128
}
