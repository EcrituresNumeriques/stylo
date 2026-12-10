/**
 * Garde les corpus dont le nom ou la description contient la recherche,
 * sans tenir compte de la casse.
 *
 * @template {{ name: string, description?: string | null }} C
 * @param {C[]} corpus
 * @param {string} query
 * @returns {C[]}
 */
export function filterCorpus(corpus, query) {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return corpus
  }
  return corpus.filter(({ name, description }) =>
    `${name}\n${description ?? ''}`.toLowerCase().includes(needle)
  )
}
