import type { SurveyAnswer, SurveyQuestion, SurveyResponseRecord } from './survey'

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

/** 单选和量表每次只选一项，适合按选项统计占比。关联题的选项会随前一题变化，先不做图。 */
export function canChartSurveyQuestion(question: SurveyQuestion) {
  if (question.type !== 'choice' && question.type !== 'scale') return false
  if (question.linkedFrom?.questionId) return false
  return (question.options?.length ?? 0) >= 2
}

export function formatSharePercent(percent: number) {
  if (!Number.isFinite(percent)) return '0'
  const rounded = Math.round(percent * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

export function tallyChoiceDistribution(
  question: SurveyQuestion,
  responses: SurveyResponseRecord[],
): SurveyChoiceDistribution | null {
  if (!canChartSurveyQuestion(question)) return null
  const labels = question.options ?? []
  const counts = labels.map(() => 0)
  let answered = 0

  for (const row of responses) {
    const answer: SurveyAnswer | undefined = row.answers[question.id]
    if (answer?.kind !== 'index') continue
    if (!Number.isInteger(answer.value) || answer.value < 0 || answer.value >= labels.length) continue
    counts[answer.value] += 1
    answered += 1
  }

  return {
    answered,
    options: labels.map((label, index) => ({
      index,
      label,
      count: counts[index],
      percent: answered > 0 ? (counts[index] / answered) * 100 : 0,
    })),
  }
}
