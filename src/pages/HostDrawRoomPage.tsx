import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { CollapsibleRoster } from '../components/CollapsibleRoster'
import { DrawInvite } from '../components/DrawInvite'
import { DrawWinnerReveal } from '../components/DrawWinnerReveal'
import { FullscreenToggle } from '../components/FullscreenToggle'
import { Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import {
  hostLoginPath,
  isDrawRoomGoneAck,
  isNeedLoginAck,
  isNoPermissionAck,
  isRoomGoneAck,
} from '../lib/hostSession'
import type { DrawAck, DrawSnapshot } from '../lib/draw'
import { exitPlayFullscreen } from '../lib/fullscreen'
import { getSocket } from '../lib/socket'
import {
  emitDrawAck,
  isDrawSocketError,
  useDrawCatchUp,
  useDrawSocketStatus,
} from '../lib/useDrawLive'

type HostAction = 'lock' | 'unlock' | 'start' | 'stop' | 'again' | 'close' | 'kick'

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
  const { user, loading: authLoading, logout } = useAuth()
  const { t } = useUiLanguage()
  const { connected, reconnecting } = useDrawSocketStatus()
  const [snapshot, setSnapshot] = useState<DrawSnapshot | null>(() =>
    snapshotFromState(location.state, code),
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [action, setAction] = useState<HostAction | null>(null)
  const [rollIndex, setRollIndex] = useState(0)
  const busyRef = useRef(false)
  const joinedRoomRef = useRef(false)
  const snapshotRef = useRef<DrawSnapshot | null>(null)
  const canKick = Boolean(snapshot && !snapshot.locked && snapshot.phase === 'idle')

  useEffect(() => {
    snapshotRef.current = snapshot
  }, [snapshot])

  useEffect(() => {
    return () => {
      void exitPlayFullscreen()
    }
  }, [])

  const applySnapshot = useCallback((next: DrawSnapshot) => {
    if (next.code !== code) return
    setSnapshot(next)
    setError('')
  }, [code])

  const rejoinHost = useCallback(async () => {
    if (!user || !getSocket().connected) return
    try {
      const res = await emitDrawAck<DrawAck>('draw:hostRejoin', { token: user.token, code })
      if (!res.ok || !res.snapshot) {
        joinedRoomRef.current = false
        if (isNeedLoginAck(res)) {
          logout()
          navigate(hostLoginPath(`/host/draw/room/${code}`), { replace: true })
          return
        }
        if (isRoomGoneAck(res) || isNoPermissionAck(res)) {
          navigate('/host/draw', { replace: true })
          return
        }
        if (!snapshotRef.current) setError(res.message || t('draw.roomMissing'))
        return
      }
      joinedRoomRef.current = true
      applySnapshot(res.snapshot)
    } catch (e) {
      if (!snapshotRef.current) {
        setError(isDrawSocketError(e) ? t('draw.needConnect') : t('draw.roomMissing'))
      }
    }
  }, [applySnapshot, code, logout, navigate, t, user])

  const syncRoom = useCallback(async () => {
    if (!user || !getSocket().connected) return
    if (!joinedRoomRef.current) {
      await rejoinHost()
      return
    }
    try {
      const res = await emitDrawAck<DrawAck>('draw:sync', { code })
      if (!res.ok || !res.snapshot) {
        joinedRoomRef.current = false
        await rejoinHost()
        return
      }
      applySnapshot(res.snapshot)
    } catch {
      // 网络抖动时忽略，下一次 connect / 定时再试
    }
  }, [applySnapshot, code, rejoinHost, user])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate('/host/login', { replace: true })
    }
  }, [authLoading, user, navigate])

  useDrawCatchUp(Boolean(user) && !authLoading, () => {
    void rejoinHost()
  })

  useEffect(() => {
    const socket = getSocket()
    const onUpdate = (next: DrawSnapshot) => {
      if (next.code === code) applySnapshot(next)
    }
    const onClosed = () => {
      setError(t('draw.roomClosed'))
      setSnapshot(null)
      joinedRoomRef.current = false
    }
    const onDisconnect = () => {
      joinedRoomRef.current = false
    }
    const onConnect = () => {
      if (!user) return
      void rejoinHost()
    }
    socket.on('draw:update', onUpdate)
    socket.on('draw:closed', onClosed)
    socket.on('disconnect', onDisconnect)
    socket.on('connect', onConnect)
    return () => {
      socket.off('draw:update', onUpdate)
      socket.off('draw:closed', onClosed)
      socket.off('disconnect', onDisconnect)
      socket.off('connect', onConnect)
    }
  }, [applySnapshot, code, rejoinHost, t, user])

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

  const describeError = (e: unknown, fallback: string) => {
    if (isDrawSocketError(e)) {
      return getSocket().connected ? t('draw.noResponse') : t('draw.needConnect')
    }
    return e instanceof Error ? e.message : fallback
  }

  const leaveIfSessionLost = (res: DrawAck) => {
    if (isNeedLoginAck(res)) {
      logout()
      navigate(hostLoginPath(`/host/draw/room/${code}`), { replace: true })
      return true
    }
    if (isDrawRoomGoneAck(res)) {
      navigate('/host/draw', { replace: true })
      return true
    }
    return false
  }

  const run = async (event: string, nextAction: HostAction, extra: Record<string, unknown> = {}) => {
    if (!user || busyRef.current) return
    if (!getSocket().connected) {
      setError(t('draw.needConnect'))
      return
    }
    busyRef.current = true
    setBusy(true)
    setAction(nextAction)
    setError('')
    try {
      const res = await emitDrawAck<DrawAck>(event, { token: user.token, code, ...extra })
      if (!res.ok) {
        if (leaveIfSessionLost(res)) return
        throw new Error(res.message || t('common.error'))
      }
      if (res.snapshot) applySnapshot(res.snapshot)
      else await syncRoom()
    } catch (e) {
      setError(describeError(e, t('common.error')))
      if (getSocket().connected) void syncRoom()
    } finally {
      busyRef.current = false
      setBusy(false)
      setAction(null)
    }
  }

  const onKick = async (participantId: string) => {
    if (!user || busyRef.current) return
    if (!getSocket().connected) {
      setError(t('draw.needConnect'))
      return
    }
    busyRef.current = true
    setBusyId(participantId)
    setAction('kick')
    setError('')
    try {
      const res = await emitDrawAck<DrawAck>('draw:kick', {
        token: user.token,
        code,
        participantId,
      })
      if (!res.ok) {
        if (leaveIfSessionLost(res)) return
        throw new Error(
          res.code === 'DRAW_LOCKED' ? t('draw.kickLocked') : res.message || t('draw.kickFailed'),
        )
      }
      if (res.snapshot) applySnapshot(res.snapshot)
    } catch (e) {
      setError(describeError(e, t('draw.kickFailed')))
    } finally {
      busyRef.current = false
      setBusyId(null)
      setAction(null)
    }
  }

  const closeRoom = async () => {
    if (busyRef.current) return
    if (!user) {
      logout()
      navigate(hostLoginPath(`/host/draw/room/${code}`), { replace: true })
      return
    }
    if (!getSocket().connected) {
      setError(t('draw.needConnect'))
      return
    }
    busyRef.current = true
    setBusy(true)
    setAction('close')
    setError('')
    try {
      const res = await emitDrawAck<DrawAck>('draw:close', { token: user.token, code })
      if (!res.ok) {
        if (leaveIfSessionLost(res)) return
        throw new Error(res.message || t('common.error'))
      }
      navigate('/host/draw')
    } catch (e) {
      setError(describeError(e, t('common.error')))
    } finally {
      busyRef.current = false
      setBusy(false)
      setAction(null)
    }
  }

  const actionsDisabled = busy || !connected || reconnecting || busyId !== null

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
            disabled={actionsDisabled}
            onClick={() => void closeRoom()}
            className="rounded-lg bg-white/10 px-3 py-2 text-sm font-bold text-white hover:bg-white/20 disabled:opacity-50"
          >
            {action === 'close' ? t('draw.closeBusy') : t('draw.closeRoom')}
          </button>
        </div>

        <p className={`text-center text-xs font-bold ${connected ? 'text-green-300' : 'text-yellow-200'}`}>
          {connected ? t('home.connected') : t('home.connecting')}
        </p>
        {(!connected || reconnecting) && (
          <p className="text-center text-sm font-bold text-amber-200">{t('common.reconnectWait')}</p>
        )}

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

        {!snapshot && !error && (
          <p className="text-center font-bold text-white/80">
            {!connected || reconnecting ? t('common.reconnect') : t('common.loading')}
          </p>
        )}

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

        {error && (
          <div className="space-y-3 text-center">
            <p className="font-bold text-red-200">{error}</p>
            <button
              type="button"
              onClick={() => navigate('/host/draw')}
              className="rounded-lg bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20"
            >
              {t('draw.leaveRoom')}
            </button>
          </div>
        )}

        <div className="mx-auto flex w-full max-w-md flex-col gap-3">
          {snapshot?.phase === 'idle' && (
            <button
              type="button"
              disabled={actionsDisabled || snapshot.names.length === 0}
              onClick={() => void run('draw:setLocked', 'lock', { locked: true })}
              className="rounded-2xl bg-kahoot-magenta py-4 text-xl font-black text-white disabled:opacity-50"
            >
              {action === 'lock' ? t('draw.lockBusy') : t('draw.lock')}
            </button>
          )}
          {snapshot?.phase === 'ready' && (
            <>
              <button
                type="button"
                disabled={actionsDisabled}
                onClick={() => void run('draw:start', 'start')}
                className="rounded-2xl bg-kahoot-magenta py-4 text-xl font-black text-white disabled:opacity-50"
              >
                {action === 'start' ? t('draw.startBusy') : t('draw.start')}
              </button>
              <button
                type="button"
                disabled={actionsDisabled}
                onClick={() => void run('draw:setLocked', 'unlock', { locked: false })}
                className="rounded-2xl bg-white/10 py-3 font-black text-white disabled:opacity-50"
              >
                {action === 'unlock' ? t('draw.unlockBusy') : t('draw.unlock')}
              </button>
            </>
          )}
          {snapshot?.phase === 'rolling' && (
            <button
              type="button"
              disabled={actionsDisabled}
              onClick={() => void run('draw:stop', 'stop')}
              className="rounded-2xl bg-answer-yellow py-4 text-xl font-black text-white disabled:opacity-50"
            >
              {action === 'stop' ? t('draw.stopBusy') : t('draw.stop')}
            </button>
          )}
          {snapshot?.phase === 'result' && (
            <button
              type="button"
              disabled={actionsDisabled}
              onClick={() => void run('draw:again', 'again')}
              className="rounded-2xl bg-kahoot-magenta py-4 text-xl font-black text-white disabled:opacity-50"
            >
              {action === 'again' ? t('draw.againBusy') : t('draw.again')}
            </button>
          )}
        </div>

        <section className="rounded-2xl bg-white/10 p-4 backdrop-blur sm:p-6">
          <h2 className="mb-4 text-lg font-black text-white">
            {t('draw.joinedNames', { n: snapshot?.names.length ?? 0 })}
          </h2>
          <CollapsibleRoster
            items={snapshot?.names ?? []}
            empty={<p className="py-8 text-center text-white/60">{t('draw.waitingJoin')}</p>}
            listClassName="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
            renderItem={(item) => (
              <li
                key={item.id}
                className={`flex items-center gap-2 rounded-xl px-3 py-3 font-bold ${
                  snapshot?.winner?.id === item.id
                    ? 'bg-white text-kahoot-purple'
                    : 'bg-white/15 text-white'
                }`}
              >
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                {canKick && (
                  <button
                    type="button"
                    onClick={() => void onKick(item.id)}
                    disabled={busyId === item.id || actionsDisabled}
                    className="shrink-0 rounded-lg bg-answer-red/90 px-2 py-1 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                  >
                    {busyId === item.id ? '…' : t('draw.kick')}
                  </button>
                )}
              </li>
            )}
          />
        </section>
      </div>
    </div>
  )
}
