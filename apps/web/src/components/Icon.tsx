import {
  ArrowDown01Icon, ArrowLeft02Icon, ArrowRight01Icon, Copy01Icon, DiceFaces05Icon, FileUploadIcon, FolderAddIcon,
  Link01Icon, LockKeyIcon, Logout01Icon, MoreHorizontalIcon, PencilEdit02Icon, PencilIcon, PlusSignIcon, PrinterIcon,
  Settings01Icon, SidebarLeftIcon, TextFontIcon, Tick02Icon, TranslateIcon, Upload01Icon, ViewIcon, ViewOffIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import './Icon.css'

// The only file that knows the icon set.
const icons = {
  appearance: TextFontIcon,
  back: ArrowLeft02Icon,
  check: Tick02Icon,
  copy: Copy01Icon,
  dice: DiceFaces05Icon,
  down: ArrowDown01Icon,
  draw: PencilIcon,
  forward: ArrowRight01Icon,
  hide: ViewOffIcon,
  language: TranslateIcon,
  link: Link01Icon,
  lock: LockKeyIcon,
  more: MoreHorizontalIcon,
  newFolder: FolderAddIcon,
  newNote: PencilEdit02Icon,
  openFile: FileUploadIcon,
  plus: PlusSignIcon,
  print: PrinterIcon,
  settings: Settings01Icon,
  show: ViewIcon,
  sidebar: SidebarLeftIcon,
  signOut: Logout01Icon,
  upload: Upload01Icon,
}

export type IconName = keyof typeof icons

/** Always beside text or inside a labelled button, so screen readers skip it. */
export function Icon({ name, small }: { name: IconName, small?: boolean }) {
  return <HugeiconsIcon className={small ? 'icon small' : 'icon'} icon={icons[name]} strokeWidth={1.5} aria-hidden />
}
