import { screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'

import { renderWithProviders } from '../../../tests/setup.js'
import Search from './Search.jsx'

describe('Search', () => {
  test('lists the results of the query in the URL', async () => {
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

    renderWithProviders(<Search />, { route: '/test?q=logos' })

    expect(screen.getByRole('searchbox')).toHaveValue('logos')
    expect(await screen.findByText('Logos')).toBeInTheDocument()
    expect(screen.getByText(/^1 result/)).toBeInTheDocument()
  })
})
