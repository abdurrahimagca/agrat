type Props<Item> = {
  items: Item[]
  current?: Item
  open: (item: Item) => void
}

// Always the same function, so it only runs when another item becomes the current one.
const reveal = (item: HTMLElement | null) => item?.scrollIntoView({ block: 'nearest' })

/** The table of contents of a file. */
export function Contents<Item extends { label: string, depth: number, page?: number }>({ items, current, open }: Props<Item>) {
  return <ul>
    {items.map((item, index) => <li key={index}>
      <button className="reader-row" aria-current={item === current || undefined} onClick={() => open(item)}
        ref={item === current ? reveal : undefined}
        style={{ paddingLeft: `calc(var(--s-3) + ${Math.min(item.depth, 4)} * var(--s-4))` }}>
        <span>{item.label}</span>
        {item.page && <span className="meta">{item.page}</span>}
      </button>
    </li>)}
  </ul>
}
