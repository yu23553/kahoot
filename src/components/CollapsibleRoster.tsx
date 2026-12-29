import { useState, type ReactNode } from 'react'
import { useUiLanguage } from '../context/UiLanguageContext'

export const ROSTER_PREVIEW_LIMIT = 8

type Props<T> = {
  items: T[]
  empty: ReactNode
  listClassName: string
  renderItem: (item: T) => ReactNode
  previewLimit?: number
}

export function CollapsibleRoster<T>({
  items,
  empty,
  listClassName,
  renderItem,
  previewLimit = ROSTER_PREVIEW_LIMIT,
}: Props<T>) {
  const { t } = useUiLanguage()
  const [expanded, setExpanded] = useState(false)
  const needsToggle = items.length > previewLimit
  const visible = !needsToggle || expanded ? items : items.slice(0, previewLimit)

  if (items.length === 0) return <>{empty}</>

  return (
    <>
      <ul className={listClassName}>{visible.map((item) => renderItem(item))}</ul>
      {needsToggle && (
        <div className="mt-4 flex flex-col items-center gap-2">
          {!expanded && (
            <p className="text-sm font-bold text-white/70">
              {t('roster.previewHint', { shown: previewLimit, total: items.length })}
            </p>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="rounded-xl bg-white/15 px-4 py-2 text-sm font-black text-white hover:bg-white/25"
          >
            {expanded ? t('roster.collapse') : t('roster.expand', { n: items.length })}
          </button>
        </div>
      )}
    </>
  )
}
