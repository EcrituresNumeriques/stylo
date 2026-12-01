import { Search } from 'lucide-react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { useModal } from '../../../hooks/modal.js'
import { useSearch } from '../../../hooks/search.js'
import { Button, Field } from '../../atoms/index.js'
import { Alert, Loading, Modal } from '../../molecules/index.js'
import styles from './SearchMenu.module.scss'
import { ArticleResult, CorpusResult } from './SearchResult.jsx'

/**
 * Search field of the header: results open in a modal.
 * The modal follows the URL: it is open while the query is in the URL (?q=),
 * kept without adding to the history, so reloading the page opens it again.
 * A result leads to a page without the query, which closes the modal.
 */
export default function SearchMenu() {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''
  const modal = useModal()
  const search = useSearch(query)

  // the modal follows the URL
  // biome-ignore lint/correctness/useExhaustiveDependencies: on query change only
  useEffect(() => {
    query ? modal.show() : modal.close()
  }, [query])

  function updateQuery(value) {
    setSearchParams(
      (params) => {
        value ? params.set('q', value) : params.delete('q')
        return params
      },
      { replace: true }
    )
  }

  // closing removes the query from the URL, if still there: the close event
  // also comes once a result has been followed
  function closeSearch() {
    modal.close()
    if (query) updateQuery('')
  }

  function handleSubmit(event) {
    event.preventDefault()
    const value = new FormData(event.target).get('query').trim()
    if (value) updateQuery(value)
  }

  return (
    <search className={styles.search} aria-label={t('header.search.label')}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <Field
          label={t('header.search.label')}
          labelClassName="visually-hidden"
          mandatory
          type="search"
          name="query"
          icon={<Search />}
          defaultValue={query}
          placeholder={t('header.search.placeholder')}
        />
        {/* for assistive technologies, Enter submits otherwise */}
        <Button type="submit" className="visually-hidden">
          {t('header.search.submit')}
        </Button>
      </form>

      {/* outside of the header, so that its styles do not apply */}
      {createPortal(
        <Modal
          {...modal.bindings}
          cancel={closeSearch}
          title={t('header.search.title', { query })}
          subtitle={search.results.length > 0 && <SearchSummary {...search} />}
        >
          <SearchResults {...search} />
        </Modal>,
        document.body
      )}
    </search>
  )
}

/**
 * How many results are shown, out of how many were found.
 */
function SearchSummary({ results, total }) {
  const { t } = useTranslation()
  return total > results.length
    ? t('header.search.best', { count: results.length, total })
    : t('header.search.all', { count: total })
}

function SearchResults({ results, error, isLoading }) {
  const { t } = useTranslation()

  if (isLoading) return <Loading />
  if (error) return <Alert message={error.message} />
  if (!results.length) return <p>{t('header.search.noResults')}</p>

  return (
    <ul className={styles.results}>
      {results.map(({ article, corpus }) =>
        article ? (
          <ArticleResult key={article.id} article={article} />
        ) : (
          <CorpusResult key={corpus.id} corpus={corpus} />
        )
      )}
    </ul>
  )
}
