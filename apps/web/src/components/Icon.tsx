import {
  ArrowDown01Icon, ArrowLeft02Icon, ArrowRight01Icon, Cancel01Icon, Copy01Icon, Delete02Icon, DiceFaces05Icon,
  CheckmarkSquare02Icon, Edit02Icon, FileUploadIcon, FolderAddIcon, FolderTransferIcon, Heading01Icon, Heading02Icon,
  HighlighterIcon, LeftToRightListBulletIcon, LeftToRightListNumberIcon, MinusSignIcon, SourceCodeIcon, TextBoldIcon,
  TextIcon, TextItalicIcon,
  Download01Icon, LeftToRightListDashIcon, Link01Icon, LockKeyIcon, FullScreenIcon, Logout01Icon, MoreHorizontalIcon, PencilEdit02Icon, PencilIcon, PlusSignIcon, PrinterIcon,
  RefreshIcon, RotateClockwiseIcon, Search01Icon, Settings01Icon, SidebarLeftIcon, TextFontIcon, Tick02Icon, TranslateIcon, Upload01Icon, ViewIcon, ViewOffIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import './Icon.css'

// The only file that knows the icon set.
const icons = {
  appearance: TextFontIcon,
  back: ArrowLeft02Icon,
  bold: TextBoldIcon,
  bullet: LeftToRightListBulletIcon,
  check: Tick02Icon,
  close: Cancel01Icon,
  code: SourceCodeIcon,
  contents: LeftToRightListDashIcon,
  copy: Copy01Icon,
  delete: Delete02Icon,
  dice: DiceFaces05Icon,
  divider: MinusSignIcon,
  down: ArrowDown01Icon,
  download: Download01Icon,
  draw: PencilIcon,
  focus: FullScreenIcon,
  forward: ArrowRight01Icon,
  heading: Heading01Icon,
  hide: ViewOffIcon,
  highlight: HighlighterIcon,
  italic: TextItalicIcon,
  language: TranslateIcon,
  link: Link01Icon,
  lock: LockKeyIcon,
  minus: MinusSignIcon,
  more: MoreHorizontalIcon,
  move: FolderTransferIcon,
  newFolder: FolderAddIcon,
  newNote: PencilEdit02Icon,
  number: LeftToRightListNumberIcon,
  openFile: FileUploadIcon,
  plus: PlusSignIcon,
  print: PrinterIcon,
  rename: Edit02Icon,
  retry: RefreshIcon,
  rotate: RotateClockwiseIcon,
  search: Search01Icon,
  settings: Settings01Icon,
  show: ViewIcon,
  sidebar: SidebarLeftIcon,
  signOut: Logout01Icon,
  subheading: Heading02Icon,
  task: CheckmarkSquare02Icon,
  text: TextIcon,
  upload: Upload01Icon,
}

export type IconName = keyof typeof icons

/** Always beside text or inside a labelled button, so screen readers skip it. */
export function Icon({ name, small }: { name: IconName, small?: boolean }) {
  return <HugeiconsIcon className={small ? 'icon small' : 'icon'} icon={icons[name]} strokeWidth={1.5} aria-hidden />
}
