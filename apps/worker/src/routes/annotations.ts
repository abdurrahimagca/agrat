import { Hono } from 'hono'
import { z } from 'zod'
import type { AppContext } from '../env'
import type { AnnotationRow } from '../rows'
import { json } from '../validate'
import { uuidv7 } from '../id'

const index = z.number().int().nonnegative()
const unit = z.number().min(0).max(1)
const range = {
  start: index,
  end: index,
  quote: z.string().min(1).max(16000),
  prefix: z.string().max(128).optional(),
  suffix: z.string().max(128).optional(),
}
const cell = z.tuple([index, index])
const page = index.min(1)
const anchor = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('md'), ...range }),
    z.object({
      kind: z.literal('pdf'),
      page,
      ...range,
      quads: z
        .array(z.tuple([unit, unit, unit, unit]))
        .min(1)
        .max(2000),
    }),
    z.object({ kind: z.literal('epub'), cfi: z.string().min(1).max(4096), quote: range.quote }),
    z.object({ kind: z.literal('csv'), from: cell, to: cell }),
    z.object({ kind: z.literal('page'), page }),
  ])
  .refine((a) => !('start' in a) || a.start < a.end)
const color = z.string().regex(/^#[a-f0-9]{6}$/i)
const comment = z.string().trim().min(1).max(16000)
const stroke = z.object({
  surface: z.enum(['page', 'sketch']),
  points: z
    .array(z.tuple([unit, unit, unit]))
    .min(1)
    .max(10000),
  width: unit.positive(),
})
const create = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('comment'), anchor, body: comment, color: color.optional() }),
  z.object({ kind: z.literal('highlight'), anchor, color: color.optional() }),
  z.object({
    kind: z.literal('ink'),
    anchor: z.object({ kind: z.literal('page'), page }),
    body: z
      .string()
      .max(700000)
      .refine((value) => {
        try {
          return stroke.safeParse(JSON.parse(value)).success
        } catch {
          return false
        }
      }),
    color: color.optional(),
  }),
])
const update = z
  .strictObject({
    body: comment.optional(),
    color: color.optional(),
    anchor: anchor.optional(),
    orphaned: z.boolean().optional(),
    status: z.enum(['open', 'resolved']).optional(),
  })
  .refine((v) => Object.keys(v).length > 0)

/** Stored anchors. Guest comments on shared links attach to the whole document. */
export type Anchor = z.output<typeof anchor> | { kind: 'document' }

export const annotations = new Hono<AppContext & { Variables: { itemId: string; version: string | null } }>()
  .use('*', async (c, next) => {
    const id = c.req.param('itemId')!
    const item = await c.env.DB.prepare(
      `SELECT current_version_id FROM items WHERE id=? AND user_id=? AND kind!='folder'
       AND deleted_at IS NULL AND (expires_at IS NULL OR expires_at>?)`,
    )
      .bind(id, c.get('user').id, Date.now())
      .first<{ current_version_id: string | null }>()
    if (!item) return c.json({ error: 'not_found' }, 404)
    c.set('itemId', id)
    c.set('version', item.current_version_id)
    await next()
  })
  .get('/', async (c) => {
    const { results } = await c.env.DB.prepare(
      `SELECT a.id, a.kind, a.anchor, a.body, a.color, a.status, a.orphaned_at,
       a.created_at, a.updated_at, g.display_name AS guest_name FROM annotations a
       LEFT JOIN guests g ON g.id = a.author_guest_id
       WHERE a.user_id=? AND a.item_id=? AND a.deleted_at IS NULL ORDER BY a.created_at, a.id`,
    )
      .bind(c.get('user').id, c.get('itemId'))
      .all<AnnotationRow>()
    return c.json({
      version_id: c.get('version'),
      annotations: results.map((a) => ({ ...a, anchor: JSON.parse(a.anchor) as Anchor })),
    })
  })
  .post('/', json(create), async (c) => {
    const a = c.req.valid('json')
    const now = Date.now()
    const id = uuidv7(now)
    await c.env.DB.prepare(
      `INSERT INTO annotations (id,user_id,item_id,kind,anchor,body,color,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?)`,
    )
      .bind(
        id,
        c.get('user').id,
        c.get('itemId'),
        a.kind,
        JSON.stringify(a.anchor),
        'body' in a ? a.body : null,
        a.color ?? null,
        now,
        now,
      )
      .run()
    return c.json({ id }, 201)
  })
  .patch('/:id', json(update), async (c) => {
    const a = c.req.valid('json')
    const now = Date.now()
    const result = await c.env.DB.prepare(
      `UPDATE annotations SET body=COALESCE(?,body), color=COALESCE(?,color),
       anchor=COALESCE(?,anchor), status=COALESCE(?,status), updated_at=?,
       orphaned_at=CASE ? WHEN 1 THEN COALESCE(orphaned_at,?) WHEN 0 THEN NULL ELSE orphaned_at END
       WHERE id=? AND user_id=? AND item_id=? AND deleted_at IS NULL
       AND (? IS NULL OR (kind='comment' AND author_guest_id IS NULL))
       AND (? IS NULL OR kind!='ink' OR ?='page')`,
    )
      .bind(
        a.body ?? null,
        a.color ?? null,
        a.anchor ? JSON.stringify(a.anchor) : null,
        a.status ?? null,
        now,
        a.orphaned === undefined ? null : Number(a.orphaned),
        now,
        c.req.param('id'),
        c.get('user').id,
        c.get('itemId'),
        a.body ?? null,
        a.anchor?.kind ?? null,
        a.anchor?.kind ?? null,
      )
      .run()
    return result.meta.changes ? c.body(null, 204) : c.json({ error: 'not_found' }, 404)
  })
  .delete('/:id', async (c) => {
    const now = Date.now()
    const result = await c.env.DB.prepare(
      'UPDATE annotations SET deleted_at=?, updated_at=? WHERE id=? AND user_id=? AND item_id=? AND deleted_at IS NULL',
    )
      .bind(now, now, c.req.param('id'), c.get('user').id, c.get('itemId'))
      .run()
    return result.meta.changes ? c.body(null, 204) : c.json({ error: 'not_found' }, 404)
  })
