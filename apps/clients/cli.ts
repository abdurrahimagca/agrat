import { client } from './client.ts'

async function main([command, ...args]: string[]) {
  const api = client()
  const [a, b, c] = args
  switch (command) {
    case 'list':
      if (args.length <= 1) return api.list(a)
      break
    case 'upload':
      if (args.length === 2) return api.upload(a, b)
      break
    case 'text':
      if (args.length === 1) return api.text(a)
      break
    case 'search':
      if (a) return api.search(args.join(' '))
      break
    case 'note':
      if (args.length === 3) return api.note(a, b, c)
      break
  }
  throw Error('list [space] | upload space path | text item | search query | note space title text')
}

main(Bun.argv.slice(2))
  .then((value) => console.log(JSON.stringify(value, null, 2)))
  .catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
