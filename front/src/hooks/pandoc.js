/**
 * Calcule l'identifiant d'un titre comme pandoc (extension `auto_identifiers`),
 * pour retrouver ce titre dans le HTML de l'aperçu.
 * Les titres déjà vus sont mémorisés pour suffixer les doublons (-1, -2…).
 *
 * @see https://pandoc.org/MANUAL.html#extension-auto_identifiers
 * @returns {(line: string) => string} ligne de titre Markdown → identifiant
 */
export function usePandocAnchoring() {
  const used = new Set()

  return function getAnchor(line) {
    const [, text, attributes = ''] = line.match(
      /^#*\s*(.*?)\s*(?:\{([^}]*)\})?\s*$/
    )
    const explicitId = attributes.match(/#([^\s}]+)/)?.[1]

    if (explicitId) {
      used.add(explicitId)
      return explicitId
    }

    const base =
      text
        .replace(/\[\^[^\]]*\]/g, '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_.\-\s]/gu, '')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/^[^\p{L}]+/u, '') || 'section'

    let id = base
    for (let i = 1; used.has(id); i++) {
      id = `${base}-${i}`
    }
    used.add(id)

    return id
  }
}
