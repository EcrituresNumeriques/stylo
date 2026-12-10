import clsx from 'clsx'
import {
  Book,
  FileDownIcon,
  FileText,
  MessageSquareShare,
  Pencil,
  Settings,
  UserPlus,
} from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { getArticleContributors } from '../../../hooks/Article.graphql'
import useFocusZone from '../../../hooks/focusZone.js'
import { useConditionalFetchData } from '../../../hooks/graphql.js'
import { useModal } from '../../../hooks/modal.js'
import { useWorkspaces } from '../../../hooks/workspace.js'
import buttonStyles from '../../atoms/Button.module.scss'
import { Button, TimeAgo } from '../../atoms/index.js'
import { Modal } from '../../molecules/index.js'
import ArticleContributors from '../article/sharing/ArticleContributors.jsx'
import Export from '../export/Export.jsx'

import headerStyles from '../header/header.module.scss'
import styles from './SearchResult.module.scss'

/**
 * Article card, with its three main actions.
 *
 * @param {object} props
 * @param {{id: string, title: string, updatedAt: string, owner: {id: string}}} props.article
 * @param {string=} props.keyboardHintId id of the element describing the keyboard navigation
 */
export function ArticleResult({ article, keyboardHintId }) {
  const titleId = useId()
  const { t } = useTranslation('article', { useSuspense: false })
  const sharingModal = useModal()
  // contributors are only needed to share
  const { data } = useConditionalFetchData(
    sharingModal.bindings.visible && {
      query: getArticleContributors,
      variables: { articleId: article.id },
    }
  )
  const contributors = (data?.article?.contributors ?? []).filter(
    (c) => c.user.id !== article.owner.id
  )

  return (
    <ResultItem
      workspaces={article.workspaces}
      titleId={titleId}
      keyboardHintId={keyboardHintId}
    >
      <header className={styles.header}>
        <h3 id={titleId} className={styles.title}>
          <FileText aria-hidden size={18} /> {article.title}
        </h3>
        <ul className={styles.actions}>
          <li>
            <Button
              icon={true}
              onClick={() => sharingModal.show()}
              title={t('actions.share.title')}
            >
              <UserPlus aria-label={t('actions.share.label')} />
            </Button>
          </li>
          <li>
            <Link
              target="_blank"
              className={buttonStyles.icon}
              to={`/article/${article.id}/annotate`}
              title={t('actions.annotate.title')}
            >
              <MessageSquareShare aria-label={t('actions.annotate.label')} />
            </Link>
          </li>
          <li>
            <Link
              className={buttonStyles.primary}
              to={`/article/${article.id}`}
              title={t('actions.edit.title')}
            >
              <Pencil aria-label={t('actions.edit.label')} />
            </Link>
          </li>
        </ul>
      </header>
      <ResultMetadata
        updatedAt={article.updatedAt}
        workspaces={article.workspaces}
      />

      <Modal
        {...sharingModal.bindings}
        title={
          <>
            <UserPlus /> {t('actions.share.title')}
          </>
        }
        subtitle={t('actions.share.description')}
      >
        <ArticleContributors article={article} contributors={contributors} />
      </Modal>
    </ResultItem>
  )
}

/**
 * Corpus card, with its main actions.
 *
 * @param {object} props
 * @param {{id: string, name: string, updatedAt: string, workspaceId: string|null}} props.corpus
 * @param {string=} props.keyboardHintId id of the element describing the keyboard navigation
 */
export function CorpusResult({ corpus, keyboardHintId }) {
  const titleId = useId()
  const { t } = useTranslation('corpus', { useSuspense: false })
  const exportModal = useModal()
  const { workspaces: userWorkspaces } = useWorkspaces()
  const workspaces = (userWorkspaces ?? []).filter(
    ({ id }) => id === corpus.workspaceId
  )

  return (
    <ResultItem
      workspaces={workspaces}
      titleId={titleId}
      keyboardHintId={keyboardHintId}
    >
      <header className={styles.header}>
        <h3 id={titleId} className={styles.title}>
          <Book aria-hidden size={18} /> {corpus.name}
        </h3>
        <ul className={styles.actions}>
          <li>
            <Button
              icon={true}
              onClick={() => exportModal.show()}
              title={t('actions.export.title')}
            >
              <FileDownIcon aria-label={t('actions.export.label')} />
            </Button>
          </li>
          <li>
            <Link
              target="_blank"
              className={buttonStyles.icon}
              to={`/corpus/${corpus.id}/annotate`}
              title={t('actions.annotate.title')}
            >
              <MessageSquareShare aria-label={t('actions.annotate.button')} />
            </Link>
          </li>
          <li>
            <Link
              className={buttonStyles.primary}
              to={`${corpus.workspaceId ? `/workspaces/${corpus.workspaceId}` : ''}/corpus#corpus-${corpus.id}`}
              title={t('actions.manage.title')}
            >
              <Settings aria-label={t('actions.manage.label')} />
            </Link>
          </li>
        </ul>
      </header>
      <ResultMetadata updatedAt={corpus.updatedAt} workspaces={workspaces} />

      <Modal
        {...exportModal.bindings}
        title={
          <>
            <FileDownIcon aria-hidden /> {t('actions.export.title')}
          </>
        }
      >
        <Export
          bookId={corpus.id}
          name={corpus.name}
          onCancel={() => exportModal.close()}
        />
      </Modal>
    </ResultItem>
  )
}

/**
 * Card of a result, edged with the color of its workspace (none for the
 * personal space). It is a focus zone, like the articles of the list.
 *
 * @param {object} props
 * @param {{color: string}[]} props.workspaces
 * @param {string} props.titleId
 * @param {string=} props.keyboardHintId
 * @param {React.ReactNode} props.children
 */
function ResultItem({ workspaces, titleId, keyboardHintId, children }) {
  const focusZoneRef = useFocusZone()
  const color = workspaces[0]?.color
  return (
    <li
      ref={focusZoneRef}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: focus zone, Enter gives access to its content
      tabIndex={0}
      aria-labelledby={titleId}
      aria-describedby={keyboardHintId}
      className={clsx(styles.item, color && styles.inWorkspace)}
      style={color && { '--workspace-color': color }}
    >
      {children}
    </li>
  )
}

/**
 * Workspaces (not the personal space) and how long ago it was updated.
 *
 * @param {object} props
 * @param {string} props.updatedAt
 * @param {{id: string, name: string, color: string}[]} props.workspaces
 */
function ResultMetadata({ updatedAt, workspaces }) {
  const { t } = useTranslation()
  return (
    <ul className={styles.metadata}>
      {workspaces.length > 0 && (
        <li>
          <ul className={styles.workspaces}>
            {workspaces.map(({ id, name, color }) => (
              <li key={id}>
                <span
                  className={headerStyles.chip}
                  style={{ backgroundColor: color }}
                />
                {name}
              </li>
            ))}
          </ul>
        </li>
      )}
      <li title={t('common.updatedAt.label')}>
        <TimeAgo date={updatedAt} />
      </li>
    </ul>
  )
}
