import type { ReactElement, ReactNode } from 'react'
import { Menu as Base } from '@base-ui/react/menu'
import { Icon, type IconName } from './Icon'
import './popups.css'

type MenuProps = {
  trigger: ReactElement
  title?: ReactNode
  children: ReactNode
  onOpenChange?: (open: boolean) => void
}

export function Menu({ trigger, title, children, onOpenChange }: MenuProps) {
  return <Base.Root onOpenChange={onOpenChange}>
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
  return <Base.Item className="button menu-item" closeOnClick={!keepOpen} {...props}>
    {icon && <Icon name={icon} />}{children}
  </Base.Item>
}

export function MenuLink({ icon, children, link, onClick }: ItemProps & { link: ReactElement }) {
  return <Base.LinkItem className="button menu-item" closeOnClick render={link} onClick={onClick}>
    {icon && <Icon name={icon} />}{children}
  </Base.LinkItem>
}

type ChoicesProps<Value extends string> = {
  value: Value
  /** The choices, with their names. */
  options: Record<Value, string>
  onChange: (value: Value) => void
}

/** One of these is always chosen. */
export function MenuChoices<Value extends string>({ value, options, onChange }: ChoicesProps<Value>) {
  return <Base.RadioGroup value={value} onValueChange={onChange}>
    {(Object.keys(options) as Value[]).map(option =>
      <Base.RadioItem key={option} className="button menu-item" closeOnClick value={option}>
        {options[option]}
        <Base.RadioItemIndicator><Icon name="check" /></Base.RadioItemIndicator>
      </Base.RadioItem>)}
  </Base.RadioGroup>
}
