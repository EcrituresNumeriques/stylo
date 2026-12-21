const { describe, test, before, after, mock } = require('node:test')
const assert = require('node:assert')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const express = require('express')
const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')

const { Y } = require('../helpers/yjs-utils.mjs')
const Article = require('../models/article.js')
const Corpus = require('../models/corpus.js')
const User = require('../models/user.js')
const Workspace = require('../models/workspace.js')
const { loadFeatures } = require('../helpers/features.js')
const { gitRouter, corpusRepository, basicToBearer } = require('./index.js')

const ydoc = (text) => {
  const doc = new Y.Doc()
  doc.getText('main').insert(0, text)
  return Buffer.from(Y.encodeStateAsUpdate(doc)).toString('base64')
}

test('corpusRepository only changes when the corpus or an article changes', () => {
  const corpus = { _id: 'c1', name: 'Corpus', updatedAt: new Date(1000) }
  const article = {
    _id: 'a1',
    title: 'Intro',
    updatedAt: new Date(2000),
    workingVersion: { md: '# Intro' },
  }
  const { head } = corpusRepository(corpus, [article])
  assert.equal(corpusRepository(corpus, [{ ...article }]).head, head)
  assert.notEqual(
    corpusRepository(corpus, [{ ...article, updatedAt: new Date(3000) }]).head,
    head
  )
})

test('basicToBearer reads the token in the password, or in the username', () => {
  const bearer = (credentials) => {
    const req = {
      headers: {
        authorization: `Basic ${Buffer.from(credentials).toString('base64')}`,
      },
    }
    basicToBearer(req, {}, () => {})
    return req.headers.authorization
  }
  assert.equal(bearer('user:token'), 'Bearer token')
  assert.equal(bearer(':token'), 'Bearer token')
  assert.equal(bearer('token:'), 'Bearer token')
  assert.equal(bearer('token'), 'Bearer token')
})

describe('git clone of a corpus', () => {
  const jwtSecret = 'secret'
  const userId = new mongoose.Types.ObjectId()
  const corpusId = new mongoose.Types.ObjectId()
  const token = jwt.sign({ _id: userId }, jwtSecret)
  const article = {
    _id: new mongoose.Types.ObjectId(),
    title: 'Introduction',
    updatedAt: new Date('2026-12-01'),
    workingVersion: { ydoc: ydoc('# Introduction\n'), bib: '', metadata: {} },
  }
  let articles = [article]
  let corpus
  let dir
  let server
  let url

  const git = (args, options = {}) =>
    promisify(execFile)('git', args, {
      cwd: dir,
      // ignores the git configuration of the machine, and its credential helper
      env: {
        PATH: process.env.PATH,
        HOME: dir,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_TERMINAL_PROMPT: '0',
      },
      ...options,
    })

  before(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'stylo-git-clone-'))
    writeFileSync(
      path.join(dir, 'features.json'),
      JSON.stringify({ flags: { git: { state: 'on' } } })
    )
    loadFeatures(path.join(dir, 'features.json'))

    // the corpus belongs to the user: it is only found with their identifier
    corpus = {
      _id: corpusId,
      name: 'Mon corpus',
      creator: { _id: userId, email: 'private@example.org' },
      articles: [{ article: article._id, order: 0 }],
      updatedAt: new Date('2026-11-01'),
    }
    mock.method(User, 'findById', async (id) =>
      String(id) === String(userId) ? { _id: userId, username: 'user' } : null
    )
    mock.method(Workspace, 'find', async () => [])
    mock.method(Corpus, 'findOne', ({ _id, $or }) => ({
      populate: async () =>
        String(_id) === String(corpusId) &&
        String($or[0].creator) === String(userId)
          ? corpus
          : null,
    }))
    // copies without structuredClone, which turns ObjectIds into plain objects
    mock.method(Article, 'find', () => ({
      lean: async () =>
        articles.map((a) => ({
          ...a,
          workingVersion: { ...a.workingVersion },
        })),
    }))

    const app = express()
    app.use('/git', gitRouter({ jwtSecret }))
    server = app.listen(0, '127.0.0.1')
    await new Promise((resolve, reject) =>
      server.once('listening', resolve).once('error', reject)
    )
    url = `http://127.0.0.1:${server.address().port}/git`
  })

  after(() => {
    mock.restoreAll()
    server?.close()
    rmSync(dir, { recursive: true, force: true })
  })

  test('clones the corpus with the token as password', async () => {
    await git([
      'clone',
      '-q',
      `http://user:${token}@${url.slice(7)}/corpus/${corpusId}`,
      'clone',
    ])
    const cloned = path.join(dir, 'clone')
    assert.match(
      readFileSync(path.join(cloned, 'introduction/index.md'), 'utf8'),
      /\n---\n\n# Introduction\n$/
    )
    const metadata = JSON.parse(
      readFileSync(path.join(cloned, 'index.json'), 'utf8')
    )
    assert.equal(metadata.name, 'Mon corpus')
    // the creator is described without their email
    assert.deepEqual(metadata.creator, { id: String(userId) })
    const { stdout: author } = await git([
      '-C',
      cloned,
      'log',
      '-1',
      '--format=%an <%ae>',
    ])
    assert.match(author, /^Stylo <noreply@[^>]+>\n$/)
    await git(['-C', cloned, 'fsck', '--strict'])
  })

  // the repository has a single commit, without parent: a change replaces it
  test('fetches the changes of an article', async () => {
    article.updatedAt = new Date('2026-12-02')
    article.workingVersion.ydoc = ydoc('# Introduction révisée\n')
    const cloned = path.join(dir, 'clone')
    await git(['-C', cloned, 'fetch', '-q'])
    await git(['-C', cloned, 'reset', '-q', '--hard', 'origin/main'])
    assert.match(
      readFileSync(path.join(cloned, 'introduction/index.md'), 'utf8'),
      /# Introduction révisée\n$/
    )
  })

  test('asks for credentials without a token', async () => {
    await assert.rejects(git(['ls-remote', `${url}/corpus/${corpusId}`]), {
      stderr: /Authentication failed|could not read Username/,
    })
  })

  test('answers 404 for a corpus the user cannot access', async () => {
    const response = await fetch(
      `${url}/corpus/${new mongoose.Types.ObjectId()}/info/refs?service=git-upload-pack`,
      { headers: { authorization: `Bearer ${token}` } }
    )
    assert.equal(response.status, 404)
  })

  // the API keeps the position in the corpus when the order is the same
  test('keeps the order of the corpus between articles of the same order', async () => {
    const conclusion = {
      _id: new mongoose.Types.ObjectId(),
      title: 'Conclusion',
      updatedAt: new Date('2026-12-01'),
      workingVersion: { ydoc: ydoc('# Conclusion\n'), bib: '', metadata: {} },
    }
    corpus.articles = [
      { article: conclusion._id, order: 0 },
      { article: article._id, order: 0 },
    ]
    articles = [article, conclusion]
    await git([
      'clone',
      '-q',
      `http://user:${token}@${url.slice(7)}/corpus/${corpusId}`,
      'ordered',
    ])
    const metadata = JSON.parse(
      readFileSync(path.join(dir, 'ordered', 'index.json'), 'utf8')
    )
    assert.deepEqual(
      metadata.articles.map(({ path }) => path),
      ['conclusion', 'introduction']
    )
  })

  test('refuses pushes', async () => {
    const response = await fetch(
      `${url}/corpus/${corpusId}/info/refs?service=git-receive-pack`,
      { headers: { authorization: `Bearer ${token}` } }
    )
    assert.equal(response.status, 403)
  })
})
