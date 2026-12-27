import './Details.css'

/** Names with their values, in a box. */
export function Details({ items }: { items: [name: string, value: string][] }) {
  return <dl>{items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}
