import { expect, test } from 'bun:test'
import { titleOf } from './formats'

test('titles leave out only the extensions we know', () => {
  expect(['Acoustics.pdf', 'Safahat.EPUB', 'Notes v1.2', 'backup.tar', '.md', 'a.b.txt'].map(titleOf)).toEqual([
    'Acoustics',
    'Safahat',
    'Notes v1.2',
    'backup.tar',
    '.md',
    'a.b',
  ])
})
