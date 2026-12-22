import { SvelteSet } from 'svelte/reactivity'

const COLLAPSED = 'agrat.sidebar-collapsed'

/** What the sidebar shows. Whether it's collapsed is remembered on this device. */
class Sidebar {
  collapsed = $state(localStorage.getItem(COLLAPSED) === 'true')
  /** The ids of closed folders, and the names of closed areas. */
  readonly #closed = new SvelteSet<string>()

  toggle = () => {
    this.collapsed = !this.collapsed
    localStorage.setItem(COLLAPSED, String(this.collapsed))
  }

  isOpen = (id: string) => !this.#closed.has(id)

  toggleFolder(id: string) {
    if (!this.#closed.delete(id)) this.#closed.add(id)
  }

  openFolder(id: string) {
    this.#closed.delete(id)
  }
}

export const sidebar = new Sidebar()
