import { describe, expect, test } from 'vitest'

import { filterCorpus } from './corpus.js'

const corpus = [
  { id: '1', name: 'Revue Sens public', description: 'Numéro de printemps' },
  { id: '2', name: 'Thèse', description: null },
  { id: '3', name: 'Ouvrage collectif', description: 'Actes du colloque' },
]

describe('filterCorpus', () => {
  test('keeps every corpus when the query is blank', () => {
    expect(filterCorpus(corpus, '  ')).toEqual(corpus)
  })

  test('matches the name, regardless of case', () => {
    expect(filterCorpus(corpus, 'thÈSE').map(({ id }) => id)).toEqual(['2'])
  })

  test('matches the description', () => {
    expect(filterCorpus(corpus, 'colloque').map(({ id }) => id)).toEqual(['3'])
  })
})
