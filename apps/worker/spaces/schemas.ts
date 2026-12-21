import { z } from 'zod'
import { Id, Name } from '../lib/schemas'

export const Space = z.object({ id: Id, name: z.string(), position: z.number().int() }).meta({ id: 'Space' })
export const NewSpace = z.object({ name: Name })
export const SpaceParams = z.object({ spaceId: Id })
