import { lazy, Suspense, useState } from 'react'
import type { Entry } from '@/features/files/entries'
import { useOpened } from '@/features/files/useOpened'
import { formatOf } from './format'
import { type Opened, openToRead } from './opened'
import './Reader.css'

const engines = {
  pdf: lazy(() => import('./pdf/PdfReader')),
  epub: lazy(() => import('./book/BookReader')),
}

export type ReaderProps = {
  file: Entry
  /** Nothing until it's decrypted. */
  opened?: Opened
  failed: boolean
  fail: () => void
}

// The engine keeps its place while it closes, which only needs the key until then.
const release = (opened: Opened) => void setTimeout(opened.close)

export default function Reader({ file }: { file: Entry }) {
  const { opened, failed } = useOpened(file.id, openToRead, release)
  const [damaged, setDamaged] = useState(false)
  const Engine = engines[formatOf(file)!]
  return <Suspense>
    <Engine file={file} opened={opened} failed={failed || damaged} fail={() => setDamaged(true)} />
  </Suspense>
}
