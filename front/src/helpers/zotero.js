import LinkHeader from 'http-link-header'

import { filter } from './bibtex'

const baseApiUrl = 'https://api.zotero.org/'
const baseWebUrl = 'https://www.zotero.org/'

// Zotero asks clients not to flood its API
// @see https://www.zotero.org/support/dev/web_api/v3/basics
const MAX_PARALLEL_REQUESTS = 4
const MAX_ATTEMPTS = 3
const RETRY_DELAY = 200

/**
 * @typedef {object} RequestProgress
 * @property {number} total requests known so far (grows as pages are discovered)
 * @property {number} inFlight requests running
 * @property {number} done requests finished
 */

/**
 * @typedef {object} RequestQueue
 * @property {<T>(task: () => Promise<T>) => Promise<T>} add
 * @property {(ms: number) => void} pause holds back the requests not started yet
 */

/**
 * Runs at most `limit` tasks at the same time, in the order they were added.
 * @param {number} limit
 * @param {(progress: RequestProgress) => void} [onChange]
 * @returns {RequestQueue}
 */
export function createRequestQueue(limit, onChange = () => {}) {
  const waiting = []
  let total = 0
  let inFlight = 0
  let done = 0
  let pausedUntil = 0
  let timer = null

  const notify = () => onChange({ total, inFlight, done })

  function start({ task, resolve, reject }) {
    inFlight++
    notify()
    task()
      .then(resolve, reject)
      .finally(() => {
        inFlight--
        done++
        notify()
        next()
      })
  }

  function next() {
    const wait = pausedUntil - Date.now()
    if (wait > 0) {
      clearTimeout(timer)
      timer = setTimeout(next, wait)
      return
    }

    while (inFlight < limit && waiting.length) {
      start(waiting.shift())
    }
  }

  return {
    add(task) {
      total++
      notify()
      return new Promise((resolve, reject) => {
        waiting.push({ task, resolve, reject })
        next()
      })
    },
    pause(ms) {
      pausedUntil = Math.max(pausedUntil, Date.now() + ms)
    },
  }
}

/**
 * @param {Headers} headers
 * @param {string} name header holding a number of seconds
 * @returns {number} milliseconds, 0 when absent
 */
function headerDelay(headers, name) {
  const seconds = Number.parseInt(headers?.get(name), 10)
  return Number.isNaN(seconds) ? 0 : seconds * 1000
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Fetches `url`, retrying failed responses.
 * Follows Zotero's `Retry-After` (429, 503) and `Backoff` headers.
 * @param {URL|string} url
 * @param {RequestInit?} fetchOptions
 * @param {Pick<RequestQueue, 'pause'>} [queue] paused when Zotero asks to back off
 * @returns {Promise<Response>}
 */
async function retryFetch(url, fetchOptions = {}, queue = { pause() {} }) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url?.toString(), fetchOptions)

    const backoff = headerDelay(response.headers, 'Backoff')
    if (backoff) {
      queue.pause(backoff)
    }

    if (response.ok) {
      return response
    }

    if (attempt >= MAX_ATTEMPTS) {
      throw new Error('Maximum attempts reached')
    }

    const retryAfter = [429, 503].includes(response.status)
      ? headerDelay(response.headers, 'Retry-After')
      : 0
    await sleep(retryAfter || attempt * RETRY_DELAY)
  }
}

/**
 * @typedef ZoteroCollection
 * @property {ZoteroCollectionData} data
 * @property {string} key
 * @property {ZoteroLibrary} library
 * @property {{[key: string]: HTMLLink}} links
 * @property {ZoteroMeta} meta
 * @property {number} version
 */

/**
 * @typedef ZoteroCollectionData
 * @property {string} key
 * @property {string} name Name of the collection
 * @property {string} parentCollection Parent collection key
 * @property {number} version
 */

/**
 * @typedef ZoteroLibrary
 * @property {number} id
 * @property {{[key: string]: HTMLLink}} links
 * @property {string} name Name of the library
 * @property {string} type Enum of 'user' or 'group' (whom it belongs)
 */

/**
 * @typedef ZoteroMeta
 * @property {number} numCollections
 * @property {number} numItems
 */

/**
 * @typedef HTMLLink
 * @property {string} href
 * @property {string} type Mime-Type of the link
 */

/**
 * @typedef {object} ZoteroKeyResponse
 * @property {string} userID
 * @property {string} key
 * @property {string} username
 * @property {string} displayName
 */

/**
 *
 * @param {string} url
 * @returns {boolean}
 */
export function isApiUrl(url) {
  return /^https:\/\/api.zotero.org\/(users|groups)\/\d+\//i.test(url)
}

/**
 *
 * @param {string} url
 * @returns {boolean}
 */
export function isWebUrl(url) {
  return url.startsWith(baseWebUrl)
}

/**
 * Get the next link from headers.
 * @param {Headers} headers HTTP headers (from a response)
 * @returns {URL|null}
 */
function getNextLink(headers) {
  if (!headers.has('Link') || headers.get('Link') === '') {
    return null
  }
  const links = LinkHeader.parse(headers.get('Link'))
  // response has a Link header with a rel=next which indicate that there a next page
  const linkNext = links.refs.find((ref) => ref.rel === 'next')

  return linkNext?.uri ? new URL(linkNext.uri) : null
}

/**
 *
 * @param {URL} from
 * @param {URL} to
 * @returns {URL}
 */
function copySearchParams(from, to) {
  from.searchParams.forEach((value, key) => {
    if (!to.searchParams.has(key)) {
      to.searchParams.set(key, value)
    }
  })

  return to
}

/**
 * Fetches every page of a Zotero list.
 * With a `Total-Results` header (JSON lists), the remaining pages are queued
 * at once; otherwise the `Link` header is followed one page at a time.
 * @param {URL} initialUrl
 * @param {'json' | 'text'} resolveAs
 * @param {RequestQueue} [queue]
 * @returns {Promise<string[] | object[]>} a list of aggregated responses
 */
async function fetchAll(
  initialUrl,
  resolveAs = 'json',
  queue = createRequestQueue(MAX_PARALLEL_REQUESTS)
) {
  const options = {
    method: 'GET',
    credentials: 'same-origin',
    'Zotero-API-Version': '3',
  }

  // the body is read inside the task, so that a request is done once read
  const fetchPage = (url) =>
    queue.add(async () => {
      const response = await retryFetch(url, options, queue)
      return { headers: response.headers, data: await response[resolveAs]() }
    })

  const first = await fetchPage(initialUrl)
  const totalResults = Number.parseInt(first.headers?.get('Total-Results'), 10)
  const pageSize = Array.isArray(first.data) ? first.data.length : 0

  if (pageSize && totalResults > pageSize) {
    const pages = []
    for (let start = pageSize; start < totalResults; start += pageSize) {
      const url = new URL(initialUrl)
      url.searchParams.set('start', start)
      url.searchParams.set('limit', pageSize)
      pages.push(fetchPage(url))
    }

    const rest = await Promise.all(pages)
    return [first, ...rest].flatMap(({ data }) => data)
  }

  const agg = [first.data]
  let url = getNextLink(first.headers)

  while (url) {
    copySearchParams(initialUrl, url)
    const page = await fetchPage(url)
    agg.push(page.data)
    url = getNextLink(page.headers)
  }

  return agg.flat()
}

/**
 * @param {string} token Zotero API token
 * @param {RequestQueue} [queue]
 * @returns {Promise<ZoteroKeyResponse>} - a JSON response (contains userID and key)
 */
async function fetchUserFromToken(token, queue = createRequestQueue(1)) {
  return queue.add(async () => {
    const response = await retryFetch(
      `https://api.zotero.org/keys/${token}`,
      {},
      queue
    )
    return response.json()
  })
}

/**
 * @param {string} token
 * @param {object} [options]
 * @param {(progress: RequestProgress) => void} [options.onProgress] called whenever a request starts or ends
 * @returns {Promise<ZoteroCollection[]>} - a list of user related collections
 */
export async function fetchUserCollections(token, { onProgress } = {}) {
  const queue = createRequestQueue(MAX_PARALLEL_REQUESTS, onProgress)
  const { userID, key } = await fetchUserFromToken(token, queue)

  const [allGroups, userCollections] = await Promise.all([
    fetchUserGroups({ userID, key }, queue),
    fetchUserLibraryCollections({ userID, key }, queue),
  ])

  const groupCollections = await Promise.all(
    allGroups.map((group) => {
      const url = new URL(`${group.links.self.href}/collections`)
      url.searchParams.set('key', key)
      url.searchParams.set('format', 'json')
      return fetchAll(url, 'json', queue)
    })
  )

  return userCollections.concat(groupCollections.flat())
}

/**
 *
 * @param {object} token
 * @param {string} token.userID
 * @param {string} token.key
 * @param {RequestQueue} [queue]
 * @returns {Promise<ZoteroCollection[]>}
 */
export async function fetchUserLibraryCollections({ userID, key }, queue) {
  const url = new URL(`https://api.zotero.org/users/${userID}/collections`)
  url.searchParams.set('key', key)
  url.searchParams.set('format', 'json')

  return fetchAll(url, 'json', queue)
}

/**
 *
 * @param {object} token
 * @param {string} token.userID
 * @param {string} token.key
 * @param {RequestQueue} [queue]
 * @returns {Promise<ZoteroCollection[]>}
 */
export async function fetchUserGroups({ userID, key }, queue) {
  const url = new URL(`https://api.zotero.org/users/${userID}/groups`)
  url.searchParams.set('key', key)
  url.searchParams.set('format', 'json')

  return fetchAll(url, 'json', queue)
}

/**
 * @param {object} options
 * @param {string} options.collectionHref
 * @param {string=} options.token
 * @returns {Promise<string>}
 */
export async function fetchBibliographyFromCollectionHref({
  collectionHref,
  token: key = null,
}) {
  const url = new URL(collectionHref)
  url.searchParams.set('format', 'bibtex')

  if (key) {
    url.searchParams.set('key', key)
  }

  return fetchAll(url, 'text').then((responses) =>
    responses
      .map((bib) => filter(bib))
      .filter((d) => d)
      .join('\n')
  )
}

/**
 * Error caused by the URL entered by the user (not a Zotero URL, unsupported URL…).
 * It is displayed to the user but not reported to Sentry.
 */
export class ZoteroUrlError extends Error {
  /**
   * @param {'invalidUrl' | 'tokenRequired' | 'tagUnsupported' | 'otherMemberLibrary'} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message)
    this.name = 'ZoteroUrlError'
    this.code = code
  }
}

/**
 * Converts a Zotero Web URL (group, collection, etc.) into a Zotero API URL
 * If a token is provided, it does its best to translate userIds and groupIds.
 * @see https://github.com/EcrituresNumeriques/stylo/issues/816#issuecomment-1419418761
 * @param {string} plainUrl
 * @param {string=} token
 * @returns {Promise<string>} Zotero API URL
 */
export async function toApiUrl(plainUrl, token) {
  let strategy = null

  // https://www.zotero.org/{username}
  // https://www.zotero.org/{username}/library
  // https://www.zotero.org/{username}/collections/{collectionId}
  // https://www.zotero.org/{username}/collections/{collectionId}/items/{itemId}/collection
  // https://www.zotero.org/groups/{groupId}/articlesamroute/library
  // https://www.zotero.org/groups/{groupId}/article_durassavoie-bernard/collections/{collectionId}
  // https://www.zotero.org/groups/{groupId}/article_durassavoie-bernard/collections/{collectionId}/items/{itemId}/collection
  const GROUP_RE =
    /zotero.org\/(groups\/(?<groupId>\d+)(\/[^/]+)?|(?<username>[^/]+))(\/collections\/(?<collectionId>[A-Z0-9]+))?(\/items\/(?<itemId>[A-Z0-9]+))?(\/tags\/(?<tag>[^/]+))?(\/(?<action>collection|library|item-list|trash))?\/?$/

  // https://api.zotero.org/users/{userId}[/items]?
  // https://api.zotero.org/users/{userId}/collections/{collectionId}[/items]?
  // https://api.zotero.org/groups/{groupId}[/items]?
  const API_RE =
    /api.zotero.org\/(users\/(?<userId>\d+)|groups\/(?<groupId>\d+))(\/collections\/(?<collectionId>[A-Z0-9]+))?(\/(?<action>items\/top|items\/trash|items))?\/?$/

  if (isApiUrl(plainUrl)) {
    strategy = 'API'
  } else if (isWebUrl(plainUrl)) {
    strategy = 'WEB'
  } else {
    throw new ZoteroUrlError('invalidUrl', 'This is not a Zotero URL')
  }

  if (
    strategy === 'WEB' &&
    !plainUrl.startsWith('https://www.zotero.org/groups/') &&
    !token
  ) {
    throw new ZoteroUrlError(
      'tokenRequired',
      'A token is required to fetch personal items.'
    )
  }

  const result = plainUrl.match(strategy === 'WEB' ? GROUP_RE : API_RE)
  if (!result) {
    // a Zotero address that is neither a library nor a collection
    throw new ZoteroUrlError('invalidUrl', 'This is not a Zotero URL')
  }

  let {
    username,
    userId,
    groupId,
    collectionId,
    itemId,
    tag,
    action = 'items',
  } = result.groups

  if (tag) {
    throw new ZoteroUrlError(
      'tagUnsupported',
      'Cannot fetch items associated to a tag.'
    )
  }

  if (strategy === 'WEB' && username) {
    const user = await fetchUserFromToken(token)

    if (user.username !== username) {
      throw new ZoteroUrlError(
        'otherMemberLibrary',
        'Cannot fetch another member personal library'
      )
    }

    userId = user.userID
  }

  if (
    strategy === 'WEB' &&
    ['library', 'collection', 'items-list'].includes(action)
  ) {
    action = 'items'
  }

  const path = [
    // either one of them
    userId && `users/${userId}`,
    groupId && `groups/${groupId}`,
    // either a collection or an item
    collectionId && !itemId && `collections/${collectionId}`,
    itemId && `items/${itemId}`,
    // if it's not an item, it might have an action associated to it
    !itemId && `${action}`,
  ]
    .filter(Boolean)
    .join('/')

  return baseApiUrl + path
}

/**
 *
 * @param {string=} urlSuffix
 * @returns {string|undefined}
 */
export function prefixLegacyUrl(urlSuffix) {
  const MAYBE_ZOTERO_RE = /^\d+\/([^/]+\/)?collections\/[A-Z0-9]+/

  if (typeof urlSuffix === 'string') {
    const suffix = urlSuffix.replace(/[[\]]/g, '')

    if (MAYBE_ZOTERO_RE.test(suffix)) {
      return `${baseWebUrl}groups/${suffix}`
    }
  }

  return urlSuffix
}
