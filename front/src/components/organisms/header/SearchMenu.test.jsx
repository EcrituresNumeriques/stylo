import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createRoutesStub, Outlet } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import i18n from '../../../i18n.js'
import SearchMenu from './SearchMenu.jsx'

const { close } = HTMLDialogElement.prototype
const editLink = () => document.querySelector('a[href="/article/a1"]')

function renderAt(route) {
  const Stub = createRoutesStub([
    {
      path: '/',
      // like the header, the search stays when the page changes
      Component: () => (
        <>
          <SearchMenu />
          <Outlet />
        </>
      ),
      children: [
        { path: 'articles', Component: () => <p>Articles</p> },
        {
          path: 'article/:id',
          // the page is still loading when the modal closes
          loader: () => new Promise((resolve) => setTimeout(resolve, 50)),
          Component: () => <p>Article a1</p>,
        },
      ],
    },
  ])
  return render(
    <I18nextProvider i18n={i18n}>
      <Stub initialEntries={[route]} />
    </I18nextProvider>
  )
}

describe('SearchMenu', () => {
  beforeEach(() => {
    // as in browsers, the close event is dispatched afterwards
    HTMLDialogElement.prototype.close = vi.fn(function mock() {
      if (!this.open) return
      this.open = false
      setTimeout(() => this.dispatchEvent(new Event('close')))
    })
    fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          search: {
            articles: [
              {
                article: {
                  id: 'a1',
                  title: 'Logos',
                  updatedAt: new Date().toISOString(),
                  workspaces: [],
                  owner: { id: 'u1' },
                },
                score: 1,
              },
            ],
            corpora: [],
            total: 1,
          },
        },
      }),
    })
  })

  afterEach(() => {
    HTMLDialogElement.prototype.close = close
  })

  test('leads to the article to edit, and closes the results', async () => {
    renderAt('/articles?q=logos')
    await waitFor(() => expect(editLink()).not.toBeNull())

    fireEvent.click(editLink())

    expect(await screen.findByText('Article a1')).toBeInTheDocument()
    expect(document.querySelector('dialog').open).toBe(false)
    // the close event must not navigate back to the articles
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(screen.getByText('Article a1')).toBeInTheDocument()
  })

  test('closes the results leading to the current page', async () => {
    renderAt('/article/a1?q=logos')
    await waitFor(() => expect(editLink()).not.toBeNull())

    fireEvent.click(editLink())

    await waitFor(() =>
      expect(document.querySelector('dialog').open).toBe(false)
    )
    expect(screen.getByText('Article a1')).toBeInTheDocument()
  })
})
