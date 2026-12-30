import {
  isRequired,
  multiMaxSelect,
  showIfIndexes,
  type SurveyAnswer,
  type SurveyQuestion,
} from './survey'

export function sourceAnswerIndex(answer: SurveyAnswer | undefined): number | undefined {
  if (!answer) return undefined
  if (answer.kind === 'index') return answer.value
  if (answer.kind === 'indexes' && answer.value.length > 0) return answer.value[0]
  return undefined
}

export function answerMatchesOption(
  question: SurveyQuestion,
  answer: SurveyAnswer | undefined,
  optionIndex: number,
) {
  if (!answer) return false
  if (question.type === 'multi' && answer.kind === 'indexes') {
    return answer.value.includes(optionIndex)
  }
  if ((question.type === 'choice' || question.type === 'scale') && answer.kind === 'index') {
    return answer.value === optionIndex
  }
  return false
}

export function isQuestionVisible(
  question: SurveyQuestion,
  questions: SurveyQuestion[],
  answers: Record<string, SurveyAnswer>,
) {
  if (!question.showIf?.questionId) return true
  const source = questions.find((item) => item.id === question.showIf?.questionId)
  if (!source) return false
  return showIfIndexes(question.showIf).some((optionIndex) =>
    answerMatchesOption(source, answers[source.id], optionIndex),
  )
}

export function optionsForQuestion(
  question: SurveyQuestion,
  answers: Record<string, SurveyAnswer>,
) {
  if (!question.linkedFrom?.questionId) return question.options ?? []
  const sourceIndex = sourceAnswerIndex(answers[question.linkedFrom.questionId])
  if (sourceIndex === undefined) return question.options ?? []
  const linked = question.linkedFrom.optionSets[String(sourceIndex)]
  return linked && linked.length > 0 ? linked : question.options ?? []
}

function exclusiveConflict(question: SurveyQuestion, indexes: number[]) {
  const exclusive = new Set(question.exclusiveOptionIndexes ?? [])
  if (!exclusive.size) return false
  const pickedExclusive = indexes.filter((idx) => exclusive.has(idx))
  return pickedExclusive.length > 0 && indexes.length > 1
}

export function isAnswerComplete(
  question: SurveyQuestion,
  answer: SurveyAnswer | undefined,
  options: string[],
) {
  if (question.type === 'fill') {
    return answer?.kind === 'text' && Boolean(answer.value.trim())
  }
  if (question.type === 'choice' || question.type === 'scale') {
    return answer?.kind === 'index' && answer.value >= 0 && answer.value < options.length
  }
  if (question.type === 'multi') {
    if (answer?.kind !== 'indexes' || answer.value.length === 0) return false
    const max = multiMaxSelect(question)
    if (answer.value.length > max) return false
    if (!answer.value.every((idx) => idx >= 0 && idx < options.length)) return false
    if (exclusiveConflict(question, answer.value)) return false
    if (
      typeof question.otherOptionIndex === 'number' &&
      answer.value.includes(question.otherOptionIndex) &&
      !String(answer.otherText ?? '').trim()
    ) {
      return false
    }
    return true
  }
  if (question.type === 'order') {
    if (answer?.kind !== 'order' || answer.value.length !== options.length) return false
    const seen = new Set(answer.value)
    return seen.size === options.length && answer.value.every((idx) => idx >= 0 && idx < options.length)
  }
  if (question.type === 'matrix') {
    const rows = question.rows ?? []
    if (answer?.kind !== 'matrix' || answer.value.length !== rows.length || rows.length === 0) return false
    return answer.value.every((idx) => Number.isInteger(idx) && idx >= 0 && idx < options.length)
  }
  return false
}

export function requiredBlocked(
  question: SurveyQuestion,
  answer: SurveyAnswer | undefined,
  options: string[],
) {
  return isRequired(question) && !isAnswerComplete(question, answer, options)
}

export function firstVisibleIndex(
  questions: SurveyQuestion[],
  answers: Record<string, SurveyAnswer>,
) {
  return questions.findIndex((question) => isQuestionVisible(question, questions, answers))
}

export function nextVisibleIndex(
  questions: SurveyQuestion[],
  answers: Record<string, SurveyAnswer>,
  fromIndex: number,
) {
  const current = questions[fromIndex]
  let start = fromIndex + 1
  if (
    current?.jumpIf &&
    answerMatchesOption(current, answers[current.id], current.jumpIf.optionIndex)
  ) {
    const target = questions.findIndex((item) => item.id === current.jumpIf?.targetQuestionId)
    if (target > fromIndex) start = target
  }
  for (let i = start; i < questions.length; i += 1) {
    if (isQuestionVisible(questions[i], questions, answers)) return i
  }
  return -1
}

export function toggleMultiIndex(
  question: SurveyQuestion,
  selected: number[],
  optionIndex: number,
) {
  const exclusive = new Set(question.exclusiveOptionIndexes ?? [])
  const checked = selected.includes(optionIndex)
  if (checked) return selected.filter((item) => item !== optionIndex)
  if (exclusive.has(optionIndex)) return [optionIndex]
  return [...selected.filter((item) => !exclusive.has(item)), optionIndex]
}
