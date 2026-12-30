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

/** 问卷内容语言。与右上角网站语言分开，交互接近测验答题语言按钮。 */
export function SurveyLanguageSwitcher({
  variant = 'light',
  className = '',
  disabled = false,
}: Props) {
  const { t } = useUiLanguage()
  const { lang, setLang } = useSurveyLanguage()
  const isLight = variant === 'light'

  return (
    <div className={`space-y-1.5 ${className}`}>
      <p
        className={`text-center text-xs font-bold ${
          isLight ? 'text-white/70' : 'text-kahoot-purple/60'
        }`}
      >
        {t('survey.selectLang')}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {SURVEY_LANGUAGE_OPTIONS.map((item) => {
          const active = lang === item.code
          return (
            <button
              key={item.code}
              type="button"
              disabled={disabled || active}
              onClick={() => {
                if (isSurveyLang(item.code)) setLang(item.code as SurveyLang)
              }}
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
              {item.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
