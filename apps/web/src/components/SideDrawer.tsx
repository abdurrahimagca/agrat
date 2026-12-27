import type { ReactNode } from 'react'
import { Drawer } from '@base-ui/react/drawer'
import './popups.css'

type Props = { open: boolean, setOpen: (open: boolean) => void, label: string, children: ReactNode }

/** Slides in from the left, and can be swiped away. */
export function SideDrawer({ open, setOpen, label, children }: Props) {
  return <Drawer.Root open={open} onOpenChange={setOpen} swipeDirection="left">
    <Drawer.Portal>
      <Drawer.Backdrop className="backdrop" />
      <Drawer.Viewport className="drawer-area">
        <Drawer.Popup className="drawer" aria-label={label}>{children}</Drawer.Popup>
      </Drawer.Viewport>
    </Drawer.Portal>
  </Drawer.Root>
}
