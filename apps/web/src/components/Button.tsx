import type { ComponentProps } from 'react'
import { Button as Base } from '@base-ui/react/button'
import { Tooltip } from '@base-ui/react/tooltip'
import { Icon, type IconName } from './Icon'
import './Button.css'
import './popups.css'

type ButtonProps = ComponentProps<typeof Base> & {
  /** The one orange button of a screen. */
  main?: boolean
}

export function Button({ main, className, ...props }: ButtonProps) {
  return <Base className={[main && 'primary', className].filter(Boolean).join(' ') || undefined} {...props} />
}

type IconButtonProps = Omit<ComponentProps<typeof Tooltip.Trigger>, 'children' | 'aria-label'> & {
  icon: IconName
  /** The tooltip, and what screen readers say. */
  label: string
}

export function IconButton({ icon, label, ...props }: IconButtonProps) {
  return <Tooltip.Root>
    <Tooltip.Trigger aria-label={label} {...props}><Icon name={icon} /></Tooltip.Trigger>
    <Tooltip.Portal>
      <Tooltip.Positioner className="positioner" sideOffset={4}>
        <Tooltip.Popup className="tooltip">{label}</Tooltip.Popup>
      </Tooltip.Positioner>
    </Tooltip.Portal>
  </Tooltip.Root>
}
