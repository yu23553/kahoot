import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SaveResultDialog } from '../components/SaveResultDialog'
import { Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api } from '../lib/api'
import {
  beginCreateDrawList,
  NEW_DRAW_LIST_ID,
  peekCreatedDrawList,
  releasePendingDrawListCreate,
  type RemoteDrawList,
} from '../lib/draw'

function parseNames(text: string) {
  return text
    .split(/[,，\n]+/)
    .map((item) => item.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .map((name) => name.slice(0, 40))
}

function emptyDraftList(ownerId: string, title: string): RemoteDrawList {
  const now = Date.now()
  return {
    id: NEW_DRAW_LIST_ID,
    ownerId,
    title,
    names: [],
    createdAt: now,
    updatedAt: now,
  }
}

export default function HostDrawEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t } = useUiLanguage()
  const [list, setList] = useState<RemoteDrawList | null>(() =>
    id === NEW_DRAW_LIST_ID ? emptyDraftList('', t('draw.defaultListTitle')) : null,
  )
  const [title, setTitle] = useState(() => (id === NEW_DRAW_LIST_ID ? t('draw.defaultListTitle') : ''))
  const [names, setNames] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveResult, setSaveResult] = useState<'success' | 'failure' | null>(null)
  const createdIdRef = useRef<string | null>(null)
  const createPromiseRef = useRef<Promise<RemoteDrawList> | null>(null)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
      return
    }
    if (!id) return

    if (id === NEW_DRAW_LIST_ID) {
      const already = peekCreatedDrawList()
      if (already) {
        createdIdRef.current = already.id
        setList(already)
        navigate(`/host/draw/list/${already.id}`, { replace: true })
        return
      }
      setError('')
      const pending = beginCreateDrawList(() =>
        api.createDrawList(user.token, {
          title: t('draw.defaultListTitle'),
          names: [],
        }),
      )
      createPromiseRef.current = pending
      let alive = true
      void pending
        .then((item) => {
          if (!alive) return
          createdIdRef.current = item.id
          setList(item)
          navigate(`/host/draw/list/${item.id}`, { replace: true })
        })
        .catch((e) => {
          if (!alive) return
          createPromiseRef.current = null
          releasePendingDrawListCreate()
          setError(e instanceof Error ? e.message : t('common.saveFailed'))
        })
      return () => {
        alive = false
      }
    }

    const created = peekCreatedDrawList()
    if (createdIdRef.current === id || created?.id === id) {
      createdIdRef.current = id
      if (created) setList(created)
      releasePendingDrawListCreate()
      return
    }

    api
      .getDrawList(user.token, id)
      .then((item) => {
        setList(item)
        setTitle(item.title)
        setNames(item.names)
      })
      .catch((e) => setError(e instanceof Error ? e.message : t('common.loadFailed')))
  }, [user, authLoading, navigate, id, t])

  const addDraft = () => {
    const incoming = parseNames(draft)
    if (incoming.length === 0) return
    setNames((prev) => {
      const seen = new Set(prev.map((n) => n.toLowerCase()))
      const next = [...prev]
      for (const name of incoming) {
        if (seen.has(name.toLowerCase())) continue
        seen.add(name.toLowerCase())
        next.push(name)
      }
      return next.slice(0, 300)
    })
    setDraft('')
  }

  const save = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!user || !id) return
    setSaving(true)
    setError('')
    setSaveResult(null)
    try {
      let targetId = createdIdRef.current || (id === NEW_DRAW_LIST_ID ? '' : id)
      if (!targetId) {
        const pending =
          createPromiseRef.current ||
          beginCreateDrawList(() =>
            api.createDrawList(user.token, {
              title: t('draw.defaultListTitle'),
              names: [],
            }),
          )
        createPromiseRef.current = pending
        const created = await pending
        createdIdRef.current = created.id
        targetId = created.id
        setList(created)
        navigate(`/host/draw/list/${created.id}`, { replace: true })
        releasePendingDrawListCreate()
      }
      const saved = await api.updateDrawList(user.token, targetId, { title, names })
      setList(saved)
      setNames(saved.names)
      setTitle(saved.title)
      setSaveResult('success')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.saveFailed'))
      setSaveResult('failure')
    } finally {
      setSaving(false)
    }
  }

  if (authLoading || !user || (!list && !error)) {
    return (
      <div className="bg-kahoot-gradient flex min-h-dvh items-center justify-center text-white">
        {error || t('common.loading')}
      </div>
    )
  }

  if (!list) {
    return (
      <div className="bg-kahoot-gradient flex min-h-dvh items-center justify-center text-white">
        {error || t('common.loadFailed')}
      </div>
    )
  }

  return (
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <div className="flex flex-col gap-2 pr-28 sm:flex-row sm:items-center sm:justify-between">
          <Logo size="sm" />
          <Link to="/host/draw" className="inline-flex min-h-11 items-center text-base font-bold text-white hover:text-white sm:min-h-0 sm:text-sm sm:text-white/80">
            {t('draw.backDrawHome')}
          </Link>
        </div>

        <form onSubmit={(e) => void save(e)} className="space-y-4">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 40))}
            className="w-full rounded-xl bg-white px-4 py-3 text-base font-black text-kahoot-purple outline-none"
          />

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('draw.addNamesPlaceholder')}
              className="min-h-12 min-w-0 flex-1 rounded-xl bg-white px-4 py-3 text-base font-bold text-kahoot-purple outline-none sm:min-h-0"
            />
            <button
              type="button"
              onClick={addDraft}
              className="min-h-12 rounded-xl bg-white/20 px-4 py-3 text-base font-black text-white sm:min-h-0 sm:bg-white/15"
            >
              {t('draw.addNames')}
            </button>
          </div>
          <p className="text-base leading-relaxed text-white/95 sm:text-sm sm:text-white/70">{t('draw.addNamesHint')}</p>

          {names.length === 0 ? (
            <div className="rounded-2xl bg-white/10 p-8 text-center text-base text-white/90 sm:text-white/70">
              {t('draw.emptyNames')}
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {names.map((name) => (
                <li
                  key={name}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-kahoot-purple"
                >
                  <span className="truncate font-bold">{name}</span>
                  <button
                    type="button"
                    onClick={() => setNames((prev) => prev.filter((item) => item !== name))}
                    className="min-h-11 px-2 text-sm font-black text-answer-red sm:min-h-0 sm:px-0 sm:text-xs"
                  >
                    {t('create.delete')}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {error && <p className="font-bold text-red-200">{error}</p>}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-12 rounded-xl bg-kahoot-magenta px-4 py-3 text-base font-black text-white disabled:opacity-60 sm:min-h-0"
            >
              {saving ? t('create.saving') : t('draw.saveList')}
            </button>
            <button
              type="button"
              onClick={() => setNames([])}
              className="min-h-12 rounded-xl bg-white/15 px-4 py-3 text-base font-black text-white sm:min-h-0 sm:bg-white/10"
            >
              {t('draw.clearNames')}
            </button>
          </div>
        </form>
      </div>

      {saveResult && (
        <SaveResultDialog
          kind={saveResult}
          onBackMenu={() => navigate('/host/draw')}
          onContinue={() => setSaveResult(null)}
          onCloseFailure={() => setSaveResult(null)}
        />
      )}
    </div>
  )
}
