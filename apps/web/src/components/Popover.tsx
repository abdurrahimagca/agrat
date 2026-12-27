import type { ReactElement, ReactNode } from 'react'
import { Popover as Base } from '@base-ui/react/popover'
import './popups.css'

type Props = { trigger: ReactElement, label: string, children: ReactNode }

export function Popover({ trigger, label, children }: Props) {
  return <Base.Root>
    <Base.Trigger render={trigger} />
    <Base.Portal>
      <Base.Positioner className="positioner" align="end" sideOffset={8} collisionPadding={8}>
        <Base.Popup className="popup" aria-label={label}>{children}</Base.Popup>
      </Base.Positioner>
    </Base.Portal>
  </Base.Root>
}
