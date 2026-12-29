export type SurveyQuestionType = 'choice' | 'fill' | 'multi' | 'order' | 'scale'

export type SurveyShowIf = {
  questionId: string
  optionIndex: number
}

export type SurveyJumpIf = {
  optionIndex: number
  targetQuestionId: string
}

export type SurveyLinkedFrom = {
  questionId: string
  optionSets: Record<string, string[]>
}

export type SurveyQuestion = {
  id: string
  type: SurveyQuestionType
  text: string
  options?: string[]
  maxSelect?: 2 | 3
  required?: boolean
  showIf?: SurveyShowIf
  jumpIf?: SurveyJumpIf
  linkedFrom?: SurveyLinkedFrom
}

export type RemoteSurvey = {
  id: string
  ownerId: string
  title: string
  questions: SurveyQuestion[]
  createdAt: number
  updatedAt: number
}

export type SurveyAnswer =
  | { kind: 'index'; value: number }
  | { kind: 'indexes'; value: number[] }
  | { kind: 'text'; value: string }
  | { kind: 'order'; value: number[] }

export const NEW_SURVEY_ID = 'new'
export const SURVEY_TYPES: SurveyQuestionType[] = ['choice', 'multi', 'fill', 'order', 'scale']

type PendingSurveyCreate = {
  promise: Promise<RemoteSurvey>
  result?: RemoteSurvey
}

let pendingSurveyCreate: PendingSurveyCreate | null = null

export function beginCreateSurvey(create: () => Promise<RemoteSurvey>): Promise<RemoteSurvey> {
  if (!pendingSurveyCreate) {
    const slot: PendingSurveyCreate = {
      promise: create().then((item) => {
        if (pendingSurveyCreate === slot) slot.result = item
        return item
      }),
    }
    pendingSurveyCreate = slot
  }
  return pendingSurveyCreate.promise
}

export function peekCreatedSurvey() {
  return pendingSurveyCreate?.result ?? null
}

export function releasePendingSurveyCreate() {
  pendingSurveyCreate = null
}

export function questionNeedsOptions(type: SurveyQuestionType) {
  return type !== 'fill'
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

export function emptyQuestion(type: SurveyQuestionType, scaleLabels: string[]): SurveyQuestion {
  if (type === 'fill') return emptyFillQuestion()
  if (type === 'multi') return emptyMultiQuestion()
  if (type === 'order') return emptyOrderQuestion()
  if (type === 'scale') return emptyScaleQuestion(scaleLabels)
  return emptyChoiceQuestion()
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
    if (q.showIf?.questionId) next.showIf = { ...q.showIf }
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
    next.options = q.options && q.options.length >= 2 ? [...q.options] : type === 'choice' ? ['', ''] : ['', '', '']
    if (type === 'multi') next.maxSelect = q.maxSelect === 3 ? 3 : 2
    return next
  })
}
