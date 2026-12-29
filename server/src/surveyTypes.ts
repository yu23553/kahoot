export type SurveyQuestionType = 'choice' | 'fill'

export type SurveyQuestion = {
  id: string
  type: SurveyQuestionType
  text: string
  /** 单选题选项；填空题不保存选项 */
  options?: string[]
}

export type Survey = {
  id: string
  ownerId: string
  title: string
  questions: SurveyQuestion[]
  createdAt: number
  updatedAt: number
}

export const SURVEY_TITLE_MAX = 80
export const SURVEY_QUESTION_MAX = 50
export const SURVEY_TEXT_MAX = 500
export const SURVEY_OPTION_MAX = 200
export const SURVEY_OPTION_MIN = 2
export const SURVEY_OPTION_CAP = 8
