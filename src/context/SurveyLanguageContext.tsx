import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { isSurveyLang, type SurveyLang } from '../lib/survey'

export const SURVEY_LANG_STORAGE_KEY = 'kahoot-survey-lang'

type SurveyLanguageContextValue = {
  lang: SurveyLang
  setLang: (lang: SurveyLang) => void
}

const SurveyLanguageContext = createContext<SurveyLanguageContextValue | null>(null)

function readStoredLang(): SurveyLang {
  try {
    const raw = localStorage.getItem(SURVEY_LANG_STORAGE_KEY)
    if (raw && isSurveyLang(raw)) return raw
  } catch {
    // ignore
  }
  return 'zh'
}

export function SurveyLanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<SurveyLang>(() =>
    typeof window === 'undefined' ? 'zh' : readStoredLang(),
  )

  const setLang = useCallback((next: SurveyLang) => {
    setLangState(next)
    try {
      localStorage.setItem(SURVEY_LANG_STORAGE_KEY, next)
    } catch {
      // ignore
    }
  }, [])

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang])

  return <SurveyLanguageContext.Provider value={value}>{children}</SurveyLanguageContext.Provider>
}

export function useSurveyLanguage() {
  const ctx = useContext(SurveyLanguageContext)
  if (!ctx) throw new Error('useSurveyLanguage must be used within SurveyLanguageProvider')
  return ctx
}
