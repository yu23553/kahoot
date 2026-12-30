import type { SurveyAnswer, SurveyQuestion, SurveyResponseRecord } from './survey'
import { optionsForQuestion } from './surveyLogic'

export type SurveyOptionShare = {
  index: number
  label: string
  count: number
  percent: number
}

export type SurveyChoiceDistribution = {
  answered: number
  options: SurveyOptionShare[]
}

export type SurveyMatrixRowDistribution = {
  label: string
  answered: number
  options: SurveyOptionShare[]
}

export type SurveyMatrixDistribution = {
  answered: number
  rows: SurveyMatrixRowDistribution[]
}

export type SurveyQuestionDistribution =
  | { kind: 'choice'; data: SurveyChoiceDistribution }
  | { kind: 'multi'; data: SurveyChoiceDistribution }
  | { kind: 'matrix'; data: SurveyMatrixDistribution }

/** 填空没有固定选项；排序是整组名次，没有单一选项分布，这两类不做图。 */
export function canChartSurveyQuestion(question: SurveyQuestion) {
  if (question.type === 'fill' || question.type === 'order') return false
  if (question.type === 'matrix') {
    return (question.rows?.length ?? 0) >= 1 && (question.options?.length ?? 0) >= 2
  }
  if (question.type === 'choice' || question.type === 'scale' || question.type === 'multi') {
    if (question.linkedFrom?.questionId) return true
    return (question.options?.length ?? 0) >= 2
  }
  return false
}

export function formatSharePercent(percent: number) {
  if (!Number.isFinite(percent)) return '0'
  const rounded = Math.round(percent * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

function shareRows(labels: string[], counts: number[], answered: number): SurveyOptionShare[] {
  return labels.map((label, index) => ({
    index,
    label,
    count: counts[index] ?? 0,
    percent: answered > 0 ? ((counts[index] ?? 0) / answered) * 100 : 0,
  }))
}

function rememberLabel(order: string[], counts: Map<string, number>, label: string) {
  const text = label.trim()
  if (!text) return ''
  if (!counts.has(text)) {
    counts.set(text, 0)
    order.push(text)
  }
  return text
}

function tallyLinkedChoice(
  question: SurveyQuestion,
  responses: SurveyResponseRecord[],
  multi: boolean,
): SurveyChoiceDistribution {
  const order: string[] = []
  const counts = new Map<string, number>()
  let answered = 0

  for (const row of responses) {
    const answer: SurveyAnswer | undefined = row.answers[question.id]
    const labels = optionsForQuestion(question, row.answers)
    if (multi) {
      if (answer?.kind !== 'indexes' || answer.value.length === 0) continue
      const picked = new Set<string>()
      for (const idx of answer.value) {
        if (!Number.isInteger(idx) || idx < 0 || idx >= labels.length) continue
        const label = rememberLabel(order, counts, labels[idx] ?? '')
        if (label) picked.add(label)
      }
      if (picked.size === 0) continue
      for (const label of labels) rememberLabel(order, counts, label)
      for (const label of picked) counts.set(label, (counts.get(label) ?? 0) + 1)
      answered += 1
      continue
    }

    if (answer?.kind !== 'index') continue
    if (!Number.isInteger(answer.value) || answer.value < 0 || answer.value >= labels.length) continue
    const chosen = rememberLabel(order, counts, labels[answer.value] ?? '')
    if (!chosen) continue
    for (const label of labels) rememberLabel(order, counts, label)
    counts.set(chosen, (counts.get(chosen) ?? 0) + 1)
    answered += 1
  }

  return {
    answered,
    options: shareRows(
      order,
      order.map((label) => counts.get(label) ?? 0),
      answered,
    ),
  }
}

function tallyFixedChoice(
  question: SurveyQuestion,
  responses: SurveyResponseRecord[],
  multi: boolean,
): SurveyChoiceDistribution {
  const labels = question.options ?? []
  const counts = labels.map(() => 0)
  let answered = 0

  for (const row of responses) {
    const answer: SurveyAnswer | undefined = row.answers[question.id]
    if (multi) {
      if (answer?.kind !== 'indexes' || answer.value.length === 0) continue
      const picked = new Set<number>()
      for (const idx of answer.value) {
        if (!Number.isInteger(idx) || idx < 0 || idx >= labels.length) continue
        picked.add(idx)
      }
      if (picked.size === 0) continue
      for (const idx of picked) counts[idx] += 1
      answered += 1
      continue
    }

    if (answer?.kind !== 'index') continue
    if (!Number.isInteger(answer.value) || answer.value < 0 || answer.value >= labels.length) continue
    counts[answer.value] += 1
    answered += 1
  }

  return { answered, options: shareRows(labels, counts, answered) }
}

function tallyMatrix(question: SurveyQuestion, responses: SurveyResponseRecord[]): SurveyMatrixDistribution {
  const rowLabels = question.rows ?? []
  const colLabels = question.options ?? []
  const counts = rowLabels.map(() => colLabels.map(() => 0))
  const rowAnswered = rowLabels.map(() => 0)
  let answered = 0

  for (const row of responses) {
    const answer: SurveyAnswer | undefined = row.answers[question.id]
    if (answer?.kind !== 'matrix' || answer.value.length !== rowLabels.length) continue
    let complete = true
    for (let ri = 0; ri < rowLabels.length; ri += 1) {
      const idx = answer.value[ri]
      if (!Number.isInteger(idx) || idx < 0 || idx >= colLabels.length) {
        complete = false
        break
      }
    }
    if (!complete) continue
    answered += 1
    for (let ri = 0; ri < rowLabels.length; ri += 1) {
      counts[ri][answer.value[ri]] += 1
      rowAnswered[ri] += 1
    }
  }

  return {
    answered,
    rows: rowLabels.map((label, ri) => ({
      label,
      answered: rowAnswered[ri],
      options: shareRows(colLabels, counts[ri], rowAnswered[ri]),
    })),
  }
}

export function tallySurveyQuestionDistribution(
  question: SurveyQuestion,
  responses: SurveyResponseRecord[],
): SurveyQuestionDistribution | null {
  if (!canChartSurveyQuestion(question)) return null
  const linked = Boolean(question.linkedFrom?.questionId)

  if (question.type === 'choice' || question.type === 'scale') {
    return {
      kind: 'choice',
      data: linked ? tallyLinkedChoice(question, responses, false) : tallyFixedChoice(question, responses, false),
    }
  }
  if (question.type === 'multi') {
    return {
      kind: 'multi',
      data: linked ? tallyLinkedChoice(question, responses, true) : tallyFixedChoice(question, responses, true),
    }
  }
  if (question.type === 'matrix') {
    return { kind: 'matrix', data: tallyMatrix(question, responses) }
  }
  return null
}
