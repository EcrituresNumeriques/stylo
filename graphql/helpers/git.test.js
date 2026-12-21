const { test, before, after } = require('node:test')
const assert = require('node:assert')
const { execFileSync } = require('node:child_process')
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const {
  blob,
  tree,
  commit,
  layoutObjects,
  packfile,
  pktLine,
  FLUSH_PKT,
} = require('./git.js')

// The objects and the packfile are checked against the git binary.
let dir
const git = (args, input) =>
  execFileSync('git', ['-C', dir, ...args], {
    input,
    env: { PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: '1' },
  }).toString()

before(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'stylo-git-'))
  git(['init', '--bare', '--quiet'])
})

after(() => rmSync(dir, { recursive: true, force: true }))

const author = {
  name: 'Stylo',
  email: 'stylo@example.org',
  timestamp: 1765000000,
}

test('blob identifiers are the ones computed by git', () => {
  for (const content of ['', '# Intro\n', 'é😀\0binaire']) {
    assert.equal(
      blob(content).oid,
      git(['hash-object', '--stdin'], content).trim()
    )
  }
})

test('tree entries are sorted as git does', () => {
  const oid = blob('').oid
  const entries = [
    { mode: '100644', name: 'ｆ.md', oid },
    { mode: '100644', name: '😀.md', oid },
    { mode: '100644', name: 'a.md', oid },
    { mode: '40000', name: 'a', oid: tree([]).oid },
    { mode: '100644', name: 'a-b', oid },
  ]
  const listing = entries
    .map(({ mode, name, oid }) =>
      mode === '40000'
        ? `040000 tree ${oid}\t${name}`
        : `${mode} blob ${oid}\t${name}`
    )
    .join('\n')
  assert.equal(tree(entries).oid, git(['mktree', '--missing'], listing).trim())
})

test('a layout packed with its commit is read back by git', () => {
  const layout = new Map([
    ['metadata.json', '{}'],
    ['intro/article.md', '# Intro\n'.repeat(100)],
    ['intro/bibliography.bib', ''],
    ['a/b/c.md', 'deep'],
  ])
  const { root, objects } = layoutObjects(layout)
  const first = commit({ tree: root, author, message: 'Corpus\n' })
  const second = commit({
    tree: root,
    parents: [first.oid],
    author: { ...author, timestamp: author.timestamp + 60 },
    message: 'Corpus\n',
  })

  git(['unpack-objects', '-q'], packfile([...objects, first, second]))
  git(['update-ref', 'refs/heads/main', second.oid])
  git(['fsck', '--strict', '--no-dangling'])

  assert.equal(git(['rev-parse', 'main^{tree}']).trim(), root)
  assert.equal(git(['rev-parse', 'main^']).trim(), first.oid)
  assert.deepEqual(
    git(['ls-tree', '-r', '--name-only', 'main']).trim().split('\n'),
    ['a/b/c.md', 'intro/article.md', 'intro/bibliography.bib', 'metadata.json']
  )
  assert.equal(
    git(['cat-file', 'blob', 'main:intro/article.md']),
    '# Intro\n'.repeat(100)
  )
  assert.equal(
    git(['log', '-1', '--format=%an %ae %at', 'main']).trim(),
    `Stylo stylo@example.org ${author.timestamp + 60}`
  )
})

test('a packfile is checked by git index-pack', () => {
  const objects = [blob('x'.repeat(5000)), blob('')]
  const pack = packfile(objects)
  const output = execFileSync('git', ['index-pack', '--stdin', '--strict'], {
    cwd: dir,
    input: pack,
    env: { PATH: process.env.PATH, HOME: dir, GIT_DIR: dir },
  }).toString()
  assert.match(output, /^pack\t[0-9a-f]{40}\n$/)
})

test('pktLine prefixes data with its length', () => {
  assert.equal(
    pktLine('# service=git-upload-pack\n').toString(),
    '001e# service=git-upload-pack\n'
  )
  assert.equal(pktLine('').toString(), '0004')
  assert.equal(FLUSH_PKT.toString(), '0000')
})
