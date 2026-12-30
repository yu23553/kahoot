import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HostLibraryShell } from '../components/HostLibraryShell'
import { SurveyLanguageSwitcher } from '../components/SurveyLanguageSwitcher'
import { useAuth } from '../context/AuthContext'
import { useSurveyLanguage } from '../context/SurveyLanguageContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api } from '../lib/api'
import { useSurveyMessage } from '../lib/surveyErrors'
import { NEW_SURVEY_ID, type RemoteSurvey } from '../lib/survey'
import { localizeSurvey } from '../lib/surveyLocale'

export default function HostSurveyHomePage() {
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t } = useUiLanguage()
  const { lang } = useSurveyLanguage()
  const [surveys, setSurveys] = useState<RemoteSurvey[]>([])
  const { text: error, setFromError } = useSurveyMessage()

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
      return
    }
    api
      .listSurveys(user.token)
      .then(setSurveys)
      .catch((e) => setFromError(e, 'common.loadFailed'))
  }, [user, authLoading, navigate, setFromError])

  const createSurvey = () => {
    navigate(`/host/survey/${NEW_SURVEY_ID}`)
  }

  const removeSurvey = async (id: string) => {
    if (!user || !confirm(t('survey.confirmDelete'))) return
    try {
      await api.deleteSurvey(user.token, id)
      setSurveys((prev) => prev.filter((item) => item.id !== id))
    } catch (e) {
      setFromError(e, 'common.error')
    }
  }

  if (authLoading || !user) {
    return (
      <div className="bg-kahoot-gradient flex min-h-dvh items-center justify-center text-white">
        {t('common.loading')}
      </div>
    )
  }

  return (
    <HostLibraryShell
      library="survey"
      title={t('survey.homeTitle')}
      subtitle={t('survey.homeSubtitle')}
      createLabel={t('dash.createSurvey')}
      onCreate={createSurvey}
    >
      <SurveyLanguageSwitcher className="mb-4" />
      {error && <p className="mb-4 font-bold text-red-200">{error}</p>}

      {surveys.length === 0 ? (
        <div className="rounded-2xl bg-white/10 p-10 text-center text-base text-white/90 sm:text-white/70">{t('survey.empty')}</div>
      ) : (
        <ul className="space-y-4 sm:space-y-3">
          {surveys.map((survey) => (
            <li
              key={survey.id}
              className="flex flex-col gap-4 rounded-2xl bg-white p-4 text-kahoot-purple sm:flex-row sm:items-center sm:justify-between sm:gap-3"
            >
              <div>
                <div className="text-lg font-black leading-snug">{localizeSurvey(survey, lang).title}</div>
                <div className="mt-1 text-sm font-bold text-kahoot-purple/80 sm:mt-0 sm:font-normal sm:text-kahoot-purple/60">
                  {t('survey.questionCount', { n: survey.questions.length })}
                </div>
              </div>
              <div className="flex flex-wrap gap-3 sm:gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/host/survey/${survey.id}`)}
                  className="min-h-11 rounded-lg bg-kahoot-purple/10 px-4 py-2.5 text-base font-bold sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
                >
                  {t('dash.edit')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/host/survey/${survey.id}/preview`)}
                  className="min-h-11 rounded-lg bg-kahoot-purple/10 px-4 py-2.5 text-base font-bold sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
                >
                  {t('survey.preview')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/host/survey/${survey.id}/qr`)}
                  className="min-h-11 rounded-lg bg-kahoot-purple/10 px-4 py-2.5 text-base font-bold sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
                >
                  {t('survey.qr')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/host/survey/${survey.id}/results`)}
                  className="min-h-11 rounded-lg bg-kahoot-purple/10 px-4 py-2.5 text-base font-bold sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
                >
                  {t('survey.results')}
                </button>
                <button
                  type="button"
                  onClick={() => void removeSurvey(survey.id)}
                  className="min-h-11 rounded-lg bg-answer-red/10 px-4 py-2.5 text-base font-bold text-answer-red sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
                >
                  {t('dash.delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </HostLibraryShell>
  )
}
