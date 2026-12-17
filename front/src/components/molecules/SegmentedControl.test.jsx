import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'

import SegmentedControl from './SegmentedControl.jsx'

const options = [
  { value: 'write', labelKey: 'Écriture' },
  { value: 'preview', labelKey: 'Aperçu' },
  { value: 'paged', labelKey: 'Aperçu paginé' },
]

describe('SegmentedControl', () => {
  test('checks the option matching the value', () => {
    render(
      <SegmentedControl
        labelKey="Mode"
        options={options}
        value="preview"
        onChange={() => {}}
      />
    )

    expect(screen.getByRole('radiogroup', { name: 'Mode' })).toBeVisible()
    expect(screen.getByRole('radio', { name: 'Aperçu' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Écriture' })).not.toBeChecked()
  })

  test('checks no option when the value matches none', () => {
    render(
      <SegmentedControl
        labelKey="Mode"
        options={options}
        value="compare"
        onChange={() => {}}
      />
    )

    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).not.toBeChecked()
    }
  })

  test('calls onChange with the clicked option', async () => {
    const onChange = vi.fn()
    render(
      <SegmentedControl
        labelKey="Mode"
        options={options}
        value="write"
        onChange={onChange}
      />
    )

    await userEvent.click(screen.getByText('Aperçu paginé'))

    expect(onChange).toHaveBeenCalledExactlyOnceWith('paged')
  })

  test('moves to the next option with the arrow keys', async () => {
    const onChange = vi.fn()
    render(
      <SegmentedControl
        labelKey="Mode"
        options={options}
        value="write"
        onChange={onChange}
      />
    )

    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}')

    expect(onChange).toHaveBeenLastCalledWith('preview')
  })
})
