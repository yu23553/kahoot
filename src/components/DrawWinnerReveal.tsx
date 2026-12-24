import { useUiLanguage } from '../context/UiLanguageContext'

type Props = {
  name: string
  compact?: boolean
}

export function DrawWinnerReveal({ name, compact = false }: Props) {
  const { t } = useUiLanguage()

  return (
    <div
      className={`draw-winner-panel ${compact ? 'draw-winner-panel-compact' : ''}`}
      role="status"
      aria-live="polite"
    >
      <p className="draw-winner-banner">{t('draw.winnerBanner')}</p>
      <p className="draw-winner-name" aria-label={`${t('draw.winnerLabel')}: ${name}`}>
        {name}
      </p>
    </div>
  )
}
