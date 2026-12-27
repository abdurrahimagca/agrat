import type { ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import './popups.css'

type Props = { open: boolean, setOpen: (open: boolean) => void, label: string, children: ReactNode }

export function Modal({ open, setOpen, label, children }: Props) {
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Portal>
      <Dialog.Backdrop className="backdrop" />
      <Dialog.Popup className="dialog" aria-label={label}>{children}</Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>
}
