import type { UiLang } from '../i18n/translations'

const UI_LOCALES: Record<UiLang, string> = {
  zh: 'zh-CN',
  en: 'en-US',
  th: 'th-TH',
  id: 'id-ID',
  uz: 'uz-UZ',
  lo: 'lo-LA',
}

export function uiLocale(lang: UiLang) {
  return UI_LOCALES[lang] || 'zh-CN'
}

export function surveyAnswerJoiners(lang: UiLang) {
  if (lang === 'zh') return { multi: '、', order: '；' }
  return { multi: ', ', order: '; ' }
}
