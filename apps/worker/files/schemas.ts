import { z } from 'zod'
import { NewItem } from '../items/schemas'
import { Id } from '../lib/schemas'

/** Everything about a new file except its bytes, which are the request body. */
export const NewFile = NewItem.omit({ kind: true })
export type NewFile = z.output<typeof NewFile>

export const FileParams = z.object({ itemId: Id })
