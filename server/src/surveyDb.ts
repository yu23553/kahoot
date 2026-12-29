import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { v4 as uuid } from 'uuid'
import {
  SURVEY_OPTION_CAP,
  SURVEY_OPTION_MAX,
  SURVEY_OPTION_MIN,
  SURVEY_QUESTION_MAX,
  SURVEY_TEXT_MAX,
  SURVEY_TITLE_MAX,
  SURVEY_TYPES,
  type Survey,
  type SurveyAnswer,
  type SurveyJumpIf,
  type SurveyLinkedFrom,
  type SurveyQuestion,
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

function normalizeOptions(raw: unknown, min = SURVEY_OPTION_MIN): string[] {
  const items = Array.isArray(raw) ? raw : []
  const options = items.map((item) => clip(item, SURVEY_OPTION_MAX)).slice(0, SURVEY_OPTION_CAP)
  while (options.length < min) options.push('')
  return options
}

function needsOptions(type: SurveyQuestionType) {
  return type !== 'fill'
}

function normalizeShowIf(raw: unknown): SurveyShowIf | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const questionId = clip(row.questionId, 80)
  const optionIndex = asIndex(row.optionIndex)
  if (!questionId || optionIndex < 0) return undefined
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
    if (needsOptions(type)) question.options = normalizeOptions(row.options)
    if (type === 'multi') question.maxSelect = row.maxSelect === 3 ? 3 : 2
    const showIf = normalizeShowIf(row.showIf)
    const jumpIf = normalizeJumpIf(row.jumpIf)
    const linkedFrom = normalizeLinkedFrom(row.linkedFrom)
    if (showIf) question.showIf = showIf
    if (jumpIf) question.jumpIf = jumpIf
    if (linkedFrom) question.linkedFrom = linkedFrom
    return question
  })
}

function questionIndexById(questions: SurveyQuestion[], id: string) {
  return questions.findIndex((item) => item.id === id)
}

export function validateSurveyQuestions(questions: SurveyQuestion[]) {
  for (const [index, question] of questions.entries()) {
    if (!question.text) throw new Error('请填写每一道题目')
    if (needsOptions(question.type)) {
      const options = question.options ?? []
      if (options.length < SURVEY_OPTION_MIN || options.some((opt) => !opt)) {
        throw new Error('请为选择题、排序题和量表题填写至少两个选项')
      }
    }
    if (question.type === 'multi' && question.maxSelect !== 2 && question.maxSelect !== 3) {
      throw new Error('多选题最多只能选 2 项或 3 项')
    }
    if (question.showIf) {
      const sourceIndex = questionIndexById(questions, question.showIf.questionId)
      if (sourceIndex < 0 || sourceIndex >= index) throw new Error('显示条件必须引用前面的题目')
      const source = questions[sourceIndex]
      if (source.type === 'fill' || source.type === 'order') {
        throw new Error('显示条件只能根据单选、多选或量表题')
      }
      if (question.showIf.optionIndex >= (source.options?.length ?? 0)) {
        throw new Error('显示条件的选项无效')
      }
    }
    if (question.jumpIf) {
      if (question.type === 'fill' || question.type === 'order') {
        throw new Error('跳题只能设在单选、多选或量表题上')
      }
      if (question.jumpIf.optionIndex >= (question.options?.length ?? 0)) {
        throw new Error('跳题选项无效')
      }
      const targetIndex = questionIndexById(questions, question.jumpIf.targetQuestionId)
      if (targetIndex <= index) throw new Error('跳题目标必须是后面的题目')
    }
    if (question.linkedFrom) {
      if (!needsOptions(question.type)) throw new Error('关联选项只能用在带选项的题目上')
      const sourceIndex = questionIndexById(questions, question.linkedFrom.questionId)
      if (sourceIndex < 0 || sourceIndex >= index) throw new Error('关联题必须引用前面的题目')
      const source = questions[sourceIndex]
      if (source.type === 'fill' || source.type === 'order') {
        throw new Error('关联题只能根据单选、多选或量表题')
      }
    }
  }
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
  createSurvey(ownerId: string, title: string, questions: unknown): Survey {
    const data = ensureSurveyDb()
    const now = Date.now()
    const survey: Survey = {
      id: uuid(),
      ownerId,
      title: normalizeTitle(title) || '调查文件',
      questions: normalizeSurveyQuestions(questions),
      createdAt: now,
      updatedAt: now,
    }
    data.surveys.push(survey)
    save(data)
    return survey
  },
  updateSurvey(id: string, ownerId: string, title: string, questions: unknown): Survey | null {
    const data = ensureSurveyDb()
    const idx = data.surveys.findIndex((item) => item.id === id && item.ownerId === ownerId)
    if (idx < 0) return null
    data.surveys[idx] = {
      ...data.surveys[idx],
      title: normalizeTitle(title) || data.surveys[idx].title,
      questions: normalizeSurveyQuestions(questions),
      updatedAt: Date.now(),
    }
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
      questions: survey.questions,
    }
  },
  submitResponse(surveyId: string, rawAnswers: unknown): SurveyResponse {
    const data = ensureSurveyDb()
    const survey = data.surveys.find((item) => item.id === surveyId)
    if (!survey) throw new Error('调查文件不存在')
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
