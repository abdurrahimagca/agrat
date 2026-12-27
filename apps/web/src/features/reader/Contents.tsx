type Props<Item> = {
  items: Item[]
  current?: Item
  open: (item: Item) => void
}

/** The table of contents of a file. */
export function Contents<Item extends { label: string, depth: number, page?: number }>({ items, current, open }: Props<Item>) {
  return <ul>
    {items.map((item, index) => <li key={index}>
      <button className="reader-row" aria-current={item === current || undefined} onClick={() => open(item)}
        ref={button => { if (item === current) button?.scrollIntoView({ block: 'nearest' }) }}
        style={{ paddingLeft: `calc(var(--s-3) + ${Math.min(item.depth, 4)} * var(--s-4))` }}>
        <span>{item.label}</span>
        {item.page && <span className="meta">{item.page}</span>}
      </button>
    </li>)}
  </ul>
}
