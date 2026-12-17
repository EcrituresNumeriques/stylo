const YAML = require('js-yaml')

/**
 * A layout maps file paths to their content: it describes a tree of files
 * independently of the way it is serialized (zip archive, Git repository…).
 *
 * @typedef {Map<string, string>} Layout
 */

/**
 * @param {string} [str]
 * @returns {string}
 */
function slugify(str) {
  return (
    (str || 'untitled')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 60) || 'untitled'
  )
}

/**
 * @param {unknown} value
 * @returns {string}
 */
const toJSON = (value) => JSON.stringify(value, null, 2)

/**
 * Lays out the articles of a corpus, in their order:
 * ```
 * index.json
 * {article-slug}/
 *   index.md
 *   index.bib
 *   index.json
 * ```
 * The article directory is named after the article title; a directory name already taken gets a numeric suffix.
 * `index.md` starts with a YAML front matter, read by Hugo, Eleventy and pandoc,
 * which publish it at the URL of its directory.
 * The creator and the workspace are described without private data (email, username…),
 * since the repository can be published.
 *
 * @param {{ _id: unknown, name: string, type?: string, description?: string, creator?: { _id: unknown, displayName?: string, firstName?: string, lastName?: string, institution?: string } | null, workspace?: { _id: unknown, name?: string, description?: string } | null, metadata?: object }} corpus
 * @param {{ _id: unknown, title?: string, workingVersion: { md?: string, bib?: string, metadata?: object } }[]} articles - ordered articles, with their Markdown content
 * @returns {Layout}
 */
function corpusLayout(corpus, articles) {
  const layout = new Map()
  const paths = new Set(['index.json'])
  const entries = []

  for (const article of articles) {
    const base = slugify(article.title)
    let path = base
    for (let n = 2; paths.has(path); n++) {
      path = `${base}-${n}`
    }
    paths.add(path)
    const id = String(article._id)
    const { md = '', bib = '' } = article.workingVersion
    const metadata = article.workingVersion.metadata ?? {}
    entries.push({ id, path })
    layout.set(`${path}/index.md`, `---\n${YAML.dump(metadata)}---\n\n${md}`)
    layout.set(`${path}/index.bib`, bib)
    layout.set(`${path}/index.json`, toJSON(metadata))
  }

  layout.set(
    'index.json',
    toJSON({
      id: String(corpus._id),
      name: corpus.name,
      type: corpus.type,
      description: corpus.description,
      creator: corpus.creator && {
        id: String(corpus.creator._id),
        displayName: corpus.creator.displayName,
        firstName: corpus.creator.firstName,
        lastName: corpus.creator.lastName,
        institution: corpus.creator.institution,
      },
      workspace: corpus.workspace && {
        id: String(corpus.workspace._id),
        name: corpus.workspace.name,
        description: corpus.workspace.description,
      },
      metadata: corpus.metadata ?? {},
      articles: entries,
    })
  )
  return layout
}

/**
 * Lays out articles for a backup:
 * ```
 * articles/
 *   {articleId}/
 *     info.json
 *     latest/
 *       article.md
 *       bibliography.bib
 *       metadata.json
 *     {version}.{revision}/
 *       info.json
 *       article.md
 *       bibliography.bib
 *       metadata.json
 * ```
 *
 * @param {{ id: string, info: object, latest: { article: string, bibliography: string, metadata: object }, versions: Record<string, { info: object, article: string, bibliography: string, metadata: object }> }[]} articles - structured articles (as returned by the backup `getArticles`)
 * @returns {Layout}
 */
function backupLayout(articles) {
  const layout = new Map()
  for (const { id, info, latest, versions } of articles) {
    layout.set(`articles/${id}/info.json`, toJSON(info))
    for (const [key, value] of [
      ['latest', latest],
      ...Object.entries(versions),
    ]) {
      const dir = `articles/${id}/${key}`
      if (key !== 'latest') {
        layout.set(`${dir}/info.json`, toJSON(value.info))
      }
      layout.set(`${dir}/article.md`, value.article)
      layout.set(`${dir}/bibliography.bib`, value.bibliography)
      layout.set(`${dir}/metadata.json`, toJSON(value.metadata))
    }
  }
  return layout
}

module.exports = { slugify, corpusLayout, backupLayout }
