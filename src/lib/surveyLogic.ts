import {
  isRequired,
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
  return answerMatchesOption(source, answers[source.id], question.showIf.optionIndex)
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
    const max = question.maxSelect === 3 ? 3 : 2
    return answer.value.length <= max && answer.value.every((idx) => idx >= 0 && idx < options.length)
  }
  if (question.type === 'order') {
    if (answer?.kind !== 'order' || answer.value.length !== options.length) return false
    const seen = new Set(answer.value)
    return seen.size === options.length && answer.value.every((idx) => idx >= 0 && idx < options.length)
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
