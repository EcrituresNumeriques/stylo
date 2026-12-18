import { useTranslation } from 'react-i18next'

import Alert from '../../molecules/Alert.jsx'
import Combobox from '../../molecules/SelectCombobox.jsx'

import styles from './BibliographyZoteroCollections.module.scss'

/**
 * @typedef {import('../../molecules/SelectCombobox.jsx').ComboboxItem} ComboboxItem
 * @typedef {import('../../../helpers/zotero.js').RequestProgress} RequestProgress
 */

/**
 * Liste des collections Zotero du compte, récupérées en asynchrone.
 *
 * @param {object} props
 * @param {ComboboxItem[]} props.items
 * @param {string} props.value
 * @param {(string) => void} props.onChange
 * @param {boolean} [props.isLoading]
 * @param {RequestProgress|null} [props.progress] requests made to Zotero while loading
 * @param {boolean} [props.hasError]
 * @returns {React.ReactElement}
 */
export default function BibliographyZoteroCollections({
  items,
  value,
  onChange,
  isLoading = false,
  progress = null,
  hasError = false,
}) {
  const { t } = useTranslation()

  if (hasError) {
    return <Alert message={t('bibliography.importZotero.collections.error')} />
  }

  // the loading message and the progress bar are displayed over the field,
  // so that the layout does not move once the collections are loaded
  return (
    <>
      <div className={styles.collections}>
        <Combobox
          label=""
          items={items}
          value={value}
          onChange={onChange}
          isLoading={isLoading}
          loadingLabel="bibliography.importZotero.collections.loading"
        />
        {isLoading && (
          // without a total yet, the bar stays indeterminate
          <progress
            className={styles.progress}
            aria-label={t('bibliography.importZotero.collections.loading')}
            value={progress?.total ? progress.done : undefined}
            max={progress?.total || undefined}
          />
        )}
      </div>
      <span role="status" className="sr-only">
        {isLoading && t('bibliography.importZotero.collections.loading')}
      </span>
    </>
  )
}
