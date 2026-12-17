import { describe, expect, test } from 'vitest'

import { usePandocAnchoring } from './pandoc.js'

// identifiants attendus relevés avec `pandoc -t html` (pandoc 3)
describe('usePandocAnchoring()', () => {
  test('generate expected anchors', () => {
    const getAnchor = usePandocAnchoring()

    expect(getAnchor('# Test')).toEqual('test')
    expect(getAnchor('## Section Title')).toEqual('section-title')
    expect(getAnchor('## Héo')).toEqual('héo')
    expect(getAnchor('## L’été, c’est l.a_vie !')).toEqual('lété-cest-l.a_vie')
    expect(getAnchor('## *Mise* en `forme` [lien](http://x.y)')).toEqual(
      'mise-en-forme-lien'
    )
    expect(getAnchor('## Sans numéro {-}')).toEqual('sans-numéro')
  })

  test('drop everything before the first letter', () => {
    const getAnchor = usePandocAnchoring()

    expect(getAnchor('## 2024 : bilan')).toEqual('bilan')
    expect(getAnchor('## 123')).toEqual('section')
  })

  test('use the explicit identifier', () => {
    const getAnchor = usePandocAnchoring()

    expect(getAnchor('## Titre {#mon-id}')).toEqual('mon-id')
  })

  test('handle duplicate headings', () => {
    const getAnchor = usePandocAnchoring()

    expect(getAnchor('## Héo')).toEqual('héo')
    expect(getAnchor('## Héo')).toEqual('héo-1')
    expect(getAnchor('## Héo 1')).toEqual('héo-1-1')
    expect(getAnchor('## Héo 1')).toEqual('héo-1-2')
    expect(getAnchor('## 123')).toEqual('section')
    expect(getAnchor('## 123')).toEqual('section-1')
  })
})
