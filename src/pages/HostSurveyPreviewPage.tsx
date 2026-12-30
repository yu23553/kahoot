import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api } from '../lib/api'
import { hydrateQuestions, isRequired, type RemoteSurvey, type SurveyAnswer } from '../lib/survey'
import { useSurveyMessage } from '../lib/surveyErrors'
import {
  firstVisibleIndex,
  isAnswerComplete,
  nextVisibleIndex,
  optionsForQuestion,
  requiredBlocked,
} from '../lib/surveyLogic'

export default function HostSurveyPreviewPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t } = useUiLanguage()
  const tRef = useRef(t)
  const [survey, setSurvey] = useState<RemoteSurvey | null>(null)
  const { text: error, clear: clearError, setKey: setErrorKey, setFromError } = useSurveyMessage()
  const [answers, setAnswers] = useState<Record<string, SurveyAnswer>>({})
  const [history, setHistory] = useState<number[]>([])
  const [index, setIndex] = useState(0)
  const [done, setDone] = useState(false)

  useEffect(() => {
    tRef.current = t
  }, [t])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
      return
    }
    if (!id) return
    api
      .getSurvey(user.token, id)
      .then((item) => {
        const questions = hydrateQuestions(item.questions, [
          tRef.current('survey.scale1'),
          tRef.current('survey.scale2'),
          tRef.current('survey.scale3'),
          tRef.current('survey.scale4'),
          tRef.current('survey.scale5'),
        ])
        setSurvey({ ...item, questions })
        const start = firstVisibleIndex(questions, {})
        setIndex(start < 0 ? 0 : start)
      })
      .catch((e) => setFromError(e, 'common.loadFailed'))
  }, [user, authLoading, navigate, id, setFromError])

  const questions = survey?.questions ?? []
  const question = questions[index]
  const options = useMemo(
    () => (question ? optionsForQuestion(question, answers) : []),
    [question, questions, answers],
  )

  const setAnswer = (answer: SurveyAnswer) => {
    if (!question) return
    setAnswers((prev) => ({ ...prev, [question.id]: answer }))
    clearError()
  }

  const goNext = () => {
    if (!question) return
    const current = answers[question.id]
    if (requiredBlocked(question, current, options)) {
      setErrorKey('survey.needAnswer')
      return
    }
    if (current && question.type === 'multi' && current.kind === 'indexes') {
      const max = question.maxSelect === 3 ? 3 : 2
      if (current.value.length > max) {
        setErrorKey('survey.maxSelectN', { n: max })
        return
      }
    }
    const next = nextVisibleIndex(questions, answers, index)
    if (next < 0) {
      setDone(true)
      return
    }
    setHistory((prev) => [...prev, index])
    setIndex(next)
    clearError()
    const upcoming = questions[next]
    if (upcoming?.type === 'order' && !answers[upcoming.id]) {
      const nextOptions = optionsForQuestion(upcoming, answers)
      setAnswers((prev) => ({
        ...prev,
        [upcoming.id]: { kind: 'order', value: nextOptions.map((_, i) => i) },
      }))
    }
  }

  const goPrev = () => {
    const prev = history[history.length - 1]
    if (prev === undefined) return
    setHistory((items) => items.slice(0, -1))
    setIndex(prev)
    setDone(false)
    clearError()
  }

  useEffect(() => {
    if (!question || question.type !== 'order' || answers[question.id]) return
    setAnswers((prev) => ({
      ...prev,
      [question.id]: { kind: 'order', value: options.map((_, i) => i) },
    }))
  }, [question, options, answers])

  if (authLoading || !user || (!survey && !error)) {
    return (
      <div className="bg-kahoot-gradient flex min-h-dvh items-center justify-center text-white">
        {error || t('common.loading')}
      </div>
    )
  }

  if (!survey || !question) {
    return (
      <div className="bg-kahoot-gradient flex min-h-dvh items-center justify-center text-white">
        {error || t('common.loadFailed')}
      </div>
    )
  }

  const answer = answers[question.id]

  return (
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <div className="flex items-center justify-between pr-28">
          <Logo size="sm" />
          <Link to={`/host/survey/${survey.id}`} className="text-sm font-bold text-white/80 hover:text-white">
            {t('survey.backEdit')}
          </Link>
        </div>

        <div>
          <h1 className="font-display text-3xl font-black text-white">{t('survey.previewTitle')}</h1>
          <p className="mt-1 text-sm text-white/70">{survey.title}</p>
          <p className="text-sm text-white/70">{t('survey.previewHint')}</p>
        </div>

        {done ? (
          <div className="rounded-2xl bg-white p-6 text-kahoot-purple shadow-lg">
            <p className="text-xl font-black">{t('survey.previewDone')}</p>
          </div>
        ) : (
          <article className="space-y-4 rounded-2xl bg-white p-5 text-kahoot-purple shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-black">{t('survey.questionN', { n: index + 1 })}</h2>
              <span className="text-xs font-bold text-kahoot-purple/60">
                {isRequired(question) ? t('survey.required') : t('survey.optional')}
              </span>
            </div>
            <p className="text-lg font-black">{question.text}</p>

            {(question.type === 'choice' || question.type === 'scale') && (
              <div className="space-y-2">
                {options.map((opt, oi) => (
                  <label key={oi} className="flex items-center gap-2 rounded-xl border-2 border-kahoot-purple/10 px-3 py-2 font-bold">
                    <input
                      type="radio"
                      name={`q-${question.id}`}
                      checked={answer?.kind === 'index' && answer.value === oi}
                      onChange={() => setAnswer({ kind: 'index', value: oi })}
                    />
                    {opt}
                  </label>
                ))}
              </div>
            )}

            {question.type === 'multi' && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-kahoot-purple/60">
                  {t('survey.multiHint', { n: question.maxSelect === 3 ? 3 : 2 })}
                </p>
                {options.map((opt, oi) => {
                  const selected = answer?.kind === 'indexes' ? answer.value : []
                  const checked = selected.includes(oi)
                  const max = question.maxSelect === 3 ? 3 : 2
                  return (
                    <label key={oi} className="flex items-center gap-2 rounded-xl border-2 border-kahoot-purple/10 px-3 py-2 font-bold">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked ? selected.filter((item) => item !== oi) : [...selected, oi]
                          if (next.length > max) {
                            setErrorKey('survey.maxSelectN', { n: max })
                            return
                          }
                          setAnswer({ kind: 'indexes', value: next })
                        }}
                      />
                      {opt}
                    </label>
                  )
                })}
              </div>
            )}

            {question.type === 'fill' && (
              <textarea
                value={answer?.kind === 'text' ? answer.value : ''}
                onChange={(e) => setAnswer({ kind: 'text', value: e.target.value })}
                rows={3}
                className="w-full rounded-xl border-2 border-kahoot-purple/15 px-3 py-2 font-bold outline-none"
              />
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
                        setAnswer({ kind: 'order', value: order })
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
                        setAnswer({ kind: 'order', value: order })
                      }}
                      className="rounded-lg border-2 border-kahoot-purple/15 px-2 py-1 text-sm font-bold disabled:opacity-40"
                    >
                      ↓
                    </button>
                  </div>
                ))}
              </div>
            )}

            {error && <p className="font-bold text-answer-red">{error}</p>}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={history.length === 0}
                onClick={goPrev}
                className="rounded-xl bg-kahoot-purple/10 px-4 py-3 font-black disabled:opacity-40"
              >
                {t('survey.prevQuestion')}
              </button>
              <button
                type="button"
                onClick={goNext}
                className="rounded-xl bg-kahoot-magenta px-4 py-3 font-black text-white"
              >
                {nextVisibleIndex(questions, answers, index) < 0 &&
                (!isRequired(question) || isAnswerComplete(question, answer, options))
                  ? t('survey.submitPreview')
                  : t('survey.nextQuestion')}
              </button>
            </div>
          </article>
        )}
      </div>
    </div>
  )
}
