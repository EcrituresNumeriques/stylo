import { Search as SearchIcon } from 'lucide-react'
import { useId } from 'react'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { useSearch } from '../../hooks/search.js'
import { Button, Field, PageTitle } from '../atoms/index.js'
import { Alert, Loading } from '../molecules/index.js'
import {
  ArticleResult,
  CorpusResult,
} from '../organisms/search/SearchResult.jsx'

import styles from './Search.module.scss'

/**
 * Search in the articles and corpora of the user.
 * The query is kept in the URL (?q=), without adding to the history:
 * reloading the page searches again.
 */
export default function Search() {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''
  const search = useSearch(query)

  function handleSubmit(event) {
    event.preventDefault()
    const value = new FormData(event.target).get('query').trim()
    if (value) setSearchParams({ q: value }, { replace: true })
  }

  return (
    <section className={styles.section}>
      <Helmet>
        <title>{t('search.page.title')}</title>
      </Helmet>

      <PageTitle title={t('search.page.title')} />

      <search>
        <form className={styles.form} onSubmit={handleSubmit}>
          <Field
            label={t('search.page.label')}
            labelClassName="visually-hidden"
            mandatory
            autoFocus
            type="search"
            name="query"
            icon={<SearchIcon />}
            defaultValue={query}
            placeholder={t('search.page.placeholder')}
          />
          <Button primary type="submit">
            {t('search.page.submit')}
          </Button>
        </form>
      </search>

      {query && <SearchResults {...search} />}
    </section>
  )
}

function SearchResults({ results, total, error, isLoading }) {
  const { t } = useTranslation()
  const keyboardHintId = useId()

  if (isLoading) return <Loading />
  if (error) return <Alert message={error.message} />
  if (!results.length) return <p>{t('search.page.noResults')}</p>

  return (
    <>
      <p className={styles.summary}>
        {total > results.length
          ? t('search.page.best', { count: results.length, total })
          : t('search.page.all', { count: total })}
      </p>
      <p id={keyboardHintId} hidden>
        {t('focusZone.hint')}
      </p>
      <ul>
        {results.map(({ article, corpus }) =>
          article ? (
            <ArticleResult
              key={article.id}
              article={article}
              keyboardHintId={keyboardHintId}
            />
          ) : (
            <CorpusResult
              key={corpus.id}
              corpus={corpus}
              keyboardHintId={keyboardHintId}
            />
          )
        )}
      </ul>
    </>
  )
}
