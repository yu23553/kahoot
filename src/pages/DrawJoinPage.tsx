import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DrawWinnerReveal } from '../components/DrawWinnerReveal'
import { FullscreenToggle } from '../components/FullscreenToggle'
import { Logo } from '../components/ui'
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
  const [snapshot, setSnapshot] = useState<DrawSnapshot | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [closed, setClosed] = useState(false)
  const [previewLocked, setPreviewLocked] = useState(false)
  const joiningRef = useRef(false)
  const participantIdRef = useRef<string | null>(null)
  const joinedNameRef = useRef('')

  useEffect(() => {
    joinedNameRef.current = joinedName
  }, [joinedName])

  const applyJoined = useCallback((nextName: string, nextSnapshot: DrawSnapshot, participantId: string) => {
    participantIdRef.current = participantId
    setJoinedName(nextName)
    setSnapshot(nextSnapshot)
    setClosed(false)
    setError('')
    setPreviewLocked(false)
  }, [])

  const rejoinOrPreview = useCallback(async () => {
    if (!isDrawCode(code) || !getSocket().connected) return
    const saved = loadDrawJoin()
    const participantId =
      participantIdRef.current || (saved?.code === code ? saved.participantId : '')
    try {
      if (participantId) {
        const res = await emitDrawAck<DrawAck>('draw:rejoin', { code, participantId })
        if (res.ok && res.snapshot && res.participant) {
          saveDrawJoin({
            code,
            participantId: res.participant.id,
            name: res.participant.name,
          })
          applyJoined(res.participant.name, res.snapshot, res.participant.id)
          return
        }
        if (joinedNameRef.current) {
          saveDrawJoin(null)
          participantIdRef.current = null
          setJoinedName('')
          setSnapshot(null)
          setError(res.message || t('draw.rejoinFailed'))
          return
        }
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
    if (!getSocket().connected) return
    const participantId = participantIdRef.current
    if (!participantId || !joinedNameRef.current) {
      await rejoinOrPreview()
      return
    }
    try {
      const res = await emitDrawAck<DrawAck>('draw:rejoin', { code, participantId })
      if (res.ok && res.snapshot && res.participant) {
        applyJoined(res.participant.name, res.snapshot, res.participant.id)
        return
      }
      saveDrawJoin(null)
      participantIdRef.current = null
      setJoinedName('')
      setSnapshot(null)
      setError(res.message || t('draw.rejoinFailed'))
    } catch {
      try {
        const sync = await emitDrawAck<DrawAck>('draw:sync', { code })
        if (sync.ok && sync.snapshot) {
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

  useDrawCatchUp(isDrawCode(code), () => {
    if (joinedNameRef.current) void syncJoined()
    else void rejoinOrPreview()
  })

  useEffect(() => {
    const socket = getSocket()
    const onUpdate = (next: DrawSnapshot) => {
      if (next.code === code) {
        setSnapshot(next)
        setClosed(false)
      }
    }
    const onClosed = (payload: { code?: string }) => {
      if (!payload?.code || payload.code === code) {
        setClosed(true)
        setSnapshot(null)
        saveDrawJoin(null)
        participantIdRef.current = null
      }
    }
    socket.on('draw:update', onUpdate)
    socket.on('draw:closed', onClosed)
    return () => {
      socket.off('draw:update', onUpdate)
      socket.off('draw:closed', onClosed)
    }
  }, [code])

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
      saveDrawJoin({
        code,
        participantId: res.participant.id,
        name: res.participant.name,
      })
      applyJoined(res.participant.name, res.snapshot, res.participant.id)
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
    return () => {
      void exitPlayFullscreen()
    }
  }, [])

  const winner = snapshot?.winner
  const isWinner = Boolean(winner && joinedName && winner.name === joinedName)
  const showFullscreen = Boolean(joinedName && snapshot && !closed)

  return (
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-10">
      {showFullscreen && <FullscreenToggle />}
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-6">
        <Logo />
        {closed ? (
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
            <p className="text-center text-sm font-bold text-kahoot-purple/60">{t('draw.joinTitle')}</p>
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
                className="w-full rounded-xl bg-[#07c160] py-3 font-black text-white disabled:opacity-60"
              >
                {loading ? t('home.joining') : t('draw.join')}
              </button>
            </form>
          </div>
        )}
        {!joinedName && !closed && (
          <p className={`text-xs font-bold ${connected ? 'text-green-300' : 'text-yellow-200'}`}>
            {connected ? t('home.connected') : t('home.connecting')}
          </p>
        )}
        {!joinedName && (
          <p className="text-center text-xs font-bold text-white/70">{t('draw.noAccount')}</p>
        )}
      </div>
    </div>
  )
}
