import { mount, type Component } from 'svelte'
import '@agrat/tokens/tokens.css'
import './app.css'
import type { Item } from './lib/api'

// Resolve independent viewer packages when their branches are available.
const viewers = import.meta.glob<{ default: Component<{ item: Item; src: string }> }>([
  './lib/Readers/Readers.svelte',
  './lib/Formats/Formats.svelte',
])
async function open() {
  const target = document.getElementById('app')!
  target.style.display = 'flex'
  target.style.flexDirection = 'column'
  const response = await fetch('./metadata')
  if (!response.ok) throw Error('Unavailable')
  const item: Item = await response.json()
  const kind = ['pdf', 'epub'].includes(item.format ?? '') ? 'Readers' : 'Formats'
  const load = viewers['./lib/' + kind + '/' + kind + '.svelte']
  if (!load) throw Error('Viewer unavailable')
  const viewer = await load()
  mount(viewer.default, { target, props: { item, src: new URL('./content', location.href).href } })
}
open()
  .then(() => parent.postMessage('viewer-ready', location.origin))
  .catch(() => {})
