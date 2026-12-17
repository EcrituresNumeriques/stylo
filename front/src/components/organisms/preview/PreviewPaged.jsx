import clsx from 'clsx'
import { Previewer } from 'pagedjs'
import { useEffect, useRef, useState } from 'react'

import { Loading } from '../../molecules/index.js'

import styles from './PreviewPaged.module.scss'

/**
 * Paginated preview of an article: Paged.js lays out the HTML of the Pandoc preview.
 *
 * @param {object} props
 * @param {string} [props.html] HTML of the Pandoc preview
 * @param {string} props.stylesheet
 * @returns {import('react').ReactElement}
 */
export default function PreviewPaged({ html, stylesheet }) {
  const renderRef = useRef(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (!html) return

    let cancelled = false
    // a fresh target per rendering: an outdated rendering goes on in a detached element
    const target = document.createElement('div')
    const stylesheetUrl = URL.createObjectURL(
      new Blob([stylesheet], { type: 'text/css' })
    )
    const previewer = new Previewer()
    setIsLoading(true)
    renderRef.current.replaceChildren(target)
    const rendering = previewer
      .preview(html, [stylesheetUrl], target)
      .then(() => !cancelled && setIsLoading(false))

    return () => {
      cancelled = true
      // Paged.js adds its styles to the document head
      rendering.finally(() => {
        previewer.polisher.destroy()
        URL.revokeObjectURL(stylesheetUrl)
      })
    }
  }, [html, stylesheet])

  return (
    <div className={styles.preview}>
      {isLoading && (
        <div className={styles.loading}>
          <Loading label="article.editor.pagedPreviewLoading" />
        </div>
      )}
      <section
        className={clsx(
          styles.pagedContainer,
          isLoading && styles.layingOut,
          'stylo-pagedjs-container'
        )}
        ref={renderRef}
      />
    </div>
  )
}
