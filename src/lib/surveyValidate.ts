import { questionNeedsOptions, showIfIndexes, type SurveyQuestion, type SurveyQuestionType } from './survey'

function canDriveLogic(type: SurveyQuestionType) {
  return type === 'choice' || type === 'multi' || type === 'scale'
}

function questionIndexById(questions: SurveyQuestion[], id: string) {
  return questions.findIndex((item) => item.id === id)
}

/** 保存前按服务端同一套规则检查。返回翻译键，通过则返回空。 */
export function surveyDraftErrorKey(title: string, questions: SurveyQuestion[]): string | null {
  if (!title.trim()) return 'survey.needTitle'

  for (const [index, question] of questions.entries()) {
    if (!question.text.trim()) return 'survey.needEveryQuestion'
    if (question.type === 'matrix') {
      const rows = (question.rows ?? []).map((item) => item.trim())
      if (rows.length < 1 || rows.some((item) => !item)) return 'survey.needMatrixRows'
      const options = (question.options ?? []).map((item) => item.trim())
      if (options.length < 2 || options.some((item) => !item)) return 'survey.needOptions'
    } else if (questionNeedsOptions(question.type)) {
      const options = (question.options ?? []).map((item) => item.trim())
      if (options.length < 2 || options.some((item) => !item)) return 'survey.needOptions'
    }
    if (question.type === 'multi') {
      const max = question.maxSelect ?? 2
      const optionCount = question.options?.length ?? 0
      if (!Number.isInteger(max) || max < 2 || max > Math.max(optionCount, 2)) return 'survey.multiMaxInvalid'
    }
    if (question.showIf) {
      const sourceIndex = questionIndexById(questions, question.showIf.questionId)
      if (sourceIndex < 0 || sourceIndex >= index) return 'survey.showIfMustEarlier'
      const source = questions[sourceIndex]
      if (!canDriveLogic(source.type)) return 'survey.showIfSourceType'
      const indexes = showIfIndexes(question.showIf)
      if (!indexes.length || indexes.some((optionIndex) => optionIndex >= (source.options?.length ?? 0))) {
        return 'survey.showIfBadOption'
      }
    }
    if (question.jumpIf) {
      if (!canDriveLogic(question.type)) return 'survey.jumpOnlyChoice'
      if (question.jumpIf.optionIndex >= (question.options?.length ?? 0)) return 'survey.jumpBadOption'
      const targetIndex = questionIndexById(questions, question.jumpIf.targetQuestionId)
      if (targetIndex <= index) return 'survey.jumpTargetLater'
    }
    if (question.linkedFrom) {
      if (!questionNeedsOptions(question.type) || question.type === 'matrix') return 'survey.linkedNeedOptions'
      const sourceIndex = questionIndexById(questions, question.linkedFrom.questionId)
      if (sourceIndex < 0 || sourceIndex >= index) return 'survey.linkedMustEarlier'
      const source = questions[sourceIndex]
      if (!canDriveLogic(source.type)) return 'survey.linkedSourceType'
    }
  }

  return null
}
