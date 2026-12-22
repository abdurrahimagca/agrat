// Which viewer opens which format.
export const IMAGES = ['png', 'jpg', 'gif', 'webp', 'avif', 'svg']
export const BOOKS = ['epub', 'mobi', 'fb2', 'cbz', 'txt']
export const PDF = 'pdf'

const KNOWN = /(?<=.)\.(pdf|epub|mobi|azw3?|fb2|cbz|docx|html?|md|markdown|txt|csv|png|jpe?g|gif|webp|avif|svg)$/i

/** A file's name without its extension, for titles. An extension we don't know stays, because it may be part of the name. */
export const titleOf = (name: string) => name.replace(KNOWN, '')
