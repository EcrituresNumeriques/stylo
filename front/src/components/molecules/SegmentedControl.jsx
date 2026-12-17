import clsx from 'clsx'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import styles from './SegmentedControl.module.scss'

/**
 * Mutually exclusive options shown side by side, as native radio buttons:
 * the arrow keys move from one option to the other.
 *
 * @param {object} props
 * @param {string} props.labelKey label of the group
 * @param {{ value: string, labelKey: string }[]} props.options
 * @param {string} [props.value] selected option, none when it matches no option
 * @param {(value: string) => void} props.onChange
 * @param {boolean} [props.compact] smaller than the buttons
 * @param {string} [props.className]
 * @returns {import('react').ReactElement}
 */
export default function SegmentedControl({
  labelKey,
  options,
  value,
  onChange,
  compact = false,
  className,
}) {
  const { t } = useTranslation()
  const name = useId()

  return (
    <div
      role="radiogroup"
      aria-label={t(labelKey)}
      className={clsx(styles.group, compact && styles.compact, className)}
    >
      {options.map((option) => (
        <label key={option.value} className={styles.option}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          <span>{t(option.labelKey)}</span>
        </label>
      ))}
    </div>
  )
}
