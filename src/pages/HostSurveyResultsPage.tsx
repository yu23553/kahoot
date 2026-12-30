import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BrandHeader, StatusScreen } from '../components/BrandHeader'
import { SurveyBarChart } from '../components/SurveyBarChart'
import { SurveyPieChart } from '../components/SurveyPieChart'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api } from '../lib/api'
import { formatSurveyAnswer } from '../lib/surveyAnswerText'
import {
  canChartSurveyQuestion,
  formatSharePercent,
  tallySurveyQuestionDistribution,
} from '../lib/surveyDistribution'
import { type RemoteSurvey, type SurveyQuestion, type SurveyQuestionType, type SurveyResponseRecord } from '../lib/survey'
import { localizeSurvey, localizedHydratedQuestions, surveyDefaultLang, surveyScaleLabels } from '../lib/surveyLocale'
import { useSurveyMessage } from '../lib/surveyErrors'
import { surveyAnswerJoiners, uiLocale } from '../lib/uiLocale'

function surveyTypeLabelKey(type: SurveyQuestionType) {
  if (type === 'fill') return 'survey.typeFill'
  if (type === 'multi') return 'survey.typeMulti'
  if (type === 'order') return 'survey.typeOrder'
  if (type === 'scale') return 'survey.typeScale'
  if (type === 'matrix') return 'survey.typeMatrix'
  return 'survey.typeChoice'
}

export default function HostSurveyResultsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t, lang: uiLang } = useUiLanguage()
  const [rawSurvey, setRawSurvey] = useState<RemoteSurvey | null>(null)
  const [responses, setResponses] = useState<SurveyResponseRecord[]>([])
  const { text: error, setFromError } = useSurveyMessage()
  const lang = surveyDefaultLang(rawSurvey)
  const scaleLabels = surveyScaleLabels(lang)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
      return
    }
    if (!id) return
    Promise.all([api.getSurvey(user.token, id), api.listSurveyResponses(user.token, id)])
      .then(([item, rows]) => {
        setRawSurvey(item)
        setResponses(rows)
      })
      .catch((e) => setFromError(e, 'common.loadFailed'))
  }, [user, authLoading, navigate, id, setFromError])

  const survey = rawSurvey
    ? {
        ...localizeSurvey(rawSurvey, lang),
        questions: localizedHydratedQuestions(rawSurvey, lang, scaleLabels),
      }
    : null

  if (authLoading || !user || (!survey && !error)) {
    return <StatusScreen>{error || t('common.loading')}</StatusScreen>
  }

  if (!survey) {
    return <StatusScreen>{error || t('common.loadFailed')}</StatusScreen>
  }

  const chartQuestions = survey.questions
    .map((question, index) => ({ question, index }))
    .filter(({ question }) => canChartSurveyQuestion(question))

  return (
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:pr-28">
          <BrandHeader />
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <Link to={`/host/survey/${survey.id}/qr`} className="inline-flex min-h-11 items-center text-base font-bold text-white hover:text-white sm:min-h-0 sm:text-sm sm:text-white/80">
              {t('survey.qr')}
            </Link>
            <Link to="/host/survey" className="inline-flex min-h-11 items-center text-base font-bold text-white hover:text-white sm:min-h-0 sm:text-sm sm:text-white/80">
              {t('survey.backHome')}
            </Link>
          </div>
        </div>
        <div>
          <h1 className="font-display text-[1.65rem] font-black leading-snug text-white sm:text-3xl">{t('survey.resultsTitle')}</h1>
          <p className="mt-2 text-base text-white/95 sm:mt-1 sm:text-sm sm:text-white/70">{survey.title}</p>
          <p className="text-base text-white/95 sm:text-sm sm:text-white/70">
            {responses.length === 1
              ? t('survey.resultsCountOne')
              : t('survey.resultsCount', { n: responses.length })}
          </p>
        </div>

        {responses.length === 0 ? (
          <div className="rounded-2xl bg-white/10 p-10 text-center text-base text-white/90 sm:text-white/70">{t('survey.resultsEmpty')}</div>
        ) : (
          <>
            {chartQuestions.length > 0 && (
              <section className="space-y-4">
                <h2 className="font-display text-xl font-black text-white sm:text-2xl">{t('survey.distTitle')}</h2>
                {chartQuestions.map(({ question, index }) => (
                  <QuestionDistributionCard
                    key={question.id}
                    question={question}
                    questionIndex={index}
                    responses={responses}
                    typeLabel={t(surveyTypeLabelKey(question.type))}
                  />
                ))}
              </section>
            )}
            <section className="space-y-4">
              <h2 className="font-display text-xl font-black text-white sm:text-2xl">{t('survey.responseList')}</h2>
              <ul className="space-y-4">
                {responses.map((row, index) => (
                  <li key={row.id} className="space-y-3 rounded-2xl bg-white p-5 text-kahoot-purple shadow-lg">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-black">{t('survey.responseN', { n: responses.length - index })}</h3>
                      <span className="text-sm font-bold text-kahoot-purple/80 sm:text-xs sm:text-kahoot-purple/60">
                        {new Date(row.submittedAt).toLocaleString(uiLocale(uiLang))}
                      </span>
                    </div>
                    <dl className="space-y-2">
                      {survey.questions.map((question, qi) => (
                        <div key={question.id}>
                          <dt className="text-base font-black sm:text-sm">
                            {t('survey.questionN', { n: qi + 1 })} · {question.text}
                          </dt>
                          <dd className="text-base font-bold text-kahoot-purple/85 sm:text-sm sm:text-kahoot-purple/80">
                            {formatSurveyAnswer(
                              question,
                              row.answers[question.id],
                              row.answers,
                              t('survey.unanswered'),
                              surveyAnswerJoiners(uiLang),
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </div>
  )
}

function QuestionDistributionCard({
  question,
  questionIndex,
  responses,
  typeLabel,
}: {
  question: SurveyQuestion
  questionIndex: number
  responses: SurveyResponseRecord[]
  typeLabel: string
}) {
  const { t } = useUiLanguage()
  const dist = tallySurveyQuestionDistribution(question, responses)
  if (!dist) return null

  const answered = dist.kind === 'matrix' ? dist.data.answered : dist.data.answered
  const shareLabel = (row: { count: number; percent: number }) =>
    t('survey.distShare', { count: row.count, pct: formatSharePercent(row.percent) })

  return (
    <article className="space-y-4 rounded-2xl bg-white p-5 text-kahoot-purple shadow-lg">
      <div>
        <p className="text-sm font-bold text-kahoot-purple/80">{typeLabel}</p>
        <h3 className="mt-1 text-base font-black leading-snug sm:text-sm">
          {t('survey.questionN', { n: questionIndex + 1 })} · {question.text}
        </h3>
        <p className="mt-1 text-base font-bold text-kahoot-purple/85 sm:text-sm sm:text-kahoot-purple/80">
          {answered === 0 ? t('survey.distNone') : t('survey.distAnswered', { n: answered })}
        </p>
        {dist.kind === 'multi' && answered > 0 && (
          <p className="mt-1 text-base font-bold text-kahoot-purple/85 sm:text-sm sm:text-kahoot-purple/80">
            {t('survey.distMultiHint')}
          </p>
        )}
      </div>
      {answered > 0 && dist.kind === 'choice' && (
        <SurveyPieChart
          options={dist.data.options}
          answeredLabel={t('survey.distAnswered', { n: answered })}
          shareLabel={shareLabel}
        />
      )}
      {answered > 0 && dist.kind === 'multi' && (
        <SurveyBarChart options={dist.data.options} shareLabel={shareLabel} />
      )}
      {answered > 0 && dist.kind === 'matrix' && (
        <div className="space-y-6">
          {dist.data.rows.map((row) => (
            <section key={row.label} className="space-y-3 border-t border-kahoot-purple/10 pt-4 first:border-t-0 first:pt-0">
              <h4 className="text-base font-black leading-snug sm:text-sm">{row.label}</h4>
              <SurveyPieChart
                options={row.options}
                answeredLabel={t('survey.distAnswered', { n: row.answered })}
                shareLabel={shareLabel}
              />
            </section>
          ))}
        </div>
      )}
    </article>
  )
}
