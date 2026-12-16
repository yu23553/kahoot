import type { QuizLanguage } from '../types'
import { useUiLanguage } from '../context/UiLanguageContext'

type Props = {
  languages: QuizLanguage[]
  value: string | null
  onChange: (code: string) => void
  disabled?: boolean
  /** light = on purple/dark bg; dark = on white card */
  variant?: 'light' | 'dark'
  className?: string
}

/** 测验内容语言切换（与加入页语言按钮同一套交互） */
export function QuizLanguageSwitcher({
  languages,
  value,
  onChange,
  disabled = false,
  variant = 'light',
  className = '',
}: Props) {
  const { t } = useUiLanguage()
  if (languages.length <= 1) return null

  const isLight = variant === 'light'

  return (
    <div className={`space-y-1.5 ${className}`}>
      <p
        className={`text-center text-xs font-bold ${
          isLight ? 'text-white/70' : 'text-kahoot-purple/60'
        }`}
      >
        {t('home.selectQuizLang')}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {languages.map((lang) => {
          const active = value === lang.code
          return (
            <button
              key={lang.code}
              type="button"
              disabled={disabled || active}
              onClick={() => onChange(lang.code)}
              className={`rounded-xl border-2 px-3 py-1.5 text-sm font-black transition disabled:cursor-default ${
                active
                  ? isLight
                    ? 'border-white bg-white text-kahoot-purple'
                    : 'border-kahoot-purple bg-kahoot-purple text-white'
                  : isLight
                    ? 'border-white/35 bg-white/10 text-white hover:bg-white/20 disabled:opacity-50'
                    : 'border-kahoot-purple/20 text-kahoot-purple hover:bg-kahoot-purple/5 disabled:opacity-50'
              }`}
            >
              {lang.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
