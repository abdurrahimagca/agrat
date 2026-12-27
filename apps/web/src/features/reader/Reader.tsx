import { lazy, Suspense, useEffect, useState } from 'react'
import { useOpenAccount } from '@/features/auth/device'
import type { Entry } from '@/features/files/entries'
import type { Act } from '@/features/files/EntryActions'
import type { Focus } from '@/features/files/FileView'
import { formatOf } from './format'
import { type Opened, openToRead } from './opened'
import './Reader.css'

const engines = {
  pdf: lazy(() => import('./pdf/PdfReader')),
  epub: lazy(() => import('./book/BookReader')),
}

export type ReaderProps = {
  file: Entry
  act: Act
  close: () => void
  focus: Focus
  setFocus: (focus: Focus) => void
  /** Nothing until it's decrypted. */
  opened?: Opened
  failed: boolean
  fail: () => void
}

export default function Reader(props: Omit<ReaderProps, 'opened' | 'failed' | 'fail'>) {
  const account = useOpenAccount()!
  const { file } = props
  const [opened, setOpened] = useState<Opened>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let closed = false
    let opened: Opened | undefined
    openToRead(account, file.id).then(result => {
      if (closed) return result.close()
      setOpened(opened = result)
    }).catch(() => { if (!closed) setFailed(true) })
    return () => {
      closed = true
      setOpened(undefined)
      // The engine keeps its place while it closes, which only needs the key until then.
      setTimeout(() => opened?.close())
    }
  }, [account, file.id])

  const Engine = engines[formatOf(file)!]
  return <Suspense>
    <Engine {...props} opened={opened} failed={failed} fail={() => setFailed(true)} />
  </Suspense>
}
