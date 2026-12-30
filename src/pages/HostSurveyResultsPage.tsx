import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SurveyLanguageSwitcher } from '../components/SurveyLanguageSwitcher'
import { Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useSurveyLanguage } from '../context/SurveyLanguageContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api } from '../lib/api'
import { formatSurveyAnswer } from '../lib/surveyAnswerText'
import { type RemoteSurvey, type SurveyResponseRecord } from '../lib/survey'
import { localizeSurvey, localizedHydratedQuestions, surveyScaleLabels } from '../lib/surveyLocale'
import { useSurveyMessage } from '../lib/surveyErrors'
import { surveyAnswerJoiners, uiLocale } from '../lib/uiLocale'

export default function HostSurveyResultsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t, lang: uiLang } = useUiLanguage()
  const { lang } = useSurveyLanguage()
  const [rawSurvey, setRawSurvey] = useState<RemoteSurvey | null>(null)
  const [responses, setResponses] = useState<SurveyResponseRecord[]>([])
  const { text: error, setFromError } = useSurveyMessage()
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
    return (
      <div className="bg-kahoot-gradient flex min-h-dvh items-center justify-center text-white">
        {error || t('common.loading')}
      </div>
    )
  }

  if (!survey) {
    return (
      <div className="bg-kahoot-gradient flex min-h-dvh items-center justify-center text-white">
        {error || t('common.loadFailed')}
      </div>
    )
  }

  return (
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pr-28">
          <Logo size="sm" />
          <div className="flex flex-wrap gap-3">
            <Link to={`/host/survey/${survey.id}/qr`} className="text-sm font-bold text-white/80 hover:text-white">
              {t('survey.qr')}
            </Link>
            <Link to="/host/survey" className="text-sm font-bold text-white/80 hover:text-white">
              {t('survey.backHome')}
            </Link>
          </div>
        </div>
        <div>
          <h1 className="font-display text-3xl font-black text-white">{t('survey.resultsTitle')}</h1>
          <SurveyLanguageSwitcher className="mt-3" />
          <p className="mt-1 text-sm text-white/70">{survey.title}</p>
          <p className="text-sm text-white/70">
            {responses.length === 1
              ? t('survey.resultsCountOne')
              : t('survey.resultsCount', { n: responses.length })}
          </p>
        </div>

        {responses.length === 0 ? (
          <div className="rounded-2xl bg-white/10 p-10 text-center text-white/70">{t('survey.resultsEmpty')}</div>
        ) : (
          <ul className="space-y-4">
            {responses.map((row, index) => (
              <li key={row.id} className="space-y-3 rounded-2xl bg-white p-5 text-kahoot-purple shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-black">{t('survey.responseN', { n: responses.length - index })}</h2>
                  <span className="text-xs font-bold text-kahoot-purple/60">
                    {new Date(row.submittedAt).toLocaleString(uiLocale(uiLang))}
                  </span>
                </div>
                <dl className="space-y-2">
                  {survey.questions.map((question, qi) => (
                    <div key={question.id}>
                      <dt className="text-sm font-black">
                        {t('survey.questionN', { n: qi + 1 })} · {question.text}
                      </dt>
                      <dd className="text-sm font-bold text-kahoot-purple/80">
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
        )}
      </div>
    </div>
  )
}
