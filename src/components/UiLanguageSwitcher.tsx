import { UI_LANGUAGES } from '../i18n/translations'
import { useUiLanguage } from '../context/UiLanguageContext'

type Props = {
  /** light = on purple/dark bg; dark = on white card */
  variant?: 'light' | 'dark'
  className?: string
}

export function UiLanguageSwitcher({ variant = 'light', className = '' }: Props) {
  const { lang, setLang, t } = useUiLanguage()
  const isLight = variant === 'light'

  return (
    <label
      className={`inline-flex items-center gap-2 text-sm font-bold sm:text-xs ${
        isLight ? 'text-white' : 'text-kahoot-purple/80'
      } ${className}`}
    >
      <span className="hidden sm:inline">{t('lang.site')}</span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as typeof lang)}
        aria-label={t('lang.site')}
        className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-bold outline-none sm:min-h-0 sm:px-2 sm:py-1.5 sm:text-xs ${
          isLight
            ? 'border-white/40 bg-[#2d0b5a]/90 text-white sm:border-white/30 sm:bg-white/15'
            : 'border-kahoot-purple/20 bg-white text-kahoot-purple'
        }`}
      >
        {UI_LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} className="text-kahoot-purple">
            {l.native}
          </option>
        ))}
      </select>
    </label>
  )
}
