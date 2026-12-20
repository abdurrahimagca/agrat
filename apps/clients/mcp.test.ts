import { expect, test } from 'bun:test'

test('stdio advertises only the library tools', async () => {
  const proc = Bun.spawn([process.execPath, import.meta.dir + '/mcp.ts'], {
    stdin: 'pipe',
    stdout: 'pipe',
    env: { AGRAT_TOKEN: 'test' },
  })
  const rpc = (method: string, id?: number, params = {}) =>
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, id, params }) + '\n')
  rpc('initialize', 1, {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'test', version: '1' },
  })
  await proc.stdin.flush()
  const reader = proc.stdout.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  async function response() {
    while (!buffer.includes('\n')) {
      const { done, value } = await reader.read()
      if (done) throw Error('Unexpected EOF')
      buffer += decoder.decode(value)
    }
    const newline = buffer.indexOf('\n')
    const data = JSON.parse(buffer.slice(0, newline))
    buffer = buffer.slice(newline + 1)
    return data.result
  }
  try {
    expect((await response()).serverInfo.name).toBe('agrat')
    rpc('notifications/initialized')
    rpc('tools/list', 2)
    await proc.stdin.flush()
    expect((await response()).tools.map((t: { name: string }) => t.name).sort()).toEqual([
      'add_comment',
      'add_note',
      'read_annotations',
      'read_text',
      'search',
    ])
  } finally {
    proc.stdin.end()
    proc.kill()
  }
})
