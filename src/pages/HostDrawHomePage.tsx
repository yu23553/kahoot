import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HostLibraryShell } from '../components/HostLibraryShell'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { api } from '../lib/api'
import type { DrawAck, RemoteDrawList } from '../lib/draw'
import { getSocket } from '../lib/socket'
import { emitDrawAck, isDrawSocketError, useDrawSocketStatus } from '../lib/useDrawLive'

export default function HostDrawHomePage() {
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { t } = useUiLanguage()
  const { connected } = useDrawSocketStatus()
  const [lists, setLists] = useState<RemoteDrawList[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [opening, setOpening] = useState(false)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
      return
    }
    api
      .listDrawLists(user.token)
      .then(setLists)
      .catch((e) => setError(e instanceof Error ? e.message : t('common.loadFailed')))
  }, [user, authLoading, navigate, t])

  const openRoom = async (opts: { listId?: string; title?: string }) => {
    if (!user || busy || opening) return
    if (!getSocket().connected) {
      setError(t('draw.needConnect'))
      return
    }
    setOpening(true)
    setBusy(true)
    setError('')
    try {
      const res = await emitDrawAck<DrawAck>('draw:createRoom', {
        token: user.token,
        listId: opts.listId,
        title: opts.title,
      })
      if (!res.ok || !res.snapshot) throw new Error(res.message || t('draw.createRoomFailed'))
      navigate(`/host/draw/room/${res.snapshot.code}`)
    } catch (e) {
      setError(
        isDrawSocketError(e)
          ? getSocket().connected
            ? t('draw.noResponse')
            : t('draw.needConnect')
          : e instanceof Error
            ? e.message
            : t('draw.createRoomFailed'),
      )
    } finally {
      setOpening(false)
      setBusy(false)
    }
  }

  const createList = async () => {
    if (!user) return
    setBusy(true)
    setError('')
    try {
      const list = await api.createDrawList(user.token, {
        title: t('draw.defaultListTitle'),
        names: [],
      })
      navigate(`/host/draw/list/${list.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  const removeList = async (id: string) => {
    if (!user || !confirm(t('draw.confirmDelete'))) return
    await api.deleteDrawList(user.token, id)
    setLists((prev) => prev.filter((item) => item.id !== id))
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
      library="draw"
      title={t('draw.homeTitle')}
      subtitle={t('draw.homeSubtitle')}
      createLabel={t('dash.createDraw')}
      createDisabled={busy}
      onCreate={() => void createList()}
    >
      <p className={`mb-3 text-xs font-bold ${connected ? 'text-green-300' : 'text-yellow-200'}`}>
        {connected ? t('home.connected') : t('home.connecting')}
      </p>
      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || !connected}
          onClick={() => void openRoom({ title: t('draw.defaultRoomTitle') })}
          className="rounded-xl bg-white/15 px-4 py-3 font-black text-white hover:bg-white/25 disabled:opacity-60"
        >
          {opening ? t('draw.openingRoom') : t('draw.openEmptyRoom')}
        </button>
      </div>

      {error && <p className="mb-4 font-bold text-red-200">{error}</p>}

      {lists.length === 0 ? (
        <div className="rounded-2xl bg-white/10 p-10 text-center text-white/70">{t('draw.emptyLists')}</div>
      ) : (
        <ul className="space-y-3">
          {lists.map((list) => (
            <li
              key={list.id}
              className="flex flex-col gap-3 rounded-2xl bg-white p-4 text-kahoot-purple sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="text-lg font-black">{list.title}</div>
                <div className="text-sm text-kahoot-purple/60">
                  {t('draw.nameCount', { n: list.names.length })}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/host/draw/list/${list.id}`)}
                  className="rounded-lg bg-kahoot-purple/10 px-3 py-2 text-sm font-bold"
                >
                  {t('dash.edit')}
                </button>
                <button
                  type="button"
                  onClick={() => void removeList(list.id)}
                  className="rounded-lg bg-answer-red/10 px-3 py-2 text-sm font-bold text-answer-red"
                >
                  {t('dash.delete')}
                </button>
                <button
                  type="button"
                  disabled={busy || !connected}
                  onClick={() => void openRoom({ listId: list.id })}
                  className="rounded-lg bg-kahoot-purple px-3 py-2 text-sm font-bold text-white disabled:opacity-60"
                >
                  {opening ? t('draw.openingRoom') : t('draw.openRoom')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </HostLibraryShell>
  )
}
