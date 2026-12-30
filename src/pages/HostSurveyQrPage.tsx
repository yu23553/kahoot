import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SurveyLanguageSwitcher } from '../components/SurveyLanguageSwitcher'
import { SurveyQrInvite } from '../components/SurveyQrInvite'
import { Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useSurveyLanguage } from '../context/SurveyLanguageContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api } from '../lib/api'
import { useSurveyMessage } from '../lib/surveyErrors'
import type { RemoteSurvey } from '../lib/survey'
import { localizeSurvey } from '../lib/surveyLocale'

export default function HostSurveyQrPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t } = useUiLanguage()
  const { lang } = useSurveyLanguage()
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

  return (
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-xl space-y-5 sm:space-y-6">
        <div className="flex flex-col gap-2 pr-28 sm:flex-row sm:items-center sm:justify-between">
          <Logo size="sm" />
          <Link to="/host/survey" className="inline-flex min-h-11 items-center text-base font-bold text-white hover:text-white sm:min-h-0 sm:text-sm sm:text-white/80">
            {t('survey.backHome')}
          </Link>
        </div>
        <div>
          <h1 className="font-display text-[1.65rem] font-black leading-snug text-white sm:text-3xl">{t('survey.qrTitle')}</h1>
        </div>
        <SurveyLanguageSwitcher />
        <SurveyQrInvite surveyId={survey.id} title={localized.title} />
        <div className="flex flex-wrap gap-3 sm:gap-2">
          <Link
            to={`/host/survey/${survey.id}`}
            className="inline-flex min-h-12 items-center rounded-xl bg-white/20 px-5 py-3 text-base font-black text-white sm:min-h-0 sm:bg-white/15 sm:px-4 sm:text-sm"
          >
            {t('dash.edit')}
          </Link>
          <Link
            to={`/host/survey/${survey.id}/results`}
            className="inline-flex min-h-12 items-center rounded-xl bg-kahoot-magenta px-5 py-3 text-base font-black text-white sm:min-h-0 sm:px-4 sm:text-sm"
          >
            {t('survey.results')}
          </Link>
        </div>
      </div>
    </div>
  )
}
