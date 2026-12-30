import { translate } from '../i18n/translations'
import {
  hydrateQuestions,
  isSurveyLang,
  type PublicSurvey,
  type RemoteSurvey,
  type SurveyLang,
  type SurveyLocale,
  type SurveyQuestion,
} from './survey'

export function surveyScaleLabels(lang: SurveyLang) {
  return [
    translate(lang, 'survey.scale1'),
    translate(lang, 'survey.scale2'),
    translate(lang, 'survey.scale3'),
    translate(lang, 'survey.scale4'),
    translate(lang, 'survey.scale5'),
  ]
}

type SurveyLike = Pick<
  RemoteSurvey | PublicSurvey,
  'title' | 'intro' | 'closing' | 'defaultLanguage' | 'locales' | 'questions'
>

function pickText(primary: string | undefined, localized: string | undefined) {
  const next = localized?.trim()
  return next ? localized!.trim() : (primary ?? '')
}

function pickList(primary: string[] | undefined, localized: string[] | undefined) {
  if (!primary) return localized ? [...localized] : undefined
  if (!localized || localized.length !== primary.length) return [...primary]
  return primary.map((item, index) => {
    const next = localized[index]?.trim()
    return next ? localized[index] : item
  })
}

export function surveyContentLang(survey: SurveyLike, lang: string): SurveyLang {
  if (isSurveyLang(lang)) return lang
  if (isSurveyLang(survey.defaultLanguage)) return survey.defaultLanguage
  return 'zh'
}

/** 主持人列表、编辑、预览、结果页使用问卷默认语言，不跟公开填写页的问卷语言选择。 */
export function surveyDefaultLang(survey?: Pick<SurveyLike, 'defaultLanguage'> | null): SurveyLang {
  if (survey && isSurveyLang(survey.defaultLanguage)) return survey.defaultLanguage
  return 'zh'
}

export function localizeQuestion(question: SurveyQuestion, locale: SurveyLocale | undefined): SurveyQuestion {
  const item = locale?.questions?.[question.id]
  if (!item) return question
  return {
    ...question,
    text: pickText(question.text, item.text),
    options: pickList(question.options, item.options),
    rows: pickList(question.rows, item.rows),
    hint: item.hint?.trim() ? item.hint : question.hint,
  }
}

export function localizeSurvey<T extends SurveyLike>(survey: T, lang: string): T {
  const contentLang = surveyContentLang(survey, lang)
  const fallback = isSurveyLang(survey.defaultLanguage) ? survey.defaultLanguage : 'zh'
  if (contentLang === fallback) {
    return {
      ...survey,
      title: survey.title,
      intro: survey.intro,
      closing: survey.closing,
      questions: survey.questions,
    }
  }
  const locale = survey.locales?.[contentLang]
  if (!locale) return survey
  return {
    ...survey,
    title: pickText(survey.title, locale.title),
    intro: locale.intro?.trim() ? locale.intro : survey.intro,
    closing: locale.closing?.trim() ? locale.closing : survey.closing,
    questions: survey.questions.map((question) => localizeQuestion(question, locale)),
  }
}

function surveyFieldForLang(survey: SurveyLike, lang: SurveyLang, field: 'title' | 'intro') {
  const fallback = isSurveyLang(survey.defaultLanguage) ? survey.defaultLanguage : 'zh'
  if (lang === fallback) {
    const value = field === 'title' ? survey.title : survey.intro
    return value?.trim() ? value : undefined
  }
  const localized = survey.locales?.[lang]?.[field]
  return localized?.trim() ? localized : undefined
}

function chineseSurveyField(survey: SurveyLike, field: 'title' | 'intro') {
  const chinese = surveyFieldForLang(survey, 'zh', field)
  if (chinese) return chinese
  const original = field === 'title' ? survey.title : survey.intro
  return original?.trim() ? original : ''
}

/** 下载二维码：标题和说明跟网站语言；缺该语言文案时用中文。 */
export function localizeSurveyPosterCopy(survey: SurveyLike, lang: string) {
  const contentLang: SurveyLang = isSurveyLang(lang) ? lang : 'zh'
  const title = surveyFieldForLang(survey, contentLang, 'title') ?? chineseSurveyField(survey, 'title')
  const intro = surveyFieldForLang(survey, contentLang, 'intro') ?? chineseSurveyField(survey, 'intro')
  return { title, intro: intro || undefined }
}

export function localizedHydratedQuestions(
  survey: SurveyLike,
  lang: string,
  scaleLabels: string[],
) {
  return hydrateQuestions(localizeSurvey(survey, lang).questions, scaleLabels)
}

export function writeSurveyField(
  survey: RemoteSurvey,
  lang: SurveyLang,
  field: 'title' | 'intro' | 'closing',
  value: string,
): RemoteSurvey {
  const fallback = isSurveyLang(survey.defaultLanguage) ? survey.defaultLanguage : 'zh'
  if (lang === fallback) return { ...survey, [field]: value }
  const locales = { ...(survey.locales ?? {}) }
  const current = { ...(locales[lang] ?? {}) }
  current[field] = value
  locales[lang] = current
  return { ...survey, locales }
}

export function writeQuestionLocale(
  survey: RemoteSurvey,
  lang: SurveyLang,
  questionId: string,
  patch: { text?: string; options?: string[]; rows?: string[]; hint?: string },
): RemoteSurvey {
  const fallback = isSurveyLang(survey.defaultLanguage) ? survey.defaultLanguage : 'zh'
  if (lang === fallback) {
    return {
      ...survey,
      questions: survey.questions.map((question) =>
        question.id === questionId ? { ...question, ...patch } : question,
      ),
    }
  }
  const locales = { ...(survey.locales ?? {}) }
  const current = { ...(locales[lang] ?? {}) }
  const questions = { ...(current.questions ?? {}) }
  questions[questionId] = { ...(questions[questionId] ?? {}), ...patch }
  current.questions = questions
  locales[lang] = current
  return { ...survey, locales }
}
