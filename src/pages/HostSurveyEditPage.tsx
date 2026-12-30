import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SaveResultDialog } from '../components/SaveResultDialog'
import { SurveyLanguageSwitcher } from '../components/SurveyLanguageSwitcher'
import { Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useSurveyLanguage } from '../context/SurveyLanguageContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { translate } from '../i18n/translations'
import { api } from '../lib/api'
import {
  emptyChoiceQuestion,
  emptyQuestion,
  hydrateQuestions,
  NEW_SURVEY_ID,
  questionNeedsOptions,
  showIfIndexes,
  SURVEY_OPTION_CAP,
  SURVEY_TITLE_MAX,
  SURVEY_TYPES,
  type RemoteSurvey,
  type SurveyQuestion,
  type SurveyQuestionType,
} from '../lib/survey'
import { localizeSurvey, surveyScaleLabels, writeQuestionLocale, writeSurveyField } from '../lib/surveyLocale'
import { isSurveyDefaultTitle } from '../lib/surveyDefaultTitle'
import { useSurveyMessage } from '../lib/surveyErrors'
import { surveyDraftErrorKey } from '../lib/surveyValidate'

function starterQuestions(): SurveyQuestion[] {
  return [emptyChoiceQuestion()]
}

function emptyDraft(ownerId: string, title: string): RemoteSurvey {
  const now = Date.now()
  return {
    id: NEW_SURVEY_ID,
    ownerId,
    title,
    defaultLanguage: 'zh',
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
  if (type === 'matrix') return 'survey.typeMatrix'
  return 'survey.typeChoice'
}

function canDriveLogic(type: SurveyQuestionType) {
  return type === 'choice' || type === 'multi' || type === 'scale'
}

function syncLocaleLists(survey: RemoteSurvey, question: SurveyQuestion): RemoteSurvey {
  if (!survey.locales) return survey
  const locales = { ...survey.locales }
  for (const [lang, locale] of Object.entries(locales)) {
    if (!locale?.questions?.[question.id]) continue
    const current = { ...locale.questions[question.id] }
    if (question.options) {
      current.options = question.options.map((item, index) => current.options?.[index] ?? item)
    }
    if (question.rows) {
      current.rows = question.rows.map((item, index) => current.rows?.[index] ?? item)
    }
    locales[lang as keyof typeof locales] = {
      ...locale,
      questions: { ...locale.questions, [question.id]: current },
    }
  }
  return { ...survey, locales }
}

export default function HostSurveyEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t } = useUiLanguage()
  const { lang } = useSurveyLanguage()
  const langRef = useRef(lang)
  const labels = surveyScaleLabels(lang)
  const [survey, setSurvey] = useState<RemoteSurvey | null>(() =>
    id === NEW_SURVEY_ID ? emptyDraft('', translate(lang, 'survey.defaultTitle')) : null,
  )
  const { text: error, clear: clearError, setKey: setErrorKey, setFromError } = useSurveyMessage()
  const [saving, setSaving] = useState(false)
  const [saveResult, setSaveResult] = useState<'success' | 'failure' | null>(null)
  const createdIdRef = useRef<string | null>(null)

  const view = useMemo(() => (survey ? localizeSurvey(survey, lang) : null), [survey, lang])
  const questions = view?.questions ?? []
  const title = view?.title ?? ''
  const intro = view?.intro ?? ''
  const closing = view?.closing ?? ''

  useEffect(() => {
    langRef.current = lang
  }, [lang])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
      return
    }
    if (!id) return

    if (id === NEW_SURVEY_ID) {
      if (createdIdRef.current) {
        navigate(`/host/survey/${createdIdRef.current}`, { replace: true })
        return
      }
      const draft = emptyDraft(user.id, translate(langRef.current, 'survey.defaultTitle'))
      setSurvey(draft)
      clearError()
      return
    }

    if (createdIdRef.current === id) return

    api
      .getSurvey(user.token, id)
      .then((item) => {
        setSurvey({
          ...item,
          questions: hydrateQuestions(item.questions, surveyScaleLabels(langRef.current)),
        })
      })
      .catch((e) => setFromError(e, 'common.loadFailed'))
    // 切换问卷语言时不要重新拉取，避免冲掉尚未保存、且已按当前语言展开的编辑。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, authLoading, navigate, id, clearError, setFromError])

  useEffect(() => {
    if (id !== NEW_SURVEY_ID || createdIdRef.current) return
    setSurvey((prev) => {
      if (!prev || !isSurveyDefaultTitle(prev.title)) return prev
      const nextTitle = translate(lang, 'survey.defaultTitle')
      if (prev.title === nextTitle) return prev
      return { ...prev, title: nextTitle }
    })
  }, [id, lang])

  const patchCanonicalQuestion = (index: number, patch: Partial<SurveyQuestion>) => {
    setSurvey((prev) => {
      if (!prev) return prev
      const questionsNext = prev.questions.map((q, i) => (i === index ? { ...q, ...patch } : q))
      return syncLocaleLists({ ...prev, questions: questionsNext }, questionsNext[index])
    })
  }

  const updateQuestionText = (index: number, patch: { text?: string; options?: string[]; rows?: string[]; hint?: string }) => {
    setSurvey((prev) => {
      if (!prev) return prev
      const question = prev.questions[index]
      if (!question) return prev
      let next = writeQuestionLocale(prev, lang, question.id, patch)
      if (patch.options || patch.rows) {
        const fallback = prev.defaultLanguage || 'zh'
        next = {
          ...next,
          questions: next.questions.map((item, i) => {
            if (i !== index) return item
            if (lang === fallback) {
              return {
                ...item,
                options: patch.options ?? item.options,
                rows: patch.rows ?? item.rows,
              }
            }
            return {
              ...item,
              options: patch.options
                ? patch.options.map((opt, oi) => item.options?.[oi] || opt)
                : item.options,
              rows: patch.rows ? patch.rows.map((row, ri) => item.rows?.[ri] || row) : item.rows,
            }
          }),
        }
        next = syncLocaleLists(next, next.questions[index])
      }
      return next
    })
  }

  const changeType = (index: number, type: SurveyQuestionType) => {
    setSurvey((prev) => {
      if (!prev) return prev
      const questionsNext = prev.questions.map((q, i) => {
        if (i !== index) return q
        const next = emptyQuestion(type, labels)
        return {
          ...next,
          id: q.id,
          text: q.text,
          hint: q.hint,
          required: q.required !== false,
          showIf: q.showIf,
          options:
            type === 'fill'
              ? undefined
              : type === 'scale' || type === 'matrix'
                ? labels
                : q.options && q.options.length >= 2
                  ? q.options
                  : next.options,
          rows: type === 'matrix' ? (q.rows && q.rows.length ? q.rows : next.rows) : undefined,
          jumpIf: canDriveLogic(type) ? q.jumpIf : undefined,
          linkedFrom: questionNeedsOptions(type) && type !== 'matrix' ? q.linkedFrom : undefined,
        }
      })
      return { ...prev, questions: questionsNext }
    })
  }

  const save = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!user || !id || !survey) return
    const draftError = surveyDraftErrorKey(survey.title, survey.questions)
    if (draftError) {
      setErrorKey(draftError)
      setSaveResult('failure')
      return
    }
    setSaving(true)
    clearError()
    setSaveResult(null)
    try {
      const payload = {
        title: survey.title.trim(),
        intro: survey.intro,
        closing: survey.closing,
        defaultLanguage: survey.defaultLanguage || 'zh',
        locales: survey.locales,
        questions: survey.questions.map((question) => {
          if (!question.linkedFrom) return question
          const optionSets: Record<string, string[]> = {}
          for (const [key, value] of Object.entries(question.linkedFrom.optionSets)) {
            optionSets[key] = value.map((item) => item.trim()).filter(Boolean)
          }
          return { ...question, linkedFrom: { ...question.linkedFrom, optionSets } }
        }),
      }
      const targetId = createdIdRef.current || (id === NEW_SURVEY_ID ? '' : id)
      const saved = targetId
        ? await api.updateSurvey(user.token, targetId, payload)
        : await api.createSurvey(user.token, payload)
      if (!targetId) {
        createdIdRef.current = saved.id
        navigate(`/host/survey/${saved.id}`, { replace: true })
      }
      setSurvey({ ...saved, questions: hydrateQuestions(saved.questions, labels) })
      setSaveResult('success')
    } catch (err) {
      setFromError(err, 'survey.saveFailed')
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

  if (!survey || !view) {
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
              <>
                <Link
                  to={`/host/survey/${previewId}/preview`}
                  className="text-sm font-bold text-white/80 hover:text-white"
                >
                  {t('survey.preview')}
                </Link>
                <Link
                  to={`/host/survey/${previewId}/qr`}
                  className="text-sm font-bold text-white/80 hover:text-white"
                >
                  {t('survey.qr')}
                </Link>
                <Link
                  to={`/host/survey/${previewId}/results`}
                  className="text-sm font-bold text-white/80 hover:text-white"
                >
                  {t('survey.results')}
                </Link>
              </>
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
            <p className="mt-1 text-sm text-white/70">{t('survey.contentLangHint')}</p>
            <SurveyLanguageSwitcher className="mt-3" />
          </div>
          <input
            value={title}
            onChange={(e) => setSurvey((prev) => (prev ? writeSurveyField(prev, lang, 'title', e.target.value.slice(0, SURVEY_TITLE_MAX)) : prev))}
            placeholder={t('survey.titlePlaceholder')}
            className="w-full rounded-xl bg-white px-4 py-3 font-black text-kahoot-purple outline-none"
          />
          <textarea
            value={intro}
            onChange={(e) => setSurvey((prev) => (prev ? writeSurveyField(prev, lang, 'intro', e.target.value) : prev))}
            placeholder={t('survey.introPlaceholder')}
            rows={3}
            className="w-full rounded-xl bg-white px-4 py-3 text-sm font-bold text-kahoot-purple outline-none"
          />
          <textarea
            value={closing}
            onChange={(e) => setSurvey((prev) => (prev ? writeSurveyField(prev, lang, 'closing', e.target.value) : prev))}
            placeholder={t('survey.closingPlaceholder')}
            rows={3}
            className="w-full rounded-xl bg-white px-4 py-3 text-sm font-bold text-kahoot-purple outline-none"
          />

          {questions.map((q, qi) => {
            const earlier = questions.slice(0, qi)
            const later = questions.slice(qi + 1)
            const logicSources = earlier.filter((item) => canDriveLogic(item.type))
            const showSource = logicSources.find((item) => item.id === q.showIf?.questionId)
            const linkSource = logicSources.find((item) => item.id === q.linkedFrom?.questionId)
            const selectedShow = new Set(showIfIndexes(q.showIf))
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
                        onChange={(e) => patchCanonicalQuestion(qi, { required: e.target.checked })}
                      />
                      {t('survey.required')}
                    </label>
                    <button
                      type="button"
                      disabled={questions.length <= 1}
                      onClick={() =>
                        setSurvey((prev) =>
                          prev ? { ...prev, questions: prev.questions.filter((_, i) => i !== qi) } : prev,
                        )
                      }
                      className="rounded-lg bg-answer-red/10 px-3 py-1.5 text-sm font-bold text-answer-red disabled:opacity-40"
                    >
                      {t('survey.deleteQuestion')}
                    </button>
                  </div>
                </div>

                <textarea
                  value={q.text}
                  onChange={(e) => updateQuestionText(qi, { text: e.target.value })}
                  placeholder={t('survey.questionText')}
                  rows={2}
                  className="w-full resize-y rounded-xl border-2 border-kahoot-purple/15 px-3 py-2 font-bold outline-none focus:border-kahoot-purple"
                />
                <textarea
                  value={q.hint ?? ''}
                  onChange={(e) => updateQuestionText(qi, { hint: e.target.value })}
                  placeholder={t('survey.hintPlaceholder')}
                  rows={2}
                  className="w-full resize-y rounded-xl border-2 border-kahoot-purple/15 px-3 py-2 text-sm font-bold outline-none focus:border-kahoot-purple"
                />

                {q.type === 'matrix' && (
                  <div className="space-y-2">
                    <p className="text-xs font-black">{t('survey.matrixRows')}</p>
                    {(q.rows ?? ['']).map((row, ri) => (
                      <div key={ri} className="flex gap-2">
                        <input
                          value={row}
                          onChange={(e) => {
                            const rows = [...(q.rows ?? [''])]
                            rows[ri] = e.target.value
                            updateQuestionText(qi, { rows })
                          }}
                          placeholder={t('survey.rowN', { n: ri + 1 })}
                          className="min-w-0 flex-1 rounded-lg border-2 border-kahoot-purple/15 px-3 py-2 text-sm font-semibold outline-none focus:border-kahoot-purple"
                        />
                        <button
                          type="button"
                          disabled={(q.rows?.length ?? 0) <= 1}
                          onClick={() => updateQuestionText(qi, { rows: (q.rows ?? []).filter((_, i) => i !== ri) })}
                          className="rounded-lg bg-answer-red/10 px-3 text-sm font-bold text-answer-red disabled:opacity-40"
                        >
                          {t('survey.remove')}
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      disabled={(q.rows?.length ?? 0) >= SURVEY_OPTION_CAP}
                      onClick={() => updateQuestionText(qi, { rows: [...(q.rows ?? []), ''] })}
                      className="text-sm font-bold text-kahoot-purple disabled:opacity-40"
                    >
                      {t('survey.addRow')}
                    </button>
                  </div>
                )}

                {questionNeedsOptions(q.type) && (
                  <div className="space-y-2">
                    {q.type === 'matrix' && <p className="text-xs font-black">{t('survey.matrixCols')}</p>}
                    {(q.options ?? ['', '']).map((opt, oi) => (
                      <div key={oi} className="flex gap-2">
                        <input
                          value={opt}
                          onChange={(e) => {
                            const options = [...(q.options ?? ['', ''])]
                            options[oi] = e.target.value
                            updateQuestionText(qi, { options })
                          }}
                          placeholder={t('survey.optionN', { n: oi + 1 })}
                          className="min-w-0 flex-1 rounded-lg border-2 border-kahoot-purple/15 px-3 py-2 text-sm font-semibold outline-none focus:border-kahoot-purple"
                        />
                        <button
                          type="button"
                          disabled={(q.options?.length ?? 0) <= 2}
                          onClick={() =>
                            updateQuestionText(qi, {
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
                      disabled={(q.options?.length ?? 0) >= SURVEY_OPTION_CAP}
                      onClick={() => updateQuestionText(qi, { options: [...(q.options ?? []), ''] })}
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
                      value={
                        (q.maxSelect ?? 2) >= (q.options?.length ?? 0) && (q.options?.length ?? 0) > 3
                          ? 'all'
                          : q.maxSelect === 3
                            ? 3
                            : 2
                      }
                      onChange={(e) =>
                        patchCanonicalQuestion(qi, {
                          maxSelect: e.target.value === 'all' ? (q.options?.length ?? 2) : Number(e.target.value) === 3 ? 3 : 2,
                        })
                      }
                      className="rounded-lg border-2 border-kahoot-purple/15 px-2 py-1.5 outline-none"
                    >
                      <option value={2}>{t('survey.maxSelectN', { n: 2 })}</option>
                      <option value={3}>{t('survey.maxSelectN', { n: 3 })}</option>
                      {(q.options?.length ?? 0) > 3 && <option value="all">{t('survey.maxSelectAll')}</option>}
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
                {q.type === 'matrix' && (
                  <p className="text-xs font-bold text-kahoot-purple/60">{t('survey.matrixHint')}</p>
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
                          patchCanonicalQuestion(qi, {
                            showIf: questionId ? { questionId, optionIndex: 0, optionIndexes: [0] } : undefined,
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
                      <div className="space-y-1">
                        {(showSource.options ?? []).map((opt, oi) => (
                          <label key={oi} className="flex items-center gap-2 text-sm font-bold">
                            <input
                              type="checkbox"
                              checked={selectedShow.has(oi)}
                              onChange={() => {
                                const next = selectedShow.has(oi)
                                  ? [...selectedShow].filter((idx) => idx !== oi)
                                  : [...selectedShow, oi]
                                if (!next.length) {
                                  patchCanonicalQuestion(qi, { showIf: undefined })
                                  return
                                }
                                next.sort((a, b) => a - b)
                                patchCanonicalQuestion(qi, {
                                  showIf: {
                                    questionId: showSource.id,
                                    optionIndex: next[0],
                                    optionIndexes: next,
                                  },
                                })
                              }}
                            />
                            {t('survey.showIfOption', { label: opt || t('survey.optionN', { n: oi + 1 }) })}
                          </label>
                        ))}
                      </div>
                    )}

                    {questionNeedsOptions(q.type) && q.type !== 'matrix' && (
                      <>
                        <label className="block space-y-1 text-sm font-bold">
                          {t('survey.linkedFrom')}
                          <select
                            value={q.linkedFrom?.questionId || ''}
                            onChange={(e) => {
                              const questionId = e.target.value
                              if (!questionId) {
                                patchCanonicalQuestion(qi, { linkedFrom: undefined })
                                return
                              }
                              const source = logicSources.find((item) => item.id === questionId)
                              const optionSets: Record<string, string[]> = {}
                              ;(source?.options ?? []).forEach((_, oi) => {
                                optionSets[String(oi)] = [...(q.options ?? ['', ''])]
                              })
                              patchCanonicalQuestion(qi, { linkedFrom: { questionId, optionSets } })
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
                                    patchCanonicalQuestion(qi, {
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
                            patchCanonicalQuestion(qi, { jumpIf: undefined })
                            return
                          }
                          patchCanonicalQuestion(qi, {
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
                          patchCanonicalQuestion(qi, {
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
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {SURVEY_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() =>
                    setSurvey((prev) =>
                      prev ? { ...prev, questions: [...prev.questions, emptyQuestion(type, labels)] } : prev,
                    )
                  }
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
                            : type === 'matrix'
                              ? 'survey.addMatrix'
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
