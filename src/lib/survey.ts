export type SurveyQuestionType = 'choice' | 'fill'

export type SurveyQuestion = {
  id: string
  type: SurveyQuestionType
  text: string
  options?: string[]
}

export type RemoteSurvey = {
  id: string
  ownerId: string
  title: string
  questions: SurveyQuestion[]
  createdAt: number
  updatedAt: number
}

export const NEW_SURVEY_ID = 'new'

type PendingSurveyCreate = {
  promise: Promise<RemoteSurvey>
  result?: RemoteSurvey
}

let pendingSurveyCreate: PendingSurveyCreate | null = null

/** 进入新建编辑页后后台新增调查文件；StrictMode 重挂载时复用同一次请求。 */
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

export function emptyChoiceQuestion(): SurveyQuestion {
  return {
    id: crypto.randomUUID(),
    type: 'choice',
    text: '',
    options: ['', ''],
  }
}

export function emptyFillQuestion(): SurveyQuestion {
  return {
    id: crypto.randomUUID(),
    type: 'fill',
    text: '',
  }
}
