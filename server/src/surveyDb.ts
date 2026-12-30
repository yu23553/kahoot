import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { v4 as uuid } from 'uuid'
import {
  SURVEY_INTRO_MAX,
  SURVEY_LANGS,
  SURVEY_OPTION_CAP,
  SURVEY_OPTION_MAX,
  SURVEY_OPTION_MIN,
  SURVEY_QUESTION_MAX,
  SURVEY_ROW_CAP,
  SURVEY_ROW_MIN,
  SURVEY_TEXT_MAX,
  SURVEY_TITLE_MAX,
  SURVEY_TYPES,
  isSurveyLang,
  type Survey,
  type SurveyAnswer,
  type SurveyJumpIf,
  type SurveyLang,
  type SurveyLinkedFrom,
  type SurveyLocale,
  type SurveyQuestion,
  type SurveyQuestionLocale,
  type SurveyQuestionType,
  type SurveyResponse,
  type SurveyShowIf,
} from './surveyTypes.js'
import { normalizeSurveyAnswers } from './surveyLogic.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = join(__dirname, '..', 'data')
/** 调查文件单独存放，读写时不改 db.json 里的测验、用户和题目，也不改 draw.json */
const SURVEY_FILE = join(DATA_DIR, 'survey.json')

type SurveyDbShape = {
  surveys: Survey[]
  responses: SurveyResponse[]
}

function emptySurveyDb(): SurveyDbShape {
  return { surveys: [], responses: [] }
}

function ensureSurveyDb(): SurveyDbShape {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })
  if (!existsSync(SURVEY_FILE)) {
    const db = emptySurveyDb()
    writeFileSync(SURVEY_FILE, JSON.stringify(db, null, 2))
    return db
  }
  const parsed = JSON.parse(readFileSync(SURVEY_FILE, 'utf-8')) as Partial<SurveyDbShape>
  return {
    surveys: Array.isArray(parsed.surveys) ? parsed.surveys : [],
    responses: Array.isArray(parsed.responses) ? parsed.responses : [],
  }
}

function save(db: SurveyDbShape) {
  writeFileSync(SURVEY_FILE, JSON.stringify(db, null, 2))
}

function normalizeTitle(title: string) {
  return title.trim().slice(0, SURVEY_TITLE_MAX)
}

function asType(value: unknown): SurveyQuestionType {
  return SURVEY_TYPES.includes(value as SurveyQuestionType) ? (value as SurveyQuestionType) : 'choice'
}

function clip(value: unknown, max: number) {
  return String(value ?? '').trim().slice(0, max)
}

function asIndex(value: unknown) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 0 ? n : -1
}

function normalizeOptions(raw: unknown, min = SURVEY_OPTION_MIN, cap = SURVEY_OPTION_CAP): string[] {
  const items = Array.isArray(raw) ? raw : []
  const options = items.map((item) => clip(item, SURVEY_OPTION_MAX)).slice(0, cap)
  while (options.length < min) options.push('')
  return options
}

function normalizeRows(raw: unknown): string[] {
  return normalizeOptions(raw, SURVEY_ROW_MIN, SURVEY_ROW_CAP)
}

function needsOptions(type: SurveyQuestionType) {
  return type !== 'fill'
}

function normalizeIndexList(raw: unknown, cap: number): number[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<number>()
  const out: number[] = []
  for (const item of raw) {
    const idx = asIndex(item)
    if (idx < 0 || idx >= cap || seen.has(idx)) continue
    seen.add(idx)
    out.push(idx)
  }
  return out
}

function normalizeShowIf(raw: unknown): SurveyShowIf | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const questionId = clip(row.questionId, 80)
  const optionIndexes = normalizeIndexList(row.optionIndexes, SURVEY_OPTION_CAP)
  const optionIndex = asIndex(row.optionIndex)
  if (!questionId) return undefined
  if (optionIndexes.length > 0) {
    return { questionId, optionIndex: optionIndexes[0], optionIndexes }
  }
  if (optionIndex < 0) return undefined
  return { questionId, optionIndex }
}

function normalizeJumpIf(raw: unknown): SurveyJumpIf | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const targetQuestionId = clip(row.targetQuestionId, 80)
  const optionIndex = asIndex(row.optionIndex)
  if (!targetQuestionId || optionIndex < 0) return undefined
  return { optionIndex, targetQuestionId }
}

function normalizeLinkedFrom(raw: unknown): SurveyLinkedFrom | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const questionId = clip(row.questionId, 80)
  if (!questionId) return undefined
  const optionSets: Record<string, string[]> = {}
  const source = row.optionSets && typeof row.optionSets === 'object' ? (row.optionSets as Record<string, unknown>) : {}
  for (const [key, value] of Object.entries(source)) {
    if (!/^\d+$/.test(key)) continue
    optionSets[key] = normalizeOptions(value)
  }
  return { questionId, optionSets }
}

function normalizeMaxSelect(raw: unknown, optionCount: number) {
  const n = Number(raw)
  if (Number.isInteger(n) && n >= 2) return Math.min(n, Math.max(optionCount, 2))
  return 2
}

/** 调查题目不计分、不保存正确答案；丢弃测验里的计分字段。 */
export function normalizeSurveyQuestions(raw: unknown): SurveyQuestion[] {
  if (!Array.isArray(raw)) return []
  return raw.slice(0, SURVEY_QUESTION_MAX).map((item) => {
    const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {}
    const type = asType(row.type)
    const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim().slice(0, 80) : uuid()
    const question: SurveyQuestion = {
      id,
      type,
      text: clip(row.text, SURVEY_TEXT_MAX),
      required: row.required !== false,
    }
    const hint = clip(row.hint, SURVEY_TEXT_MAX)
    if (hint) question.hint = hint
    if (type === 'matrix') {
      question.rows = normalizeRows(row.rows)
      question.options = normalizeOptions(row.options)
    } else if (needsOptions(type)) {
      question.options = normalizeOptions(row.options)
    }
    if (type === 'multi') {
      question.maxSelect = normalizeMaxSelect(row.maxSelect, question.options?.length ?? 0)
      const exclusive = normalizeIndexList(row.exclusiveOptionIndexes, question.options?.length ?? 0)
      if (exclusive.length) question.exclusiveOptionIndexes = exclusive
      const other = asIndex(row.otherOptionIndex)
      if (other >= 0 && other < (question.options?.length ?? 0)) question.otherOptionIndex = other
    }
    const showIf = normalizeShowIf(row.showIf)
    const jumpIf = normalizeJumpIf(row.jumpIf)
    const linkedFrom = normalizeLinkedFrom(row.linkedFrom)
    if (showIf) question.showIf = showIf
    if (jumpIf) question.jumpIf = jumpIf
    if (linkedFrom) question.linkedFrom = linkedFrom
    return question
  })
}

function normalizeQuestionLocale(raw: unknown, question: SurveyQuestion): SurveyQuestionLocale | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const locale: SurveyQuestionLocale = {}
  const text = clip(row.text, SURVEY_TEXT_MAX)
  if (text) locale.text = text
  const hint = clip(row.hint, SURVEY_TEXT_MAX)
  if (hint) locale.hint = hint
  if (question.options && Array.isArray(row.options)) {
    locale.options = question.options.map((_, index) => clip((row.options as unknown[])[index], SURVEY_OPTION_MAX))
  }
  if (question.rows && Array.isArray(row.rows)) {
    locale.rows = question.rows.map((_, index) => clip((row.rows as unknown[])[index], SURVEY_OPTION_MAX))
  }
  return locale.text || locale.hint || locale.options || locale.rows ? locale : undefined
}

export function normalizeSurveyLocales(raw: unknown, questions: SurveyQuestion[]): Partial<Record<SurveyLang, SurveyLocale>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const source = raw as Record<string, unknown>
  const locales: Partial<Record<SurveyLang, SurveyLocale>> = {}
  for (const lang of SURVEY_LANGS) {
    const item = source[lang]
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const locale: SurveyLocale = {}
    const title = clip(row.title, SURVEY_TITLE_MAX)
    const intro = clip(row.intro, SURVEY_INTRO_MAX)
    const closing = clip(row.closing, SURVEY_INTRO_MAX)
    if (title) locale.title = title
    if (intro) locale.intro = intro
    if (closing) locale.closing = closing
    const questionSource = row.questions && typeof row.questions === 'object' ? (row.questions as Record<string, unknown>) : {}
    const questionLocales: Record<string, SurveyQuestionLocale> = {}
    for (const question of questions) {
      const localized = normalizeQuestionLocale(questionSource[question.id], question)
      if (localized) questionLocales[question.id] = localized
    }
    if (Object.keys(questionLocales).length) locale.questions = questionLocales
    if (locale.title || locale.intro || locale.closing || locale.questions) locales[lang] = locale
  }
  return Object.keys(locales).length ? locales : undefined
}

function questionIndexById(questions: SurveyQuestion[], id: string) {
  return questions.findIndex((item) => item.id === id)
}

function showIfOptionCount(question: SurveyQuestion) {
  if (question.showIf?.optionIndexes?.length) return question.showIf.optionIndexes
  return question.showIf ? [question.showIf.optionIndex] : []
}

export function validateSurveyQuestions(questions: SurveyQuestion[]) {
  for (const [index, question] of questions.entries()) {
    if (!question.text) throw new Error('请填写每一道题目')
    if (question.type === 'matrix') {
      const rows = question.rows ?? []
      const options = question.options ?? []
      if (rows.length < SURVEY_ROW_MIN || rows.some((row) => !row)) {
        throw new Error('请为矩阵题填写每一行')
      }
      if (options.length < SURVEY_OPTION_MIN || options.some((opt) => !opt)) {
        throw new Error('请为选择题、排序题和量表题填写至少两个选项')
      }
    } else if (needsOptions(question.type)) {
      const options = question.options ?? []
      if (options.length < SURVEY_OPTION_MIN || options.some((opt) => !opt)) {
        throw new Error('请为选择题、排序题和量表题填写至少两个选项')
      }
    }
    if (question.type === 'multi') {
      const max = question.maxSelect ?? 2
      const optionCount = question.options?.length ?? 0
      if (!Number.isInteger(max) || max < 2 || max > Math.max(optionCount, 2)) {
        throw new Error('多选题最多可选数量无效')
      }
    }
    if (question.showIf) {
      const sourceIndex = questionIndexById(questions, question.showIf.questionId)
      if (sourceIndex < 0 || sourceIndex >= index) throw new Error('显示条件必须引用前面的题目')
      const source = questions[sourceIndex]
      if (source.type === 'fill' || source.type === 'order' || source.type === 'matrix') {
        throw new Error('显示条件只能根据单选、多选或量表题')
      }
      const indexes = showIfOptionCount(question)
      if (!indexes.length || indexes.some((optionIndex) => optionIndex >= (source.options?.length ?? 0))) {
        throw new Error('显示条件的选项无效')
      }
    }
    if (question.jumpIf) {
      if (question.type === 'fill' || question.type === 'order' || question.type === 'matrix') {
        throw new Error('跳题只能设在单选、多选或量表题上')
      }
      if (question.jumpIf.optionIndex >= (question.options?.length ?? 0)) {
        throw new Error('跳题选项无效')
      }
      const targetIndex = questionIndexById(questions, question.jumpIf.targetQuestionId)
      if (targetIndex <= index) throw new Error('跳题目标必须是后面的题目')
    }
    if (question.linkedFrom) {
      if (!needsOptions(question.type) || question.type === 'matrix') throw new Error('关联选项只能用在带选项的题目上')
      const sourceIndex = questionIndexById(questions, question.linkedFrom.questionId)
      if (sourceIndex < 0 || sourceIndex >= index) throw new Error('关联题必须引用前面的题目')
      const source = questions[sourceIndex]
      if (source.type === 'fill' || source.type === 'order' || source.type === 'matrix') {
        throw new Error('关联题只能根据单选、多选或量表题')
      }
    }
  }
}

function applySurveyText(survey: Survey, input: {
  title: string
  intro?: unknown
  closing?: unknown
  defaultLanguage?: unknown
  locales?: unknown
  questions: SurveyQuestion[]
}) {
  survey.title = normalizeTitle(input.title) || survey.title || '调查问卷'
  const intro = clip(input.intro, SURVEY_INTRO_MAX)
  const closing = clip(input.closing, SURVEY_INTRO_MAX)
  if (intro) survey.intro = intro
  else delete survey.intro
  if (closing) survey.closing = closing
  else delete survey.closing
  survey.defaultLanguage = isSurveyLang(input.defaultLanguage) ? input.defaultLanguage : survey.defaultLanguage || 'zh'
  const locales = normalizeSurveyLocales(input.locales, input.questions)
  if (locales) survey.locales = locales
  else delete survey.locales
  survey.questions = input.questions
}

export const surveyDb = {
  listSurveys(ownerId: string) {
    return ensureSurveyDb()
      .surveys.filter((item) => item.ownerId === ownerId)
      .sort((a, b) => b.updatedAt - a.updatedAt)
  },
  getSurvey(id: string) {
    return ensureSurveyDb().surveys.find((item) => item.id === id)
  },
  createSurvey(
    ownerId: string,
    title: string,
    questions: unknown,
    extra?: { intro?: unknown; closing?: unknown; defaultLanguage?: unknown; locales?: unknown },
  ): Survey {
    const data = ensureSurveyDb()
    const now = Date.now()
    const normalized = normalizeSurveyQuestions(questions)
    const survey: Survey = {
      id: uuid(),
      ownerId,
      title: normalizeTitle(title) || '调查问卷',
      questions: normalized,
      createdAt: now,
      updatedAt: now,
    }
    applySurveyText(survey, {
      title,
      intro: extra?.intro,
      closing: extra?.closing,
      defaultLanguage: extra?.defaultLanguage,
      locales: extra?.locales,
      questions: normalized,
    })
    data.surveys.push(survey)
    save(data)
    return survey
  },
  updateSurvey(
    id: string,
    ownerId: string,
    title: string,
    questions: unknown,
    extra?: { intro?: unknown; closing?: unknown; defaultLanguage?: unknown; locales?: unknown },
  ): Survey | null {
    const data = ensureSurveyDb()
    const idx = data.surveys.findIndex((item) => item.id === id && item.ownerId === ownerId)
    if (idx < 0) return null
    const normalized = normalizeSurveyQuestions(questions)
    const next: Survey = {
      ...data.surveys[idx],
      updatedAt: Date.now(),
    }
    applySurveyText(next, {
      title: title.trim() ? title : data.surveys[idx].title,
      intro: extra && 'intro' in extra ? extra.intro : data.surveys[idx].intro,
      closing: extra && 'closing' in extra ? extra.closing : data.surveys[idx].closing,
      defaultLanguage: extra && 'defaultLanguage' in extra ? extra.defaultLanguage : data.surveys[idx].defaultLanguage,
      locales: extra && 'locales' in extra ? extra.locales : data.surveys[idx].locales,
      questions: normalized,
    })
    data.surveys[idx] = next
    save(data)
    return data.surveys[idx]
  },
  deleteSurvey(id: string, ownerId: string) {
    const data = ensureSurveyDb()
    const before = data.surveys.length
    data.surveys = data.surveys.filter((item) => !(item.id === id && item.ownerId === ownerId))
    if (data.surveys.length === before) return false
    data.responses = data.responses.filter((item) => !(item.surveyId === id && item.ownerId === ownerId))
    save(data)
    return true
  },
  getPublicSurvey(id: string) {
    const survey = ensureSurveyDb().surveys.find((item) => item.id === id)
    if (!survey) return null
    return {
      id: survey.id,
      title: survey.title,
      intro: survey.intro,
      closing: survey.closing,
      defaultLanguage: survey.defaultLanguage,
      locales: survey.locales,
      questions: survey.questions,
    }
  },
  submitResponse(surveyId: string, rawAnswers: unknown): SurveyResponse {
    const data = ensureSurveyDb()
    const survey = data.surveys.find((item) => item.id === surveyId)
    if (!survey) throw new Error('调查问卷不存在')
    const answers: Record<string, SurveyAnswer> = normalizeSurveyAnswers(survey.questions, rawAnswers)
    const response: SurveyResponse = {
      id: uuid(),
      surveyId: survey.id,
      ownerId: survey.ownerId,
      answers,
      submittedAt: Date.now(),
    }
    data.responses.push(response)
    save(data)
    return response
  },
  listResponses(surveyId: string, ownerId: string) {
    const survey = ensureSurveyDb().surveys.find((item) => item.id === surveyId)
    if (!survey || survey.ownerId !== ownerId) return null
    return ensureSurveyDb()
      .responses.filter((item) => item.surveyId === surveyId && item.ownerId === ownerId)
      .sort((a, b) => b.submittedAt - a.submittedAt)
      .map((item) => ({
        id: item.id,
        surveyId: item.surveyId,
        answers: item.answers,
        submittedAt: item.submittedAt,
      }))
  },
}
