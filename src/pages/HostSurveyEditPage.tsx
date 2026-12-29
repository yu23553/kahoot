import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SaveResultDialog } from '../components/SaveResultDialog'
import { Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api } from '../lib/api'
import {
  beginCreateSurvey,
  emptyChoiceQuestion,
  emptyFillQuestion,
  NEW_SURVEY_ID,
  peekCreatedSurvey,
  releasePendingSurveyCreate,
  type RemoteSurvey,
  type SurveyQuestion,
  type SurveyQuestionType,
} from '../lib/survey'

function starterQuestions(): SurveyQuestion[] {
  return [emptyChoiceQuestion()]
}

function emptyDraft(ownerId: string, title: string): RemoteSurvey {
  const now = Date.now()
  return {
    id: NEW_SURVEY_ID,
    ownerId,
    title,
    questions: starterQuestions(),
    createdAt: now,
    updatedAt: now,
  }
}

function hydrateQuestions(questions: SurveyQuestion[]): SurveyQuestion[] {
  if (!questions.length) return starterQuestions()
  return questions.map((q) => {
    if (q.type === 'fill') {
      return { id: q.id, type: 'fill', text: q.text || '' }
    }
    const options = q.options && q.options.length >= 2 ? [...q.options] : ['', '']
    return { id: q.id, type: 'choice', text: q.text || '', options }
  })
}

export default function HostSurveyEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t } = useUiLanguage()
  const [survey, setSurvey] = useState<RemoteSurvey | null>(() =>
    id === NEW_SURVEY_ID ? emptyDraft('', t('survey.defaultTitle')) : null,
  )
  const [title, setTitle] = useState(() => (id === NEW_SURVEY_ID ? t('survey.defaultTitle') : ''))
  const [questions, setQuestions] = useState<SurveyQuestion[]>(() =>
    id === NEW_SURVEY_ID ? starterQuestions() : [],
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveResult, setSaveResult] = useState<'success' | 'failure' | null>(null)
  const createdIdRef = useRef<string | null>(null)
  const createPromiseRef = useRef<Promise<RemoteSurvey> | null>(null)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
      return
    }
    if (!id) return

    if (id === NEW_SURVEY_ID) {
      const already = peekCreatedSurvey()
      if (already) {
        createdIdRef.current = already.id
        setSurvey(already)
        navigate(`/host/survey/${already.id}`, { replace: true })
        return
      }
      setError('')
      const pending = beginCreateSurvey(() =>
        api.createSurvey(user.token, {
          title: t('survey.defaultTitle'),
          questions: starterQuestions(),
        }),
      )
      createPromiseRef.current = pending
      let alive = true
      void pending
        .then((item) => {
          if (!alive) return
          createdIdRef.current = item.id
          setSurvey(item)
          navigate(`/host/survey/${item.id}`, { replace: true })
        })
        .catch((e) => {
          if (!alive) return
          createPromiseRef.current = null
          releasePendingSurveyCreate()
          setError(e instanceof Error ? e.message : t('survey.createFailed'))
        })
      return () => {
        alive = false
      }
    }

    const created = peekCreatedSurvey()
    if (createdIdRef.current === id || created?.id === id) {
      createdIdRef.current = id
      if (created) {
        setSurvey(created)
        setTitle(created.title)
        setQuestions(hydrateQuestions(created.questions))
      }
      releasePendingSurveyCreate()
      return
    }

    api
      .getSurvey(user.token, id)
      .then((item) => {
        setSurvey(item)
        setTitle(item.title)
        setQuestions(hydrateQuestions(item.questions))
      })
      .catch((e) => setError(e instanceof Error ? e.message : t('common.loadFailed')))
  }, [user, authLoading, navigate, id, t])

  const updateQuestion = (index: number, patch: Partial<SurveyQuestion>) => {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)))
  }

  const changeType = (index: number, type: SurveyQuestionType) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== index) return q
        if (type === 'fill') return { id: q.id, type: 'fill', text: q.text }
        return {
          id: q.id,
          type: 'choice',
          text: q.text,
          options: q.options && q.options.length >= 2 ? q.options : ['', ''],
        }
      }),
    )
  }

  const save = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!user || !id) return
    if (!title.trim()) {
      setError(t('survey.needTitle'))
      setSaveResult('failure')
      return
    }
    setSaving(true)
    setError('')
    setSaveResult(null)
    try {
      let targetId = createdIdRef.current || (id === NEW_SURVEY_ID ? '' : id)
      if (!targetId) {
        const pending =
          createPromiseRef.current ||
          beginCreateSurvey(() =>
            api.createSurvey(user.token, {
              title: t('survey.defaultTitle'),
              questions: starterQuestions(),
            }),
          )
        createPromiseRef.current = pending
        const created = await pending
        createdIdRef.current = created.id
        targetId = created.id
        setSurvey(created)
        navigate(`/host/survey/${created.id}`, { replace: true })
        releasePendingSurveyCreate()
      }
      const saved = await api.updateSurvey(user.token, targetId, {
        title: title.trim(),
        questions,
      })
      setSurvey(saved)
      setTitle(saved.title)
      setQuestions(hydrateQuestions(saved.questions))
      setSaveResult('success')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.saveFailed'))
      setSaveResult('failure')
    } finally {
      setSaving(false)
    }
  }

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
        <div className="flex items-center justify-between pr-28">
          <Logo size="sm" />
          <Link to="/host/survey" className="text-sm font-bold text-white/80 hover:text-white">
            {t('survey.backHome')}
          </Link>
        </div>

        <form onSubmit={(e) => void save(e)} className="space-y-4">
          <div>
            <h1 className="font-display text-3xl font-black text-white">{t('survey.editTitle')}</h1>
            <p className="mt-1 text-sm text-white/70">{t('survey.noScore')}</p>
          </div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 80))}
            placeholder={t('survey.titlePlaceholder')}
            className="w-full rounded-xl bg-white px-4 py-3 font-black text-kahoot-purple outline-none"
          />

          {questions.map((q, qi) => (
            <article key={q.id} className="space-y-3 rounded-2xl bg-white p-4 text-kahoot-purple shadow-lg sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-black">{t('survey.questionN', { n: qi + 1 })}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={q.type}
                    onChange={(e) => changeType(qi, e.target.value as SurveyQuestionType)}
                    className="rounded-lg border-2 border-kahoot-purple/15 px-2 py-1.5 text-sm font-bold outline-none"
                  >
                    <option value="choice">{t('survey.typeChoice')}</option>
                    <option value="fill">{t('survey.typeFill')}</option>
                  </select>
                  <button
                    type="button"
                    disabled={questions.length <= 1}
                    onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qi))}
                    className="rounded-lg bg-answer-red/10 px-3 py-1.5 text-sm font-bold text-answer-red disabled:opacity-40"
                  >
                    {t('survey.deleteQuestion')}
                  </button>
                </div>
              </div>

              <textarea
                value={q.text}
                onChange={(e) => updateQuestion(qi, { text: e.target.value })}
                placeholder={t('survey.questionText')}
                rows={2}
                className="w-full resize-y rounded-xl border-2 border-kahoot-purple/15 px-3 py-2 font-bold outline-none focus:border-kahoot-purple"
              />

              {q.type === 'choice' && (
                <div className="space-y-2">
                  {(q.options ?? ['', '']).map((opt, oi) => (
                    <div key={oi} className="flex gap-2">
                      <input
                        value={opt}
                        onChange={(e) => {
                          const options = [...(q.options ?? ['', ''])]
                          options[oi] = e.target.value
                          updateQuestion(qi, { options })
                        }}
                        placeholder={t('survey.optionN', { n: oi + 1 })}
                        className="min-w-0 flex-1 rounded-lg border-2 border-kahoot-purple/15 px-3 py-2 text-sm font-semibold outline-none focus:border-kahoot-purple"
                      />
                      <button
                        type="button"
                        disabled={(q.options?.length ?? 0) <= 2}
                        onClick={() =>
                          updateQuestion(qi, {
                            options: (q.options ?? []).filter((_, i) => i !== oi),
                          })
                        }
                        className="rounded-lg bg-answer-red/10 px-3 text-sm font-bold text-answer-red disabled:opacity-40"
                      >
                        {t('survey.remove')}
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    disabled={(q.options?.length ?? 0) >= 8}
                    onClick={() => updateQuestion(qi, { options: [...(q.options ?? []), ''] })}
                    className="text-sm font-bold text-kahoot-purple disabled:opacity-40"
                  >
                    {t('survey.addOption')}
                  </button>
                </div>
              )}

              {q.type === 'fill' && (
                <p className="text-xs font-bold text-kahoot-purple/60">{t('survey.fillHint')}</p>
              )}
            </article>
          ))}

          {error && <p className="font-bold text-red-200">{error}</p>}

          <div className="sticky bottom-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => setQuestions((prev) => [...prev, emptyFillQuestion()])}
              className="flex-1 rounded-xl border-2 border-white/40 bg-white/10 py-3 font-black text-white hover:bg-white/20"
            >
              {t('survey.addFill')}
            </button>
            <button
              type="button"
              onClick={() => setQuestions((prev) => [...prev, emptyChoiceQuestion()])}
              className="flex-1 rounded-xl border-2 border-white/40 bg-white/10 py-3 font-black text-white hover:bg-white/20"
            >
              {t('survey.addChoice')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-kahoot-magenta py-3 font-black text-white shadow-lg hover:brightness-110 disabled:opacity-60"
            >
              {saving ? t('create.saving') : t('survey.save')}
            </button>
          </div>
        </form>
      </div>

      {saveResult && (
        <SaveResultDialog
          kind={saveResult}
          successTitle={t('survey.saveSuccess')}
          failureTitle={t('survey.saveFailed')}
          backMenuLabel={t('survey.backMenu')}
          continueLabel={t('survey.continueEdit')}
          closeLabel={t('survey.closePopup')}
          onBackMenu={() => navigate('/host/survey')}
          onContinue={() => setSaveResult(null)}
          onCloseFailure={() => setSaveResult(null)}
        />
      )}
    </div>
  )
}
