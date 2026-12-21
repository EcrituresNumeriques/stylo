const express = require('express')

const config = require('../config.js')

const Article = require('../models/article.js')
const Workspace = require('../models/workspace.js')
const { corpusLayout } = require('../helpers/layout.js')
const {
  layoutObjects,
  commit,
  packfile,
  pktLine,
  FLUSH_PKT,
} = require('../helpers/git.js')
const { populateUserFromJWT } = require('../helpers/token.js')
const { requireFeature } = require('../helpers/features.js')
const { getCorpusByContext } = require('../resolvers/corpusResolver.js')
const { WorkingVersion } = require('../resolvers/articleResolver.js')

/**
 * Read-only Git repositories of corpora, served with the smart HTTP protocol (v0):
 *
 * - `GET  /corpus/:id/info/refs?service=git-upload-pack`
 * - `POST /corpus/:id/git-upload-pack`
 *
 * The identifier is the one of a corpus.
 *
 * The repository is rebuilt from the corpus on each request: a single commit, whose
 * identifier only changes when the corpus or one of its articles changes.
 * Reference: https://git-scm.com/docs/http-protocol
 */

const AGENT = 'agent=stylo'
// the server builds the commit: it signs it with the domain of this Stylo instance
const SIGNATURE = {
  name: 'Stylo',
  email: `noreply@${new URL(config.get('attachments.baseUrl')).hostname}`,
}

/**
 * Builds the Git objects of a corpus and its commit.
 *
 * @param {import('../helpers/layout.js').LayoutCorpus} corpus
 * @param {import('../helpers/layout.js').LayoutArticle[]} articles - ordered articles
 * @returns {{ head: string, objects: import('../helpers/git.js').GitObject[] }}
 */
function corpusRepository(corpus, articles) {
  const { root, objects } = layoutObjects(corpusLayout(corpus, articles))
  const updatedAt = Math.max(
    ...[corpus, ...articles].map(({ updatedAt }) => updatedAt?.getTime() ?? 0)
  )
  const head = commit({
    tree: root,
    author: { ...SIGNATURE, timestamp: Math.floor(updatedAt / 1000) },
    message: `${corpus.name}\n`,
  })
  return { head: head.oid, objects: [...objects, head] }
}

/**
 * Loads the corpus the user has access to, and its articles in order.
 *
 * @param {string} corpusId
 * @param {import('express').Request} req
 * @returns {Promise<ReturnType<typeof corpusRepository>>}
 */
async function loadRepository(corpusId, req) {
  const corpus = await getCorpusByContext(corpusId, {
    token: req.token,
    userId: req.user._id.toString(),
  })
  // same order as the API: by `order`, then by position in the corpus
  const position = new Map(
    [...corpus.articles]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map(({ article }, index) => [article.toString(), index])
  )
  const articles = await Article.find(
    { _id: { $in: [...position.keys()] } },
    { title: 1, workingVersion: 1, updatedAt: 1 }
  ).lean()
  articles.sort(
    (a, b) => position.get(a._id.toString()) - position.get(b._id.toString())
  )
  for (const article of articles) {
    article.workingVersion.md = WorkingVersion.md({
      ...article.workingVersion,
      articleId: article._id,
    })
  }
  return corpusRepository(
    {
      _id: corpus._id,
      name: corpus.name,
      type: corpus.type,
      description: corpus.description,
      creator: corpus.creator,
      workspace:
        corpus.workspace &&
        (await Workspace.findById(corpus.workspace, 'name description').lean()),
      metadata: corpus.metadata,
      updatedAt: corpus.updatedAt,
    },
    articles
  )
}

/**
 * Git clients send credentials with a Basic authentication: the token is the
 * password, or the username when the password is empty.
 *
 * @type {import('express').RequestHandler}
 */
function basicToBearer(req, _res, next) {
  const [scheme, credentials] = req.headers.authorization?.split(' ') ?? []
  if (scheme === 'Basic' && credentials) {
    const decoded = Buffer.from(credentials, 'base64').toString()
    const separator = decoded.indexOf(':')
    const username = separator === -1 ? decoded : decoded.slice(0, separator)
    const password = separator === -1 ? '' : decoded.slice(separator + 1)
    req.headers.authorization = `Bearer ${password || username}`
  }
  next()
}

/**
 * Asks Git clients for credentials.
 *
 * @type {import('express').RequestHandler}
 */
function requireUser(req, res, next) {
  if (!req.user) {
    return res
      .status(401)
      .set('WWW-Authenticate', 'Basic realm="Stylo"')
      .send(
        'Authentication required: use your Stylo API key as password, or as username.\n'
      )
  }
  next()
}

/**
 * @param {(req: import('express').Request, res: import('express').Response) => Promise<void>} handler
 * @returns {import('express').RequestHandler}
 */
const withRepository = (handler) => async (req, res, next) => {
  try {
    res.locals.repository = await loadRepository(req.params.id, req)
  } catch (err) {
    if (err.extensions?.code === 'NOT_FOUND' || err.name === 'CastError') {
      return res.status(404).send('Corpus not found.\n')
    }
    return next(err)
  }
  return handler(req, res)
}

/**
 * @param {{ jwtSecret: string }} options
 * @returns {import('express').Router}
 */
function gitRouter({ jwtSecret }) {
  const router = express.Router()
  router.use(basicToBearer, populateUserFromJWT({ jwtSecret }), requireUser)
  router.use(requireFeature('git'))

  router.get(
    '/corpus/:id/info/refs',
    withRepository(async (req, res) => {
      if (req.query.service !== 'git-upload-pack') {
        res.status(403).send('Only cloning and fetching are supported.\n')
        return
      }
      const { head } = res.locals.repository
      res
        .set('Content-Type', 'application/x-git-upload-pack-advertisement')
        .set('Cache-Control', 'no-cache')
        .send(
          Buffer.concat([
            pktLine('# service=git-upload-pack\n'),
            FLUSH_PKT,
            pktLine(`${head} HEAD\0symref=HEAD:refs/heads/main ${AGENT}\n`),
            pktLine(`${head} refs/heads/main\n`),
            FLUSH_PKT,
          ])
        )
    })
  )

  // Without negotiation: the whole repository is sent, whatever the client already has.
  router.post(
    '/corpus/:id/git-upload-pack',
    withRepository(async (_req, res) => {
      const { objects } = res.locals.repository
      res
        .set('Content-Type', 'application/x-git-upload-pack-result')
        .set('Cache-Control', 'no-cache')
        .send(Buffer.concat([pktLine('NAK\n'), packfile(objects)]))
    })
  )

  return router
}

module.exports = { gitRouter, corpusRepository, basicToBearer }
