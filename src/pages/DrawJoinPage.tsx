import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DrawWinnerReveal } from '../components/DrawWinnerReveal'
import { FullscreenToggle } from '../components/FullscreenToggle'
import { BrandHeader } from '../components/BrandHeader'
import { useUiLanguage } from '../context/UiLanguageContext'
import {
  isDrawCode,
  loadDrawJoin,
  saveDrawJoin,
  type DrawAck,
  type DrawSnapshot,
} from '../lib/draw'
import { exitPlayFullscreen } from '../lib/fullscreen'
import { getSocket } from '../lib/socket'
import {
  emitDrawAck,
  isDrawSocketError,
  useDrawCatchUp,
  useDrawSocketStatus,
} from '../lib/useDrawLive'

export default function DrawJoinPage() {
  const { code: codeParam } = useParams()
  const code = (codeParam || '').toUpperCase()
  const { t } = useUiLanguage()
  const { connected, reconnecting } = useDrawSocketStatus()
  const [name, setName] = useState('')
  const [joinedName, setJoinedName] = useState('')
  const [participantId, setParticipantId] = useState('')
  const [snapshot, setSnapshot] = useState<DrawSnapshot | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [closed, setClosed] = useState(false)
  const [kicked, setKicked] = useState(false)
  const [previewLocked, setPreviewLocked] = useState(false)
  const joiningRef = useRef(false)
  const participantIdRef = useRef('')
  const joinedRef = useRef(false)
  const closedRef = useRef(false)
  const kickedRef = useRef(false)
  const joinedNameRef = useRef('')
  joinedNameRef.current = joinedName
  participantIdRef.current = participantId
  kickedRef.current = kicked

  const leaveDraw = () => {
    saveDrawJoin(null)
    joinedRef.current = false
    participantIdRef.current = ''
    setJoinedName('')
    setParticipantId('')
    setSnapshot(null)
  }

  const markKicked = () => {
    kickedRef.current = true
    closedRef.current = false
    leaveDraw()
    setKicked(true)
    setError('')
  }

  const markClosed = () => {
    closedRef.current = true
    kickedRef.current = false
    joinedRef.current = false
    participantIdRef.current = ''
    setClosed(true)
    setKicked(false)
    setJoinedName('')
    setParticipantId('')
    setSnapshot(null)
    saveDrawJoin(null)
  }

  const applyJoined = useCallback((nextName: string, nextId: string, nextSnapshot: DrawSnapshot) => {
    participantIdRef.current = nextId
    joinedRef.current = true
    closedRef.current = false
    kickedRef.current = false
    setJoinedName(nextName)
    setParticipantId(nextId)
    setSnapshot(nextSnapshot)
    setClosed(false)
    setKicked(false)
    setError('')
    setPreviewLocked(false)
    saveDrawJoin({ code, participantId: nextId, name: nextName })
  }, [code])

  const missingFromSnapshot = (next: DrawSnapshot) => {
    const currentId = participantIdRef.current
    return Boolean(
      currentId && joinedNameRef.current && !next.names.some((item) => item.id === currentId),
    )
  }

  const catchUp = useCallback(async () => {
    if (!isDrawCode(code) || closedRef.current || kickedRef.current || !getSocket().connected) return
    const saved = loadDrawJoin()
    const nextParticipantId =
      participantIdRef.current || (saved?.code === code ? saved.participantId : '')
    if (!nextParticipantId && !joinedRef.current) return
    try {
      if (nextParticipantId) {
        const rejoined = await emitDrawAck<DrawAck>('draw:rejoin', {
          code,
          participantId: nextParticipantId,
        })
        if (rejoined.ok && rejoined.snapshot && rejoined.participant) {
          applyJoined(rejoined.participant.name, rejoined.participant.id, rejoined.snapshot)
          return
        }
        if (rejoined.code === 'DRAW_NOT_FOUND') {
          markClosed()
          return
        }
      }
      const synced = await emitDrawAck<DrawAck>('draw:sync', {
        code,
        participantId: nextParticipantId || undefined,
      })
      if (!synced.ok) {
        if (synced.code === 'DRAW_NOT_FOUND') markClosed()
        return
      }
      if (synced.participant && synced.snapshot) {
        applyJoined(synced.participant.name, synced.participant.id, synced.snapshot)
        return
      }
      if (synced.snapshot && joinedRef.current) {
        if (missingFromSnapshot(synced.snapshot)) {
          markKicked()
          return
        }
        setSnapshot(synced.snapshot)
        setClosed(false)
      }
    } catch {
      // 弱网时等下次重连、回到前台或定时同步
    }
  }, [applyJoined, code])

  const rejoinOrPreview = useCallback(async () => {
    if (!isDrawCode(code) || !getSocket().connected || kickedRef.current) return
    const saved = loadDrawJoin()
    const nextParticipantId =
      participantIdRef.current || (saved?.code === code ? saved.participantId : '')
    try {
      if (nextParticipantId) {
        const res = await emitDrawAck<DrawAck>('draw:rejoin', { code, participantId: nextParticipantId })
        if (res.ok && res.snapshot && res.participant) {
          applyJoined(res.participant.name, res.participant.id, res.snapshot)
          return
        }
        if (joinedNameRef.current) {
          const synced = await emitDrawAck<DrawAck>('draw:sync', {
            code,
            participantId: nextParticipantId,
          })
          if (synced.snapshot && missingFromSnapshot(synced.snapshot)) {
            markKicked()
            return
          }
          saveDrawJoin(null)
          participantIdRef.current = ''
          joinedRef.current = false
          setJoinedName('')
          setParticipantId('')
          setSnapshot(null)
          setError(res.message || t('draw.rejoinFailed'))
          return
        }
        saveDrawJoin(null)
      }
      if (joinedNameRef.current) return
      const preview = await emitDrawAck<DrawAck & { title?: string; locked?: boolean; phase?: string }>(
        'draw:preview',
        { code },
      )
      if (!preview.ok) {
        setError(preview.message || t('draw.roomMissing'))
        return
      }
      setPreviewLocked(Boolean(preview.locked))
      setError(preview.locked ? t('draw.lockedCannotJoin') : '')
    } catch (e) {
      if (!joinedNameRef.current) {
        setError(isDrawSocketError(e) ? t('draw.needConnect') : t('draw.roomMissing'))
      }
    }
  }, [applyJoined, code, t])

  const syncJoined = useCallback(async () => {
    if (!getSocket().connected || kickedRef.current || closedRef.current) return
    const nextParticipantId = participantIdRef.current
    if (!nextParticipantId || !joinedNameRef.current) {
      await rejoinOrPreview()
      return
    }
    try {
      const res = await emitDrawAck<DrawAck>('draw:rejoin', { code, participantId: nextParticipantId })
      if (res.ok && res.snapshot && res.participant) {
        if (missingFromSnapshot(res.snapshot)) {
          markKicked()
          return
        }
        applyJoined(res.participant.name, res.participant.id, res.snapshot)
        return
      }
      const synced = await emitDrawAck<DrawAck>('draw:sync', {
        code,
        participantId: nextParticipantId,
      })
      if (synced.ok && synced.participant && synced.snapshot) {
        applyJoined(synced.participant.name, synced.participant.id, synced.snapshot)
        return
      }
      if (synced.ok && synced.snapshot) {
        if (missingFromSnapshot(synced.snapshot)) {
          markKicked()
          return
        }
        setSnapshot(synced.snapshot)
        setClosed(false)
        return
      }
      if (synced.code === 'DRAW_NOT_FOUND' || res.code === 'DRAW_NOT_FOUND') {
        markClosed()
        return
      }
      saveDrawJoin(null)
      participantIdRef.current = ''
      joinedRef.current = false
      setJoinedName('')
      setParticipantId('')
      setSnapshot(null)
      setError(res.message || t('draw.rejoinFailed'))
    } catch {
      try {
        const sync = await emitDrawAck<DrawAck>('draw:sync', {
          code,
          participantId: nextParticipantId,
        })
        if (sync.ok && sync.participant && sync.snapshot) {
          applyJoined(sync.participant.name, sync.participant.id, sync.snapshot)
          return
        }
        if (sync.ok && sync.snapshot) {
          if (missingFromSnapshot(sync.snapshot)) {
            markKicked()
            return
          }
          setSnapshot(sync.snapshot)
          setClosed(false)
        }
      } catch {
        // 稍后随 connect / 定时再试
      }
    }
  }, [applyJoined, code, rejoinOrPreview, t])

  useEffect(() => {
    if (!isDrawCode(code)) {
      setError(t('draw.invalidCode'))
    }
  }, [code, t])

  useDrawCatchUp(isDrawCode(code) && !kicked && !closed, () => {
    if (kickedRef.current || closedRef.current) return
    if (joinedNameRef.current) void syncJoined()
    else void rejoinOrPreview()
  })

  useEffect(() => {
    const socket = getSocket()
    const onUpdate = (next: DrawSnapshot) => {
      if (next.code !== code || kickedRef.current) return
      if (missingFromSnapshot(next)) {
        markKicked()
        return
      }
      setSnapshot(next)
      setClosed(false)
      closedRef.current = false
    }
    const onClosed = (payload: { code?: string }) => {
      if (!payload?.code || payload.code === code) {
        markClosed()
      }
    }
    const onKicked = (payload: { code?: string }) => {
      if (payload?.code && payload.code !== code) return
      markKicked()
    }
    const onConnect = () => {
      if (joinedRef.current || participantIdRef.current) void catchUp()
    }
    socket.on('draw:update', onUpdate)
    socket.on('draw:closed', onClosed)
    socket.on('draw:kicked', onKicked)
    socket.on('connect', onConnect)
    return () => {
      socket.off('draw:update', onUpdate)
      socket.off('draw:closed', onClosed)
      socket.off('draw:kicked', onKicked)
      socket.off('connect', onConnect)
    }
  }, [catchUp, code])

  const onJoin = async (e: FormEvent) => {
    e.preventDefault()
    if (joiningRef.current) return
    if (!getSocket().connected) {
      setError(t('draw.needConnect'))
      return
    }
    if (previewLocked) {
      setError(t('draw.lockedCannotJoin'))
      return
    }
    joiningRef.current = true
    setLoading(true)
    setError('')
    try {
      const res = await emitDrawAck<DrawAck>('draw:join', { code, name })
      if (!res.ok || !res.snapshot || !res.participant) {
        throw new Error(res.message || t('draw.joinFailed'))
      }
      applyJoined(res.participant.name, res.participant.id, res.snapshot)
    } catch (err) {
      setError(
        isDrawSocketError(err)
          ? getSocket().connected
            ? t('draw.noResponse')
            : t('draw.needConnect')
          : err instanceof Error
            ? err.message
            : t('draw.joinFailed'),
      )
    } finally {
      joiningRef.current = false
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!joinedName || closed || kicked) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') void catchUp()
    }
    const onResume = () => {
      void catchUp()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onResume)
    window.addEventListener('focus', onResume)
    void catchUp()
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onResume)
      window.removeEventListener('focus', onResume)
    }
  }, [joinedName, closed, kicked, catchUp])

  useEffect(() => {
    return () => {
      void exitPlayFullscreen()
    }
  }, [])

  const winner = snapshot?.winner
  const isWinner = Boolean(winner && joinedName && winner.name === joinedName)
  const showFullscreen = Boolean(joinedName && snapshot && !closed && !kicked)

  return (
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-10">
      {showFullscreen && <FullscreenToggle />}
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-6">
        <BrandHeader centered />
        {kicked ? (
          <div className="w-full rounded-2xl bg-white p-6 text-center text-kahoot-purple shadow-xl">
            <p className="text-xl font-black">{t('draw.kicked')}</p>
            <p className="mt-2 text-sm font-bold text-kahoot-purple/70">{t('draw.kickedHint')}</p>
            <button
              type="button"
              onClick={() => {
                leaveDraw()
                setKicked(false)
                kickedRef.current = false
                setName('')
                setError('')
              }}
              className="mt-4 w-full rounded-xl bg-[#07c160] py-3 font-black text-white"
            >
              {t('draw.joinAgain')}
            </button>
            <Link to="/" className="mt-4 inline-block text-sm font-bold text-kahoot-purple/70">
              {t('common.backHome')}
            </Link>
          </div>
        ) : closed ? (
          <div className="w-full rounded-2xl bg-white p-6 text-center text-kahoot-purple shadow-xl">
            <p className="text-xl font-black">{t('draw.roomClosed')}</p>
            <Link to="/" className="mt-4 inline-block text-sm font-bold text-kahoot-purple/70">
              {t('common.backHome')}
            </Link>
          </div>
        ) : joinedName && snapshot ? (
          <div
            className={`w-full space-y-4 rounded-2xl p-6 text-center shadow-xl ${
              snapshot.phase === 'result' && winner
                ? 'draw-winner-player-card text-white'
                : 'bg-white text-kahoot-purple'
            }`}
          >
            <p
              className={`text-sm font-bold ${
                snapshot.phase === 'result' && winner ? 'text-white/65' : 'text-kahoot-purple/60'
              }`}
            >
              {t('draw.youJoined')}
            </p>
            <p className="text-2xl font-black">{joinedName}</p>
            {(!connected || reconnecting) && (
              <p className="text-sm font-bold text-amber-500">{t('common.reconnectShort')}</p>
            )}
            {snapshot.phase === 'rolling' ? (
              <p className="text-lg font-black">{t('draw.participantRolling')}</p>
            ) : snapshot.phase === 'result' && winner ? (
              <>
                <DrawWinnerReveal name={winner.name} compact />
                {isWinner && <p className="font-black text-[#ffd84a]">{t('draw.youWon')}</p>}
              </>
            ) : snapshot.locked || snapshot.phase === 'ready' ? (
              <p className="font-bold">{t('draw.waitDraw')}</p>
            ) : (
              <p className="font-bold">{t('draw.waitLock')}</p>
            )}
          </div>
        ) : (
          <div className="w-full rounded-2xl bg-white p-5 text-kahoot-purple shadow-xl">
            <p className="text-center text-base font-bold text-kahoot-purple/80 sm:text-sm sm:text-kahoot-purple/60">{t('draw.joinTitle')}</p>
            <div className="my-3 text-center font-display text-3xl font-black tracking-[0.18em]">
              {code || '------'}
            </div>
            <form onSubmit={(e) => void onJoin(e)} className="space-y-3">
              <input
                placeholder={t('draw.namePlaceholder')}
                value={name}
                autoFocus
                onChange={(e) => setName(e.target.value.slice(0, 40))}
                className="w-full rounded-xl border-2 border-kahoot-purple/20 px-4 py-3 text-center font-bold outline-none focus:border-kahoot-purple"
              />
              {error && <p className="text-center text-sm font-bold text-answer-red">{error}</p>}
              <button
                type="submit"
                disabled={
                  loading || !connected || previewLocked || !isDrawCode(code) || !name.trim()
                }
                className="min-h-12 w-full rounded-xl bg-[#07c160] py-3 text-base font-black text-white disabled:opacity-60 sm:min-h-0"
              >
                {loading ? t('home.joining') : t('draw.join')}
              </button>
            </form>
          </div>
        )}
        {!joinedName && !closed && !kicked && (
          <p className={`text-sm font-bold ${connected ? 'text-green-300' : 'text-yellow-200'}`}>
            {connected ? t('home.connected') : t('home.connecting')}
          </p>
        )}
        {!joinedName && !kicked && (
          <p className="text-center text-sm font-bold text-white/95 sm:text-xs sm:text-white/70">{t('draw.noAccount')}</p>
        )}
      </div>
    </div>
  )
}
