import { expect, test } from 'bun:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

test('stdio advertises only the library tools', async () => {
  const client = new Client({name:'test',version:'1'})
  try {
    await client.connect(new StdioClientTransport({
      command:process.execPath,args:[import.meta.dir+'/mcp.ts'],env:{AGRAT_TOKEN:'test'},
    }))
    expect((await client.listTools()).tools.map(t=>t.name).sort())
      .toEqual(['add_comment','add_note','read_annotations','read_text','search'])
  } finally {
    await client.close()
  }
})
