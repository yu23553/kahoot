import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SaveResultDialog } from '../components/SaveResultDialog'
import { Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api } from '../lib/api'
import type { RemoteDrawList } from '../lib/draw'

function parseNames(text: string) {
  return text
    .split(/[,，\n]+/)
    .map((item) => item.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .map((name) => name.slice(0, 40))
}

export default function HostDrawEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t } = useUiLanguage()
  const [list, setList] = useState<RemoteDrawList | null>(null)
  const [title, setTitle] = useState('')
  const [names, setNames] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveResult, setSaveResult] = useState<'success' | 'failure' | null>(null)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
      return
    }
    if (!id) return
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
      const saved = await api.updateDrawList(user.token, id, { title, names })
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

  if (authLoading || !user || !list) {
    return (
      <div className="bg-kahoot-gradient flex min-h-dvh items-center justify-center text-white">
        {error || t('common.loading')}
      </div>
    )
  }

  return (
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <div className="flex items-center justify-between pr-28">
          <Logo size="sm" />
          <Link to="/host/draw" className="text-sm font-bold text-white/80 hover:text-white">
            {t('draw.backDrawHome')}
          </Link>
        </div>

        <form onSubmit={(e) => void save(e)} className="space-y-4">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 40))}
            className="w-full rounded-xl bg-white px-4 py-3 font-black text-kahoot-purple outline-none"
          />

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('draw.addNamesPlaceholder')}
              className="min-w-0 flex-1 rounded-xl bg-white px-4 py-3 font-bold text-kahoot-purple outline-none"
            />
            <button
              type="button"
              onClick={addDraft}
              className="rounded-xl bg-white/15 px-4 py-3 font-black text-white"
            >
              {t('draw.addNames')}
            </button>
          </div>
          <p className="text-sm text-white/70">{t('draw.addNamesHint')}</p>

          {names.length === 0 ? (
            <div className="rounded-2xl bg-white/10 p-8 text-center text-white/70">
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
                    className="text-xs font-black text-answer-red"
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
              className="rounded-xl bg-kahoot-magenta px-4 py-3 font-black text-white disabled:opacity-60"
            >
              {saving ? t('create.saving') : t('draw.saveList')}
            </button>
            <button
              type="button"
              onClick={() => setNames([])}
              className="rounded-xl bg-white/10 px-4 py-3 font-black text-white"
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
