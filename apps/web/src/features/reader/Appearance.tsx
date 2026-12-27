import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/Icon'
import { type FontId, fonts } from './fonts'
import { change, type Layout, type Settings, useSettings } from './settings'
import { isDark, themeIds, themeOf } from './themes'

const layouts: Record<Layout, string> = {
  scroll: 'M7 1v9h14V1M7 27V14h14v13',
  one: 'M6 4h16v20H6z',
  two: 'M1.500 5H14v18H1.500zM14 5h12.500v18H14z',
}

type ChoiceProps<Value extends string> = {
  label: string
  value?: Value
  options: Record<Value, string>
  onChange: (value: Value) => void
}

export function Choice<Value extends string>({ label, value, options, onChange }: ChoiceProps<Value>) {
  return <div className="reader-setting" role="group" aria-label={label}>
    <span>{label}</span>
    {(Object.keys(options) as Value[]).map(option =>
      <button key={option} aria-pressed={option === value} onClick={() => onChange(option)}>{options[option]}</button>)}
  </div>
}

type SlideProps = { label: string, text: string, value: number, min: number, max: number, step?: number, onChange: (value: number) => void }

function Slide({ label, text, onChange, ...range }: SlideProps) {
  return <label className="reader-setting">
    <span>{label}</span>
    <input type="range" {...range} aria-valuetext={text} onChange={event => onChange(Number(event.target.value))} />
    <span className="meta">{text}</span>
  </label>
}

function Themes({ theme, own }: Settings) {
  const { t } = useTranslation('reader')
  const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches
  const colors = (id: Settings['theme']) => {
    const { background, text } = themeOf(id, own, prefersDark)
    return { background, color: text }
  }
  return <div className="reader-themes" role="group" aria-label={t('theme')}>
    {themeIds.map(id => <button key={id} aria-label={t(id)} title={t(id)} aria-pressed={theme === id} style={colors(id)}
      onClick={() => change({ theme: id })}>{id === 'auto' ? t('auto') : 'Aa'}</button>)}
    <label title={t('own')} data-chosen={theme === 'own' || undefined} style={colors('own')}>
      <input type="color" aria-label={t('own')} value={own} onChange={event => change({ theme: 'own', own: event.target.value })} />
      <Icon name="plus" />
    </label>
  </div>
}

type Props = {
  /** Settings of the open file, like how its pages fit. */
  children?: ReactNode
  /** Whether the text can change, which it can't in a PDF. */
  text?: boolean
  /** Whether it can be laid out in other ways. */
  layout?: boolean
}

export function Appearance({ children, text, layout = true }: Props) {
  const { t } = useTranslation('reader')
  const settings = useSettings()
  const { ruler, font, size, leading, align } = settings
  return <div className="reader-appearance">
    <Themes {...settings} />
    {layout && <div className="reader-layouts" role="group" aria-label={t('layout')}>
      {(Object.keys(layouts) as Layout[]).map(layout =>
        <button key={layout} aria-pressed={settings.layout === layout} onClick={() => change({ layout })}>
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d={layouts[layout]} /></svg>
          {t(layout)}
        </button>)}
    </div>}
    {children}
    {text && <>
      <label className="reader-setting">
        <span>{t('font')}</span>
        <select value={font} onChange={event => change({ font: event.target.value as FontId })}>
          <option value="original">{t('original')}</option>
          {Object.entries(fonts).map(([id, { name }]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <Slide label={t('size')} text={String(size)} value={size} min={12} max={40} onChange={size => change({ size })} />
      <Slide label={t('leading')} text={leading.toFixed(1)} value={leading} min={1} max={2.4} step={0.1} onChange={leading => change({ leading })} />
      <Choice label={t('align')} value={align} onChange={align => change({ align })}
        options={{ original: t('original'), left: t('left'), justify: t('justify') }} />
    </>}
    <Slide label={t('ruler')} text={ruler ? t('lines', { number: ruler }) : t('off')} value={ruler} min={0} max={8}
      onChange={ruler => change({ ruler })} />
  </div>
}

export const tintOf = (background: string) =>
  isDark({ background }) ? 'dark' : background.toLowerCase() === '#ffffff' ? undefined : 'light'
