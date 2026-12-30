import { useEffect, useId, useRef, useState } from 'react'
import { UI_LANGUAGES } from '../i18n/translations'
import { useUiLanguage } from '../context/UiLanguageContext'
import { useSurveyLanguage } from '../context/SurveyLanguageContext'
import { isSurveyLang, SURVEY_LANGS, type SurveyLang } from '../lib/survey'

type Props = {
  /** light = on purple/dark bg; dark = on white card */
  variant?: 'light' | 'dark'
  className?: string
  disabled?: boolean
}

const SURVEY_LANGUAGE_OPTIONS = SURVEY_LANGS.map((code) => {
  const found = UI_LANGUAGES.find((item) => item.code === code)
  return { code, label: found?.native || code }
})

/** 问卷内容语言。与右上角网站语言分开，收成下拉，点开后再选。 */
export function SurveyLanguageSwitcher({
  variant = 'light',
  className = '',
  disabled = false,
}: Props) {
  const { t } = useUiLanguage()
  const { lang, setLang } = useSurveyLanguage()
  const isLight = variant === 'light'
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const current = SURVEY_LANGUAGE_OPTIONS.find((item) => item.code === lang) ?? SURVEY_LANGUAGE_OPTIONS[0]

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent | TouchEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('touchstart', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('touchstart', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={rootRef} className={`relative mx-auto flex w-full max-w-xs flex-col items-center ${className}`}>
      <p
        className={`text-center text-sm font-bold sm:text-xs ${
          isLight ? 'text-white/95 sm:text-white/70' : 'text-kahoot-purple/80 sm:text-kahoot-purple/60'
        }`}
      >
        {t('survey.selectLang')}
      </p>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={t('survey.selectLang')}
        onClick={() => setOpen((prev) => !prev)}
        className={`mt-1.5 flex min-h-11 w-full items-center justify-between rounded-xl border-2 px-4 py-2 text-base font-black outline-none disabled:opacity-50 sm:min-h-0 sm:py-2 sm:text-sm ${
          isLight
            ? 'border-white/40 bg-[#2d0b5a]/90 text-white'
            : 'border-kahoot-purple/20 bg-white text-kahoot-purple'
        }`}
      >
        <span>{current.label}</span>
        <span aria-hidden className="text-sm">
          {open ? '▴' : '▾'}
        </span>
      </button>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t('survey.selectLang')}
          className={`absolute top-full z-30 mt-2 w-full overflow-hidden rounded-xl border-2 shadow-xl ${
            isLight ? 'border-white/30 bg-[#2d0b5a] text-white' : 'border-kahoot-purple/20 bg-white text-kahoot-purple'
          }`}
        >
          {SURVEY_LANGUAGE_OPTIONS.map((item) => {
            const active = lang === item.code
            return (
              <li key={item.code} role="option" aria-selected={active}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (isSurveyLang(item.code)) setLang(item.code as SurveyLang)
                    setOpen(false)
                  }}
                  className={`flex min-h-11 w-full items-center px-4 py-2 text-left text-base font-black sm:min-h-0 sm:py-2 sm:text-sm ${
                    active
                      ? isLight
                        ? 'bg-white text-kahoot-purple'
                        : 'bg-kahoot-purple text-white'
                      : isLight
                        ? 'hover:bg-white/10'
                        : 'hover:bg-kahoot-purple/5'
                  }`}
                >
                  {item.label}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
