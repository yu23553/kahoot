import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { DrawInvite } from '../components/DrawInvite'
import { DrawWinnerReveal } from '../components/DrawWinnerReveal'
import { FullscreenToggle } from '../components/FullscreenToggle'
import { Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import type { DrawAck, DrawSnapshot } from '../lib/draw'
import { exitPlayFullscreen } from '../lib/fullscreen'
import { emitAck, getSocket } from '../lib/socket'

type DrawRoomLocationState = {
  snapshot?: DrawSnapshot
}

function snapshotFromState(state: unknown, code: string): DrawSnapshot | null {
  const snapshot = (state as DrawRoomLocationState | null)?.snapshot
  if (!snapshot || snapshot.code !== code) return null
  return snapshot
}

export default function HostDrawRoomPage() {
  const { code: codeParam } = useParams()
  const code = (codeParam || '').toUpperCase()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, loading: authLoading } = useAuth()
  const { t } = useUiLanguage()
  const [snapshot, setSnapshot] = useState<DrawSnapshot | null>(() =>
    snapshotFromState(location.state, code),
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [rollIndex, setRollIndex] = useState(0)
  const canKick = Boolean(snapshot && !snapshot.locked && snapshot.phase === 'idle')

  useEffect(() => {
    return () => {
      void exitPlayFullscreen()
    }
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
      return
    }
    let alive = true
    void emitAck<DrawAck>('draw:hostRejoin', { token: user.token, code })
      .then((res) => {
        if (!alive) return
        if (!res.ok || !res.snapshot) {
          setError(res.message || t('draw.roomMissing'))
          return
        }
        setSnapshot(res.snapshot)
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : t('draw.roomMissing'))
      })
    return () => {
      alive = false
    }
  }, [authLoading, user, code, navigate, t])

  useEffect(() => {
    const socket = getSocket()
    const onUpdate = (next: DrawSnapshot) => {
      if (next.code === code) setSnapshot(next)
    }
    const onClosed = () => {
      setError(t('draw.roomClosed'))
      setSnapshot(null)
    }
    const onConnect = () => {
      if (!user) return
      void emitAck<DrawAck>('draw:hostRejoin', { token: user.token, code })
        .then((res) => {
          if (res.ok && res.snapshot) setSnapshot(res.snapshot)
        })
        .catch(() => undefined)
    }
    socket.on('draw:update', onUpdate)
    socket.on('draw:closed', onClosed)
    socket.on('connect', onConnect)
    return () => {
      socket.off('draw:update', onUpdate)
      socket.off('draw:closed', onClosed)
      socket.off('connect', onConnect)
    }
  }, [code, t, user])

  useEffect(() => {
    if (snapshot?.phase !== 'rolling' || snapshot.names.length === 0) return
    const timer = window.setInterval(() => {
      setRollIndex((prev) => (prev + 1) % snapshot.names.length)
    }, 80)
    return () => window.clearInterval(timer)
  }, [snapshot?.phase, snapshot?.names.length])

  const rollingName = useMemo(() => {
    if (!snapshot || snapshot.names.length === 0) return ''
    return snapshot.names[rollIndex % snapshot.names.length]?.name ?? ''
  }, [snapshot, rollIndex])

  const run = async (event: string, extra: Record<string, unknown> = {}) => {
    if (!user) return
    setBusy(true)
    setError('')
    try {
      const res = await emitAck<DrawAck>(event, { token: user.token, code, ...extra })
      if (!res.ok) throw new Error(res.message || t('common.error'))
      if (res.snapshot) setSnapshot(res.snapshot)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'))
    } finally {
      setBusy(false)
    }
  }

  const onKick = async (participantId: string) => {
    if (!user) return
    setBusyId(participantId)
    setError('')
    try {
      const res = await emitAck<DrawAck>('draw:kick', {
        token: user.token,
        code,
        participantId,
      })
      if (!res.ok) {
        throw new Error(
          res.code === 'DRAW_LOCKED' ? t('draw.kickLocked') : res.message || t('draw.kickFailed'),
        )
      }
      if (res.snapshot) setSnapshot(res.snapshot)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('draw.kickFailed'))
    } finally {
      setBusyId(null)
    }
  }

  const closeRoom = async () => {
    if (!user) return
    setBusy(true)
    try {
      await emitAck('draw:close', { token: user.token, code })
    } finally {
      navigate('/host/draw')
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
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-6 sm:py-10">
      <FullscreenToggle />
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pr-28">
          <Logo size="sm" />
          <button
            type="button"
            onClick={() => void closeRoom()}
            className="rounded-lg bg-white/10 px-3 py-2 text-sm font-bold text-white hover:bg-white/20"
          >
            {t('draw.closeRoom')}
          </button>
        </div>

        <section className="space-y-3 text-center">
          <h1 className="font-display text-2xl font-black text-white sm:text-3xl">
            {snapshot?.title || t('draw.roomTitle')}
          </h1>
          {snapshot?.locked && snapshot.phase !== 'result' && (
            <p className="inline-block rounded-full bg-kahoot-magenta/90 px-4 py-1.5 text-sm font-bold text-white">
              {t('draw.lockedBadge')}
            </p>
          )}
          {snapshot && !snapshot.started && snapshot.phase === 'idle' && (
            <DrawInvite code={snapshot.code} />
          )}
        </section>

        {snapshot && snapshot.phase !== 'idle' && snapshot.phase !== 'result' && (
          <section className="rounded-2xl bg-white p-6 text-center text-kahoot-purple shadow-xl">
            {snapshot.phase === 'rolling' ? (
              <>
                <p className="text-sm font-bold text-kahoot-purple/60">{t('draw.rolling')}</p>
                <div className="animate-draw-roll mt-4 font-display text-4xl font-black">
                  {rollingName || '…'}
                </div>
              </>
            ) : (
              <p className="font-black">{t('draw.readyHint')}</p>
            )}
          </section>
        )}

        {snapshot?.phase === 'result' && snapshot.winner && (
          <DrawWinnerReveal name={snapshot.winner.name} />
        )}

        <section className="rounded-2xl bg-white/10 p-4 backdrop-blur sm:p-6">
          <h2 className="mb-4 text-lg font-black text-white">
            {t('draw.joinedNames', { n: snapshot?.names.length ?? 0 })}
          </h2>
          {!snapshot || snapshot.names.length === 0 ? (
            <p className="py-8 text-center text-white/60">{t('draw.waitingJoin')}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {snapshot.names.map((item) => (
                <li
                  key={item.id}
                  className={`flex items-center gap-2 rounded-xl px-3 py-3 font-bold ${
                    snapshot.winner?.id === item.id
                      ? 'bg-white text-kahoot-purple'
                      : 'bg-white/15 text-white'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  {canKick && (
                    <button
                      type="button"
                      onClick={() => void onKick(item.id)}
                      disabled={busyId === item.id}
                      className="shrink-0 rounded-lg bg-answer-red/90 px-2 py-1 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                    >
                      {busyId === item.id ? '…' : t('draw.kick')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {error && <p className="text-center font-bold text-red-200">{error}</p>}

        <div className="mx-auto flex w-full max-w-md flex-col gap-3">
          {snapshot?.phase === 'idle' && (
            <button
              type="button"
              disabled={busy || !snapshot || snapshot.names.length === 0}
              onClick={() => void run('draw:setLocked', { locked: true })}
              className="rounded-2xl bg-kahoot-magenta py-4 text-xl font-black text-white disabled:opacity-50"
            >
              {t('draw.lock')}
            </button>
          )}
          {snapshot?.phase === 'ready' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run('draw:start')}
                className="rounded-2xl bg-kahoot-magenta py-4 text-xl font-black text-white disabled:opacity-50"
              >
                {t('draw.start')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run('draw:setLocked', { locked: false })}
                className="rounded-2xl bg-white/10 py-3 font-black text-white"
              >
                {t('draw.unlock')}
              </button>
            </>
          )}
          {snapshot?.phase === 'rolling' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run('draw:stop')}
              className="rounded-2xl bg-answer-yellow py-4 text-xl font-black text-white disabled:opacity-50"
            >
              {t('draw.stop')}
            </button>
          )}
          {snapshot?.phase === 'result' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run('draw:again')}
              className="rounded-2xl bg-kahoot-magenta py-4 text-xl font-black text-white disabled:opacity-50"
            >
              {t('draw.again')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
