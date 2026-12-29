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
  /** 前一题选项下标 -> 本题显示的选项 */
  optionSets: Record<string, string[]>
}

export type SurveyQuestion = {
  id: string
  type: SurveyQuestionType
  text: string
  /** 单选、多选、排序、量表的选项；填空题不保存选项 */
  options?: string[]
  /** 多选题最多可选几项，只能是 2 或 3 */
  maxSelect?: 2 | 3
  /** 缺省视为必答 */
  required?: boolean
  showIf?: SurveyShowIf
  jumpIf?: SurveyJumpIf
  linkedFrom?: SurveyLinkedFrom
}

export type Survey = {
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

/** 答卷归属调查文件的主持人账号；公开填写接口不返回 ownerId。 */
export type SurveyResponse = {
  id: string
  surveyId: string
  ownerId: string
  answers: Record<string, SurveyAnswer>
  submittedAt: number
}

export const SURVEY_TITLE_MAX = 80
export const SURVEY_QUESTION_MAX = 50
export const SURVEY_TEXT_MAX = 500
export const SURVEY_OPTION_MAX = 200
export const SURVEY_OPTION_MIN = 2
export const SURVEY_OPTION_CAP = 8
export const SURVEY_FILL_MAX = 2000
export const SURVEY_TYPES: SurveyQuestionType[] = ['choice', 'fill', 'multi', 'order', 'scale']
