import type { Question, QuizLanguage } from '../types'
import { getApiBase } from './config'
import type { RemoteDrawList } from './draw'
import type {
  PublicSurvey,
  RemoteSurvey,
  SurveyAnswer,
  SurveyLang,
  SurveyLocale,
  SurveyQuestion,
  SurveyResponseRecord,
} from './survey'

export type AuthSession = {
  id: string
  username: string
  token: string
}

export type RemoteQuiz = {
  id: string
  title: string
  questions: Question[]
  languages: QuizLanguage[]
  defaultLanguage: string
  ownerId: string
  createdAt: number
  updatedAt: number
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers)
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const res = await fetch(`${getApiBase()}${path}`, { ...options, headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `请求失败 (${res.status})`)
  }
  return data as T
}

export const api = {
  register(username: string, password: string) {
    return request<AuthSession>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    })
  },
  login(username: string, password: string) {
    return request<AuthSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    })
  },
  me(token: string) {
    return request<{ id: string; username: string }>('/auth/me', {}, token)
  },
  listQuizzes(token: string) {
    return request<RemoteQuiz[]>('/quizzes', {}, token)
  },
  getQuiz(token: string, id: string) {
    return request<RemoteQuiz>(`/quizzes/${id}`, {}, token)
  },
  createQuiz(
    token: string,
    payload: {
      title: string
      questions: RemoteQuiz['questions']
      languages: QuizLanguage[]
      defaultLanguage: string
    },
  ) {
    return request<RemoteQuiz>(
      '/quizzes',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    )
  },
  updateQuiz(
    token: string,
    id: string,
    payload: {
      title: string
      questions: RemoteQuiz['questions']
      languages: QuizLanguage[]
      defaultLanguage: string
    },
  ) {
    return request<RemoteQuiz>(
      `/quizzes/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token,
    )
  },
  deleteQuiz(token: string, id: string) {
    return request<{ ok: boolean }>(`/quizzes/${id}`, { method: 'DELETE' }, token)
  },
  listDrawLists(token: string) {
    return request<RemoteDrawList[]>('/draw-lists', {}, token)
  },
  getDrawList(token: string, id: string) {
    return request<RemoteDrawList>(`/draw-lists/${id}`, {}, token)
  },
  createDrawList(token: string, payload: { title: string; names: string[] }) {
    return request<RemoteDrawList>(
      '/draw-lists',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    )
  },
  updateDrawList(token: string, id: string, payload: { title: string; names: string[] }) {
    return request<RemoteDrawList>(
      `/draw-lists/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token,
    )
  },
  deleteDrawList(token: string, id: string) {
    return request<{ ok: boolean }>(`/draw-lists/${id}`, { method: 'DELETE' }, token)
  },
  listSurveys(token: string) {
    return request<RemoteSurvey[]>('/surveys', {}, token)
  },
  getSurvey(token: string, id: string) {
    return request<RemoteSurvey>(`/surveys/${id}`, {}, token)
  },
  createSurvey(
    token: string,
    payload: {
      title: string
      intro?: string
      closing?: string
      defaultLanguage?: SurveyLang
      locales?: Partial<Record<SurveyLang, SurveyLocale>>
      questions?: SurveyQuestion[]
    },
  ) {
    return request<RemoteSurvey>(
      '/surveys',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    )
  },
  updateSurvey(
    token: string,
    id: string,
    payload: {
      title: string
      intro?: string
      closing?: string
      defaultLanguage?: SurveyLang
      locales?: Partial<Record<SurveyLang, SurveyLocale>>
      questions: SurveyQuestion[]
    },
  ) {
    return request<RemoteSurvey>(
      `/surveys/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token,
    )
  },
  deleteSurvey(token: string, id: string) {
    return request<{ ok: boolean }>(`/surveys/${id}`, { method: 'DELETE' }, token)
  },
  listSurveyResponses(token: string, id: string) {
    return request<SurveyResponseRecord[]>(`/surveys/${id}/responses`, {}, token)
  },
  getPublicSurvey(id: string) {
    return request<PublicSurvey>(`/surveys/public/${id}`)
  },
  submitPublicSurvey(id: string, answers: Record<string, SurveyAnswer>) {
    return request<{ id: string; submittedAt: number }>(`/surveys/public/${id}/responses`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    })
  },
}
