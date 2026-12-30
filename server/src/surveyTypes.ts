export type SurveyQuestionType = 'choice' | 'fill' | 'multi' | 'order' | 'scale' | 'matrix'

export const SURVEY_LANGS = ['zh', 'en', 'th', 'id', 'uz', 'lo'] as const
export type SurveyLang = (typeof SURVEY_LANGS)[number]

export type SurveyShowIf = {
  questionId: string
  /** 兼容旧数据：只匹配一个选项 */
  optionIndex: number
  /** 任一选项命中即显示；缺省时退回 optionIndex */
  optionIndexes?: number[]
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
  /** 单选、多选、排序、量表的选项；矩阵题为列选项；填空题不保存选项 */
  options?: string[]
  /** 矩阵题的行 */
  rows?: string[]
  /** 题目下方的补充说明，例如联系方式用途 */
  hint?: string
  /**
   * 多选题最多可选几项。
   * 旧问卷缺省仍为 2；大于 3 时表示文档未限制上限，最多可选到该数字。
   */
  maxSelect?: number
  /** 多选题中与其他选项互斥的选项下标，例如「暂无」 */
  exclusiveOptionIndexes?: number[]
  /** 选中后需要补充说明的选项下标，例如「其他（请说明）」 */
  otherOptionIndex?: number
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
  intro?: string
  closing?: string
  defaultLanguage?: SurveyLang
  locales?: Partial<Record<SurveyLang, SurveyLocale>>
  questions: SurveyQuestion[]
  createdAt: number
  updatedAt: number
}

export type SurveyAnswer =
  | { kind: 'index'; value: number }
  | { kind: 'indexes'; value: number[]; otherText?: string }
  | { kind: 'text'; value: string }
  | { kind: 'order'; value: number[] }
  | { kind: 'matrix'; value: number[] }

/** 答卷归属调查文件的主持人账号；公开填写接口不返回 ownerId。 */
export type SurveyResponse = {
  id: string
  surveyId: string
  ownerId: string
  answers: Record<string, SurveyAnswer>
  submittedAt: number
}

export const SURVEY_TITLE_MAX = 120
export const SURVEY_INTRO_MAX = 2000
export const SURVEY_QUESTION_MAX = 50
export const SURVEY_TEXT_MAX = 800
export const SURVEY_OPTION_MAX = 200
export const SURVEY_OPTION_MIN = 2
export const SURVEY_OPTION_CAP = 20
export const SURVEY_ROW_MIN = 1
export const SURVEY_ROW_CAP = 20
export const SURVEY_FILL_MAX = 2000
export const SURVEY_TYPES: SurveyQuestionType[] = ['choice', 'fill', 'multi', 'order', 'scale', 'matrix']

export function isSurveyLang(value: unknown): value is SurveyLang {
  return typeof value === 'string' && (SURVEY_LANGS as readonly string[]).includes(value)
}
