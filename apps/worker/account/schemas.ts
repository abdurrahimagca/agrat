import { z } from 'zod'
import { createSelectSchema } from 'drizzle-zod'
import { users } from '../db/schema'
import { Id } from '../lib/schemas'
import { Space } from '../spaces/schemas'

const Color = z.string().regex(/^#[0-9a-f]{6}$/i)

/** The colors a document is read in, and optionally a picture behind the text. */
export const Theme = z.object({
  id: Id,
  name: z.string().trim().min(1).max(40),
  background: Color,
  text: Color,
  link: Color,
  image_id: Id.nullable().describe('An image in the library'),
})
export type Theme = z.output<typeof Theme>

/** How documents look, and how the editor behaves. Everything is optional: the clients have their own defaults. */
export const ReaderSettings = z
  .object({
    theme: Id,
    themes: Theme.array().max(50),
    font: z.string().max(100),
    size: z.number().min(10).max(60),
    weight: z.number().min(300).max(800),
    line_height: z.number().min(1).max(3),
    letter_spacing: z.number().min(-0.05).max(0.3),
    align: z.enum(['original', 'left', 'justify']),
    hyphens: z.boolean(),
    paragraph_gap: z.number().min(0).max(3),
    indent: z.number().min(0).max(5),
    layout: z.enum(['pages', 'scroll']),
    columns: z.number().int().min(1).max(3),
    width: z.number().min(300).max(1600),
    margin: z.number().min(0).max(200),
    animated: z.boolean(),
    ruler: z.number().int().min(0).max(10).describe('How many lines the reading ruler shows. 0 is off'),
    scroll_speed: z.number().min(5).max(200),
    pdf_layout: z.enum(['scroll', 'pages']),
    two_pages: z.boolean().describe('Show the pages of a PDF in pairs'),
    live_format: z.boolean().describe('Show Markdown formatted while writing'),
    line_numbers: z.boolean(),
    spellcheck: z.boolean(),
    dim: z.boolean().describe('Fade everything but the paragraph being written'),
    typewriter: z.boolean().describe('Keep the line being written in the middle of the screen'),
  })
  .partial()
export type ReaderSettings = z.output<typeof ReaderSettings>

export const User = createSelectSchema(users, { reader_settings: ReaderSettings.nullable() })
  .omit({ deleted_at: true })
  .meta({ id: 'User' })
export type User = z.output<typeof User>

export const Me = z.object({ user: User, spaces: Space.array() })
export type Me = z.output<typeof Me>
