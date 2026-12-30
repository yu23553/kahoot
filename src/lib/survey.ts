export type SurveyQuestionType = 'choice' | 'fill' | 'multi' | 'order' | 'scale' | 'matrix'

export const SURVEY_LANGS = ['zh', 'en', 'th', 'id', 'uz', 'lo'] as const
export type SurveyLang = (typeof SURVEY_LANGS)[number]

export type SurveyShowIf = {
  questionId: string
  optionIndex: number
  optionIndexes?: number[]
}

export type SurveyJumpIf = {
  optionIndex: number
  targetQuestionId: string
}

export type SurveyLinkedFrom = {
  questionId: string
  optionSets: Record<string, string[]>
}

export type SurveyQuestionLocale = {
  text?: string
  options?: string[]
  rows?: string[]
  hint?: string
}

export type SurveyLocale = {
  title?: string
  intro?: string
  closing?: string
  questions?: Record<string, SurveyQuestionLocale>
}

export type SurveyQuestion = {
  id: string
  type: SurveyQuestionType
  text: string
  options?: string[]
  rows?: string[]
  hint?: string
  maxSelect?: number
  exclusiveOptionIndexes?: number[]
  otherOptionIndex?: number
  required?: boolean
  showIf?: SurveyShowIf
  jumpIf?: SurveyJumpIf
  linkedFrom?: SurveyLinkedFrom
}

export type RemoteSurvey = {
  id: string
  ownerId: string
  title: string
  intro?: string
  closing?: string
  defaultLanguage?: SurveyLang
  locales?: Partial<Record<SurveyLang, SurveyLocale>>
  questions: SurveyQuestion[]
  createdAt: number
  updatedAt: number
}

export type PublicSurvey = {
  id: string
  title: string
  intro?: string
  closing?: string
  defaultLanguage?: SurveyLang
  locales?: Partial<Record<SurveyLang, SurveyLocale>>
  questions: SurveyQuestion[]
}

export type SurveyResponseRecord = {
  id: string
  surveyId: string
  answers: Record<string, SurveyAnswer>
  submittedAt: number
}

export type SurveyAnswer =
  | { kind: 'index'; value: number }
  | { kind: 'indexes'; value: number[]; otherText?: string }
  | { kind: 'text'; value: string }
  | { kind: 'order'; value: number[] }
  | { kind: 'matrix'; value: number[] }

export const NEW_SURVEY_ID = 'new'
export const SURVEY_TYPES: SurveyQuestionType[] = ['choice', 'multi', 'fill', 'order', 'scale', 'matrix']
export const SURVEY_OPTION_CAP = 20
export const SURVEY_TITLE_MAX = 120

export function questionNeedsOptions(type: SurveyQuestionType) {
  return type !== 'fill'
}

export function isSurveyLang(value: unknown): value is SurveyLang {
  return typeof value === 'string' && (SURVEY_LANGS as readonly string[]).includes(value)
}

/** HTTP 公网 IP 不是安全上下文，浏览器没有 crypto.randomUUID。 */
function newQuestionId() {
  const webCrypto = globalThis.crypto
  if (webCrypto && typeof webCrypto.randomUUID === 'function') {
    return webCrypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  if (webCrypto && typeof webCrypto.getRandomValues === 'function') {
    webCrypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function isRequired(question: SurveyQuestion) {
  return question.required !== false
}

export function multiMaxSelect(question: SurveyQuestion) {
  const optionCount = question.options?.length ?? 0
  if (typeof question.maxSelect === 'number' && Number.isInteger(question.maxSelect) && question.maxSelect >= 2) {
    return optionCount > 0 ? Math.min(question.maxSelect, optionCount) : question.maxSelect
  }
  return 2
}

export function showIfIndexes(showIf: SurveyShowIf | undefined) {
  if (!showIf) return []
  if (Array.isArray(showIf.optionIndexes) && showIf.optionIndexes.length > 0) return showIf.optionIndexes
  return Number.isInteger(showIf.optionIndex) ? [showIf.optionIndex] : []
}

export function emptyChoiceQuestion(): SurveyQuestion {
  return {
    id: newQuestionId(),
    type: 'choice',
    text: '',
    options: ['', ''],
    required: true,
  }
}

export function emptyFillQuestion(): SurveyQuestion {
  return {
    id: newQuestionId(),
    type: 'fill',
    text: '',
    required: true,
  }
}

export function emptyMultiQuestion(): SurveyQuestion {
  return {
    id: newQuestionId(),
    type: 'multi',
    text: '',
    options: ['', '', ''],
    maxSelect: 2,
    required: true,
  }
}

export function emptyOrderQuestion(): SurveyQuestion {
  return {
    id: newQuestionId(),
    type: 'order',
    text: '',
    options: ['', '', ''],
    required: true,
  }
}

export function emptyScaleQuestion(labels: string[]): SurveyQuestion {
  return {
    id: newQuestionId(),
    type: 'scale',
    text: '',
    options: labels.length >= 2 ? labels : ['', ''],
    required: true,
  }
}

export function emptyMatrixQuestion(labels: string[]): SurveyQuestion {
  return {
    id: newQuestionId(),
    type: 'matrix',
    text: '',
    rows: ['', ''],
    options: labels.length >= 2 ? labels : ['', ''],
    required: true,
  }
}

export function emptyQuestion(type: SurveyQuestionType, scaleLabels: string[]): SurveyQuestion {
  if (type === 'fill') return emptyFillQuestion()
  if (type === 'multi') return emptyMultiQuestion()
  if (type === 'order') return emptyOrderQuestion()
  if (type === 'scale') return emptyScaleQuestion(scaleLabels)
  if (type === 'matrix') return emptyMatrixQuestion(scaleLabels)
  return emptyChoiceQuestion()
}

function copyShowIf(showIf: SurveyShowIf | undefined): SurveyShowIf | undefined {
  if (!showIf?.questionId) return undefined
  const optionIndexes = Array.isArray(showIf.optionIndexes)
    ? showIf.optionIndexes.filter((idx) => Number.isInteger(idx) && idx >= 0)
    : []
  const optionIndex = Number.isInteger(showIf.optionIndex) ? showIf.optionIndex : optionIndexes[0] ?? 0
  return optionIndexes.length > 0
    ? { questionId: showIf.questionId, optionIndex, optionIndexes }
    : { questionId: showIf.questionId, optionIndex }
}

export function hydrateQuestions(questions: SurveyQuestion[], scaleLabels: string[]): SurveyQuestion[] {
  if (!questions.length) return [emptyChoiceQuestion()]
  return questions.map((q) => {
    const type = SURVEY_TYPES.includes(q.type) ? q.type : 'choice'
    const next: SurveyQuestion = {
      id: q.id,
      type,
      text: q.text || '',
      required: q.required !== false,
    }
    if (q.hint) next.hint = q.hint
    const showIf = copyShowIf(q.showIf)
    if (showIf) next.showIf = showIf
    if (q.jumpIf?.targetQuestionId) next.jumpIf = { ...q.jumpIf }
    if (q.linkedFrom?.questionId) {
      next.linkedFrom = {
        questionId: q.linkedFrom.questionId,
        optionSets: { ...(q.linkedFrom.optionSets || {}) },
      }
    }
    if (type === 'fill') return next
    if (type === 'scale') {
      next.options = q.options && q.options.length >= 2 ? [...q.options] : [...scaleLabels]
      return next
    }
    if (type === 'matrix') {
      next.rows = q.rows && q.rows.length >= 1 ? [...q.rows] : ['', '']
      next.options = q.options && q.options.length >= 2 ? [...q.options] : [...scaleLabels]
      return next
    }
    next.options = q.options && q.options.length >= 2 ? [...q.options] : type === 'choice' ? ['', ''] : ['', '', '']
    if (type === 'multi') {
      next.maxSelect = typeof q.maxSelect === 'number' && q.maxSelect >= 2 ? q.maxSelect : 2
      if (Array.isArray(q.exclusiveOptionIndexes) && q.exclusiveOptionIndexes.length) {
        next.exclusiveOptionIndexes = [...q.exclusiveOptionIndexes]
      }
      if (typeof q.otherOptionIndex === 'number' && q.otherOptionIndex >= 0) {
        next.otherOptionIndex = q.otherOptionIndex
      }
    }
    return next
  })
}
