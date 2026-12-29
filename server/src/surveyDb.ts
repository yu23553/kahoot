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
  type Survey,
  type SurveyQuestion,
  type SurveyQuestionType,
} from './surveyTypes.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = join(__dirname, '..', 'data')
/** 调查文件单独存放，读写时不改 db.json 里的测验、用户和题目，也不改 draw.json */
const SURVEY_FILE = join(DATA_DIR, 'survey.json')

type SurveyDbShape = {
  surveys: Survey[]
}

function emptySurveyDb(): SurveyDbShape {
  return { surveys: [] }
}

function ensureSurveyDb(): SurveyDbShape {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })
  if (!existsSync(SURVEY_FILE)) {
    const db = emptySurveyDb()
    writeFileSync(SURVEY_FILE, JSON.stringify(db, null, 2))
    return db
  }
  const parsed = JSON.parse(readFileSync(SURVEY_FILE, 'utf-8')) as Partial<SurveyDbShape>
  return { surveys: Array.isArray(parsed.surveys) ? parsed.surveys : [] }
}

function save(db: SurveyDbShape) {
  writeFileSync(SURVEY_FILE, JSON.stringify(db, null, 2))
}

function normalizeTitle(title: string) {
  return title.trim().slice(0, SURVEY_TITLE_MAX)
}

function asType(value: unknown): SurveyQuestionType {
  return value === 'fill' ? 'fill' : 'choice'
}

function clip(value: unknown, max: number) {
  return String(value ?? '').trim().slice(0, max)
}

function normalizeOptions(raw: unknown): string[] {
  const items = Array.isArray(raw) ? raw : []
  const options = items.map((item) => clip(item, SURVEY_OPTION_MAX)).slice(0, SURVEY_OPTION_CAP)
  while (options.length < SURVEY_OPTION_MIN) options.push('')
  return options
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
    }
    if (type === 'choice') question.options = normalizeOptions(row.options)
    return question
  })
}

export function validateSurveyQuestions(questions: SurveyQuestion[]) {
  for (const question of questions) {
    if (!question.text) throw new Error('请填写每一道题目')
    if (question.type === 'choice') {
      const options = question.options ?? []
      if (options.length < SURVEY_OPTION_MIN || options.some((opt) => !opt)) {
        throw new Error('单选题至少需要两个选项')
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
    save(data)
    return data.surveys.length < before
  },
}
