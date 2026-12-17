import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'

import i18n from '../../../i18n.js'
import PreviewPaged from './PreviewPaged.jsx'

const { preview, destroy } = vi.hoisted(() => ({
  preview: vi.fn(() => Promise.resolve()),
  destroy: vi.fn(),
}))

vi.mock('pagedjs', () => ({
  Previewer: class {
    preview = preview
    polisher = { destroy }
  },
}))

describe('PreviewPaged', () => {
  beforeEach(() => {
    preview.mockClear()
    destroy.mockClear()
  })

  test('lays out the preview with the stylesheet', async () => {
    render(<PreviewPaged html="<p>Corps</p>" stylesheet="p{color:red}" />)

    await waitFor(() => expect(preview).toHaveBeenCalledOnce())
    const [content, [stylesheetUrl]] = preview.mock.calls[0]
    expect(content).toBe('<p>Corps</p>')
    expect(stylesheetUrl).toMatch(/^blob:/)
  })

  test('removes the loading indicator once laid out', async () => {
    let done
    preview.mockReturnValueOnce(new Promise((resolve) => (done = resolve)))
    const { container } = render(
      <PreviewPaged html="<p>Corps</p>" stylesheet="" />
    )

    expect(container.querySelector('.lucide-loader')).not.toBeNull()
    done()
    await waitFor(() =>
      expect(container.querySelector('.lucide-loader')).toBeNull()
    )
  })

  test('waits for the HTML before laying out', () => {
    render(<PreviewPaged stylesheet="" />)

    expect(preview).not.toHaveBeenCalled()
  })

  test('lays out again when the HTML changes', async () => {
    const { rerender } = render(
      <PreviewPaged html="<p>Avant</p>" stylesheet="" />
    )
    rerender(<PreviewPaged html="<p>Après</p>" stylesheet="" />)

    await waitFor(() => expect(preview).toHaveBeenCalledTimes(2))
    expect(preview.mock.calls[1][0]).toMatch(/<p>Après<\/p>/)
    await waitFor(() => expect(destroy).toHaveBeenCalledOnce())
  })
})
