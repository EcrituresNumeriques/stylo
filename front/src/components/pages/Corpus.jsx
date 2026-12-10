import { Search } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { filterCorpus } from '../../helpers/corpus.js'
import etv from '../../helpers/eventTargetValue.js'
import { useCorpus } from '../../hooks/corpus.js'
import { useModal } from '../../hooks/modal.js'
import { useWorkspaceName } from '../../hooks/workspace.js'
import { Button, Field, PageTitle } from '../atoms/index.js'
import { Alert, Loading } from '../molecules/index.js'

import Modal from '../molecules/Modal.jsx'
import CorpusForm from '../organisms/corpus/CorpusForm.jsx'
import CorpusItem from '../organisms/corpus/CorpusItem.jsx'

import styles from './Corpus.module.scss'
import headerStyles from './ListHeader.module.scss'

export default function Corpus() {
  const { t } = useTranslation('corpus', { useSuspense: false })
  const keyboardHintId = useId()
  const [filter, setFilter] = useState('')
  const { workspaceId } = useParams()
  const { corpus, workspace, isLoading, error } = useCorpus({ workspaceId })
  const createCorpusModal = useModal()
  const workspaceName = useWorkspaceName({ workspace })
  const keepCorpus = useMemo(
    () => filterCorpus(corpus, filter),
    [corpus, filter]
  )
  return (
    <section className={styles.section}>
      <Helmet>
        <title>{t('title', { workspace: workspaceName })}</title>
      </Helmet>

      <div className={headerStyles.header}>
        <header className={headerStyles.pageHeader}>
          <div className={headerStyles.pageTitle}>
            <PageTitle title={t('header')}></PageTitle>
            <Button
              className={headerStyles.button}
              primary
              onClick={() => createCorpusModal.show()}
            >
              {t('actions.create.label')}
            </Button>
          </div>
          <search
            className={headerStyles.search}
            aria-label={t('search.label')}
          >
            <Field
              className={headerStyles.searchField}
              type="search"
              icon={<Search />}
              value={filter}
              placeholder={t('search.placeholder')}
              onChange={(e) => setFilter(etv(e))}
            />
          </search>
        </header>

        <p className={styles.introduction}>{t('description')}</p>
      </div>
      <Modal {...createCorpusModal.bindings} title={t('actions.create.title')}>
        <CorpusForm
          onSubmit={() => createCorpusModal.close()}
          onCancel={() => createCorpusModal.close()}
        />
      </Modal>

      {error && <Alert className={styles.message} message={error.message} />}

      {isLoading ? (
        <Loading />
      ) : (
        <div className={styles.corpusList}>
          <p id={keyboardHintId} hidden>
            {t('focusZone.hint', { ns: 'translation' })}
          </p>
          {keepCorpus.map((c) => (
            <CorpusItem key={c.id} corpus={c} keyboardHintId={keyboardHintId} />
          ))}
        </div>
      )}
    </section>
  )
}
