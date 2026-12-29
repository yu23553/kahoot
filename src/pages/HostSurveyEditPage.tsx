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
  emptyQuestion,
  hydrateQuestions,
  NEW_SURVEY_ID,
  peekCreatedSurvey,
  questionNeedsOptions,
  releasePendingSurveyCreate,
  SURVEY_TYPES,
  type RemoteSurvey,
  type SurveyQuestion,
  type SurveyQuestionType,
} from '../lib/survey'

function scaleLabels(t: (key: string) => string) {
  return [t('survey.scale1'), t('survey.scale2'), t('survey.scale3'), t('survey.scale4'), t('survey.scale5')]
}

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

function typeLabelKey(type: SurveyQuestionType) {
  if (type === 'fill') return 'survey.typeFill'
  if (type === 'multi') return 'survey.typeMulti'
  if (type === 'order') return 'survey.typeOrder'
  if (type === 'scale') return 'survey.typeScale'
  return 'survey.typeChoice'
}

function canDriveLogic(type: SurveyQuestionType) {
  return type === 'choice' || type === 'multi' || type === 'scale'
}

export default function HostSurveyEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t } = useUiLanguage()
  const labels = scaleLabels(t)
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
        setQuestions(hydrateQuestions(created.questions, labels))
      }
      releasePendingSurveyCreate()
      return
    }

    api
      .getSurvey(user.token, id)
      .then((item) => {
        setSurvey(item)
        setTitle(item.title)
        setQuestions(hydrateQuestions(item.questions, labels))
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
        const next = emptyQuestion(type, labels)
        return {
          ...next,
          id: q.id,
          text: q.text,
          required: q.required !== false,
          showIf: q.showIf,
          options:
            type === 'fill'
              ? undefined
              : type === 'scale'
                ? labels
                : q.options && q.options.length >= 2
                  ? q.options
                  : next.options,
          jumpIf: canDriveLogic(type) ? q.jumpIf : undefined,
          linkedFrom: questionNeedsOptions(type) ? q.linkedFrom : undefined,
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
        questions: questions.map((question) => {
          if (!question.linkedFrom) return question
          const optionSets: Record<string, string[]> = {}
          for (const [key, value] of Object.entries(question.linkedFrom.optionSets)) {
            optionSets[key] = value.map((item) => item.trim()).filter(Boolean)
          }
          return { ...question, linkedFrom: { ...question.linkedFrom, optionSets } }
        }),
      })
      setSurvey(saved)
      setTitle(saved.title)
      setQuestions(hydrateQuestions(saved.questions, labels))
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

  const previewId = createdIdRef.current || (id !== NEW_SURVEY_ID ? id : '')

  return (
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pr-28">
          <Logo size="sm" />
          <div className="flex flex-wrap gap-3">
            {previewId && (
              <Link
                to={`/host/survey/${previewId}/preview`}
                className="text-sm font-bold text-white/80 hover:text-white"
              >
                {t('survey.preview')}
              </Link>
            )}
            <Link to="/host/survey" className="text-sm font-bold text-white/80 hover:text-white">
              {t('survey.backHome')}
            </Link>
          </div>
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

          {questions.map((q, qi) => {
            const earlier = questions.slice(0, qi)
            const later = questions.slice(qi + 1)
            const logicSources = earlier.filter((item) => canDriveLogic(item.type))
            const showSource = logicSources.find((item) => item.id === q.showIf?.questionId)
            const linkSource = logicSources.find((item) => item.id === q.linkedFrom?.questionId)
            return (
              <article key={q.id} className="space-y-3 rounded-2xl bg-white p-4 text-kahoot-purple shadow-lg sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-black">{t('survey.questionN', { n: qi + 1 })}</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={q.type}
                      onChange={(e) => changeType(qi, e.target.value as SurveyQuestionType)}
                      className="rounded-lg border-2 border-kahoot-purple/15 px-2 py-1.5 text-sm font-bold outline-none"
                    >
                      {SURVEY_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {t(typeLabelKey(type))}
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center gap-1 text-sm font-bold">
                      <input
                        type="checkbox"
                        checked={q.required !== false}
                        onChange={(e) => updateQuestion(qi, { required: e.target.checked })}
                      />
                      {t('survey.required')}
                    </label>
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

                {questionNeedsOptions(q.type) && (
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

                {q.type === 'multi' && (
                  <label className="flex flex-wrap items-center gap-2 text-sm font-bold">
                    {t('survey.maxSelect')}
                    <select
                      value={q.maxSelect === 3 ? 3 : 2}
                      onChange={(e) => updateQuestion(qi, { maxSelect: Number(e.target.value) === 3 ? 3 : 2 })}
                      className="rounded-lg border-2 border-kahoot-purple/15 px-2 py-1.5 outline-none"
                    >
                      <option value={2}>{t('survey.maxSelectN', { n: 2 })}</option>
                      <option value={3}>{t('survey.maxSelectN', { n: 3 })}</option>
                    </select>
                  </label>
                )}

                {q.type === 'fill' && (
                  <p className="text-xs font-bold text-kahoot-purple/60">{t('survey.fillHint')}</p>
                )}
                {q.type === 'order' && (
                  <p className="text-xs font-bold text-kahoot-purple/60">{t('survey.orderHint')}</p>
                )}
                {q.type === 'scale' && (
                  <p className="text-xs font-bold text-kahoot-purple/60">{t('survey.scaleHint')}</p>
                )}

                {qi > 0 && (
                  <div className="space-y-2 rounded-xl bg-kahoot-purple/5 p-3">
                    <p className="text-xs font-black">{t('survey.logicTitle')}</p>
                    <label className="block space-y-1 text-sm font-bold">
                      {t('survey.showIf')}
                      <select
                        value={q.showIf?.questionId || ''}
                        onChange={(e) => {
                          const questionId = e.target.value
                          updateQuestion(qi, {
                            showIf: questionId ? { questionId, optionIndex: 0 } : undefined,
                          })
                        }}
                        className="w-full rounded-lg border-2 border-kahoot-purple/15 px-2 py-1.5 outline-none"
                      >
                        <option value="">{t('survey.showIfNone')}</option>
                        {logicSources.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.text || item.id}
                          </option>
                        ))}
                      </select>
                    </label>
                    {showSource && (
                      <select
                        value={q.showIf?.optionIndex ?? 0}
                        onChange={(e) =>
                          updateQuestion(qi, {
                            showIf: {
                              questionId: showSource.id,
                              optionIndex: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full rounded-lg border-2 border-kahoot-purple/15 px-2 py-1.5 text-sm font-bold outline-none"
                      >
                        {(showSource.options ?? []).map((opt, oi) => (
                          <option key={oi} value={oi}>
                            {t('survey.showIfOption', { label: opt || t('survey.optionN', { n: oi + 1 }) })}
                          </option>
                        ))}
                      </select>
                    )}

                    {questionNeedsOptions(q.type) && (
                      <>
                        <label className="block space-y-1 text-sm font-bold">
                          {t('survey.linkedFrom')}
                          <select
                            value={q.linkedFrom?.questionId || ''}
                            onChange={(e) => {
                              const questionId = e.target.value
                              if (!questionId) {
                                updateQuestion(qi, { linkedFrom: undefined })
                                return
                              }
                              const source = logicSources.find((item) => item.id === questionId)
                              const optionSets: Record<string, string[]> = {}
                              ;(source?.options ?? []).forEach((_, oi) => {
                                optionSets[String(oi)] = [...(q.options ?? ['', ''])]
                              })
                              updateQuestion(qi, { linkedFrom: { questionId, optionSets } })
                            }}
                            className="w-full rounded-lg border-2 border-kahoot-purple/15 px-2 py-1.5 outline-none"
                          >
                            <option value="">{t('survey.linkedNone')}</option>
                            {logicSources.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.text || item.id}
                              </option>
                            ))}
                          </select>
                        </label>
                        {linkSource && (
                          <div className="space-y-2">
                            <p className="text-xs font-bold text-kahoot-purple/60">{t('survey.linkedHint')}</p>
                            {(linkSource.options ?? []).map((opt, oi) => (
                              <label key={oi} className="block space-y-1 text-xs font-bold">
                                {t('survey.linkedOptionsFor', {
                                  label: opt || t('survey.optionN', { n: oi + 1 }),
                                })}
                                <textarea
                                  value={(q.linkedFrom?.optionSets[String(oi)] ?? []).join('\n')}
                                  onChange={(e) => {
                                    const optionSets = { ...(q.linkedFrom?.optionSets ?? {}) }
                                    optionSets[String(oi)] = e.target.value.split('\n')
                                    updateQuestion(qi, {
                                      linkedFrom: { questionId: linkSource.id, optionSets },
                                    })
                                  }}
                                  rows={3}
                                  className="w-full rounded-lg border-2 border-kahoot-purple/15 px-2 py-1.5 text-sm font-semibold outline-none"
                                />
                              </label>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {canDriveLogic(q.type) && later.length > 0 && (
                  <div className="space-y-2 rounded-xl bg-kahoot-purple/5 p-3">
                    <label className="block space-y-1 text-sm font-bold">
                      {t('survey.jumpIf')}
                      <select
                        value={q.jumpIf ? String(q.jumpIf.optionIndex) : ''}
                        onChange={(e) => {
                          if (e.target.value === '') {
                            updateQuestion(qi, { jumpIf: undefined })
                            return
                          }
                          updateQuestion(qi, {
                            jumpIf: {
                              optionIndex: Number(e.target.value),
                              targetQuestionId: q.jumpIf?.targetQuestionId || later[0].id,
                            },
                          })
                        }}
                        className="w-full rounded-lg border-2 border-kahoot-purple/15 px-2 py-1.5 outline-none"
                      >
                        <option value="">{t('survey.jumpIfNone')}</option>
                        {(q.options ?? []).map((opt, oi) => (
                          <option key={oi} value={oi}>
                            {opt || t('survey.optionN', { n: oi + 1 })}
                          </option>
                        ))}
                      </select>
                    </label>
                    {q.jumpIf && (
                      <select
                        value={q.jumpIf.targetQuestionId}
                        onChange={(e) =>
                          updateQuestion(qi, {
                            jumpIf: { optionIndex: q.jumpIf!.optionIndex, targetQuestionId: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border-2 border-kahoot-purple/15 px-2 py-1.5 text-sm font-bold outline-none"
                      >
                        {later.map((item, li) => (
                          <option key={item.id} value={item.id}>
                            {t('survey.jumpTarget', {
                              n: qi + li + 2,
                              label: item.text || t('survey.questionN', { n: qi + li + 2 }),
                            })}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </article>
            )
          })}

          {error && <p className="font-bold text-red-200">{error}</p>}

          <div className="sticky bottom-4 flex flex-col gap-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              {SURVEY_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setQuestions((prev) => [...prev, emptyQuestion(type, labels)])}
                  className="flex-1 rounded-xl border-2 border-white/40 bg-white/10 py-3 font-black text-white hover:bg-white/20"
                >
                  {t(
                    type === 'choice'
                      ? 'survey.addChoice'
                      : type === 'fill'
                        ? 'survey.addFill'
                        : type === 'multi'
                          ? 'survey.addMulti'
                          : type === 'order'
                            ? 'survey.addOrder'
                            : 'survey.addScale',
                  )}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-kahoot-magenta py-3 font-black text-white shadow-lg hover:brightness-110 disabled:opacity-60"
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
