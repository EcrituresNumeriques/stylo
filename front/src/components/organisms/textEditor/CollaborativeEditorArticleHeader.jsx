import { useSearchParams } from 'react-router'

import { useFeature } from '../../../hooks/features.js'
import { SegmentedControl } from '../../molecules/index.js'

import CollaborativeEditorActiveVersion from './CollaborativeEditorActiveVersion.jsx'
import styles from './CollaborativeEditorArticleHeader.module.scss'
import CollaborativeEditorWriters from './CollaborativeEditorWriters.jsx'

/**
 * @param {object} props
 * @param {string} props.articleTitle
 * @param {string|undefined} props.versionId
 * @param {object} props.writers
 * @param {string} props.mode
 * @returns {import('react').ReactElement}
 */
export default function CollaborativeEditorArticleHeader({
  articleTitle,
  versionId,
  writers,
  mode,
}) {
  const [, setSearchParams] = useSearchParams()
  const enablePagedPreview = useFeature('pagedPreview')
  const options = [
    { value: 'write', labelKey: 'article.editor.write' },
    { value: 'preview', labelKey: 'article.editor.preview' },
    ...(enablePagedPreview
      ? [{ value: 'paged', labelKey: 'article.editor.pagedPreview' }]
      : []),
  ]

  return (
    <header className={styles.header}>
      <h1 className={styles.title}>{articleTitle}</h1>

      <div className={styles.row}>
        <SegmentedControl
          labelKey="article.editor.mode"
          compact
          options={options}
          value={mode}
          onChange={(mode) => setSearchParams(mode === 'write' ? {} : { mode })}
        />

        <div className={styles.writers}>
          <CollaborativeEditorWriters writers={writers} />
        </div>
      </div>
      <CollaborativeEditorActiveVersion versionId={versionId} />
    </header>
  )
}
