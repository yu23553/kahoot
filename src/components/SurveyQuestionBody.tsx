import { multiMaxSelect, type SurveyAnswer, type SurveyQuestion } from '../lib/survey'
import { toggleMultiIndex } from '../lib/surveyLogic'

type TFn = (key: string, params?: Record<string, string | number>) => string

type Props = {
  question: SurveyQuestion
  options: string[]
  answer: SurveyAnswer | undefined
  t: TFn
  onChange: (answer: SurveyAnswer) => void
  onLimit?: (max: number) => void
}

export function SurveyQuestionBody({ question, options, answer, t, onChange, onLimit }: Props) {
  const rows = question.rows ?? []

  return (
    <>
      <p className="text-lg font-black">{question.text}</p>
      {question.hint && <p className="text-sm font-bold text-kahoot-purple/70">{question.hint}</p>}

      {(question.type === 'choice' || question.type === 'scale') && (
        <div className="space-y-2">
          {options.map((opt, oi) => (
            <label key={oi} className="flex items-center gap-2 rounded-xl border-2 border-kahoot-purple/10 px-3 py-2 font-bold">
              <input
                type="radio"
                name={`q-${question.id}`}
                checked={answer?.kind === 'index' && answer.value === oi}
                onChange={() => onChange({ kind: 'index', value: oi })}
              />
              {opt}
            </label>
          ))}
        </div>
      )}

      {question.type === 'multi' && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-kahoot-purple/60">
            {multiMaxSelect(question) >= options.length
              ? t('survey.multiHintAll')
              : t('survey.multiHint', { n: multiMaxSelect(question) })}
          </p>
          {options.map((opt, oi) => {
            const selected = answer?.kind === 'indexes' ? answer.value : []
            const checked = selected.includes(oi)
            const max = multiMaxSelect(question)
            return (
              <label key={oi} className="flex items-center gap-2 rounded-xl border-2 border-kahoot-purple/10 px-3 py-2 font-bold">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    const next = toggleMultiIndex(question, selected, oi)
                    if (next.length > max) {
                      onLimit?.(max)
                      return
                    }
                    const otherText = answer?.kind === 'indexes' ? answer.otherText : undefined
                    onChange(
                      typeof question.otherOptionIndex === 'number' && next.includes(question.otherOptionIndex)
                        ? { kind: 'indexes', value: next, otherText }
                        : { kind: 'indexes', value: next },
                    )
                  }}
                />
                {opt}
              </label>
            )
          })}
          {typeof question.otherOptionIndex === 'number' &&
            answer?.kind === 'indexes' &&
            answer.value.includes(question.otherOptionIndex) && (
              <textarea
                value={answer.otherText ?? ''}
                onChange={(e) => onChange({ kind: 'indexes', value: answer.value, otherText: e.target.value })}
                placeholder={t('survey.otherSpecify')}
                rows={2}
                className="w-full rounded-xl border-2 border-kahoot-purple/15 px-3 py-2 font-bold outline-none"
              />
            )}
        </div>
      )}

      {question.type === 'fill' && (
        <textarea
          value={answer?.kind === 'text' ? answer.value : ''}
          onChange={(e) => onChange({ kind: 'text', value: e.target.value })}
          rows={3}
          className="w-full rounded-xl border-2 border-kahoot-purple/15 px-3 py-2 font-bold outline-none"
        />
      )}

      {question.type === 'matrix' && (
        <div className="space-y-3">
          <p className="text-xs font-bold text-kahoot-purple/60">{t('survey.matrixHint')}</p>
          {rows.map((row, ri) => {
            const current = answer?.kind === 'matrix' ? answer.value[ri] : undefined
            return (
              <div key={ri} className="space-y-2 rounded-xl border-2 border-kahoot-purple/10 p-3">
                <p className="font-black">{row}</p>
                <div className="space-y-1">
                  {options.map((opt, oi) => (
                    <label key={oi} className="flex items-center gap-2 text-sm font-bold">
                      <input
                        type="radio"
                        name={`q-${question.id}-r-${ri}`}
                        checked={current === oi}
                        onChange={() => {
                          const next = rows.map((_, index) =>
                            answer?.kind === 'matrix' && Number.isInteger(answer.value[index]) ? answer.value[index] : -1,
                          )
                          next[ri] = oi
                          onChange({ kind: 'matrix', value: next })
                        }}
                      />
                      {opt}
                    </label>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {question.type === 'order' && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-kahoot-purple/60">{t('survey.orderHint')}</p>
          {(answer?.kind === 'order' ? answer.value : options.map((_, i) => i)).map((optIndex, rank) => (
            <div key={`${optIndex}-${rank}`} className="flex items-center gap-2 rounded-xl border-2 border-kahoot-purple/10 px-3 py-2">
              <span className="w-6 font-black">{rank + 1}</span>
              <span className="flex-1 font-bold">{options[optIndex]}</span>
              <button
                type="button"
                disabled={rank === 0}
                onClick={() => {
                  const order = [...(answer?.kind === 'order' ? answer.value : options.map((_, i) => i))]
                  ;[order[rank - 1], order[rank]] = [order[rank], order[rank - 1]]
                  onChange({ kind: 'order', value: order })
                }}
                className="rounded-lg border-2 border-kahoot-purple/15 px-2 py-1 text-sm font-bold disabled:opacity-40"
              >
                ↑
              </button>
              <button
                type="button"
                disabled={rank >= options.length - 1}
                onClick={() => {
                  const order = [...(answer?.kind === 'order' ? answer.value : options.map((_, i) => i))]
                  ;[order[rank + 1], order[rank]] = [order[rank], order[rank + 1]]
                  onChange({ kind: 'order', value: order })
                }}
                className="rounded-lg border-2 border-kahoot-purple/15 px-2 py-1 text-sm font-bold disabled:opacity-40"
              >
                ↓
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
