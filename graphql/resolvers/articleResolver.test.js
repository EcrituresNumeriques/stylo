const { ObjectId } = require('mongoose').Types
const {
  Article: ArticleResolver,
  Query: ArticleQuery,
  Mutation: ArticleMutation,
  ArticlePreviewSettings: ArticlePreviewSettingsResolver,
  WorkingVersion: WorkingVersionResolver,
} = require('./articleResolver')
const { defaultStylesheet } = require('../helpers/preview.js')
const Workspace = require('../models/workspace')
const Article = require('../models/article')
const Version = require('../models/version')
const User = require('../models/user.js')
const Tag = require('../models/tag.js')
const Corpus = require('../models/corpus.js')
const { createLoaders } = require('../loaders.js')
const { NotAuthorizedError, NotFoundError } = require('../helpers/errors.js')
const { loadFeatures } = require('../helpers/features.js')

const { after, before, beforeEach, describe, test } = require('node:test')
const assert = require('node:assert')
const { setup, teardown } = require('../tests/harness.js')

describe('article resolver', () => {
  let container
  let user2, user3, user4, user5, user6
  before(async () => {
    container = await setup()
    user2 = await User.create({
      email: 'test2@huma-num.fr',
    })
    user3 = await User.create({
      email: 'test3@huma-num.fr',
    })
    user4 = await User.create({
      email: 'test4@huma-num.fr',
    })
    user5 = await User.create({
      email: 'test5@huma-num.fr',
    })
    user6 = await User.create({
      email: 'test6@huma-num.fr',
    })
  })

  after(async () => {
    await teardown(container)
  })

  describe('workspaces', () => {
    test('get workspaces', async () => {
      const userId = new ObjectId()
      const context = {
        user: {
          email: 'bob@huma-num.fr',
          id: userId.toString(),
          _id: userId._id,
        },
        token: {},
      }
      const article = await Article.create({
        title: 'My thesis',
        owner: [userId],
        contributors: [],
        versions: [],
        tags: [],
      })
      await Workspace.create({
        name: 'Workspace A',
        color: '#f4a261',
        members: [
          {
            user: new ObjectId(),
          },
          {
            user: new ObjectId(),
          },
          {
            user: userId,
          },
        ],
        articles: [article._id],
        creator: new ObjectId(),
      })
      await Workspace.create({
        name: 'Workspace B',
        color: '#e9c46a',
        members: [
          {
            user: new ObjectId(),
          },
        ],
        articles: [article._id],
        creator: new ObjectId(),
      })
      await Workspace.create({
        name: 'Workspace C',
        color: '#2a9d8f',
        members: [
          {
            user: userId,
          },
        ],
        articles: [article._id],
        creator: new ObjectId(),
      })
      let workspaces = await ArticleResolver.workspaces(article, {}, context)
      assert.deepEqual(
        workspaces.map((w) => {
          const obj = w.toObject()
          return {
            name: obj.name,
          }
        }),
        [
          { name: 'Workspace A' },
          //  should not contain Workspace B because user is not invited in this workspace
          { name: 'Workspace C' },
        ]
      )
      const contextWithAdminUser = {
        user: { ...context.user },
        token: { admin: true },
      }
      workspaces = await ArticleResolver.workspaces(
        article,
        {},
        contextWithAdminUser
      )
      assert.deepEqual(
        workspaces.map((w) => {
          const obj = w.toObject()
          return {
            name: obj.name,
          }
        }),
        [
          { name: 'Workspace A' },
          { name: 'Workspace B' }, // admin user can see all workspaces that includes a given article
          { name: 'Workspace C' },
        ]
      )
    })
  })

  describe('articles', () => {
    let workspace
    const context = {
      user: {},
      userId: null,
      token: {},
      loaders: createLoaders(),
    }

    before(async () => {
      context.user = user2
      context.userId = user2._id
      context.token._id = user2._id

      const article = await Article.create({
        title: 'Article A',
        owner: [context.userId],
      })
      await Article.create({
        title: 'Article B',
        owner: [context.userId],
      })

      await Article.create({
        title: 'Article C',
        owner: [user6._id],
      })

      workspace = await Workspace.create({
        name: 'Workspace A',
        color: '#f4a261',
        members: [
          {
            user: context.userId,
          },
        ],
        articles: [article.id],
        creator: context.userId,
      })
    })

    test('refuses to list another user articles', async () => {
      await assert.rejects(
        async () => ArticleQuery.articles({}, { user: user3._id }, context),
        {
          name: 'Error',
          message: /^Forbidden/,
        }
      )
    })

    test('lists user articles', async () => {
      const articles = await ArticleQuery.articles({}, {}, context)

      // because sorting by last modified
      assert.deepEqual(
        articles.map((a) => a.title),
        ['Article B', 'Article A']
      )
    })

    test('list user articles for a given workspace', async () => {
      const filter = {
        workspaceId: workspace._id,
      }
      const articles = await ArticleQuery.articles({}, { filter }, context)

      // because sorting by last modified
      assert.deepEqual(
        articles.map((a) => a.title),
        ['Article A']
      )
    })

    test('refuses to list the articles of a workspace the user is not a member of', async () => {
      const article = await Article.create({
        title: 'Private article',
        owner: [user6._id],
      })
      const otherWorkspace = await Workspace.create({
        name: 'Workspace B',
        color: '#e76f51',
        members: [{ user: user6._id }],
        articles: [article.id],
        creator: user6._id,
      })

      await assert.rejects(
        async () =>
          ArticleQuery.articles(
            {},
            { filter: { workspaceId: otherWorkspace._id } },
            context
          ),
        NotFoundError
      )
    })

    test('refuses to list the articles of an unknown workspace', async () => {
      await assert.rejects(
        async () =>
          ArticleQuery.articles(
            {},
            { filter: { workspaceId: new ObjectId() } },
            context
          ),
        NotFoundError
      )
    })
  })

  describe('duplicate article', () => {
    const context = {
      user: {},
      userId: null,
      token: {},
    }

    before(async () => {
      context.user = user4
      context.userId = user4._id
    })

    test('article is duplicated with its intrinsic values', async () => {
      const tag = await Tag.create({
        name: 'Test tag #1',
        owner: context.userId,
      })

      const article = await Article.create({
        title: 'My thesis',
        owner: [context.userId],
        contributors: [],
        versions: [],
        tags: [tag._id],
      })

      const duplicatedArticle = await ArticleMutation.duplicateArticle(
        {},
        { article: article._id, to: context.userId },
        context
      )

      assert.notEqual(duplicatedArticle._id.toString(), article._id.toString())
      assert.equal(duplicatedArticle.title, `[Copy] My thesis`)
      assert.equal(duplicatedArticle.tags[0]._id.toString(), tag._id.toString())
      // todo test other properties that should be duplicated
      // eg: owner, contributors, zoteroLink, workingVersion,

      // and others which should not
      // eg: versions
    })

    test('duplicateArticle accepts the articleId and userId arguments', async () => {
      const article = await Article.create({
        title: 'Sent thesis',
        owner: [context.userId],
      })

      const duplicatedArticle = await ArticleMutation.duplicateArticle(
        {},
        { articleId: article._id, userId: user5._id },
        context
      )

      assert.equal(duplicatedArticle.title, '[Sent] Sent thesis')
      assert.equal(duplicatedArticle.owner.toString(), user5._id.toString())
    })

    test('duplicateArticle requires the recipient', async () => {
      const article = await Article.create({
        title: 'No recipient',
        owner: [context.userId],
      })

      await assert.rejects(
        () =>
          ArticleMutation.duplicateArticle(
            {},
            { articleId: article._id },
            context
          ),
        (error) => error.extensions.code === 'INVALID_INPUT'
      )
    })

    test('duplicated article is still linked to corpus and workspace', async () => {
      const article = await Article.create({
        title: 'My thesis',
        owner: [context.userId],
        contributors: [],
        versions: [],
        tags: [],
      })

      const corpus = await Corpus.create({
        name: 'Test Corpus #1',
        articles: [{ article: { _id: article._id }, order: 1 }],
        creator: context.user,
      })

      const workspace = await Workspace.create({
        color: '#bb69ff',
        name: 'Test Workspace #1',
        articles: [article._id],
        members: [{ user: context.userId }],
        creator: context.userId,
      })

      const before = new Date()
      await ArticleMutation.duplicateArticle(
        {},
        { article: article._id, to: context.userId },
        context
      )

      const updatedCorpus = await Corpus.findById(corpus.id)
      const updatedWorkspace = await Workspace.findById(workspace.id)

      assert.equal(updatedCorpus.articles.length, 2)
      assert.equal(updatedWorkspace.articles.length, 2)

      const { addedAt } = updatedCorpus.articles[1]
      assert.ok(addedAt >= before && addedAt <= new Date())
    })
  })

  describe('delete article', () => {
    const context = {
      user: {},
      userId: null,
      token: {},
    }

    beforeEach(async () => {
      context.user = user5
      context.userId = user5._id
    })

    test('article is deleted from versions, workspaces and corpus', async () => {
      const version = await Version.create({
        owner: context.userId,
        title: 'v1.0',
        version: 1,
        revision: 0,
        message: 'Fix a few typos',
        md: '# Hello World',
        yaml: '',
        metadata: {},
        bib: '',
      })

      const chapter2 = await Article.create({
        title: 'Chapter #2',
        owner: [context.userId],
        contributors: [],
        versions: [version._id],
        tags: [],
      })

      const chapter1 = await Article.create({
        title: 'Chapter #1',
        owner: [context.userId],
        contributors: [],
        versions: [],
        tags: [],
      })

      const corpus = await Corpus.create({
        name: 'Test Corpus #1',
        articles: [
          { article: { _id: chapter1._id }, order: 1 },
          { article: { _id: chapter2._id }, order: 2 },
        ],
        creator: context.user,
      })

      const workspace = await Workspace.create({
        color: '#bb69ff',
        name: 'Test Workspace #1',
        articles: [chapter1._id, chapter2._id],
        members: [{ user: context.userId }],
        creator: context.userId,
      })

      const removed = await ArticleResolver.delete(chapter2)
      assert.equal(removed, true)

      const workspaceAfter = await Workspace.findById(workspace._id)
        .lean()
        .exec()
      const corpusAfter = await Corpus.findById(corpus._id).lean().exec()
      const versionAfter = await Version.findById(version._id).exec()
      const chapter1After = await Article.findById(chapter1._id).exec()
      const chapter2After = await Article.findById(chapter2._id).exec()

      assert.deepEqual(workspaceAfter.articles, [chapter1._id])
      assert.deepEqual(
        corpusAfter.articles.map((a) => ({
          article: a.article,
          order: a.order,
        })),
        [{ article: chapter1._id, order: 1 }]
      )
      assert.equal(versionAfter, null)
      assert.equal(chapter1After._id.toString(), chapter1._id.toString())
      assert.equal(chapter2After, null)
    })
  })

  describe('update article fields', () => {
    const context = {
      user: {},
      userId: null,
      token: {},
    }

    before(async () => {
      context.user = user5
      context.userId = user5._id
      loadFeatures(`${__dirname}/../helpers/__fixtures__/features.json`)
    })

    after(() => loadFeatures(''))

    test('renameArticle returns the updated article', async () => {
      const article = await Article.create({
        title: 'Old title',
        owner: [context.userId],
      })

      const result = await ArticleMutation.renameArticle(
        {},
        { articleId: article._id, title: 'New title' },
        context
      )

      assert.equal(result._id.toString(), article._id.toString())
      assert.equal(result.title, 'New title')
      const updated = await Article.findById(article._id)
      assert.equal(updated.title, 'New title')
    })

    test('setArticleZoteroLink returns the updated article', async () => {
      const article = await Article.create({
        title: 'Zotero',
        owner: [context.userId],
      })

      const result = await ArticleMutation.setArticleZoteroLink(
        {},
        { articleId: article._id, zotero: 'https://www.zotero.org/groups/1' },
        context
      )

      assert.equal(result._id.toString(), article._id.toString())
      assert.equal(result.zoteroLink, 'https://www.zotero.org/groups/1')
    })

    test('setArticleNakalaLink returns the updated article', async () => {
      const article = await Article.create({
        title: 'Nakala',
        owner: [context.userId],
      })

      const result = await ArticleMutation.setArticleNakalaLink(
        {},
        { articleId: article._id, nakala: 'https://nakala.fr/10.34847/nkl.1' },
        context
      )

      assert.equal(result._id.toString(), article._id.toString())
      assert.equal(result.nakalaLink, 'https://nakala.fr/10.34847/nkl.1')
    })

    test('Nakala links are refused without the nakala feature', async () => {
      loadFeatures('')
      const article = await Article.create({ owner: [context.userId] })
      const nakala = 'https://nakala.fr/1'

      await assert.rejects(
        ArticleMutation.setArticleNakalaLink(
          {},
          { articleId: article._id, nakala },
          context
        ),
        NotAuthorizedError
      )
      await assert.rejects(
        ArticleResolver.setNakalaLink(article, { nakala }, context),
        NotAuthorizedError
      )
    })

    test('deprecated Article.rename still returns a boolean', async () => {
      const article = await Article.create({
        title: 'Old title',
        owner: [context.userId],
      })

      const result = await ArticleResolver.rename(article, { title: 'Renamed' })

      assert.equal(result, true)
    })

    test('deleteArticle returns the deleted article', async () => {
      const article = await Article.create({
        title: 'To delete',
        owner: [context.userId],
      })

      const result = await ArticleMutation.deleteArticle(
        {},
        { articleId: article._id },
        context
      )

      assert.equal(result._id.toString(), article._id.toString())
      assert.equal(await Article.findById(article._id), null)
    })

    test('deleteArticle with dryRun returns the article without deleting it', async () => {
      const article = await Article.create({
        title: 'Dry run',
        owner: [context.userId],
      })

      const result = await ArticleMutation.deleteArticle(
        {},
        { articleId: article._id, dryRun: true },
        context
      )

      assert.equal(result._id.toString(), article._id.toString())
      assert.ok(await Article.findById(article._id))
    })
  })

  describe('update article bibliography', () => {
    const context = {
      user: {},
      userId: null,
      token: {},
    }

    before(async () => {
      context.user = user4
      context.userId = user4._id
    })

    test('updates bibliography on an owned article and returns parsed entries', async () => {
      const article = await Article.create({
        title: 'Article with bibliography',
        owner: [context.userId],
      })
      const bib =
        '@article{doe2024, title={A Great Paper}, author={Doe, John}, year={2024}}'

      const entries = await ArticleMutation.updateArticleBibliography(
        {},
        { input: { articleId: article._id, bib } },
        context
      )

      const updated = await Article.findById(article._id)
      assert.equal(updated.workingVersion.bib, bib)
      assert.ok(Array.isArray(entries))
      assert.ok(entries.length > 0)
    })

    test('accepts the article identifier next to the input', async () => {
      const article = await Article.create({
        title: 'Article with bibliography next to the input',
        owner: [context.userId],
      })
      const bib = '@article{next2024, title={Next}, author={Doe, Jane}}'

      await ArticleMutation.updateArticleBibliography(
        {},
        { articleId: article._id, input: { bib } },
        context
      )

      const updated = await Article.findById(article._id)
      assert.equal(updated.workingVersion.bib, bib)
    })

    test('replaces existing bibliography entirely', async () => {
      const article = await Article.create({
        title: 'Article with existing bibliography',
        owner: [context.userId],
        workingVersion: {
          bib: '@article{old2020, title={Old Paper}, author={Smith, Jane}, year={2020}}',
        },
      })
      const newBib =
        '@article{new2024, title={New Paper}, author={Doe, John}, year={2024}}'

      await ArticleMutation.updateArticleBibliography(
        {},
        { input: { articleId: article._id, bib: newBib } },
        context
      )

      const updated = await Article.findById(article._id)
      assert.equal(updated.workingVersion.bib, newBib)
    })

    test('rejects update on an article the user does not own', async () => {
      const article = await Article.create({
        title: 'Someone else article',
        owner: [user2._id],
      })

      await assert.rejects(async () =>
        ArticleMutation.updateArticleBibliography(
          {},
          { input: { articleId: article._id, bib: '@article{x}' } },
          context
        )
      )
    })

    test('rejects unauthenticated update', async () => {
      const article = await Article.create({
        title: 'Protected article',
        owner: [context.userId],
      })

      await assert.rejects(async () =>
        ArticleMutation.updateArticleBibliography(
          {},
          { input: { articleId: article._id, bib: '' } },
          { user: {}, userId: null, token: {} }
        )
      )
    })
  })

  describe('update article metadata', () => {
    const context = {
      user: {},
      userId: null,
      token: {},
    }

    before(async () => {
      context.user = user6
      context.userId = user6._id
    })

    test('updates metadata on an owned article', async () => {
      const article = await Article.create({
        title: 'Article with metadata',
        owner: [context.userId],
      })
      const metadata = {
        title: 'Updated title',
        author: [{ name: 'Doe, Jane' }],
      }

      const updated = await ArticleMutation.updateArticleMetadata(
        {},
        { input: { articleId: article._id, metadata } },
        context
      )

      assert.deepEqual(updated.workingVersion.metadata, metadata)
    })

    test('replaces existing metadata entirely', async () => {
      const article = await Article.create({
        title: 'Article with existing metadata',
        owner: [context.userId],
        workingVersion: { metadata: { title: 'Old title', lang: 'fr' } },
      })
      const newMetadata = { title: 'New title' }

      const updated = await ArticleMutation.updateArticleMetadata(
        {},
        { input: { articleId: article._id, metadata: newMetadata } },
        context
      )

      assert.deepEqual(updated.workingVersion.metadata, newMetadata)
    })

    test('rejects update on an article the user does not own', async () => {
      const article = await Article.create({
        title: 'Someone else article',
        owner: [user2._id],
      })

      await assert.rejects(async () =>
        ArticleMutation.updateArticleMetadata(
          {},
          { input: { articleId: article._id, metadata: { title: 'Hacked' } } },
          context
        )
      )
    })

    test('rejects unauthenticated update', async () => {
      const article = await Article.create({
        title: 'Protected article',
        owner: [context.userId],
      })

      await assert.rejects(async () =>
        ArticleMutation.updateArticleMetadata(
          {},
          { input: { articleId: article._id, metadata: {} } },
          { user: {}, userId: null, token: {} }
        )
      )
    })
  })

  describe('Query.article', () => {
    test('fetches an article with the articleId argument', async () => {
      const context = { user: user5, userId: user5._id, token: {} }
      const article = await Article.create({
        title: 'Fetched with articleId',
        owner: [user5._id],
      })

      const result = await ArticleQuery.article(
        {},
        { articleId: article._id.toString() },
        context
      )
      assert.equal(result.title, 'Fetched with articleId')
    })

    test('still accepts the deprecated article argument', async () => {
      const context = { user: user5, userId: user5._id, token: {} }
      const article = await Article.create({
        title: 'Fetched with article',
        owner: [user5._id],
      })

      const result = await ArticleQuery.article(
        {},
        { article: article._id.toString() },
        context
      )
      assert.equal(result.title, 'Fetched with article')
    })

    test('requires the article identifier', async () => {
      const context = { user: user5, userId: user5._id, token: {} }
      await assert.rejects(
        () => ArticleQuery.article({}, {}, context),
        (error) => error.extensions.code === 'INVALID_INPUT'
      )
    })
  })

  describe('update article with the input argument', () => {
    test('updateArticle accepts articleId next to the input', async () => {
      const context = { user: user5, userId: user5._id, token: {} }
      const article = await Article.create({
        title: 'Before',
        owner: [user5._id],
      })

      const updated = await ArticleMutation.updateArticle(
        {},
        { articleId: article._id.toString(), input: { title: 'After' } },
        context
      )
      assert.equal(updated.title, 'After')
    })

    test('updateArticle still accepts the deprecated updateArticleInput', async () => {
      const context = { user: user5, userId: user5._id, token: {} }
      const article = await Article.create({
        title: 'Before',
        owner: [user5._id],
      })

      const updated = await ArticleMutation.updateArticle(
        {},
        { updateArticleInput: { id: article._id.toString(), title: 'After' } },
        context
      )
      assert.equal(updated.title, 'After')
    })

    test('updateArticle only changes the fields given in the input', async () => {
      const context = { user: user5, userId: user5._id, token: {} }
      const tag = await Tag.create({ name: 'Partial', owner: user5._id })
      const article = await Article.create({
        title: 'Kept title',
        owner: [user5._id],
      })

      const updated = await ArticleMutation.updateArticle(
        {},
        { articleId: article._id.toString(), input: { tags: [tag._id] } },
        context
      )
      assert.equal(updated.title, 'Kept title')
      assert.deepEqual(
        updated.tags.map((t) => t._id.toString()),
        [tag._id.toString()]
      )
    })

    test('updateArticle requires the article identifier', async () => {
      const context = { user: user5, userId: user5._id, token: {} }
      await assert.rejects(
        () =>
          ArticleMutation.updateArticle(
            {},
            { input: { title: 'After' } },
            context
          ),
        (error) => error.extensions.code === 'INVALID_INPUT'
      )
    })
  })

  describe('create article version', () => {
    test('the author of the version is the authenticated user', async () => {
      const context = { user: user6, userId: user6._id, token: {} }
      const article = await ArticleMutation.importArticle(
        {},
        { input: { title: 'Versioned article', content: '# Hello' } },
        context
      )

      await ArticleMutation.createArticleVersion(
        {},
        { articleId: article._id, input: { major: true, message: 'first' } },
        context
      )

      const updated = await Article.findById(article._id)
      const version = await Version.findById(updated.versions[0])
      assert.equal(version.owner.toString(), user6._id.toString())
      assert.equal(version.message, 'first')
      assert.equal(version.version, 1)
    })

    test('ignores the deprecated userId of ArticleVersionInput', async () => {
      const context = { user: user6, userId: user6._id, token: {} }
      const article = await ArticleMutation.importArticle(
        {},
        { input: { title: 'Versioned article', content: '# Hello' } },
        context
      )

      await ArticleMutation.createArticleVersion(
        {},
        {
          articleId: article._id,
          articleVersionInput: { userId: user2._id, major: false },
        },
        context
      )

      const updated = await Article.findById(article._id)
      const version = await Version.findById(updated.versions[0])
      assert.equal(version.owner.toString(), user6._id.toString())
    })
  })

  describe('import article', () => {
    const context = {
      user: {},
      userId: null,
      token: {},
    }

    before(async () => {
      context.user = user3
      context.userId = user3._id
    })

    test('imports an article with only a title', async () => {
      const article = await ArticleMutation.importArticle(
        {},
        { input: { title: 'My imported article' } },
        context
      )

      assert.equal(article.title, 'My imported article')
      assert.equal(article.workingVersion.bib, '')
      assert.deepEqual(article.workingVersion.metadata, {})
    })

    test('imports an article with all fields', async () => {
      const bib = '@article{test2024, title={Test}}'
      const metadata = { title: 'My article', author: [{ name: 'Doe, John' }] }

      const article = await ArticleMutation.importArticle(
        {},
        {
          input: {
            title: 'My full article',
            content: '# Hello World',
            bibliography: bib,
            metadata,
          },
        },
        context
      )

      assert.equal(article.title, 'My full article')
      assert.equal(article.workingVersion.bib, bib)
      assert.deepEqual(article.workingVersion.metadata, metadata)
    })

    test('rejects unauthenticated import', async () => {
      await assert.rejects(async () =>
        ArticleMutation.importArticle(
          {},
          { input: { title: 'Unauthorized article' } },
          { user: {}, userId: null, token: {} }
        )
      )
    })
  })

  describe('working version', () => {
    test('exposes the article id to the WorkingVersion resolvers', async () => {
      const article = await Article.create({
        title: 'Working version',
        owner: user2._id,
        workingVersion: { bib: '', md: '' },
      })
      const workingVersion = ArticleResolver.workingVersion(article)
      assert.equal(workingVersion.articleId, article._id)
      assert.equal(workingVersion.bib, '')
    })

    test('returns an empty text when the Y.js document is truncated', () => {
      // a varUint that announces more bytes than available: "Unexpected end of array"
      const ydoc = Buffer.from([0x01, 0xff]).toString('base64')
      assert.equal(
        WorkingVersionResolver.md({ ydoc, articleId: new ObjectId() }),
        ''
      )
    })
  })

  describe('preview settings', () => {
    test('updateArticle stores a prefixed stylesheet', async () => {
      const context = { user: user5, userId: user5._id, token: {} }
      const article = await Article.create({ title: 'CSS', owner: user5._id })

      const updated = await ArticleMutation.updateArticle(
        {},
        {
          articleId: article.id,
          input: { settings: { preview: { stylesheet: 'p { color: red }' } } },
        },
        context
      )
      assert.equal(
        ArticleResolver.settings(updated).preview.stylesheet,
        '.stylo-pagedjs-container p{color:red}'
      )
    })

    test('updateArticle keeps the stylesheet without preview settings', async () => {
      const context = { user: user5, userId: user5._id, token: {} }
      const article = await Article.create({
        title: 'CSS',
        owner: user5._id,
        preview: { stylesheet: 'p { color: red }' },
      })

      const updated = await ArticleMutation.updateArticle(
        {},
        { articleId: article.id, input: { title: 'Renamed' } },
        context
      )
      assert.equal(
        updated.preview.stylesheet,
        '.stylo-pagedjs-container p{color:red}'
      )
    })

    test('stylesheet returns the stored stylesheet', () => {
      const preview = { stylesheet: 'p{color:red}' }
      assert.equal(
        ArticlePreviewSettingsResolver.stylesheet(preview, { fallback: true }),
        'p{color:red}'
      )
    })

    test('stylesheet returns an empty string without fallback', () => {
      assert.equal(
        ArticlePreviewSettingsResolver.stylesheet({ stylesheet: '' }, {}),
        ''
      )
    })

    test('stylesheet returns the default stylesheet with fallback', () => {
      assert.equal(
        ArticlePreviewSettingsResolver.stylesheet(
          { stylesheet: '' },
          { fallback: true }
        ),
        defaultStylesheet
      )
    })
  })
})
