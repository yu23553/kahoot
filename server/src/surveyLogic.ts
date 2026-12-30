import type { SurveyAnswer, SurveyQuestion, SurveyShowIf } from './surveyTypes.js'
import { SURVEY_FILL_MAX } from './surveyTypes.js'

function isRequired(question: SurveyQuestion) {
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

export function optionsForQuestion(question: SurveyQuestion, answers: Record<string, SurveyAnswer>) {
  if (!question.linkedFrom?.questionId) return question.options ?? []
  const sourceIndex = sourceAnswerIndex(answers[question.linkedFrom.questionId])
  if (sourceIndex === undefined) return question.options ?? []
  const linked = question.linkedFrom.optionSets[String(sourceIndex)]
  return linked && linked.length > 0 ? linked : (question.options ?? [])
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

export function firstVisibleIndex(questions: SurveyQuestion[], answers: Record<string, SurveyAnswer>) {
  return questions.findIndex((question) => isQuestionVisible(question, questions, answers))
}

export function nextVisibleIndex(
  questions: SurveyQuestion[],
  answers: Record<string, SurveyAnswer>,
  fromIndex: number,
) {
  const current = questions[fromIndex]
  let start = fromIndex + 1
  if (current?.jumpIf && answerMatchesOption(current, answers[current.id], current.jumpIf.optionIndex)) {
    const target = questions.findIndex((item) => item.id === current.jumpIf?.targetQuestionId)
    if (target > fromIndex) start = target
  }
  for (let i = start; i < questions.length; i += 1) {
    if (isQuestionVisible(questions[i], questions, answers)) return i
  }
  return -1
}

function asIndex(value: unknown) {
  const n = Number(value)
  return Number.isInteger(n) ? n : NaN
}

export function parseSurveyAnswer(raw: unknown): SurveyAnswer | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  if (row.kind === 'index') {
    const value = asIndex(row.value)
    if (!Number.isInteger(value) || value < 0) return null
    return { kind: 'index', value }
  }
  if (row.kind === 'indexes') {
    if (!Array.isArray(row.value)) return null
    const value = row.value.map(asIndex)
    if (value.some((idx) => !Number.isInteger(idx) || idx < 0)) return null
    if (new Set(value).size !== value.length) return null
    const answer: SurveyAnswer = { kind: 'indexes', value }
    if (typeof row.otherText === 'string' && row.otherText.trim()) {
      answer.otherText = row.otherText.trim().slice(0, SURVEY_FILL_MAX)
    }
    return answer
  }
  if (row.kind === 'text') {
    return { kind: 'text', value: String(row.value ?? '').slice(0, SURVEY_FILL_MAX) }
  }
  if (row.kind === 'order') {
    if (!Array.isArray(row.value)) return null
    const value = row.value.map(asIndex)
    if (value.some((idx) => !Number.isInteger(idx) || idx < 0)) return null
    return { kind: 'order', value }
  }
  if (row.kind === 'matrix') {
    if (!Array.isArray(row.value)) return null
    const value = row.value.map(asIndex)
    if (value.some((idx) => !Number.isInteger(idx) || idx < 0)) return null
    return { kind: 'matrix', value }
  }
  return null
}

function answersMatchKind(question: SurveyQuestion, answer: SurveyAnswer) {
  if (question.type === 'fill') return answer.kind === 'text'
  if (question.type === 'multi') return answer.kind === 'indexes'
  if (question.type === 'order') return answer.kind === 'order'
  if (question.type === 'matrix') return answer.kind === 'matrix'
  return answer.kind === 'index'
}

/** 只保留跳题和显示条件走到的题目；必答未完成则拒绝整份答卷。 */
export function normalizeSurveyAnswers(
  questions: SurveyQuestion[],
  raw: unknown,
): Record<string, SurveyAnswer> {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const parsed: Record<string, SurveyAnswer> = {}
  for (const question of questions) {
    if (!(question.id in source)) continue
    const answer = parseSurveyAnswer(source[question.id])
    if (!answer) throw new Error('答卷格式无效')
    parsed[question.id] = answer
  }

  const kept: Record<string, SurveyAnswer> = {}
  let index = firstVisibleIndex(questions, parsed)
  while (index >= 0) {
    const question = questions[index]
    const options = optionsForQuestion(question, parsed)
    const answer = parsed[question.id]
    if (answer && !answersMatchKind(question, answer)) throw new Error('答卷格式无效')
    if (answer && question.type === 'multi' && answer.kind === 'indexes') {
      const max = multiMaxSelect(question)
      if (answer.value.length > max) throw new Error('多选题超过可选上限')
    }
    if (isRequired(question) && !isAnswerComplete(question, answer, options)) {
      throw new Error('请完成全部必答题')
    }
    if (answer && isAnswerComplete(question, answer, options)) {
      if (answer.kind === 'text') kept[question.id] = { kind: 'text', value: answer.value.trim() }
      else if (answer.kind === 'indexes') {
        const keptAnswer: SurveyAnswer = { kind: 'indexes', value: answer.value }
        if (answer.otherText) keptAnswer.otherText = answer.otherText
        kept[question.id] = keptAnswer
      } else kept[question.id] = answer
    } else if (answer && !isRequired(question) && !isAnswerComplete(question, answer, options)) {
      // 选答题可以空着，不完整的选答丢弃
    } else if (answer) {
      throw new Error('答卷选项无效')
    }
    index = nextVisibleIndex(questions, parsed, index)
  }
  return kept
}
