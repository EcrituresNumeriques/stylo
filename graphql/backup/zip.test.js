const { test } = require('node:test')
const assert = require('node:assert')
const { zip } = require('./zip.js')

test('zip archives each file of the layout', async () => {
  const archive = await zip(
    new Map([
      ['metadata.json', '{}'],
      ['intro/article.md', '# Intro'],
    ])
  )
  // local file headers start with PK\x03\x04 and are followed by the file name
  assert.equal(archive.subarray(0, 4).toString('binary'), 'PK\x03\x04')
  assert.ok(archive.includes('metadata.json'))
  assert.ok(archive.includes('intro/article.md'))
})
