import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { SurveyLanguageSwitcher } from '../components/SurveyLanguageSwitcher'
import { SurveyQuestionBody } from '../components/SurveyQuestionBody'
import { Logo } from '../components/ui'
import { useSurveyLanguage } from '../context/SurveyLanguageContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api } from '../lib/api'
import { isRequired, multiMaxSelect, type PublicSurvey, type SurveyAnswer } from '../lib/survey'
import { localizeSurvey, localizedHydratedQuestions, surveyScaleLabels } from '../lib/surveyLocale'
import { useSurveyMessage } from '../lib/surveyErrors'
import {
  firstVisibleIndex,
  isAnswerComplete,
  nextVisibleIndex,
  optionsForQuestion,
  requiredBlocked,
} from '../lib/surveyLogic'

export default function SurveyFillPage() {
  const { id } = useParams()
  const { t } = useUiLanguage()
  const { lang } = useSurveyLanguage()
  const [rawSurvey, setRawSurvey] = useState<PublicSurvey | null>(null)
  const { text: error, clear: clearError, setKey: setErrorKey, setFromError } = useSurveyMessage()
  const [answers, setAnswers] = useState<Record<string, SurveyAnswer>>({})
  const [history, setHistory] = useState<number[]>([])
  const [index, setIndex] = useState(0)
  const [done, setDone] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const scaleLabels = surveyScaleLabels(lang)
  const survey = useMemo(() => (rawSurvey ? localizeSurvey(rawSurvey, lang) : null), [rawSurvey, lang])
  const questions = useMemo(
    () => (rawSurvey ? localizedHydratedQuestions(rawSurvey, lang, scaleLabels) : []),
    [rawSurvey, lang, scaleLabels],
  )

  useEffect(() => {
    if (!id) return
    api
      .getPublicSurvey(id)
      .then((item) => {
        setRawSurvey(item)
        const nextQuestions = localizedHydratedQuestions(item, lang, scaleLabels)
        const start = firstVisibleIndex(nextQuestions, {})
        setIndex(start < 0 ? 0 : start)
      })
      .catch((e) => setFromError(e, 'common.loadFailed'))
    // 只在问卷 id 变化时重新拉取；切换问卷语言时用已下载的各语言文案，避免冲掉填写进度。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, setFromError])

  const question = questions[index]
  const options = useMemo(
    () => (question ? optionsForQuestion(question, answers) : []),
    [question, answers],
  )

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [index, done])

  const setAnswer = (answer: SurveyAnswer) => {
    if (!question) return
    setAnswers((prev) => ({ ...prev, [question.id]: answer }))
    clearError()
  }

  const submit = async () => {
    if (!id || submitting) return
    setSubmitting(true)
    clearError()
    try {
      await api.submitPublicSurvey(id, answers)
      setDone(true)
    } catch (e) {
      setFromError(e, 'survey.submitFailed')
    } finally {
      setSubmitting(false)
    }
  }

  const goNext = () => {
    if (!question) return
    const current = answers[question.id]
    if (requiredBlocked(question, current, options)) {
      setErrorKey('survey.needAnswer')
      return
    }
    if (current && question.type === 'multi' && current.kind === 'indexes') {
      const max = multiMaxSelect(question)
      if (current.value.length > max) {
        setErrorKey('survey.maxSelectN', { n: max })
        return
      }
    }
    const next = nextVisibleIndex(questions, answers, index)
    if (next < 0) {
      void submit()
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

  if (!rawSurvey && !error) {
    return (
      <div className="bg-kahoot-gradient flex min-h-dvh items-center justify-center text-white">
        {t('common.loading')}
      </div>
    )
  }

  if (!survey || !question) {
    return (
      <div className="bg-kahoot-gradient flex min-h-dvh items-center justify-center text-white">
        {error || t('survey.fillMissing')}
      </div>
    )
  }

  const answer = answers[question.id]

  return (
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl space-y-5 sm:space-y-6">
        <div className="flex items-center justify-between sm:pr-28">
          <Logo size="sm" />
        </div>

        <div>
          <h1 className="font-display text-[1.65rem] font-black leading-snug text-white sm:text-3xl">{survey.title}</h1>
          {survey.intro && (
            <p className="mt-3 whitespace-pre-wrap text-base font-bold leading-relaxed text-white sm:text-sm sm:text-white/85">
              {survey.intro}
            </p>
          )}
          <p className="mt-2 text-base leading-relaxed text-white/95 sm:mt-1 sm:text-sm sm:text-white/70">{t('survey.fillHintPublic')}</p>
          <SurveyLanguageSwitcher className="mt-4" />
        </div>

        {done ? (
          <div className="rounded-2xl bg-white p-6 text-kahoot-purple shadow-lg">
            <p className="text-xl font-black">{t('survey.fillDone')}</p>
            {survey.closing && <p className="mt-3 whitespace-pre-wrap text-base font-bold text-kahoot-purple/85 sm:text-sm sm:text-kahoot-purple/80">{survey.closing}</p>}
          </div>
        ) : (
          <article className="space-y-5 rounded-2xl bg-white p-5 text-kahoot-purple shadow-lg sm:space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-black sm:text-base">{t('survey.questionN', { n: index + 1 })}</h2>
              <span className="text-sm font-bold text-kahoot-purple/80 sm:text-xs sm:text-kahoot-purple/60">
                {isRequired(question) ? t('survey.required') : t('survey.optional')}
              </span>
            </div>
            <SurveyQuestionBody
              key={question.id}
              question={question}
              options={options}
              answer={answer}
              t={t}
              onChange={setAnswer}
              onLimit={(max) => setErrorKey('survey.maxSelectN', { n: max })}
            />

            {error && <p className="text-base font-bold text-answer-red sm:text-base">{error}</p>}

            <div className="flex gap-3 pt-1 sm:flex-wrap sm:gap-2 sm:pt-0">
              <button
                type="button"
                disabled={history.length === 0 || submitting}
                onClick={goPrev}
                className="min-h-12 flex-1 rounded-xl bg-kahoot-purple/15 px-4 py-3 text-base font-black disabled:opacity-50 sm:min-h-0 sm:flex-none sm:bg-kahoot-purple/10"
              >
                {t('survey.prevQuestion')}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={goNext}
                className="min-h-12 flex-1 rounded-xl bg-kahoot-magenta px-4 py-3 text-base font-black text-white disabled:opacity-60 sm:min-h-0 sm:flex-none"
              >
                {nextVisibleIndex(questions, answers, index) < 0 &&
                (!isRequired(question) || isAnswerComplete(question, answer, options))
                  ? submitting
                    ? t('common.pleaseWait')
                    : t('survey.submitFill')
                  : t('survey.nextQuestion')}
              </button>
            </div>
          </article>
        )}
      </div>
    </div>
  )
}
