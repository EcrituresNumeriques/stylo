import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import {
  createRequestQueue,
  fetchBibliographyFromCollectionHref,
  fetchUserCollections,
  prefixLegacyUrl,
  toApiUrl,
  ZoteroUrlError,
} from './zotero'

describe('fetchBibliographyFromCollection', () => {
  beforeEach(() => {
    fetch.mockRestore()
    fetch
      .mockResolvedValueOnce(
        new Response(
          `
@book{grossetie_test1_nodate,
	title = {test1},
	publisher = {Moi},
	author = {Grossetie, Guillaume},
}

@misc{grossetie_hello_nodate,
	title = {Hello},
	shorttitle = {Hi},
	author = {Grossetie, Guillaume},
}`,
          {
            headers: new Headers({
              Link: '<https://api.zotero.org/page/2>; rel="next"',
            }),
            status: 200,
          }
        )
      )
      .mockResolvedValueOnce(
        new Response('', {
          status: 200,
          headers: new Headers({
            Link: '<https://api.zotero.org/page/3>; rel="next"',
          }),
        })
      )
      .mockResolvedValueOnce(
        new Response('', {
          status: 504,
        })
      )
      .mockResolvedValueOnce(
        new Response(
          `
@misc{grossetie_test_nodate,
	type = {yuzutech.fr},
	title = {test},
	journal = {How to},
	author = {GROSSETIE, guillaume},
}`,
          { status: 200 }
        )
      )
  })

  test('fetches a paginated collection with retriable errors', async () => {
    const zoteroId = '2478772/collections/UGF4W4PZ'
    const bib = await fetchBibliographyFromCollectionHref({
      collectionHref: `https://api.zotero.org/groups/${zoteroId}`,
    })

    return expect(bib).toMatchFileSnapshot(
      '__snapshots__/zotero/group-collection.bib'
    )
  })
})

describe('toApiUrl', () => {
  const fakeToken = 'ku1mTEyPCxhU7FgbjUkx1WiP'

  beforeEach(async () => {
    fetch.mockRestore()
    fetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          userID: 4922242,
          username: 'mattheyje',
        }),
    })
  })

  test('an existing API URL', async () => {
    const url = 'https://api.zotero.org/users/4922242/items'

    await expect(toApiUrl(url)).resolves.toBe(url)
  })

  test('ma library', async () => {
    const url = 'https://www.zotero.org/mattheyje/library'

    await expect(toApiUrl(url, fakeToken)).resolves.toBe(
      'https://api.zotero.org/users/4922242/items'
    )

    await expect(toApiUrl(url)).rejects.toThrow()
  })

  test('ma library, échoue avec un token non-correspondant', async () => {
    const url = 'https://www.zotero.org/mattheyje/library'

    fetch.mockRestore()
    fetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          userID: 4922242,
          username: 'thom4',
        }),
    })

    await expect(toApiUrl(url, fakeToken)).rejects.toThrow(
      'Cannot fetch another member personal library'
    )
  })

  test('converts legacy url', () => {
    const url = '[2381910]/revue_f%C3%A9mur/collections/[P3JEQVU4]'

    return expect(toApiUrl(prefixLegacyUrl(url))).resolves.toBe(
      'https://api.zotero.org/groups/2381910/collections/P3JEQVU4/items'
    )
  })

  test('converts a library url from a group selector', async () => {
    const expectation =
      'https://api.zotero.org/users/716114/collections/6G3G47QK/items'

    await expect(
      toApiUrl(
        'https://api.zotero.org/users/716114/collections/6G3G47QK',
        fakeToken
      )
    ).resolves.toBe(expectation)
    await expect(toApiUrl(expectation, fakeToken)).resolves.toBe(expectation)
  })

  test('converts a group library url from a group selector', async () => {
    const expectation =
      'https://api.zotero.org/groups/716114/collections/6G3G47QK/items'

    await expect(
      toApiUrl(
        'https://api.zotero.org/groups/716114/collections/6G3G47QK',
        fakeToken
      )
    ).resolves.toBe(expectation)
    await expect(toApiUrl(expectation, fakeToken)).resolves.toBe(expectation)
  })

  test('converts library url', async () => {
    const url = 'https://www.zotero.org/mattheyje/collections/DITT533A'

    await expect(toApiUrl(url, fakeToken)).resolves.toBe(
      'https://api.zotero.org/users/4922242/collections/DITT533A/items'
    )

    await expect(toApiUrl(url)).rejects.toThrow()
  })

  test('un item sélectionné dans une collection personnelle', async () => {
    const url =
      'https://www.zotero.org/mattheyje/collections/DITT533A/items/LXVEBKSN/collection'
    await expect(toApiUrl(url, fakeToken)).resolves.toBe(
      'https://api.zotero.org/users/4922242/items/LXVEBKSN'
    )

    await expect(toApiUrl(url)).rejects.toThrow()
  })

  test('groupe', async () => {
    await expect(
      toApiUrl('https://www.zotero.org/groups/3822124/articlesamroute/library')
    ).resolves.toBe('https://api.zotero.org/groups/3822124/items')

    await expect(
      toApiUrl('https://www.zotero.org/groups/1612889/ethnocomptabilites')
    ).resolves.toBe('https://api.zotero.org/groups/1612889/items')

    await expect(
      toApiUrl(
        'https://www.zotero.org/groups/1612889/ethnocomptabilites/library'
      )
    ).resolves.toBe('https://api.zotero.org/groups/1612889/items')
  })

  test('accepte un slash final', async () => {
    await expect(
      toApiUrl('https://www.zotero.org/groups/3822124/articlesamroute/library/')
    ).resolves.toBe('https://api.zotero.org/groups/3822124/items')

    await expect(
      toApiUrl('https://www.zotero.org/groups/1612889/ethnocomptabilites/')
    ).resolves.toBe('https://api.zotero.org/groups/1612889/items')

    await expect(
      toApiUrl(
        'https://www.zotero.org/groups/2373533/article_durassavoie-bernard/collections/FYFFI3VG/'
      )
    ).resolves.toBe(
      'https://api.zotero.org/groups/2373533/collections/FYFFI3VG/items'
    )

    await expect(
      toApiUrl('https://api.zotero.org/groups/3822124/items/')
    ).resolves.toBe('https://api.zotero.org/groups/3822124/items')
  })

  test('(sous)-collection dans un groupe', async () => {
    await expect(
      toApiUrl(
        'https://www.zotero.org/groups/2373533/article_durassavoie-bernard/collections/FYFFI3VG'
      )
    ).resolves.toBe(
      'https://api.zotero.org/groups/2373533/collections/FYFFI3VG/items'
    )

    await expect(
      toApiUrl(
        'https://www.zotero.org/groups/1612889/ethnocomptabilites/collections/8ZJKU2RM'
      )
    ).resolves.toBe(
      'https://api.zotero.org/groups/1612889/collections/8ZJKU2RM/items'
    )

    await expect(
      toApiUrl(
        'https://www.zotero.org/groups/2381910/revue_fémur/collections/P3JEQVU4'
      )
    ).resolves.toBe(
      'https://api.zotero.org/groups/2381910/collections/P3JEQVU4/items'
    )

    await expect(
      toApiUrl(
        'https://www.zotero.org/groups/2381910/revue_f%C3%A9mur/collections/P3JEQVU4'
      )
    ).resolves.toBe(
      'https://api.zotero.org/groups/2381910/collections/P3JEQVU4/items'
    )

    await expect(
      toApiUrl(
        'https://www.zotero.org/groups/2317031/emattheyfren615/collections/3LDNMKGB'
      )
    ).resolves.toBe(
      'https://api.zotero.org/groups/2317031/collections/3LDNMKGB/items'
    )

    await expect(
      toApiUrl('https://www.zotero.org/groups/2317031/collections/3LDNMKGB')
    ).resolves.toBe(
      'https://api.zotero.org/groups/2317031/collections/3LDNMKGB/items'
    )
  })

  test("item sélectionné dans une collection d'un groupe", async () => {
    await expect(
      toApiUrl(
        'https://www.zotero.org/groups/2373533/article_durassavoie-bernard/collections/FYFFI3VG/items/V4H7CRG5/collection'
      )
    ).resolves.toBe('https://api.zotero.org/groups/2373533/items/V4H7CRG5')

    await expect(
      toApiUrl(
        'https://www.zotero.org/groups/1612889/ethnocomptabilites/collections/6F2QIM32/items/WM2LXQB9/collection'
      )
    ).resolves.toBe('https://api.zotero.org/groups/1612889/items/WM2LXQB9')

    await expect(
      toApiUrl(
        'https://www.zotero.org/groups/2381910/revue_fémur/collections/P3JEQVU4/items/6VR4JGQX/collection'
      )
    ).resolves.toBe('https://api.zotero.org/groups/2381910/items/6VR4JGQX')
  })

  test('items liés à un tag', () => {
    return expect(
      toApiUrl(
        'https://www.zotero.org/groups/5025104/thomas_parisot_-_articles_et_pr%C3%A9sentations/collections/363N88U7/tags/video/collection'
      )
    ).rejects.toThrow('Cannot fetch items associated to a tag.')
  })

  test('throw an error otherwise', async () => {
    await expect(
      toApiUrl(
        'https://www.example.com/groups/2373533/article_durassavoie-bernard/collections/FYFFI3VG/items/V4H7CRG5/collection'
      )
    ).rejects.toThrowError('This is not a Zotero URL')

    await expect(
      toApiUrl(
        'https://www.example.com/groups/2373533/article_durassavoie-bernard/collections/FYFFI3VG/items/V4H7CRG5/collection'
      )
    ).rejects.toThrowError('This is not a Zotero URL')
  })

  test('throws a ZoteroUrlError with a code for an invalid URL', async () => {
    const error = await toApiUrl('https://www.example.com/library').catch(
      (err) => err
    )
    expect(error).toBeInstanceOf(ZoteroUrlError)
    expect(error.code).toBe('invalidUrl')
  })

  test('throws a ZoteroUrlError for a Zotero URL that is not a library or a collection', async () => {
    for (const url of [
      'https://www.zotero.org/groups/2373533/article_durassavoie-bernard/items',
      'https://www.zotero.org/groups/2373533/article_durassavoie-bernard/collections/FYFFI3VG/items/V4H7CRG5/reader',
      'https://api.zotero.org/groups/2373533/searches',
    ]) {
      const error = await toApiUrl(url).catch((err) => err)
      expect(error).toBeInstanceOf(ZoteroUrlError)
      expect(error.code).toBe('invalidUrl')
    }
  })
})

describe('prefixLegacyUrl', () => {
  test('prefix something that looks like a Zotero suffix URL', () => {
    expect(prefixLegacyUrl('5025104/collections/ZLPY5WLF')).toBe(
      'https://www.zotero.org/groups/5025104/collections/ZLPY5WLF'
    )

    expect(
      prefixLegacyUrl(
        '5025104/article_durassavoie-bernard/collections/ZLPY5WLF'
      )
    ).toBe(
      'https://www.zotero.org/groups/5025104/article_durassavoie-bernard/collections/ZLPY5WLF'
    )
  })

  test.each(
    [
      'https://api.zotero.org/users/4922242/collections/ZWU5CAC8',
      'https://www.zotero.org/groups/2381910/revue_f%C3%A9mur/collections/P3JEQVU4/items/6VR4JGQX/collection',
    ],
    'do not prefix fully resolved URLs',
    (url) => {
      expect(prefixLegacyUrl(url)).toBe(url)
    }
  )

  test("do not prefix something that's shady", () => {
    expect(prefixLegacyUrl('5025104/aaaa/ZLPY5WLF')).toBe(
      '5025104/aaaa/ZLPY5WLF'
    )

    expect(prefixLegacyUrl()).toBeUndefined()
  })
})

describe('createRequestQueue', () => {
  test('runs at most `limit` tasks at once and keeps the results in order', async () => {
    const queue = createRequestQueue(2)
    let running = 0
    let maxRunning = 0
    const task = (value) => async () => {
      running++
      maxRunning = Math.max(maxRunning, running)
      await new Promise((resolve) => setTimeout(resolve, 1))
      running--
      return value
    }

    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((value) => queue.add(task(value)))
    )

    expect(results).toEqual([1, 2, 3, 4, 5])
    expect(maxRunning).toBe(2)
  })
})

const json = (body, headers = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers })

describe('fetchUserCollections', () => {
  beforeEach(() => {
    fetch.mockRestore()
    fetch.mockImplementation(async (href) => {
      const url = new URL(href)
      const start = url.searchParams.get('start')

      switch (url.pathname) {
        case '/keys/token':
          return json({ userID: 1, key: 'key' })
        case '/users/1/groups':
          return json(
            [{ links: { self: { href: 'https://api.zotero.org/groups/10' } } }],
            { 'Total-Results': '1' }
          )
        case '/users/1/collections':
          return start === '2'
            ? json([{ key: 'C' }], { 'Total-Results': '3' })
            : json([{ key: 'A' }, { key: 'B' }], { 'Total-Results': '3' })
        case '/groups/10/collections':
          return json([{ key: 'G' }], { 'Total-Results': '1' })
        default:
          return new Response('', { status: 404 })
      }
    })
  })

  test('returns the collections of every library and page, with progress', async () => {
    const onProgress = vi.fn()
    const collections = await fetchUserCollections('token', { onProgress })

    expect(collections.map(({ key }) => key)).toEqual(['A', 'B', 'C', 'G'])
    // key, groups, 2 pages of user collections, group collections
    expect(onProgress).toHaveBeenLastCalledWith({
      total: 5,
      inFlight: 0,
      done: 5,
    })
  })
})

describe('Zotero delays', () => {
  const collectionHref = 'https://api.zotero.org/groups/1/collections/ABCD'

  beforeEach(() => {
    fetch.mockRestore()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('waits for Retry-After before retrying', async () => {
    fetch
      .mockResolvedValueOnce(
        new Response('', { status: 429, headers: { 'Retry-After': '2' } })
      )
      .mockResolvedValueOnce(new Response('', { status: 200 }))

    const bib = fetchBibliographyFromCollectionHref({ collectionHref })

    await vi.advanceTimersByTimeAsync(1999)
    expect(fetch).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1)
    expect(fetch).toHaveBeenCalledTimes(2)
    await expect(bib).resolves.toBe('')
  })

  test('holds the next requests back when asked to back off', async () => {
    fetch
      .mockResolvedValueOnce(
        new Response('', {
          status: 200,
          headers: {
            Backoff: '3',
            Link: '<https://api.zotero.org/page/2>; rel="next"',
          },
        })
      )
      .mockResolvedValueOnce(new Response('', { status: 200 }))

    const bib = fetchBibliographyFromCollectionHref({ collectionHref })

    await vi.advanceTimersByTimeAsync(2999)
    expect(fetch).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1)
    expect(fetch).toHaveBeenCalledTimes(2)
    await expect(bib).resolves.toBe('')
  })

  test('gives up after 3 attempts', async () => {
    fetch.mockResolvedValue(new Response('', { status: 500 }))

    const bib = fetchBibliographyFromCollectionHref({ collectionHref })
    const assertion = expect(bib).rejects.toThrow('Maximum attempts reached')

    await vi.runAllTimersAsync()
    await assertion
    expect(fetch).toHaveBeenCalledTimes(3)
  })
})
