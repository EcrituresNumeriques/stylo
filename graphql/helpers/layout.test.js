const { test } = require('node:test')
const assert = require('node:assert')
const YAML = require('js-yaml')
const { slugify, corpusLayout, backupLayout } = require('./layout.js')

test('slugify removes accents and punctuation', () => {
  assert.equal(slugify('  Éloge de la Lenteur !'), 'eloge-de-la-lenteur')
})

test('slugify falls back to untitled', () => {
  assert.equal(slugify(''), 'untitled')
  assert.equal(slugify('???'), 'untitled')
})

test('corpusLayout lays out each article in a directory named after its title', () => {
  const layout = corpusLayout({ _id: 'c1', name: 'Corpus' }, [
    {
      _id: 'a1',
      title: 'Intro',
      workingVersion: {
        md: '# Intro',
        bib: '@book{x}',
        metadata: { id: 'SP1711', lang: 'fr' },
      },
    },
    { _id: 'a2', title: 'Intro', workingVersion: { metadata: null } },
    { _id: 'a3', title: 'Intro 2', workingVersion: {} },
  ])

  assert.deepEqual(
    [...layout.keys()],
    [
      'intro/index.md',
      'intro/index.bib',
      'intro/index.json',
      'intro-2/index.md',
      'intro-2/index.bib',
      'intro-2/index.json',
      'intro-2-2/index.md',
      'intro-2-2/index.bib',
      'intro-2-2/index.json',
      'index.json',
    ]
  )
  assert.equal(layout.get('intro/index.bib'), '@book{x}')
  // the article metadata are the ones from Stylo, its identifier is in the corpus metadata
  assert.deepEqual(JSON.parse(layout.get('intro/index.json')), {
    id: 'SP1711',
    lang: 'fr',
  })
  const [, frontMatter, body] = layout
    .get('intro/index.md')
    .match(/^---\n([\s\S]*?)\n---\n\n([\s\S]*)$/)
  assert.deepEqual(YAML.load(frontMatter), { id: 'SP1711', lang: 'fr' })
  assert.equal(body, '# Intro')
  assert.equal(layout.get('intro-2/index.bib'), '')
  assert.equal(layout.get('intro-2/index.md'), '---\n{}\n---\n\n')
  assert.deepEqual(JSON.parse(layout.get('index.json')).articles, [
    { id: 'a1', path: 'intro' },
    { id: 'a2', path: 'intro-2' },
    { id: 'a3', path: 'intro-2-2' },
  ])
})

test('corpusLayout of an empty corpus only contains its metadata', () => {
  const layout = corpusLayout({ _id: 'c1', name: 'Vide' }, [])
  assert.deepEqual([...layout.keys()], ['index.json'])
  assert.deepEqual(JSON.parse(layout.get('index.json')), {
    id: 'c1',
    name: 'Vide',
    metadata: {},
    articles: [],
  })
})

test('corpusLayout describes the creator without private data, and the workspace', () => {
  const layout = corpusLayout(
    {
      _id: 'c1',
      name: 'Essai',
      creator: {
        _id: 'u1',
        displayName: 'Ada',
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.org',
        username: 'ada',
      },
      workspace: { _id: 'w1', name: 'Labo', description: '', color: '#fff' },
    },
    []
  )
  const { creator, workspace } = JSON.parse(layout.get('index.json'))
  assert.deepEqual(creator, {
    id: 'u1',
    displayName: 'Ada',
    firstName: 'Ada',
    lastName: 'Lovelace',
  })
  assert.deepEqual(workspace, { id: 'w1', name: 'Labo', description: '' })
})

test('corpusLayout of a personal corpus has no workspace', () => {
  const layout = corpusLayout({ _id: 'c1', name: 'Perso', workspace: null }, [])
  assert.equal(JSON.parse(layout.get('index.json')).workspace, null)
})

test('backupLayout lays out the latest version and each version of an article', () => {
  const files = { article: '# A', bibliography: '', metadata: { title: 'A' } }
  const layout = backupLayout([
    {
      id: 'a1',
      info: { title: 'A' },
      latest: files,
      versions: { '1.0': { info: { message: 'v1' }, ...files } },
    },
  ])

  assert.deepEqual(
    [...layout.keys()],
    [
      'articles/a1/info.json',
      'articles/a1/latest/article.md',
      'articles/a1/latest/bibliography.bib',
      'articles/a1/latest/metadata.json',
      'articles/a1/1.0/info.json',
      'articles/a1/1.0/article.md',
      'articles/a1/1.0/bibliography.bib',
      'articles/a1/1.0/metadata.json',
    ]
  )
  assert.equal(layout.get('articles/a1/latest/article.md'), '# A')
  assert.deepEqual(JSON.parse(layout.get('articles/a1/1.0/info.json')), {
    message: 'v1',
  })
})
