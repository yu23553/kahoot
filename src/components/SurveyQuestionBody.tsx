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

const optionClass =
  'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 border-kahoot-purple/20 px-4 py-3 text-base font-bold text-kahoot-purple sm:min-h-0 sm:gap-2 sm:border-kahoot-purple/10 sm:px-3 sm:py-2'
const hintClass = 'text-sm font-bold text-kahoot-purple/80 sm:text-xs sm:text-kahoot-purple/60'
const inputClass = 'h-5 w-5 shrink-0 accent-kahoot-purple sm:h-4 sm:w-4'

export function SurveyQuestionBody({ question, options, answer, t, onChange, onLimit }: Props) {
  const rows = question.rows ?? []

  return (
    <>
      <p className="text-xl font-black leading-snug sm:text-lg">{question.text}</p>
      {question.hint && <p className="text-base font-bold text-kahoot-purple/80 sm:text-sm sm:text-kahoot-purple/70">{question.hint}</p>}

      {(question.type === 'choice' || question.type === 'scale') && (
        <div className="space-y-3 sm:space-y-2">
          {options.map((opt, oi) => (
            <label key={oi} className={optionClass}>
              <input
                type="radio"
                name={`q-${question.id}`}
                checked={answer?.kind === 'index' && answer.value === oi}
                onChange={() => onChange({ kind: 'index', value: oi })}
                className={inputClass}
              />
              {opt}
            </label>
          ))}
        </div>
      )}

      {question.type === 'multi' && (
        <div className="space-y-3 sm:space-y-2">
          <p className={hintClass}>
            {multiMaxSelect(question) >= options.length
              ? t('survey.multiHintAll')
              : t('survey.multiHint', { n: multiMaxSelect(question) })}
          </p>
          {options.map((opt, oi) => {
            const selected = answer?.kind === 'indexes' ? answer.value : []
            const checked = selected.includes(oi)
            const max = multiMaxSelect(question)
            return (
              <label key={oi} className={optionClass}>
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
                  className={inputClass}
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
                className="w-full rounded-xl border-2 border-kahoot-purple/20 px-4 py-3 text-base font-bold outline-none sm:border-kahoot-purple/15 sm:px-3 sm:py-2"
              />
            )}
        </div>
      )}

      {question.type === 'fill' && (
        <textarea
          value={answer?.kind === 'text' ? answer.value : ''}
          onChange={(e) => onChange({ kind: 'text', value: e.target.value })}
          rows={3}
          className="w-full rounded-xl border-2 border-kahoot-purple/20 px-4 py-3 text-base font-bold outline-none sm:border-kahoot-purple/15 sm:px-3 sm:py-2"
        />
      )}

      {question.type === 'matrix' && (
        <div className="space-y-4 sm:space-y-3">
          <p className={hintClass}>{t('survey.matrixHint')}</p>
          {rows.map((row, ri) => {
            const current = answer?.kind === 'matrix' ? answer.value[ri] : undefined
            return (
              <div key={ri} className="space-y-3 rounded-xl border-2 border-kahoot-purple/15 p-4 sm:space-y-2 sm:border-kahoot-purple/10 sm:p-3">
                <p className="text-base font-black">{row}</p>
                <div className="space-y-2 sm:space-y-1">
                  {options.map((opt, oi) => (
                    <label
                      key={oi}
                      className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-1 text-base font-bold sm:min-h-0 sm:gap-2 sm:px-0 sm:text-sm"
                    >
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
                        className={inputClass}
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
        <div className="space-y-3 sm:space-y-2">
          <p className={hintClass}>{t('survey.orderHint')}</p>
          {(answer?.kind === 'order' ? answer.value : options.map((_, i) => i)).map((optIndex, rank) => (
            <div
              key={`${optIndex}-${rank}`}
              className="flex min-h-12 items-center gap-2 rounded-xl border-2 border-kahoot-purple/20 px-3 py-2 sm:min-h-0 sm:border-kahoot-purple/10 sm:px-3 sm:py-2"
            >
              <span className="w-6 text-base font-black sm:text-sm">{rank + 1}</span>
              <span className="flex-1 text-base font-bold">{options[optIndex]}</span>
              <button
                type="button"
                disabled={rank === 0}
                onClick={() => {
                  const order = [...(answer?.kind === 'order' ? answer.value : options.map((_, i) => i))]
                  ;[order[rank - 1], order[rank]] = [order[rank], order[rank - 1]]
                  onChange({ kind: 'order', value: order })
                }}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border-2 border-kahoot-purple/20 px-2 py-1 text-base font-bold disabled:opacity-40 sm:min-h-0 sm:min-w-0 sm:border-kahoot-purple/15 sm:text-sm"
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
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border-2 border-kahoot-purple/20 px-2 py-1 text-base font-bold disabled:opacity-40 sm:min-h-0 sm:min-w-0 sm:border-kahoot-purple/15 sm:text-sm"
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
