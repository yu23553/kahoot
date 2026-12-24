import { useEffect, useState } from 'react'
import { useUiLanguage } from '../context/UiLanguageContext'
import {
  canUsePlayFullscreen,
  enterPlayFullscreen,
  exitPlayFullscreen,
  isPlayFullscreen,
} from '../lib/fullscreen'

export function FullscreenToggle() {
  const { t } = useUiLanguage()
  const [active, setActive] = useState(() =>
    typeof document === 'undefined' ? false : isPlayFullscreen(),
  )
  const available = typeof document !== 'undefined' && canUsePlayFullscreen()

  useEffect(() => {
    const sync = () => setActive(isPlayFullscreen())
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' && event.key !== 'Esc') return
      if (!isPlayFullscreen()) return
      void exitPlayFullscreen()
    }
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
    window.addEventListener('keydown', onKey)
    sync()
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('webkitfullscreenchange', sync)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  if (!available) return null

  const onClick = () => {
    if (isPlayFullscreen()) {
      void exitPlayFullscreen()
      return
    }
    void enterPlayFullscreen()
      .then((ok) => setActive(ok && isPlayFullscreen()))
      .catch(() => setActive(false))
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={active ? t('play.exitFullscreen') : t('play.enterFullscreen')}
      title={active ? t('play.escHint') : t('play.enterFullscreen')}
      className="fixed right-3 top-14 z-40 rounded-lg bg-black/40 px-3 py-2 text-sm font-black text-white shadow-lg backdrop-blur hover:bg-black/55 sm:right-4"
    >
      {active ? t('play.exitFullscreen') : t('play.enterFullscreen')}
    </button>
  )
}
