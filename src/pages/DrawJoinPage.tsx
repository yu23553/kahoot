import { useEffect, useRef, useState, type FormEvent } from 'react'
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
import { emitAck, getSocket } from '../lib/socket'

export default function DrawJoinPage() {
  const { code: codeParam } = useParams()
  const code = (codeParam || '').toUpperCase()
  const { t } = useUiLanguage()
  const [name, setName] = useState('')
  const [joinedName, setJoinedName] = useState('')
  const [snapshot, setSnapshot] = useState<DrawSnapshot | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [closed, setClosed] = useState(false)
  const participantIdRef = useRef('')
  const joinedRef = useRef(false)
  const closedRef = useRef(false)

  const markClosed = () => {
    closedRef.current = true
    joinedRef.current = false
    participantIdRef.current = ''
    setClosed(true)
    setSnapshot(null)
    saveDrawJoin(null)
  }

  const applyJoined = (nextName: string, nextId: string, nextSnapshot: DrawSnapshot) => {
    participantIdRef.current = nextId
    joinedRef.current = true
    closedRef.current = false
    setJoinedName(nextName)
    setSnapshot(nextSnapshot)
    setClosed(false)
    saveDrawJoin({ code, participantId: nextId, name: nextName })
  }

  const catchUp = async () => {
    if (!isDrawCode(code) || closedRef.current) return
    const saved = loadDrawJoin()
    const participantId =
      participantIdRef.current || (saved?.code === code ? saved.participantId : '')
    if (!participantId && !joinedRef.current) return
    try {
      if (participantId) {
        const rejoined = await emitAck<DrawAck>('draw:rejoin', { code, participantId })
        if (rejoined.ok && rejoined.snapshot && rejoined.participant) {
          applyJoined(rejoined.participant.name, rejoined.participant.id, rejoined.snapshot)
          return
        }
        if (rejoined.code === 'DRAW_NOT_FOUND') {
          markClosed()
          return
        }
      }
      const synced = await emitAck<DrawAck>('draw:sync', {
        code,
        participantId: participantId || undefined,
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
        setSnapshot(synced.snapshot)
        setClosed(false)
      }
    } catch {
      // 弱网时等下次重连、回到前台或定时同步
    }
  }

  useEffect(() => {
    if (!isDrawCode(code)) {
      setError(t('draw.invalidCode'))
      return
    }
    let alive = true
    const saved = loadDrawJoin()
    const tryRejoin = async () => {
      if (saved?.code === code && saved.participantId) {
        participantIdRef.current = saved.participantId
        const res = await emitAck<DrawAck>('draw:rejoin', {
          code,
          participantId: saved.participantId,
        })
        if (!alive) return
        if (res.ok && res.snapshot && res.participant) {
          applyJoined(res.participant.name, res.participant.id, res.snapshot)
          return
        }
      }
      const preview = await emitAck<DrawAck & { title?: string; locked?: boolean; phase?: string }>(
        'draw:preview',
        { code },
      )
      if (!alive) return
      if (!preview.ok) {
        setError(preview.message || t('draw.roomMissing'))
        return
      }
      if (preview.locked) setError(t('draw.lockedCannotJoin'))
    }
    void tryRejoin().catch((e) => {
      if (alive) setError(e instanceof Error ? e.message : t('draw.roomMissing'))
    })
    return () => {
      alive = false
    }
  }, [code, t])

  useEffect(() => {
    const socket = getSocket()
    const onUpdate = (next: DrawSnapshot) => {
      if (next.code === code) {
        setSnapshot(next)
        setClosed(false)
        closedRef.current = false
      }
    }
    const onClosed = (payload: { code?: string }) => {
      if (!payload?.code || payload.code === code) {
        markClosed()
      }
    }
    const onConnect = () => {
      if (joinedRef.current || participantIdRef.current) void catchUp()
    }
    socket.on('draw:update', onUpdate)
    socket.on('draw:closed', onClosed)
    socket.on('connect', onConnect)
    return () => {
      socket.off('draw:update', onUpdate)
      socket.off('draw:closed', onClosed)
      socket.off('connect', onConnect)
    }
  }, [code])

  const onJoin = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await emitAck<DrawAck>('draw:join', { code, name })
      if (!res.ok || !res.snapshot || !res.participant) {
        throw new Error(res.message || t('draw.joinFailed'))
      }
      applyJoined(res.participant.name, res.participant.id, res.snapshot)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('draw.joinFailed'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!joinedName || closed) return
    const timer = window.setInterval(() => {
      void catchUp()
    }, 2000)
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
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onResume)
      window.removeEventListener('focus', onResume)
    }
  }, [joinedName, closed, code])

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
                disabled={loading || !isDrawCode(code) || !name.trim()}
                className="w-full rounded-xl bg-[#07c160] py-3 font-black text-white disabled:opacity-60"
              >
                {loading ? t('home.joining') : t('draw.join')}
              </button>
            </form>
          </div>
        )}
        {!joinedName && (
          <p className="text-center text-xs font-bold text-white/70">{t('draw.noAccount')}</p>
        )}
      </div>
    </div>
  )
}
