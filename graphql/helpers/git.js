const { createHash } = require('node:crypto')
const { deflateSync } = require('node:zlib')

/**
 * Git objects, packfile and pkt-line, just enough to serve a repository built from a layout.
 * Reference: https://git-scm.com/book/en/v2/Git-Internals-Git-Objects
 *
 * @typedef {'blob' | 'tree' | 'commit'} ObjectType
 * @typedef {{ type: ObjectType, oid: string, content: Buffer }} GitObject
 * @typedef {{ name: string, email: string, timestamp: number }} Signature - timestamp in seconds, UTC
 */

const sha1 = (/** @type {Buffer} */ data) =>
  createHash('sha1').update(data).digest()

/**
 * @param {ObjectType} type
 * @param {Buffer} content
 * @returns {GitObject}
 */
function gitObject(type, content) {
  const header = Buffer.from(`${type} ${content.length}\0`)
  const oid = sha1(Buffer.concat([header, content])).toString('hex')
  return { type, oid, content }
}

/**
 * @param {string | Buffer} content
 * @returns {GitObject}
 */
const blob = (content) => gitObject('blob', Buffer.from(content))

/**
 * Entries are sorted as Git does: by bytes, a directory name ending with `/`.
 *
 * @param {{ mode: '100644' | '40000', name: string, oid: string }[]} entries
 * @returns {GitObject}
 */
function tree(entries) {
  const key = ({ mode, name }) =>
    Buffer.from(mode === '40000' ? `${name}/` : name)
  const sorted = [...entries].sort((a, b) => Buffer.compare(key(a), key(b)))
  return gitObject(
    'tree',
    Buffer.concat(
      sorted.flatMap(({ mode, name, oid }) => [
        Buffer.from(`${mode} ${name}\0`),
        Buffer.from(oid, 'hex'),
      ])
    )
  )
}

/**
 * @param {Signature} signature
 * @returns {string}
 */
const formatSignature = ({ name, email, timestamp }) =>
  `${name} <${email}> ${timestamp} +0000`

/**
 * @param {{ tree: string, parents?: string[], author: Signature, committer?: Signature, message: string }} commit
 * @returns {GitObject}
 */
function commit({ tree, parents = [], author, committer = author, message }) {
  const lines = [
    `tree ${tree}`,
    ...parents.map((parent) => `parent ${parent}`),
    `author ${formatSignature(author)}`,
    `committer ${formatSignature(committer)}`,
  ]
  return gitObject('commit', Buffer.from(`${lines.join('\n')}\n\n${message}`))
}

/**
 * Builds the blobs and trees of a layout.
 *
 * @param {import('./layout.js').Layout} layout
 * @returns {{ root: string, objects: GitObject[] }} root tree identifier and all objects
 */
function layoutObjects(layout) {
  /** @typedef {Map<string, string | Dir>} Dir */
  /** @type {Dir} */
  const rootDir = new Map()
  for (const [path, content] of layout) {
    const names = path.split('/')
    const file = names.pop()
    let dir = rootDir
    for (const name of names) {
      if (!dir.has(name)) {
        dir.set(name, new Map())
      }
      dir = /** @type {Dir} */ (dir.get(name))
    }
    dir.set(file, content)
  }

  /** @type {Map<string, GitObject>} */
  const objects = new Map()
  const add = (/** @type {GitObject} */ object) => {
    objects.set(object.oid, object)
    return object.oid
  }
  const writeDir = (/** @type {Dir} */ dir) =>
    add(
      tree(
        [...dir].map(([name, value]) =>
          typeof value === 'string'
            ? { mode: '100644', name, oid: add(blob(value)) }
            : { mode: '40000', name, oid: writeDir(value) }
        )
      )
    )
  const root = writeDir(rootDir)
  return { root, objects: [...objects.values()] }
}

const PACK_TYPES = { commit: 1, tree: 2, blob: 3 }

/**
 * Creates a packfile (version 2, without deltas).
 * Reference: https://git-scm.com/docs/gitformat-pack
 *
 * @param {GitObject[]} objects
 * @returns {Buffer}
 */
function packfile(objects) {
  const header = Buffer.alloc(12)
  header.write('PACK')
  header.writeUInt32BE(2, 4)
  header.writeUInt32BE(objects.length, 8)

  const entries = objects.flatMap(({ type, content }) => {
    // type and size: 3 bits of type and the 4 lowest bits of size, then 7 bits per byte
    let size = content.length
    const bytes = [(PACK_TYPES[type] << 4) | (size & 0x0f)]
    size >>>= 4
    while (size > 0) {
      bytes[bytes.length - 1] |= 0x80
      bytes.push(size & 0x7f)
      size >>>= 7
    }
    return [Buffer.from(bytes), deflateSync(content)]
  })

  const pack = Buffer.concat([header, ...entries])
  return Buffer.concat([pack, sha1(pack)])
}

/**
 * Encodes a pkt-line: its length (4 hexadecimal digits, itself included), then its data.
 * Reference: https://git-scm.com/docs/protocol-common#_pkt_line_format
 *
 * @param {string | Buffer} data
 * @returns {Buffer}
 */
function pktLine(data) {
  const payload = Buffer.from(data)
  const length = (payload.length + 4).toString(16).padStart(4, '0')
  return Buffer.concat([Buffer.from(length), payload])
}

const FLUSH_PKT = Buffer.from('0000')

module.exports = {
  blob,
  tree,
  commit,
  layoutObjects,
  packfile,
  pktLine,
  FLUSH_PKT,
}
