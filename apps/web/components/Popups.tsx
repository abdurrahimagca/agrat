import type { ReactElement, ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Drawer } from '@base-ui/react/drawer'
import { Menu as Base } from '@base-ui/react/menu'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { Icon, type IconName } from './icons'

type Popup = { trigger: ReactElement, children: ReactNode }

export function Menu({ trigger, title, children }: Popup & { title?: ReactNode }) {
  return <Base.Root>
    <Base.Trigger render={trigger} />
    <Base.Portal>
      <Base.Positioner className="positioner" align="start" sideOffset={4} collisionPadding={8}>
        <Base.Popup className="popup menu">
          {title ? <Base.Group><Base.GroupLabel className="meta">{title}</Base.GroupLabel>{children}</Base.Group> : children}
        </Base.Popup>
      </Base.Positioner>
    </Base.Portal>
  </Base.Root>
}

type ItemProps = {
  icon?: IconName
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  /** Stay open, to show how it went. */
  keepOpen?: boolean
}

export function MenuItem({ icon, children, keepOpen, ...props }: ItemProps) {
  return <Base.Item closeOnClick={!keepOpen} {...props}>{icon && <Icon name={icon} />}{children}</Base.Item>
}

export function MenuLink({ icon, children, link, onClick }: ItemProps & { link: ReactElement }) {
  return <Base.LinkItem closeOnClick render={link} onClick={onClick}>{icon && <Icon name={icon} />}{children}</Base.LinkItem>
}

export function Popover({ trigger, label, children }: Popup & { label: string }) {
  return <BasePopover.Root>
    <BasePopover.Trigger render={trigger} />
    <BasePopover.Portal>
      <BasePopover.Positioner className="positioner" align="end" sideOffset={8} collisionPadding={8}>
        <BasePopover.Popup className="popup" aria-label={label}>{children}</BasePopover.Popup>
      </BasePopover.Positioner>
    </BasePopover.Portal>
  </BasePopover.Root>
}

type Open = { open: boolean, setOpen: (open: boolean) => void, label: string, children: ReactNode }

export function Modal({ open, setOpen, label, children }: Open) {
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Portal>
      <Dialog.Backdrop className="backdrop" />
      <Dialog.Popup className="dialog" aria-label={label}>{children}</Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>
}

/** Slides in from the left, and can be swiped away. */
export function SideDrawer({ open, setOpen, label, children }: Open) {
  return <Drawer.Root open={open} onOpenChange={setOpen} swipeDirection="left">
    <Drawer.Portal>
      <Drawer.Backdrop className="backdrop" />
      <Drawer.Viewport className="drawer-area">
        <Drawer.Popup className="drawer" aria-label={label}>{children}</Drawer.Popup>
      </Drawer.Viewport>
    </Drawer.Portal>
  </Drawer.Root>
}
