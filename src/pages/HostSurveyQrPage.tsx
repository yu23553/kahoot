import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SurveyQrInvite } from '../components/SurveyQrInvite'
import { Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api } from '../lib/api'
import { useSurveyMessage } from '../lib/surveyErrors'
import { hydrateQuestions, type RemoteSurvey } from '../lib/survey'
import { localizeSurvey } from '../lib/surveyLocale'

export default function HostSurveyQrPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t, lang } = useUiLanguage()
  const [survey, setSurvey] = useState<RemoteSurvey | null>(null)
  const { text: error, setFromError } = useSurveyMessage()

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
      return
    }
    if (!id) return
    api
      .getSurvey(user.token, id)
      .then(setSurvey)
      .catch((e) => setFromError(e, 'common.loadFailed'))
  }, [user, authLoading, navigate, id, setFromError])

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

  const localized = localizeSurvey(survey, lang)
  const scaleLabels = [t('survey.scale1'), t('survey.scale2'), t('survey.scale3'), t('survey.scale4'), t('survey.scale5')]
  const questions = hydrateQuestions(localized.questions, scaleLabels)

  return (
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-xl space-y-6">
        <div className="flex items-center justify-between pr-28">
          <Logo size="sm" />
          <Link to="/host/survey" className="text-sm font-bold text-white/80 hover:text-white">
            {t('survey.backHome')}
          </Link>
        </div>
        <div>
          <h1 className="font-display text-3xl font-black text-white">{t('survey.qrTitle')}</h1>
        </div>
        <SurveyQrInvite
          surveyId={survey.id}
          title={localized.title}
          intro={localized.intro}
          closing={localized.closing}
          questions={questions}
        />
        <div className="flex flex-wrap gap-2">
          <Link
            to={`/host/survey/${survey.id}`}
            className="rounded-xl bg-white/15 px-4 py-3 text-sm font-black text-white"
          >
            {t('dash.edit')}
          </Link>
          <Link
            to={`/host/survey/${survey.id}/results`}
            className="rounded-xl bg-kahoot-magenta px-4 py-3 text-sm font-black text-white"
          >
            {t('survey.results')}
          </Link>
        </div>
      </div>
    </div>
  )
}
