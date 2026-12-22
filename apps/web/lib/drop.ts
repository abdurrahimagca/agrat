import type { Attachment } from 'svelte/attachments'

/**
 * Lets files be dropped on an element: {@attach dropZone((files) => ...)}. It has a data-dropping attribute while
 * files are held over it. Zones can be inside each other, and the innermost one gets the files.
 */
export const dropZone =
  (onfiles: (files: File[]) => void): Attachment<HTMLElement> =>
  (zone) => {
    const highlight = (on: boolean) => zone.toggleAttribute('data-dropping', on)

    function dragover(e: DragEvent) {
      // An inner zone runs first and marks the event as taken by preventing the default.
      const mine = !e.defaultPrevented && !!e.dataTransfer?.types.includes('Files')
      highlight(mine)
      if (mine) e.preventDefault()
    }

    function dragleave(e: DragEvent) {
      const stillInside = e.relatedTarget instanceof Node && zone.contains(e.relatedTarget)
      if (!stillInside) highlight(false)
    }

    function drop(e: DragEvent) {
      highlight(false)
      if (e.defaultPrevented || !e.dataTransfer) return
      e.preventDefault()
      onfiles(filesIn(e.dataTransfer))
    }

    zone.addEventListener('dragover', dragover)
    zone.addEventListener('dragleave', dragleave)
    zone.addEventListener('drop', drop)
    return () => {
      zone.removeEventListener('dragover', dragover)
      zone.removeEventListener('dragleave', dragleave)
      zone.removeEventListener('drop', drop)
    }
  }

/** The dropped files, without folders, which browsers list as files that can't be read. */
const filesIn = (data: DataTransfer) =>
  [...data.items]
    .filter((item) => item.kind === 'file' && !item.webkitGetAsEntry()?.isDirectory)
    .map((item) => item.getAsFile())
    .filter((file) => file !== null)

/** For the whole window: a file dropped outside every zone does nothing, instead of replacing the app. */
export function ignoreDrop(e: DragEvent) {
  if (e.defaultPrevented) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'none'
}
