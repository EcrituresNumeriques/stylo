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
 * @param {{id: string, title: string, updatedAt: string, owner: {id: string}, workspaces: {id: string, name: string, color: string}[]}} props.article
 * @param {string=} props.keyboardHintId id of the element describing the keyboard navigation
 */
export function ArticleResult({ article, keyboardHintId }) {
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
      icon={<FileText aria-hidden size={18} />}
      title={article.title}
      updatedAt={article.updatedAt}
      workspaces={article.workspaces}
      keyboardHintId={keyboardHintId}
      actions={[
        <Button
          key="share"
          icon={true}
          onClick={() => sharingModal.show()}
          title={t('actions.share.title')}
        >
          <UserPlus aria-label={t('actions.share.label')} />
        </Button>,
        <Link
          key="annotate"
          target="_blank"
          className={buttonStyles.icon}
          to={`/article/${article.id}/annotate`}
          title={t('actions.annotate.title')}
        >
          <MessageSquareShare aria-label={t('actions.annotate.label')} />
        </Link>,
        <Link
          key="edit"
          className={buttonStyles.primary}
          to={`/article/${article.id}`}
          title={t('actions.edit.title')}
        >
          <Pencil aria-label={t('actions.edit.label')} />
        </Link>,
      ]}
    >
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
 * @param {{id: string, name: string, updatedAt: string, workspaces: {id: string, name: string, color: string}[]}} props.corpus
 * @param {string=} props.keyboardHintId id of the element describing the keyboard navigation
 */
export function CorpusResult({ corpus, keyboardHintId }) {
  const { t } = useTranslation('corpus', { useSuspense: false })
  const exportModal = useModal()
  const workspaceId = corpus.workspaces[0]?.id

  return (
    <ResultItem
      icon={<Book aria-hidden size={18} />}
      title={corpus.name}
      updatedAt={corpus.updatedAt}
      workspaces={corpus.workspaces}
      keyboardHintId={keyboardHintId}
      actions={[
        <Button
          key="export"
          icon={true}
          onClick={() => exportModal.show()}
          title={t('actions.export.title')}
        >
          <FileDownIcon aria-label={t('actions.export.label')} />
        </Button>,
        <Link
          key="annotate"
          target="_blank"
          className={buttonStyles.icon}
          to={`/corpus/${corpus.id}/annotate`}
          title={t('actions.annotate.title')}
        >
          <MessageSquareShare aria-label={t('actions.annotate.button')} />
        </Link>,
        <Link
          key="manage"
          className={buttonStyles.primary}
          to={`${workspaceId ? `/workspaces/${workspaceId}` : ''}/corpus#corpus-${corpus.id}`}
          title={t('actions.manage.title')}
        >
          <Settings aria-label={t('actions.manage.label')} />
        </Link>,
      ]}
    >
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
 * @param {React.ReactNode} props.icon
 * @param {string} props.title
 * @param {string} props.updatedAt
 * @param {{id: string, name: string, color: string}[]} props.workspaces
 * @param {React.ReactElement[]} props.actions each one with a key
 * @param {string=} props.keyboardHintId
 * @param {React.ReactNode=} props.children rendered after the card content (modals…)
 */
function ResultItem({
  icon,
  title,
  updatedAt,
  workspaces,
  actions,
  keyboardHintId,
  children,
}) {
  const titleId = useId()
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
      <header className={styles.header}>
        <h3 id={titleId} className={styles.title}>
          {icon} {title}
        </h3>
        <ul className={styles.actions}>
          {actions.map((action) => (
            <li key={action.key}>{action}</li>
          ))}
        </ul>
      </header>
      <ResultMetadata updatedAt={updatedAt} workspaces={workspaces} />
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
