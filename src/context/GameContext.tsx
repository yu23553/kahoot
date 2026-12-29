import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from './AuthContext'
import { emitAck, getSocket } from '../lib/socket'
import { HOST_CLOSED_REASON, isHostClosedPayload, isRoomClosedPayload } from '../lib/roomClosed'
import {
  HostRoomError,
  isNeedLoginAck,
  isNoPermissionAck,
  isRoomGoneAck,
} from '../lib/hostSession'
import type {
  FillAnswerStat,
  GamePhase,
  MyAnswer,
  Player,
  PlayerRoundResult,
  PublicQuestion,
  QuestionType,
  RoundStatsView,
} from '../types'

type Role = 'none' | 'host' | 'player'

type AnswerPayload = {
  optionIndex?: number
  text?: string
  order?: string[]
}

type SessionPersist = {
  role: Role
  pin: string
  playerId?: string
}

type GameContextValue = {
  role: Role
  pin: string
  quizTitle: string
  questionCount: number
  players: Player[]
  currentPlayerId: string | null
  phase: GamePhase
  locked: boolean
  currentQuestionIndex: number
  timeLeft: number
  introProgress: number
  introType: QuestionType | null
  currentQuestion: {
    id: string
    type: QuestionType
    text: string
    timeLimit: number
    options?: string[]
    items?: string[]
    correctIndex?: number
    acceptAnswers?: string[]
    language?: string
  } | null
  myAnswer: MyAnswer
  correctIndex: number | null
  correctAnswers: string[] | null
  correctOrder: string[] | null
  answerCounts: number[]
  correctCount: number
  lastRoundScores: Record<string, number>
  roundStats: RoundStatsView | null
  answeredCount: number
  sortedPlayers: Player[]
  connected: boolean
  reconnecting: boolean
  error: string
  roomClosed: boolean
  closedByHost: boolean
  clearError: () => void
  dismissRoomClosed: () => void
  createRoom: (quizId: string) => Promise<void>
  myLanguage: string | null
  roomLanguages: { code: string; label: string }[]
  setQuizLanguage: (language: string) => Promise<void>
  joinGame: (pin: string, nickname: string, language?: string) => Promise<void>
  previewRoom: (
    pin: string,
  ) => Promise<{
    title: string
    languages: { code: string; label: string }[]
    defaultLanguage: string
    locked?: boolean
  }>
  startGame: () => Promise<void>
  nextQuestion: () => Promise<void>
  submitAnswer: (payload: AnswerPayload) => Promise<void>
  kickPlayer: (playerId: string) => Promise<void>
  setRoomLocked: (locked: boolean) => Promise<void>
  backToLobby: () => Promise<void>
  closeRoom: () => Promise<void>
  leaveHostRoom: () => void
  goHome: () => void
}

const GameContext = createContext<GameContextValue | null>(null)
const SESSION_KEY = 'kahoot_game_session_v1'
const CLOSED_NOTICE_KEY = 'kahoot_room_closed_notice_v1'

function calcTimeLeft(endsAt?: number) {
  if (!endsAt) return 0
  return Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
}

const PHASE_RANK: Record<string, number> = {
  idle: 0,
  lobby: 1,
  intro: 2,
  question: 3,
  stats: 4,
  finished: 5,
}

/** 对局进度：题号优先，同题内 intro < question < stats */
function progressKey(phase: string, index: number) {
  if (phase === 'finished') return 1_000_000
  if (phase === 'idle' || phase === 'lobby') return 0
  return index * 10 + (PHASE_RANK[phase] ?? 0)
}

/** 远端阶段落后于本地：过期 intro/show/sync 不得把界面拨回去 */
function isBehindLocal(
  localPhase: string,
  localIndex: number,
  remotePhase: string,
  remoteIndex: number,
) {
  if (remotePhase === 'lobby' || remotePhase === 'idle' || remotePhase === 'finished') {
    return false
  }
  if (localPhase === 'idle' || localPhase === 'lobby' || localPhase === 'finished') {
    return false
  }
  return progressKey(remotePhase, remoteIndex) < progressKey(localPhase, localIndex)
}

function snapshotIndex(snapshot: Record<string, unknown>) {
  if (typeof snapshot.currentQuestionIndex === 'number') return snapshot.currentQuestionIndex
  const question = snapshot.question
  if (question && typeof question === 'object' && typeof (question as PublicQuestion).index === 'number') {
    return (question as PublicQuestion).index
  }
  if (typeof snapshot.questionIndex === 'number') return snapshot.questionIndex
  return 0
}

function parseMyAnswer(raw: unknown): MyAnswer {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  if (typeof obj.optionIndex === 'number') return { optionIndex: obj.optionIndex }
  if (typeof obj.text === 'string') {
    return {
      text: obj.text,
      similarity: typeof obj.similarity === 'number' ? obj.similarity : undefined,
    }
  }
  if (Array.isArray(obj.order)) return { order: obj.order.map(String) }
  return null
}

function saveSession(data: SessionPersist | null) {
  try {
    if (!data || data.role === 'none' || !data.pin) {
      sessionStorage.removeItem(SESSION_KEY)
      return
    }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(data))
  } catch {
    // ignore
  }
}

function loadSession(): SessionPersist | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    return JSON.parse(raw) as SessionPersist
  } catch {
    return null
  }
}

type ClosedNotice = { hostClosed: boolean }

function saveClosedNotice(data: ClosedNotice | null) {
  try {
    if (!data) {
      sessionStorage.removeItem(CLOSED_NOTICE_KEY)
      return
    }
    sessionStorage.setItem(CLOSED_NOTICE_KEY, JSON.stringify(data))
  } catch {
    // ignore
  }
}

function loadClosedNotice(): ClosedNotice | null {
  try {
    const raw = sessionStorage.getItem(CLOSED_NOTICE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ClosedNotice
    if (!parsed || typeof parsed !== 'object') return null
    return { hostClosed: Boolean(parsed.hostClosed) }
  } catch {
    return null
  }
}

function parseRoundStats(payload: Record<string, unknown>): RoundStatsView {
  return {
    questionIndex: Number(payload.questionIndex ?? 0),
    type: (payload.type as QuestionType) || 'choice',
    questionText: String(payload.questionText ?? ''),
    correctIndex: typeof payload.correctIndex === 'number' ? payload.correctIndex : null,
    correctAnswers: Array.isArray(payload.correctAnswers)
      ? (payload.correctAnswers as string[])
      : null,
    correctOrder: Array.isArray(payload.correctOrder) ? (payload.correctOrder as string[]) : null,
    answerCounts: Array.isArray(payload.answerCounts)
      ? (payload.answerCounts as number[])
      : [0, 0, 0, 0],
    fillAnswers: Array.isArray(payload.fillAnswers)
      ? (payload.fillAnswers as FillAnswerStat[])
      : [],
    correctCount: Number(payload.correctCount ?? 0),
    answeredCount: Number(payload.answeredCount ?? 0),
    totalPlayers: Number(payload.totalPlayers ?? 0),
    accuracy: Number(payload.accuracy ?? 0),
    roundScores:
      payload.roundScores && typeof payload.roundScores === 'object'
        ? (payload.roundScores as Record<string, number>)
        : {},
    playerResults:
      payload.playerResults && typeof payload.playerResults === 'object'
        ? (payload.playerResults as Record<string, PlayerRoundResult>)
        : {},
    hasNext: Boolean(payload.hasNext),
    options: Array.isArray(payload.options) ? (payload.options as string[]) : undefined,
  }
}

/** 从服务端 locales 包中取出当前语言文案；兼容旧版「顶层已展开」载荷 */
function resolveLocalizedPayload(
  payload: Record<string, unknown>,
  preferredLang: string | null,
): Record<string, unknown> {
  const locales = payload.locales
  const defaultLanguage =
    typeof payload.defaultLanguage === 'string' ? payload.defaultLanguage : null
  if (!locales || typeof locales !== 'object') return payload
  const map = locales as Record<string, Record<string, unknown>>
  const want = preferredLang || defaultLanguage
  const picked = (want && map[want]) || (defaultLanguage && map[defaultLanguage]) || null
  if (!picked) return payload
  return { ...payload, ...picked }
}

export function GameProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const initialSession = loadSession()
  const initialClosedNotice = loadClosedNotice()
  const [role, setRole] = useState<Role>(initialSession?.role === 'host' || initialSession?.role === 'player' ? initialSession.role : 'none')
  const [pin, setPin] = useState(initialSession?.pin ?? '')
  const [quizTitle, setQuizTitle] = useState('')
  const [questionCount, setQuestionCount] = useState(0)
  const [players, setPlayers] = useState<Player[]>([])
  const [currentPlayerId, setCurrentPlayerId] = useState<string | null>(initialSession?.playerId ?? null)
  const [phase, setPhase] = useState<GamePhase>('idle')
  const [locked, setLocked] = useState(false)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [timeLeft, setTimeLeft] = useState(0)
  const [endsAt, setEndsAt] = useState(0)
  const [introEndsAt, setIntroEndsAt] = useState(0)
  const [introDurationMs, setIntroDurationMs] = useState(5000)
  const [introProgress, setIntroProgress] = useState(1)
  const [introType, setIntroType] = useState<QuestionType | null>(null)
  const [questionMeta, setQuestionMeta] = useState<PublicQuestion | null>(null)
  const [myAnswer, setMyAnswer] = useState<MyAnswer>(null)
  const [correctIndex, setCorrectIndex] = useState<number | null>(null)
  const [correctAnswers, setCorrectAnswers] = useState<string[] | null>(null)
  const [correctOrder, setCorrectOrder] = useState<string[] | null>(null)
  const [answerCounts, setAnswerCounts] = useState<number[]>([0, 0, 0, 0])
  const [correctCount, setCorrectCount] = useState(0)
  const [lastRoundScores, setLastRoundScores] = useState<Record<string, number>>({})
  const [roundStats, setRoundStats] = useState<RoundStatsView | null>(null)
  const [answeredCount, setAnsweredCount] = useState(0)
  const [connected, setConnected] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const [error, setError] = useState('')
  const [roomClosed, setRoomClosed] = useState(Boolean(initialClosedNotice))
  const [closedByHost, setClosedByHost] = useState(Boolean(initialClosedNotice?.hostClosed))
  const [myLanguage, setMyLanguage] = useState<string | null>(null)
  const [roomLanguages, setRoomLanguages] = useState<{ code: string; label: string }[]>([])

  const roleRef = useRef(role)
  const pinRef = useRef(pin)
  const playerIdRef = useRef(currentPlayerId)
  const tokenRef = useRef(user?.token)
  const myLanguageRef = useRef(myLanguage)
  const phaseRef = useRef(phase)
  const questionIndexRef = useRef(currentQuestionIndex)
  const myAnswerRef = useRef(myAnswer)
  const syncInFlightRef = useRef(false)
  const syncQueuedRef = useRef(false)
  roleRef.current = role
  pinRef.current = pin
  playerIdRef.current = currentPlayerId
  tokenRef.current = user?.token
  myLanguageRef.current = myLanguage
  phaseRef.current = phase
  questionIndexRef.current = currentQuestionIndex
  myAnswerRef.current = myAnswer

  const persist = useCallback((nextRole: Role, nextPin: string, nextPlayerId?: string | null) => {
    saveSession({
      role: nextRole,
      pin: nextPin,
      playerId: nextPlayerId || undefined,
    })
  }, [])

  const resetLocalGame = useCallback(() => {
    setRole('none')
    setPin('')
    setQuizTitle('')
    setQuestionCount(0)
    setPlayers([])
    setCurrentPlayerId(null)
    setPhase('idle')
    setLocked(false)
    setQuestionMeta(null)
    setMyAnswer(null)
    setCorrectIndex(null)
    setCorrectAnswers(null)
    setCorrectOrder(null)
    setLastRoundScores({})
    setRoundStats(null)
    setAnsweredCount(0)
    setIntroType(null)
    setMyLanguage(null)
    setRoomLanguages([])
    saveSession(null)
  }, [])

  const markRoomClosed = useCallback(
    (payload?: { code?: string; reason?: string; hostClosed?: boolean; message?: string }) => {
      const wasHost = roleRef.current === 'host'
      const hostClosed = isHostClosedPayload(payload) || payload?.reason === HOST_CLOSED_REASON
      resetLocalGame()
      if (wasHost) {
        setRoomClosed(false)
        setClosedByHost(false)
        setError('')
        return
      }
      setRoomClosed(true)
      setClosedByHost(hostClosed || isRoomClosedPayload(payload))
      saveClosedNotice({ hostClosed: hostClosed || isRoomClosedPayload(payload) })
      setError(hostClosed ? '主持人已关闭房间' : payload?.message || '房间已关闭')
    },
    [resetLocalGame],
  )

  const applySnapshot = useCallback((snapshot: Record<string, unknown>) => {
    const snapPhase = typeof snapshot.phase === 'string' ? snapshot.phase : ''
    const snapIndex = snapshotIndex(snapshot)
    if (
      snapPhase &&
      isBehindLocal(phaseRef.current, questionIndexRef.current, snapPhase, snapIndex)
    ) {
      return
    }

    if (typeof snapshot.pin === 'string') setPin(snapshot.pin)
    if (typeof snapshot.title === 'string') setQuizTitle(snapshot.title)
    if (typeof snapshot.questionCount === 'number') setQuestionCount(snapshot.questionCount)
    if (typeof snapshot.phase === 'string') {
      setPhase(snapshot.phase as GamePhase)
      phaseRef.current = snapshot.phase as GamePhase
    }
    if (Array.isArray(snapshot.players)) setPlayers(snapshot.players as Player[])
    if (typeof snapshot.locked === 'boolean') setLocked(snapshot.locked)
    if (typeof snapshot.currentQuestionIndex === 'number') {
      setCurrentQuestionIndex(snapshot.currentQuestionIndex)
      questionIndexRef.current = snapshot.currentQuestionIndex
    }

    if (snapshot.phase === 'intro') {
      setIntroType((snapshot.type as QuestionType) || 'choice')
      if (typeof snapshot.introEndsAt === 'number') setIntroEndsAt(snapshot.introEndsAt)
      if (typeof snapshot.durationMs === 'number') setIntroDurationMs(snapshot.durationMs)
      setRoundStats(null)
    }

    if (snapshot.question && typeof snapshot.question === 'object') {
      const q = snapshot.question as PublicQuestion
      setQuestionMeta(q)
      setCurrentQuestionIndex(q.index)
      questionIndexRef.current = q.index
      if (snapshot.phase !== 'intro') {
        setEndsAt(q.endsAt)
        setTimeLeft(calcTimeLeft(q.endsAt))
      }
      setIntroType(q.type)
    } else if (snapshot.phase === 'intro') {
      setQuestionMeta(null)
    }
    setMyAnswer(parseMyAnswer(snapshot.myAnswer))
    if (typeof snapshot.correctIndex === 'number') setCorrectIndex(snapshot.correctIndex)
    if (Array.isArray(snapshot.correctAnswers)) setCorrectAnswers(snapshot.correctAnswers as string[])
    if (Array.isArray(snapshot.correctOrder)) setCorrectOrder(snapshot.correctOrder as string[])
    if (Array.isArray(snapshot.answerCounts)) setAnswerCounts(snapshot.answerCounts as number[])
    if (snapshot.roundScores && typeof snapshot.roundScores === 'object') {
      setLastRoundScores(snapshot.roundScores as Record<string, number>)
    }
    if (typeof snapshot.answeredCount === 'number') setAnsweredCount(snapshot.answeredCount)
    if (typeof snapshot.correctCount === 'number') setCorrectCount(snapshot.correctCount)
    if (Array.isArray(snapshot.languages)) {
      setRoomLanguages(snapshot.languages as { code: string; label: string }[])
    }
    if (typeof snapshot.myLanguage === 'string') setMyLanguage(snapshot.myLanguage)

    if (snapshot.phase === 'stats') {
      setRoundStats(parseRoundStats(snapshot))
      setPhase('stats')
    }

    if (snapshot.phase === 'finished') {
      setRoundStats(null)
      setPhase('finished')
    }
  }, [])

  const requestSync = useCallback(async () => {
    const livePin = pinRef.current
    if (!livePin) return
    if (syncInFlightRef.current) {
      syncQueuedRef.current = true
      return
    }
    syncInFlightRef.current = true
    try {
      const res = await emitAck<{
        ok: boolean
        snapshot?: Record<string, unknown>
        code?: string
        reason?: string
        hostClosed?: boolean
        message?: string
      }>('room:sync', { pin: livePin }, 8000)
      if (!res.ok && isRoomClosedPayload(res)) {
        markRoomClosed(res)
        return
      }
      if (res.ok && res.snapshot) applySnapshot(res.snapshot)
    } catch {
      // 网络抖动时忽略，后续 advance / 定时再试
    } finally {
      syncInFlightRef.current = false
      if (syncQueuedRef.current) {
        syncQueuedRef.current = false
        void requestSync()
      }
    }
  }, [applySnapshot, markRoomClosed])

  const tryReconnect = useCallback(async () => {
    const session = loadSession()
    const liveRole = roleRef.current !== 'none' ? roleRef.current : session?.role
    const livePin = pinRef.current || session?.pin
    const livePlayerId = playerIdRef.current || session?.playerId
    if (!liveRole || liveRole === 'none' || !livePin) return

    if (!getSocket().connected) setReconnecting(true)
    try {
      if (liveRole === 'host') {
        const token = tokenRef.current
        if (!token) return
        const res = await emitAck<{
          ok: boolean
          message?: string
          code?: string
          reason?: string
          hostClosed?: boolean
          snapshot?: Record<string, unknown>
        }>('host:rejoin', { token, pin: livePin })
        if (!res.ok || !res.snapshot) {
          if (isNeedLoginAck(res)) {
            if (res.message) setError(res.message)
            return
          }
          if (isRoomClosedPayload(res) || isRoomGoneAck(res)) {
            markRoomClosed({ ...res, hostClosed: true, reason: HOST_CLOSED_REASON })
            return
          }
          if (isNoPermissionAck(res)) {
            resetLocalGame()
            setError('')
            return
          }
          if (res.message) setError(res.message)
          return
        }
        setRole('host')
        setPin(livePin)
        persist('host', livePin)
        applySnapshot(res.snapshot)
      } else if (liveRole === 'player' && livePlayerId) {
        const res = await emitAck<{
          ok: boolean
          message?: string
          code?: string
          reason?: string
          hostClosed?: boolean
          player?: Player
          snapshot?: Record<string, unknown>
        }>('player:rejoin', { pin: livePin, playerId: livePlayerId })
        if (!res.ok || !res.player) {
          if (isRoomClosedPayload(res)) {
            markRoomClosed(res)
            return
          }
          saveSession(null)
          setError(res.message || '重连失败，请重新加入')
          setRole('none')
          setPin('')
          setCurrentPlayerId(null)
          setPhase('idle')
          return
        }
        setRole('player')
        setCurrentPlayerId(res.player.id)
        setPin(livePin)
        persist('player', livePin, res.player.id)
        if (res.snapshot) applySnapshot(res.snapshot)
      }
    } catch {
      // 稍后随 socket 再试
    } finally {
      setReconnecting(false)
    }
  }, [applySnapshot, markRoomClosed, persist, resetLocalGame])

  useEffect(() => {
    const socket = getSocket()
    const onConnect = () => {
      setConnected(true)
      void tryReconnect()
    }
    const onDisconnect = () => {
      setConnected(false)
      setReconnecting(true)
    }

    const onLobby = (payload: {
      pin: string
      title: string
      questionCount: number
      phase: GamePhase
      players: Player[]
      locked?: boolean
      languages?: { code: string; label: string }[]
    }) => {
      setPin(payload.pin)
      setQuizTitle(payload.title)
      setQuestionCount(payload.questionCount)
      setPhase(payload.phase)
      setPlayers(payload.players)
      if (typeof payload.locked === 'boolean') setLocked(payload.locked)
      if (Array.isArray(payload.languages)) setRoomLanguages(payload.languages)
    }

    const preferredLang = () =>
      roleRef.current === 'host' ? null : myLanguageRef.current

    const onIntro = (payload: Record<string, unknown> & { players?: Player[] }) => {
      const resolved = resolveLocalizedPayload(payload, preferredLang())
      const index = Number(resolved.index ?? payload.index ?? 0)
      if (isBehindLocal(phaseRef.current, questionIndexRef.current, 'intro', index)) return
      setPhase('intro')
      phaseRef.current = 'intro'
      if (Array.isArray(resolved.players)) setPlayers(resolved.players as Player[])
      else if (Array.isArray(payload.players)) setPlayers(payload.players)
      setCurrentQuestionIndex(index)
      questionIndexRef.current = index
      setQuestionCount(Number(resolved.total ?? payload.total ?? 0))
      setIntroType(((resolved.type ?? payload.type) as QuestionType) || 'choice')
      setIntroEndsAt(Number(resolved.introEndsAt ?? payload.introEndsAt ?? 0))
      setIntroDurationMs(Number(resolved.durationMs ?? payload.durationMs ?? 5000))
      setIntroProgress(1)
      const preview = resolved.question as PublicQuestion | undefined
      if (preview && typeof preview === 'object') setQuestionMeta(preview)
      else setQuestionMeta(null)
      setMyAnswer(null)
      setCorrectIndex(null)
      setCorrectAnswers(null)
      setCorrectOrder(null)
      setAnswerCounts([0, 0, 0, 0])
      setCorrectCount(0)
      setLastRoundScores({})
      setRoundStats(null)
      setAnsweredCount(0)
      if (Number(resolved.introEndsAt ?? payload.introEndsAt ?? 0) <= Date.now()) {
        void requestSync()
      }
    }

    const onQuestionShow = (payload: Record<string, unknown> & { players?: Player[] }) => {
      const resolved = resolveLocalizedPayload(payload, preferredLang())
      const question = resolved.question as PublicQuestion | undefined
      if (!question || typeof question !== 'object') return
      if (isBehindLocal(phaseRef.current, questionIndexRef.current, 'question', question.index)) {
        return
      }
      setPhase('question')
      phaseRef.current = 'question'
      if (Array.isArray(resolved.players)) setPlayers(resolved.players as Player[])
      else if (Array.isArray(payload.players)) setPlayers(payload.players)
      setQuestionMeta(question)
      setCurrentQuestionIndex(question.index)
      questionIndexRef.current = question.index
      setEndsAt(question.endsAt)
      setTimeLeft(calcTimeLeft(question.endsAt))
      setIntroType(question.type)
      setMyAnswer(null)
      setCorrectIndex(null)
      setCorrectAnswers(null)
      setCorrectOrder(null)
      setAnswerCounts([0, 0, 0, 0])
      setCorrectCount(0)
      setLastRoundScores({})
      setRoundStats(null)
      setAnsweredCount(0)
    }

    const onStats = (payload: Record<string, unknown> & { players?: Player[] }) => {
      const resolved = resolveLocalizedPayload(payload, preferredLang())
      const stats = parseRoundStats(resolved)
      if (isBehindLocal(phaseRef.current, questionIndexRef.current, 'stats', stats.questionIndex)) {
        return
      }
      setPhase('stats')
      phaseRef.current = 'stats'
      if (Array.isArray(resolved.players)) setPlayers(resolved.players as Player[])
      else if (Array.isArray(payload.players)) setPlayers(payload.players)
      setRoundStats(stats)
      setCorrectIndex(stats.correctIndex)
      setCorrectAnswers(stats.correctAnswers)
      setCorrectOrder(stats.correctOrder)
      setAnswerCounts(stats.answerCounts)
      setCorrectCount(stats.correctCount)
      setLastRoundScores(stats.roundScores)
      setCurrentQuestionIndex(stats.questionIndex)
      questionIndexRef.current = stats.questionIndex
    }

    const onProgress = (payload: { answeredCount: number }) => {
      setAnsweredCount(payload.answeredCount)
    }

    /** 房间已推进但本地仍停在旧阶段 → 主动拉快照（修复单人卡住） */
    const onAdvance = (payload: {
      phase?: GamePhase
      currentQuestionIndex?: number
      answeredCount?: number
      totalPlayers?: number
    }) => {
      if (typeof payload.answeredCount === 'number') setAnsweredCount(payload.answeredCount)
      const remotePhase = payload.phase
      const remoteIndex =
        typeof payload.currentQuestionIndex === 'number'
          ? payload.currentQuestionIndex
          : questionIndexRef.current
      const localPhase = phaseRef.current
      const localIndex = questionIndexRef.current
      const drifted =
        (remotePhase && remotePhase !== localPhase) || remoteIndex !== localIndex
      // 已答题仍停在 question，而房间已进入 stats/intro/下一题
      const stuckAfterAnswer =
        Boolean(myAnswerRef.current) &&
        localPhase === 'question' &&
        Boolean(remotePhase) &&
        remotePhase !== 'question'
      // 导读倒计时已结束但本地仍停在 intro，房间可能已进入答题
      const introExpired =
        localPhase === 'intro' &&
        Boolean(remotePhase) &&
        remotePhase !== 'intro'
      if (drifted || stuckAfterAnswer || introExpired) void requestSync()
    }

    const onAccepted = (payload: unknown) => {
      setMyAnswer(parseMyAnswer(payload))
    }

    const onEnd = (payload: { players: Player[] }) => {
      setPhase('finished')
      phaseRef.current = 'finished'
      setPlayers(payload.players)
      setRoundStats(null)
    }

    const onReset = () => {
      setPhase('lobby')
      phaseRef.current = 'lobby'
      questionIndexRef.current = 0
      setMyAnswer(null)
      setCorrectIndex(null)
      setCorrectAnswers(null)
      setCorrectOrder(null)
      setQuestionMeta(null)
      setLastRoundScores({})
      setRoundStats(null)
      setAnsweredCount(0)
      setCurrentQuestionIndex(0)
      setIntroType(null)
    }

    const onClosed = (payload: {
      reason?: string
      code?: string
      hostClosed?: boolean
    }) => {
      markRoomClosed(payload)
    }

    const onKicked = (payload: { reason?: string }) => {
      setError(payload.reason || '你已被主持人移出房间')
      setRole('none')
      setPin('')
      setPhase('idle')
      setPlayers([])
      setCurrentPlayerId(null)
      setLocked(false)
      setQuizTitle('')
      setQuestionCount(0)
      saveSession(null)
    }

    /** 中途切换答题语言：只刷新题面/统计文案，不重置作答与阶段 */
    const onLanguage = (payload: {
      myLanguage?: string
      question?: PublicQuestion
      questionText?: string
      correctAnswers?: string[]
      correctOrder?: string[]
      options?: string[]
    }) => {
      if (typeof payload.myLanguage === 'string') setMyLanguage(payload.myLanguage)
      if (payload.question && typeof payload.question === 'object') {
        setQuestionMeta(payload.question)
        if (typeof payload.question.endsAt === 'number') {
          setEndsAt(payload.question.endsAt)
          setTimeLeft(calcTimeLeft(payload.question.endsAt))
        }
      }
      setRoundStats((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          questionText:
            typeof payload.questionText === 'string' ? payload.questionText : prev.questionText,
          correctAnswers: Array.isArray(payload.correctAnswers)
            ? payload.correctAnswers
            : prev.correctAnswers,
          correctOrder: Array.isArray(payload.correctOrder)
            ? payload.correctOrder
            : prev.correctOrder,
          options: Array.isArray(payload.options) ? payload.options : prev.options,
        }
      })
      if (Array.isArray(payload.correctAnswers)) setCorrectAnswers(payload.correctAnswers)
      if (Array.isArray(payload.correctOrder)) setCorrectOrder(payload.correctOrder)
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('lobby:update', onLobby)
    socket.on('question:intro', onIntro)
    socket.on('question:show', onQuestionShow)
    socket.on('question:stats', onStats)
    socket.on('answer:progress', onProgress)
    socket.on('answer:accepted', onAccepted)
    socket.on('room:advance', onAdvance)
    socket.on('game:end', onEnd)
    socket.on('game:reset', onReset)
    socket.on('room:closed', onClosed)
    socket.on('player:kicked', onKicked)
    socket.on('player:language', onLanguage)
    setConnected(socket.connected)
    if (socket.connected) void tryReconnect()

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('lobby:update', onLobby)
      socket.off('question:intro', onIntro)
      socket.off('question:show', onQuestionShow)
      socket.off('question:stats', onStats)
      socket.off('answer:progress', onProgress)
      socket.off('answer:accepted', onAccepted)
      socket.off('room:advance', onAdvance)
      socket.off('game:end', onEnd)
      socket.off('game:reset', onReset)
      socket.off('room:closed', onClosed)
      socket.off('player:kicked', onKicked)
      socket.off('player:language', onLanguage)
    }
  }, [markRoomClosed, requestSync, tryReconnect])

  useEffect(() => {
    if (!user?.token) return
    if (!getSocket().connected) return
    void tryReconnect()
  }, [tryReconnect, user?.token])

  // 已提交却仍停在 question：倒计时结束或全员答完后主动 sync，避免漏收 stats
  useEffect(() => {
    if (phase !== 'question' || myAnswer === null || !pin) return
    const allAnswered = players.length > 0 && answeredCount >= players.length
    if (!allAnswered && timeLeft > 0) return
    const timer = window.setTimeout(() => {
      if (phaseRef.current === 'question' && myAnswerRef.current !== null) {
        void requestSync()
      }
    }, 600)
    return () => window.clearTimeout(timer)
  }, [phase, myAnswer, pin, answeredCount, players.length, timeLeft, requestSync])

  // 答题等待中周期性兜底同步（弱网漏包）
  useEffect(() => {
    if (phase !== 'question' || myAnswer === null || !pin) return
    const timer = window.setInterval(() => {
      void requestSync()
    }, 4000)
    return () => window.clearInterval(timer)
  }, [phase, myAnswer, pin, requestSync])

  // 导读阶段兜底：漏收 question:show 时主持人/玩家都能跟上答题
  useEffect(() => {
    if (phase !== 'intro' || !pin) return
    const timer = window.setInterval(() => {
      void requestSync()
    }, 2000)
    return () => window.clearInterval(timer)
  }, [phase, pin, requestSync])

  // 答题中主持人不提交答案，漏收 stats 时也要能跟上结果页
  useEffect(() => {
    if (phase !== 'question' || !pin || role !== 'host') return
    const timer = window.setInterval(() => {
      void requestSync()
    }, 4000)
    return () => window.clearInterval(timer)
  }, [phase, pin, role, requestSync])

  // 统计页周期性兜底：漏收 question:intro / game:end 时也能跟上结束或下一题
  useEffect(() => {
    if (phase !== 'stats' || !pin) return
    const timer = window.setInterval(() => {
      void requestSync()
    }, 4000)
    return () => window.clearInterval(timer)
  }, [phase, pin, requestSync])

  // 切回前台时校对房间阶段
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (roleRef.current === 'none' || !pinRef.current) return
      if (phaseRef.current === 'idle') return
      void requestSync()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [requestSync])

  useEffect(() => {
    if (phase !== 'question' || !endsAt) return
    setTimeLeft(calcTimeLeft(endsAt))
    const timer = window.setInterval(() => setTimeLeft(calcTimeLeft(endsAt)), 250)
    return () => window.clearInterval(timer)
  }, [phase, endsAt])

  useEffect(() => {
    if (phase !== 'intro' || !introEndsAt) return
    let syncedAfterIntro = false
    const tick = () => {
      const left = Math.max(0, introEndsAt - Date.now())
      setIntroProgress(Math.min(1, left / Math.max(1, introDurationMs)))
      if (left <= 0 && !syncedAfterIntro && phaseRef.current === 'intro') {
        syncedAfterIntro = true
        void requestSync()
      }
    }
    tick()
    const timer = window.setInterval(tick, 50)
    const expireTimer = window.setTimeout(() => {
      if (phaseRef.current === 'intro') void requestSync()
    }, Math.max(0, introEndsAt - Date.now()) + 250)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(expireTimer)
    }
  }, [phase, introEndsAt, introDurationMs, requestSync])

  const createRoom = useCallback(
    async (quizId: string) => {
      if (!user?.token) throw new Error('请先登录主持人账号')
      const res = await emitAck<{
        ok: boolean
        message?: string
        pin?: string
        title?: string
        questionCount?: number
        players?: Player[]
      }>('host:createRoom', { token: user.token, quizId })
      if (!res.ok || !res.pin) throw new Error(res.message || '创建房间失败')
      setRole('host')
      setPin(res.pin)
      setQuizTitle(res.title || '')
      setQuestionCount(res.questionCount || 0)
      setPlayers(res.players || [])
      setPhase('lobby')
      setLocked(false)
      setCurrentPlayerId(null)
      setMyAnswer(null)
      setRoundStats(null)
      setError('')
      setRoomClosed(false)
      setClosedByHost(false)
      saveClosedNotice(null)
      persist('host', res.pin)
    },
    [persist, user],
  )

  const previewRoom = useCallback(async (pinInput: string) => {
    const res = await emitAck<{
      ok: boolean
      message?: string
      title?: string
      languages?: { code: string; label: string }[]
      defaultLanguage?: string
      locked?: boolean
      code?: string
      reason?: string
      hostClosed?: boolean
    }>('room:preview', { pin: pinInput })
    if (!res.ok) {
      if (isRoomClosedPayload(res)) throw new Error('主持人已关闭房间')
      throw new Error(res.message || '房间不存在')
    }
    return {
      title: res.title || '',
      languages: res.languages?.length ? res.languages : [{ code: 'zh', label: '中文' }],
      defaultLanguage: res.defaultLanguage || res.languages?.[0]?.code || 'zh',
      locked: Boolean(res.locked),
    }
  }, [])

  const joinGame = useCallback(
    async (pinInput: string, nickname: string, language?: string) => {
      const res = await emitAck<{
        ok: boolean
        message?: string
        player?: Player & { language?: string }
        snapshot?: Record<string, unknown>
        code?: string
        reason?: string
        hostClosed?: boolean
      }>('player:join', { pin: pinInput, nickname, language })
      if (!res.ok || !res.player) {
        if (isRoomClosedPayload(res)) {
          markRoomClosed(res)
          throw new Error('主持人已关闭房间')
        }
        throw new Error(res.message || '加入失败')
      }
      setRole('player')
      setCurrentPlayerId(res.player.id)
      if (res.player.language) setMyLanguage(res.player.language)
      setError('')
      setRoomClosed(false)
      setClosedByHost(false)
      saveClosedNotice(null)
      persist('player', pinInput, res.player.id)
      if (res.snapshot) applySnapshot(res.snapshot)
      else {
        setPin(pinInput)
        setPhase('lobby')
      }
    },
    [applySnapshot, markRoomClosed, persist],
  )

  const startGame = useCallback(async () => {
    if (!user?.token || !pin) throw new Error('无法开始')
    const res = await emitAck<{ ok: boolean; message?: string }>('host:start', {
      token: user.token,
      pin,
    })
    if (!res.ok) throw new Error(res.message || '开始失败')
  }, [pin, user])

  const nextQuestion = useCallback(async () => {
    if (!user?.token || !pin) throw new Error('无法继续')
    const res = await emitAck<{ ok: boolean; message?: string }>('host:next', {
      token: user.token,
      pin,
    })
    if (!res.ok) throw new Error(res.message || '进入下一题失败')
  }, [pin, user])

  const submitAnswer = useCallback(
    async (payload: AnswerPayload) => {
      if (myAnswer !== null) return
      const res = await emitAck<{ ok: boolean; message?: string }>('player:answer', payload)
      if (!res.ok) throw new Error(res.message || '提交失败')
      setMyAnswer(parseMyAnswer(payload))
    },
    [myAnswer],
  )

  const setQuizLanguage = useCallback(async (language: string) => {
    const code = language.trim().toLowerCase()
    if (!code) throw new Error('请选择答题语言')
    const res = await emitAck<{
      ok: boolean
      message?: string
      myLanguage?: string
      snapshot?: Record<string, unknown>
    }>('player:setLanguage', { language: code })
    if (!res.ok) throw new Error(res.message || '切换语言失败')
    if (typeof res.myLanguage === 'string') setMyLanguage(res.myLanguage)
    if (res.snapshot) {
      const snap = res.snapshot
      if (snap.question && typeof snap.question === 'object') {
        const q = snap.question as PublicQuestion
        setQuestionMeta(q)
        if (typeof q.endsAt === 'number' && snap.phase !== 'intro') {
          setEndsAt(q.endsAt)
          setTimeLeft(calcTimeLeft(q.endsAt))
        }
      }
      if (typeof snap.myAnswer !== 'undefined') {
        setMyAnswer(parseMyAnswer(snap.myAnswer))
      }
      if (typeof snap.phase === 'string' && snap.phase === 'stats') {
        setRoundStats((prev) => {
          const parsed = parseRoundStats(snap)
          if (!prev) return parsed
          return {
            ...prev,
            questionText: parsed.questionText || prev.questionText,
            correctAnswers: parsed.correctAnswers ?? prev.correctAnswers,
            correctOrder: parsed.correctOrder ?? prev.correctOrder,
            options: parsed.options ?? prev.options,
          }
        })
        if (Array.isArray(snap.correctAnswers)) setCorrectAnswers(snap.correctAnswers as string[])
        if (Array.isArray(snap.correctOrder)) setCorrectOrder(snap.correctOrder as string[])
      }
    }
  }, [])

  const kickPlayer = useCallback(
    async (playerId: string) => {
      if (!user?.token || !pin) throw new Error('无法踢人')
      const res = await emitAck<{ ok: boolean; message?: string }>('host:kickPlayer', {
        token: user.token,
        pin,
        playerId,
      })
      if (!res.ok) throw new Error(res.message || '踢人失败')
    },
    [pin, user],
  )

  const setRoomLocked = useCallback(
    async (nextLocked: boolean) => {
      if (!user?.token || !pin) throw new Error('无法改锁定')
      const res = await emitAck<{ ok: boolean; message?: string; locked?: boolean }>(
        'host:setLocked',
        {
          token: user.token,
          pin,
          locked: nextLocked,
        },
      )
      if (!res.ok) throw new Error(res.message || '锁定失败')
      if (typeof res.locked === 'boolean') setLocked(res.locked)
      else setLocked(nextLocked)
    },
    [pin, user],
  )

  const backToLobby = useCallback(async () => {
    if (!user?.token || !pin) return
    const res = await emitAck<{ ok: boolean; message?: string }>('host:backToLobby', {
      token: user.token,
      pin,
    })
    if (!res.ok) throw new Error(res.message || '返回大厅失败')
    setPhase('lobby')
    persist('host', pin)
  }, [persist, pin, user])

  const leaveHostRoom = useCallback(() => {
    resetLocalGame()
    setRoomClosed(false)
    setClosedByHost(false)
    saveClosedNotice(null)
    setError('')
  }, [resetLocalGame])

  const closeRoom = useCallback(async () => {
    if (!pin) throw new HostRoomError('NO_ROOM', '无法关闭房间')
    if (!user?.token) throw new HostRoomError('NEED_LOGIN', '登录已过期')
    const res = await emitAck<{
      ok: boolean
      message?: string
      code?: string
      alreadyClosed?: boolean
    }>('host:closeRoom', {
      token: user.token,
      pin,
    })
    if (!res.ok) {
      if (isNeedLoginAck(res)) throw new HostRoomError('NEED_LOGIN', res.message || '登录已过期')
      if (isRoomGoneAck(res)) {
        leaveHostRoom()
        return
      }
      throw new HostRoomError(res.code || 'CLOSE_FAILED', res.message || '关闭房间失败')
    }
    leaveHostRoom()
  }, [leaveHostRoom, pin, user])

  const goHome = useCallback(() => {
    if (role === 'host' && pin) {
      if (!user?.token) {
        leaveHostRoom()
        return
      }
      void closeRoom().catch(() => {
        leaveHostRoom()
      })
      return
    }
    leaveHostRoom()
  }, [closeRoom, leaveHostRoom, pin, role, user])

  const currentQuestion = questionMeta
    ? {
        id: `q_${questionMeta.index}`,
        type: questionMeta.type || 'choice',
        text: questionMeta.text,
        timeLimit: questionMeta.timeLimit,
        options: questionMeta.options,
        items: questionMeta.items,
        correctIndex: correctIndex ?? undefined,
        acceptAnswers: correctAnswers ?? undefined,
        language: questionMeta.language || myLanguage || undefined,
      }
    : null

  const sortedPlayers = useMemo(
    () => [...players].sort((a, b) => b.score - a.score),
    [players],
  )

  const value: GameContextValue = {
    role,
    pin,
    quizTitle,
    questionCount,
    players,
    currentPlayerId,
    phase,
    locked,
    currentQuestionIndex,
    timeLeft,
    introProgress,
    introType,
    currentQuestion,
    myAnswer,
    correctIndex,
    correctAnswers,
    correctOrder,
    answerCounts,
    correctCount,
    lastRoundScores,
    roundStats,
    answeredCount,
    sortedPlayers,
    connected,
    reconnecting,
    error,
    roomClosed,
    closedByHost,
    myLanguage,
    roomLanguages,
    setQuizLanguage,
    clearError: () => setError(''),
    dismissRoomClosed: () => {
      setRoomClosed(false)
      setClosedByHost(false)
      saveClosedNotice(null)
      setError('')
    },
    createRoom,
    joinGame,
    previewRoom,
    startGame,
    nextQuestion,
    submitAnswer,
    kickPlayer,
    setRoomLocked,
    backToLobby,
    closeRoom,
    leaveHostRoom,
    goHome,
  }

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>
}

export function useGame() {
  const ctx = useContext(GameContext)
  if (!ctx) throw new Error('useGame must be used within GameProvider')
  return ctx
}
