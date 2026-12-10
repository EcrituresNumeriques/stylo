import clsx from 'clsx'
import { useEffect, useMemo } from 'react'
import { Helmet } from 'react-helmet-async'
import { useParams } from 'react-router'
import { useWindowSize } from 'react-use'

import { applicationConfig } from '../../config.js'
import { getArticlePreview } from '../../hooks/Article.graphql'
import { getCorpusPreview } from '../../hooks/Corpus.graphql'
import useFetchData from '../../hooks/graphql.js'
import { useStyloExportPreview } from '../../hooks/stylo-export.js'
import previewContainer from '../../styles/PreviewContainer.module.scss'
import { Loading } from '../molecules/index.js'

import styles from './Annotate.module.scss'

const HYPOTHESIS_SIDEBAR_WIDTH = 428

const strategies = new Map([
  [
    'article',
    {
      canonical_url({ id, version }) {
        const hasVersion = Boolean(version)

        return `${applicationConfig.canonicalBaseUrl}/api/v1/${hasVersion ? 'htmlVersion' : 'htmlArticle'}/${hasVersion ? version : id}?preview=true`
      },
      query({ id, version }) {
        const hasVersion = Boolean(version)

        return {
          query: getArticlePreview,
          variables: {
            id,
            version: hasVersion ? version : 'dummy',
            hasVersion,
          },
        }
      },
      mapContent(data) {
        const root = data.version ?? data.sharedArticle?.workingVersion
        return {
          md_content: root?.md,
          metadata: root?.metadata,
          bib_content: root?.bib,
        }
      },
      title(data) {
        const root = data.version ?? data.sharedArticle?.workingVersion
        return root?.title ?? root?.name
      },
    },
  ],
  [
    'corpus',
    {
      canonical_url({ id }) {
        return `${applicationConfig.canonicalBaseUrl}/api/v1/htmlBook/${id}?preview=true`
      },
      query({ id }) {
        return {
          query: getCorpusPreview,
          variables: {
            corpusId: id,
          },
        }
      },
      mapContent(data) {
        const articles = data.sharedCorpus?.articles
        if (!articles) {
          return {}
        }
        return {
          md_content: articles
            .map(({ article }) => `\n\n\n${article.workingVersion.md}`)
            .join(''),
          // les métadonnées du corpus priment, puis celles des articles dans l'ordre
          // (comme le faisait auparavant la concaténation des blocs YAML)
          metadata: [
            data.sharedCorpus.metadata,
            ...articles.map(({ article }) => article.workingVersion.metadata),
          ].reduceRight((merged, metadata) => ({ ...merged, ...metadata }), {}),
          bib_content: articles
            .map(({ article }) => `\n\n${article.workingVersion.bib}`)
            .join(''),
        }
      },
      title(data) {
        return data.sharedCorpus?.name
      },
    },
  ],
])

export default function Annotate({ strategy: strategyId }) {
  const { id, version, workspaceId } = useParams()
  const { width: windowWidth } = useWindowSize()

  const strategy = useMemo(() => strategies.get(strategyId), [strategyId])

  if (!strategy) {
    throw Error('Unknown query mapping. Cannot preview this content.')
  }

  const canonicalUrl = strategy.canonical_url({ id, version })

  const { data, isLoading: isDataLoading } = useFetchData(
    strategy.query({ id, version, workspaceId }),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      fallbackData: {},
    }
  )

  const { html: __html, isLoading: isPreviewLoading } = useStyloExportPreview({
    ...strategy.mapContent(data),
    with_toc: true,
    with_nocite: true,
    with_link_citations: true,
  })

  useEffect(() => {
    const mobileMode = windowWidth < HYPOTHESIS_SIDEBAR_WIDTH * 3
    globalThis.hypothesisConfig = function hypothesisConfig() {
      return {
        enableExperimentalNewNoteButton: true,
        openSidebar: !mobileMode,
        sideBySide: {
          // when 'manual', it does not move the content but overlaps it
          // which is what we want when we do not open it automatically
          // because it means we are in mobile mode
          mode: mobileMode ? 'manual' : 'auto',
          isActive() {
            return true
          },
        },
      }
    }
  }, [windowWidth])

  useEffect(() => {
    if (isPreviewLoading || isDataLoading) return

    const script = document.createElement('script')
    script.src = 'https://hypothes.is/embed.js'
    script.async = true
    document.body.appendChild(script)

    return () => {
      document.body.removeChild(script)
    }
  }, [isPreviewLoading, isDataLoading])

  return (
    <>
      <Helmet>
        <meta name="robots" content="noindex, nofollow" />
        <title>{strategy.title(data)}</title>
        {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
      </Helmet>

      {isPreviewLoading || (isDataLoading && <Loading />)}
      <section
        className={clsx(styles.page, previewContainer.previewContainer)}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: the preview requires injecting the HTML generated by the Stylo export directly so that Hypothesis can annotate the rendered document
        dangerouslySetInnerHTML={{ __html }}
        hidden={isPreviewLoading || isDataLoading}
      />
    </>
  )
}
