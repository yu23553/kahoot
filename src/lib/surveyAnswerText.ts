import { optionsForQuestion } from './surveyLogic'
import type { SurveyAnswer, SurveyQuestion } from './survey'

export function formatSurveyAnswer(
  question: SurveyQuestion,
  answer: SurveyAnswer | undefined,
  answers: Record<string, SurveyAnswer>,
  emptyLabel: string,
  joiners: { multi: string; order: string } = { multi: '、', order: '；' },
) {
  if (!answer) return emptyLabel
  const options = optionsForQuestion(question, answers)
  if (answer.kind === 'text') return answer.value.trim() || emptyLabel
  if (answer.kind === 'index') return options[answer.value] || emptyLabel
  if (answer.kind === 'indexes') {
    const labels = answer.value.map((idx) => options[idx]).filter(Boolean)
    return labels.length ? labels.join(joiners.multi) : emptyLabel
  }
  if (answer.kind === 'order') {
    const labels = answer.value.map((idx) => options[idx]).filter(Boolean)
    return labels.length ? labels.map((label, i) => `${i + 1}. ${label}`).join(joiners.order) : emptyLabel
  }
  return emptyLabel
}
