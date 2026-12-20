import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { client } from './client.ts'

const api = client()
const server = new McpServer({ name: 'agrat', version: '1.0.0' })
const required = z.string().min(1)
async function result(data: Promise<unknown>) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(await data) }] }
}
server.registerTool('search', { inputSchema: { query: required } }, ({ query }) => result(api.search(query)))
server.registerTool('read_text', { inputSchema: { item: required } }, ({ item }) => result(api.text(item)))
server.registerTool('read_annotations', { inputSchema: { item: required } }, ({ item }) =>
  result(api.annotations(item)),
)
server.registerTool(
  'add_note',
  { inputSchema: { space: required, title: required, text: required } },
  ({ space, title, text }) => result(api.note(space, title, text)),
)
server.registerTool(
  'add_comment',
  {
    inputSchema: {
      item: required,
      body: required,
      anchor: z
        .looseObject({ kind: z.enum(['pdf', 'epub', 'md', 'csv']) })
        .describe('Selection anchor, including format-specific location fields'),
    },
  },
  ({ item, body, anchor }) => result(api.comment(item, body, anchor)),
)
await server.connect(new StdioServerTransport())
