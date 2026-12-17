import { screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'

import { renderWithProviders } from '../../../../tests/setup.js'
import { useFeature } from '../../../hooks/features.js'
import CollaborativeEditorArticleHeader from './CollaborativeEditorArticleHeader.jsx'

vi.mock('../../../hooks/features.js', () => ({ useFeature: vi.fn() }))
vi.mock('./CollaborativeEditorActiveVersion.jsx', () => ({
  default: () => null,
}))
vi.mock('./CollaborativeEditorWriters.jsx', () => ({ default: () => null }))

describe('CollaborativeEditorArticleHeader', () => {
  test('offers the write and preview modes', async () => {
    useFeature.mockReturnValue(false)

    renderWithProviders(
      <CollaborativeEditorArticleHeader articleTitle="Article" mode="write" />
    )

    expect(await screen.findAllByRole('radio')).toHaveLength(2)
  })

  test('offers the paged preview with the pagedPreview feature', async () => {
    useFeature.mockReturnValue(true)

    renderWithProviders(
      <CollaborativeEditorArticleHeader articleTitle="Article" mode="paged" />
    )

    const radios = await screen.findAllByRole('radio')
    expect(radios).toHaveLength(3)
    expect(radios[2]).toBeChecked()
    expect(useFeature).toHaveBeenCalledWith('pagedPreview')
  })
})
