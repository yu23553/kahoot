import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HostLibraryShell } from '../components/HostLibraryShell'
import { useAuth } from '../context/AuthContext'
import { useGame } from '../context/GameContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api, type RemoteQuiz } from '../lib/api'

export default function HostDashboardPage() {
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { createRoom } = useGame()
  const { t } = useUiLanguage()
  const [quizzes, setQuizzes] = useState<RemoteQuiz[]>([])
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
      return
    }
    api
      .listQuizzes(user.token)
      .then(setQuizzes)
      .catch((e) => setError(e instanceof Error ? e.message : t('common.loadFailed')))
  }, [user, authLoading, navigate, t])

  const startRoom = async (quizId: string) => {
    setBusyId(quizId)
    setError('')
    try {
      await createRoom(quizId)
      navigate('/host/lobby')
    } catch (e) {
      setError(e instanceof Error ? e.message : t('dash.createRoomFailed'))
    } finally {
      setBusyId(null)
    }
  }

  const removeQuiz = async (quizId: string) => {
    if (!user || !confirm(t('dash.confirmDelete'))) return
    await api.deleteQuiz(user.token, quizId)
    setQuizzes((prev) => prev.filter((q) => q.id !== quizId))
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
      library="quiz"
      title={t('dash.title')}
      subtitle={t('dash.subtitle')}
      createLabel={t('dash.create')}
      onCreate={() => navigate('/host/create')}
    >
      {error && <p className="mb-4 font-bold text-red-200">{error}</p>}

      {quizzes.length === 0 ? (
        <div className="rounded-2xl bg-white/10 p-10 text-center text-base text-white/90 sm:text-white/70">{t('dash.empty')}</div>
      ) : (
        <ul className="space-y-4 sm:space-y-3">
          {quizzes.map((q) => (
            <li
              key={q.id}
              className="flex flex-col gap-4 rounded-2xl bg-white p-4 text-kahoot-purple sm:flex-row sm:items-center sm:justify-between sm:gap-3"
            >
              <div>
                <div className="text-lg font-black leading-snug">{q.title}</div>
                <div className="mt-1 text-sm font-bold text-kahoot-purple/80 sm:mt-0 sm:font-normal sm:text-kahoot-purple/60">
                  {t('dash.questions', { n: q.questions.length })}
                </div>
              </div>
              <div className="flex flex-wrap gap-3 sm:gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/host/create?id=${q.id}`)}
                  className="min-h-11 rounded-lg bg-kahoot-purple/10 px-4 py-2.5 text-base font-bold sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
                >
                  {t('dash.edit')}
                </button>
                <button
                  type="button"
                  onClick={() => removeQuiz(q.id)}
                  className="min-h-11 rounded-lg bg-answer-red/10 px-4 py-2.5 text-base font-bold text-answer-red sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
                >
                  {t('dash.delete')}
                </button>
                <button
                  type="button"
                  disabled={busyId === q.id}
                  onClick={() => startRoom(q.id)}
                  className="min-h-11 rounded-lg bg-kahoot-purple px-4 py-2.5 text-base font-bold text-white disabled:opacity-60 sm:min-h-0 sm:px-3 sm:py-2 sm:text-sm"
                >
                  {busyId === q.id ? t('dash.creating') : t('dash.openRoom')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </HostLibraryShell>
  )
}
