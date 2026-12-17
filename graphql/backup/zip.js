const archiver = require('archiver')
const { logger } = require('../logger')

/**
 * Creates a zip Buffer from a layout.
 *
 * @param {import('../helpers/layout.js').Layout} layout - file paths and their content
 * @returns {Promise<Buffer>}
 */
async function zip(layout) {
  return new Promise((resolve, reject) => {
    const archive = archiver('zip', { zlib: { level: 9 } })
    const chunks = []

    archive.on('data', (chunk) => chunks.push(chunk))
    archive.on('end', () => resolve(Buffer.concat(chunks)))
    archive.on('error', (err) => {
      logger.error({ err }, 'Something went wrong while zipping articles')
      reject(err)
    })

    for (const [name, content] of layout) {
      archive.append(content, { name })
    }

    archive.finalize().catch((err) => {
      logger.error({ err }, 'Something went wrong while zipping articles')
      reject(err)
    })
  })
}

module.exports = { zip }
