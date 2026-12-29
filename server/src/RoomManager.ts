import type { Server } from 'socket.io'
import {
  calcFillScore,
  fillSimilarity,
  isAnswerCorrect,
  normalizeQuestion,
  questionPoints,
  quizDefaultLanguage,
  quizLanguages,
  resolveLocale,
  sanitizeAnswerPayload,
  shuffle,
  toIntroQuestion,
  toPublicQuestion,
} from './questionUtils.js'
import type {
  AnswerPayload,
  FillAnswerStat,
  Player,
  PublicPlayer,
  Quiz,
  Room,
  RoomPhase,
  RoundStats,
  StoredAnswer,
} from './types.js'
import {
  CLOSED_ROOM_TTL_MS,
  FINISHED_IDLE_MS,
  HOST_CLOSED_CODE,
  HOST_CLOSED_REASON,
  IN_GAME_IDLE_MS,
  INTRO_DURATION_MS,
  LOBBY_IDLE_MS,
  MAX_ROOM_PLAYERS,
} from './types.js'

const AVATAR_COLORS = ['#e21b3c', '#1368ce', '#d89e00', '#26890c', '#c039f3', '#ff6b35', '#00c2a8']

function calcScore(
  correct: boolean,
  elapsedMs: number,
  timeLimitSec: number,
  maxPoints: number,
) {
  if (!correct) return 0
  const ratio = Math.min(1, Math.max(0, elapsedMs / (timeLimitSec * 1000)))
  return Math.round(maxPoints * (1 - ratio / 2))
}

function generatePin(existing: Set<string>) {
  let pin = ''
  do {
    pin = String(Math.floor(100000 + Math.random() * 900000))
  } while (existing.has(pin))
  return pin
}

function toPublicPlayers(room: Room): PublicPlayer[] {
  return [...room.players.values()]
    .map((p) => ({
      id: p.id,
      nickname: p.nickname,
      score: p.score,
      avatarColor: p.avatarColor,
      language: p.language,
    }))
    .sort((a, b) => b.score - a.score)
}

function clearTimers(room: Room) {
  if (room.timer) clearTimeout(room.timer)
  if (room.introTimer) clearTimeout(room.introTimer)
  room.timer = null
  room.introTimer = null
}

function touch(room: Room) {
  room.lastActiveAt = Date.now()
}

function myAnswerView(answer?: StoredAnswer) {
  if (!answer) return null
  if (answer.optionIndex !== undefined) return { optionIndex: answer.optionIndex }
  if (answer.text !== undefined) {
    return { text: answer.text, similarity: answer.similarity }
  }
  if (answer.order) return { order: answer.order }
  return null
}

type ClosedRoomInfo = {
  closedAt: number
  reason: string
}

export class RoomManager {
  private rooms = new Map<string, Room>()
  private closedRooms = new Map<string, ClosedRoomInfo>()
  private playerSocketIndex = new Map<string, { pin: string; playerId: string }>()
  private hostSocketIndex = new Map<string, string>()
  private cleanupTimer: NodeJS.Timeout | null = null

  constructor(private io: Server) {
    this.cleanupTimer = setInterval(() => this.cleanupIdleRooms(), 60_000)
  }

  getRoom(pin: string) {
    return this.rooms.get(pin)
  }

  /** 关房后一段时间内识别旧 PIN，避免重连误以为房间从未存在 */
  closedRoomAck(pin: string) {
    this.pruneClosedRooms()
    const info = this.closedRooms.get(pin)
    if (!info) return null
    if (info.reason === HOST_CLOSED_REASON) {
      return {
        ok: false as const,
        code: HOST_CLOSED_CODE,
        reason: HOST_CLOSED_REASON,
        message: '主持人已关闭房间',
      }
    }
    return {
      ok: false as const,
      code: HOST_CLOSED_CODE,
      reason: info.reason,
      message: '房间已关闭',
    }
  }

  createRoom(hostId: string, hostSocketId: string, quiz: Quiz) {
    for (const [pin, room] of this.rooms) {
      if (room.hostId === hostId) this.destroyRoom(pin, '主持人创建了新房间')
    }

    const taken = new Set([...this.rooms.keys(), ...this.closedRooms.keys()])
    const pin = generatePin(taken)
    const now = Date.now()
    const languages = quizLanguages(quiz)
    const defaultLanguage = quizDefaultLanguage(quiz)
    const codes = languages.map((l) => l.code)
    const normalizedQuiz: Quiz = {
      ...structuredClone(quiz),
      languages,
      defaultLanguage,
      questions: quiz.questions.map((q) => normalizeQuestion(q, codes)),
    }
    const room: Room = {
      pin,
      hostId,
      hostSocketId,
      quiz: normalizedQuiz,
      players: new Map(),
      locked: false,
      phase: 'lobby',
      currentQuestionIndex: 0,
      introEndsAt: 0,
      questionStartedAt: 0,
      questionEndsAt: 0,
      answers: new Map(),
      lastRoundScores: new Map(),
      lastRoundStats: null,
      shuffledIndices: null,
      createdAt: now,
      lastActiveAt: now,
      timer: null,
      introTimer: null,
    }
    this.rooms.set(pin, room)
    this.hostSocketIndex.set(hostSocketId, pin)
    return room
  }

  destroyRoom(pin: string, reason = '房间已关闭') {
    const room = this.rooms.get(pin)
    if (!room) return
    clearTimers(room)
    const hostClosed = reason === HOST_CLOSED_REASON
    this.io.to(`room:${pin}`).emit('room:closed', {
      reason,
      code: HOST_CLOSED_CODE,
      hostClosed,
    })
    for (const player of room.players.values()) {
      if (player.socketId) this.playerSocketIndex.delete(player.socketId)
    }
    if (room.hostSocketId) this.hostSocketIndex.delete(room.hostSocketId)
    this.rooms.delete(pin)
    this.closedRooms.set(pin, { closedAt: Date.now(), reason })
  }

  closeRoomByHost(pin: string, hostId: string) {
    const room = this.rooms.get(pin)
    // 房间已被空闲清理、服务重启或此前关闭时，原主持人应能离开，而不是卡在无权限
    if (!room) {
      return { ok: true as const, alreadyClosed: true as const }
    }
    if (room.hostId !== hostId) {
      return { ok: false as const, code: 'NO_PERMISSION', message: '无权限' }
    }
    this.destroyRoom(pin, HOST_CLOSED_REASON)
    return { ok: true as const }
  }

  attachHost(pin: string, hostId: string, socketId: string) {
    const room = this.rooms.get(pin)
    if (!room || room.hostId !== hostId) return null
    if (room.hostSocketId) this.hostSocketIndex.delete(room.hostSocketId)
    room.hostSocketId = socketId
    this.hostSocketIndex.set(socketId, pin)
    touch(room)
    return room
  }

  joinPlayer(pin: string, nickname: string, socketId: string, language?: string) {
    const room = this.rooms.get(pin)
    if (!room) {
      return this.closedRoomAck(pin) ?? { ok: false as const, message: '房间不存在' }
    }
    if (room.phase !== 'lobby') return { ok: false as const, message: '游戏已开始，无法加入' }
    if (room.locked) return { ok: false as const, message: '房间已锁定，无法加入' }
    if (room.players.size >= MAX_ROOM_PLAYERS) {
      return { ok: false as const, message: `房间已满（最多 ${MAX_ROOM_PLAYERS} 人）` }
    }

    const langs = quizLanguages(room.quiz)
    const def = quizDefaultLanguage(room.quiz)
    const langCode = String(language ?? '').trim().toLowerCase()
    const chosen = langs.some((l) => l.code === langCode) ? langCode : def
    if (langs.length > 1 && !langCode) {
      return { ok: false as const, message: '请选择答题语言' }
    }

    const name = nickname.trim().slice(0, 16)
    if (!name) return { ok: false as const, message: '请输入昵称' }
    if ([...room.players.values()].some((p) => p.nickname.toLowerCase() === name.toLowerCase())) {
      return { ok: false as const, message: '昵称已被占用' }
    }

    const player: Player = {
      id: crypto.randomUUID(),
      nickname: name,
      score: 0,
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      socketId,
      language: chosen,
    }
    room.players.set(player.id, player)
    this.playerSocketIndex.set(socketId, { pin, playerId: player.id })
    touch(room)
    this.broadcastLobby(room)
    return { ok: true as const, player, room }
  }

  rejoinPlayer(pin: string, playerId: string, socketId: string) {
    const room = this.rooms.get(pin)
    if (!room) {
      return this.closedRoomAck(pin) ?? { ok: false as const, message: '房间不存在' }
    }
    const player = room.players.get(playerId)
    if (!player) return { ok: false as const, message: '玩家不存在，请重新加入' }

    if (player.socketId && player.socketId !== socketId) {
      this.playerSocketIndex.delete(player.socketId)
    }
    player.socketId = socketId
    this.playerSocketIndex.set(socketId, { pin, playerId })
    touch(room)
    return { ok: true as const, player, room }
  }

  removeSocket(socketId: string) {
    const hostPin = this.hostSocketIndex.get(socketId)
    if (hostPin) {
      const room = this.rooms.get(hostPin)
      if (room) {
        room.hostSocketId = null
        this.hostSocketIndex.delete(socketId)
        touch(room)
      }
      return
    }

    const info = this.playerSocketIndex.get(socketId)
    if (!info) return
    const room = this.rooms.get(info.pin)
    this.playerSocketIndex.delete(socketId)
    if (!room) return
    if (room.phase === 'lobby') {
      room.players.delete(info.playerId)
      touch(room)
      this.broadcastLobby(room)
    } else {
      const player = room.players.get(info.playerId)
      if (player) player.socketId = ''
      touch(room)
    }
  }

  kickPlayer(pin: string, hostId: string, playerId: string) {
    const room = this.rooms.get(pin)
    if (!room || room.hostId !== hostId) {
      return { ok: false as const, message: '无权限' }
    }
    if (room.phase !== 'lobby') {
      return { ok: false as const, message: '仅大厅可踢人' }
    }
    const player = room.players.get(playerId)
    if (!player) return { ok: false as const, message: '玩家不存在' }

    const kickedSocketId = player.socketId
    room.players.delete(playerId)
    if (kickedSocketId) {
      this.playerSocketIndex.delete(kickedSocketId)
      this.io.to(kickedSocketId).emit('player:kicked', {
        reason: '你已被主持人移出房间',
      })
      const kickedSocket = this.io.sockets.sockets.get(kickedSocketId)
      if (kickedSocket) void kickedSocket.leave(`room:${pin}`)
    }
    touch(room)
    this.broadcastLobby(room)
    return { ok: true as const }
  }

  setLocked(pin: string, hostId: string, locked: boolean) {
    const room = this.rooms.get(pin)
    if (!room || room.hostId !== hostId) {
      return { ok: false as const, message: '无权限' }
    }
    if (room.phase !== 'lobby' && room.phase !== 'finished') {
      return { ok: false as const, message: '当前无法改锁定状态' }
    }
    room.locked = Boolean(locked)
    touch(room)
    this.broadcastLobby(room)
    return { ok: true as const, locked: room.locked }
  }

  startGame(pin: string, hostId: string) {
    const room = this.rooms.get(pin)
    if (!room || room.hostId !== hostId) return { ok: false as const, message: '无权限' }
    if (room.phase !== 'lobby' && room.phase !== 'finished') {
      return { ok: false as const, message: '当前无法开始' }
    }
    if (room.players.size === 0) return { ok: false as const, message: '至少需要 1 名玩家' }

    for (const p of room.players.values()) p.score = 0
    room.lastRoundScores.clear()
    room.lastRoundStats = null
    touch(room)
    this.beginIntro(room, 0)
    return { ok: true as const }
  }

  nextQuestion(pin: string, hostId: string) {
    const room = this.rooms.get(pin)
    if (!room || room.hostId !== hostId) return { ok: false as const, message: '无权限' }
    if (room.phase !== 'stats') return { ok: false as const, message: '当前不能进入下一题' }

    touch(room)
    const next = room.currentQuestionIndex + 1
    if (next >= room.quiz.questions.length) {
      clearTimers(room)
      room.phase = 'finished'
      this.io.to(`room:${room.pin}`).emit('game:end', {
        players: toPublicPlayers(room),
      })
      // 与 intro/show/stats 一样补发 advance，漏收 game:end 的客户端可据此 room:sync
      this.emitRoomAdvance(room)
      return { ok: true as const }
    }
    this.beginIntro(room, next)
    return { ok: true as const }
  }

  submitAnswer(socketId: string, payload: AnswerPayload) {
    const info = this.playerSocketIndex.get(socketId)
    if (!info) return { ok: false as const, message: '未加入房间' }
    const room = this.rooms.get(info.pin)
    if (!room || room.phase !== 'question') return { ok: false as const, message: '当前不能答题' }
    if (room.answers.has(info.playerId)) return { ok: false as const, message: '已提交' }

    const player = room.players.get(info.playerId)
    if (!player) return { ok: false as const, message: '玩家不存在' }

    const q = room.quiz.questions[room.currentQuestionIndex]
    const fallback = quizDefaultLanguage(room.quiz)
    const sanitized = sanitizeAnswerPayload(q, payload, player.language, fallback)
    if (!sanitized) return { ok: false as const, message: '答案无效' }

    sanitized.elapsedMs = Date.now() - room.questionStartedAt
    if (q.type === 'fill' && sanitized.text !== undefined) {
      const loc = resolveLocale(q, player.language, fallback)
      sanitized.similarity = fillSimilarity(sanitized.text, loc.acceptAnswers ?? [])
    }
    room.answers.set(info.playerId, sanitized)
    touch(room)

    this.io.to(`room:${room.pin}`).emit('answer:progress', {
      answeredCount: room.answers.size,
      totalPlayers: room.players.size,
    })
    this.io.to(socketId).emit('answer:accepted', myAnswerView(sanitized))

    if (room.answers.size >= room.players.size) {
      this.finishQuestion(room)
    }
    return { ok: true as const }
  }

  /**
   * 对局中切换个人答题语言：只改该玩家的 language，并按需下发当前题/统计的本地化文案。
   * 已提交的排序答案会按条目下标映射到新语言，避免计分被语言切换打断。
   */
  setPlayerLanguage(socketId: string, language: string) {
    const info = this.playerSocketIndex.get(socketId)
    if (!info) return { ok: false as const, message: '未加入房间' }
    const room = this.rooms.get(info.pin)
    if (!room) return { ok: false as const, message: '房间不存在' }
    const player = room.players.get(info.playerId)
    if (!player) return { ok: false as const, message: '玩家不存在' }

    const langs = quizLanguages(room.quiz)
    const langCode = String(language ?? '').trim().toLowerCase()
    if (!langs.some((l) => l.code === langCode)) {
      return { ok: false as const, message: '不支持的语言' }
    }
    if (player.language === langCode) {
      return {
        ok: true as const,
        myLanguage: player.language,
        snapshot: this.snapshot(room, player.id),
      }
    }

    const fallback = quizDefaultLanguage(room.quiz)
    const prevLang = player.language
    const existing = room.answers.get(player.id)
    if (existing?.order?.length && room.phase === 'question') {
      const q = room.quiz.questions[room.currentQuestionIndex]
      if (q?.type === 'order') {
        const oldItems = resolveLocale(q, prevLang, fallback).items ?? []
        const newItems = resolveLocale(q, langCode, fallback).items ?? []
        if (oldItems.length === newItems.length && oldItems.length > 0) {
          const mapped = existing.order.map((item) => {
            const idx = oldItems.indexOf(item)
            return idx >= 0 ? newItems[idx] : item
          })
          room.answers.set(player.id, { ...existing, order: mapped })
        }
      }
    }

    player.language = langCode
    touch(room)

    const snapshot = this.snapshot(room, player.id) as Record<string, unknown>
    if (player.socketId) {
      this.io.to(player.socketId).emit('player:language', {
        myLanguage: langCode,
        question: snapshot.question,
        questionText: snapshot.questionText,
        correctAnswers: snapshot.correctAnswers,
        correctOrder: snapshot.correctOrder,
        options: snapshot.options,
        phase: room.phase,
      })
    }

    return { ok: true as const, myLanguage: langCode, snapshot }
  }

  /**
   * 向整房广播本地化事件（按语言打包 locales）。
   * 旧实现按 player.socketId 单播：断线清空 socketId、或漏收单播时，该玩家会停在「已提交等别人」，
   * 而房间其他人照常收到下一阶段。改为 room 频道广播后，只要仍在房间即可跟上。
   */
  private emitLocalized(
    room: Room,
    event: string,
    build: (language: string) => Record<string, unknown>,
  ) {
    const players = toPublicPlayers(room)
    const defaultLanguage = quizDefaultLanguage(room.quiz)
    const langCodes = new Set<string>([defaultLanguage])
    for (const player of room.players.values()) {
      if (player.language) langCodes.add(player.language)
    }

    const locales: Record<string, Record<string, unknown>> = {}
    for (const language of langCodes) {
      locales[language] = build(language)
    }
    const defaultPayload = locales[defaultLanguage] ?? build(defaultLanguage)

    this.io.to(`room:${room.pin}`).emit(event, {
      ...defaultPayload,
      players,
      defaultLanguage,
      locales,
      phase: room.phase,
      currentQuestionIndex: room.currentQuestionIndex,
      language: defaultLanguage,
    })

    this.emitRoomAdvance(room)
  }

  /** 轻量阶段推进信号：客户端发现本地 phase/index 落后时主动 room:sync */
  private emitRoomAdvance(room: Room) {
    this.io.to(`room:${room.pin}`).emit('room:advance', {
      phase: room.phase,
      currentQuestionIndex: room.currentQuestionIndex,
      answeredCount: room.answers.size,
      totalPlayers: room.players.size,
    })
  }

  private beginIntro(room: Room, index: number) {
    clearTimers(room)
    room.currentQuestionIndex = index
    room.phase = 'intro'
    room.answers.clear()
    room.lastRoundScores.clear()
    room.lastRoundStats = null
    room.shuffledIndices = null
    const q = room.quiz.questions[index]
    room.introEndsAt = Date.now() + INTRO_DURATION_MS

    this.emitLocalized(room, 'question:intro', (language) => ({
      index,
      total: room.quiz.questions.length,
      type: q.type || 'choice',
      introEndsAt: room.introEndsAt,
      durationMs: INTRO_DURATION_MS,
      question: toIntroQuestion(room, language),
    }))

    room.introTimer = setTimeout(() => this.beginQuestion(room, index), INTRO_DURATION_MS)
  }

  private beginQuestion(room: Room, index: number) {
    if (room.phase !== 'intro' || room.currentQuestionIndex !== index) return
    clearTimers(room)
    room.currentQuestionIndex = index
    room.phase = 'question'
    room.answers.clear()
    const q = room.quiz.questions[index]
    const fallback = quizDefaultLanguage(room.quiz)
    const primaryItems = resolveLocale(q, fallback, fallback).items ?? []
    room.shuffledIndices =
      q.type === 'order' ? shuffle(primaryItems.map((_, i) => i)) : null
    room.questionStartedAt = Date.now()
    room.questionEndsAt = room.questionStartedAt + q.timeLimit * 1000
    touch(room)

    this.emitLocalized(room, 'question:show', (language) => ({
      question: toPublicQuestion(room, language),
    }))

    room.timer = setTimeout(() => this.finishQuestion(room), q.timeLimit * 1000 + 50)
  }

  private finishQuestion(room: Room) {
    if (room.phase !== 'question') return
    clearTimers(room)
    room.phase = 'stats'
    touch(room)

    const q = room.quiz.questions[room.currentQuestionIndex]
    const fallback = quizDefaultLanguage(room.quiz)
    const roundScores: Record<string, number> = {}
    const answerCounts = [0, 0, 0, 0]
    const fillBucket = new Map<string, { count: number; simSum: number }>()
    let correctCount = 0
    const playerResults: RoundStats['playerResults'] = {}

    for (const [playerId, player] of room.players) {
      const ans = room.answers.get(playerId)
      if (ans?.optionIndex !== undefined && ans.optionIndex >= 0 && ans.optionIndex < 4) {
        answerCounts[ans.optionIndex] += 1
      }
      if (q.type === 'fill' && ans?.text) {
        const key = ans.text.trim() || '(空)'
        const prev = fillBucket.get(key) ?? { count: 0, simSum: 0 }
        prev.count += 1
        prev.simSum += ans.similarity ?? 0
        fillBucket.set(key, prev)
      }

      const maxPoints = questionPoints(q)
      let gained = 0
      let correct = false
      if (q.type === 'fill') {
        const loc = resolveLocale(q, player.language, fallback)
        const sim =
          ans?.similarity ??
          fillSimilarity(String(ans?.text ?? ''), loc.acceptAnswers ?? [])
        correct = isAnswerCorrect(q, ans, player.language, fallback)
        gained = calcFillScore(
          sim,
          ans?.elapsedMs ?? q.timeLimit * 1000,
          q.timeLimit,
          maxPoints,
        )
      } else {
        correct = isAnswerCorrect(q, ans, player.language, fallback)
        gained = calcScore(
          correct,
          ans?.elapsedMs ?? q.timeLimit * 1000,
          q.timeLimit,
          maxPoints,
        )
      }

      if (correct) correctCount += 1
      player.score += gained
      roundScores[playerId] = gained
      room.lastRoundScores.set(playerId, gained)
      playerResults[playerId] = {
        correct,
        gained,
        similarity: ans?.similarity,
        answer: myAnswerView(ans) ?? undefined,
      }
    }

    const fillAnswers: FillAnswerStat[] = [...fillBucket.entries()]
      .map(([text, v]) => ({
        text,
        count: v.count,
        avgSimilarity: v.count ? v.simSum / v.count : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12)

    const answeredCount = room.answers.size
    const totalPlayers = room.players.size
    const hasNext = room.currentQuestionIndex + 1 < room.quiz.questions.length

    // 存默认语言版本供 snapshot
    const hostLoc = resolveLocale(q, fallback, fallback)
    room.lastRoundStats = {
      questionIndex: room.currentQuestionIndex,
      type: q.type || 'choice',
      questionText: hostLoc.text,
      correctIndex: q.correctIndex,
      correctAnswers: hostLoc.acceptAnswers,
      correctOrder: hostLoc.items,
      options: hostLoc.options,
      answerCounts,
      fillAnswers,
      correctCount,
      answeredCount,
      totalPlayers,
      accuracy: totalPlayers > 0 ? correctCount / totalPlayers : 0,
      roundScores,
      playerResults,
    }

    this.emitLocalized(room, 'question:stats', (language) => {
      const loc = resolveLocale(q, language, fallback)
      return {
        questionIndex: room.currentQuestionIndex,
        type: q.type || 'choice',
        questionText: loc.text,
        correctIndex: q.correctIndex,
        correctAnswers: loc.acceptAnswers,
        correctOrder: loc.items,
        options: loc.options,
        answerCounts,
        fillAnswers,
        correctCount,
        answeredCount,
        totalPlayers,
        accuracy: totalPlayers > 0 ? correctCount / totalPlayers : 0,
        roundScores,
        playerResults,
        hasNext,
      }
    })
  }

  broadcastLobby(room: Room) {
    this.io.to(`room:${room.pin}`).emit('lobby:update', {
      pin: room.pin,
      title: room.quiz.title,
      questionCount: room.quiz.questions.length,
      phase: room.phase as RoomPhase,
      players: toPublicPlayers(room),
      maxPlayers: MAX_ROOM_PLAYERS,
      locked: room.locked,
      languages: quizLanguages(room.quiz),
      defaultLanguage: quizDefaultLanguage(room.quiz),
    })
  }

  getPlayerIdBySocket(socketId: string) {
    return this.playerSocketIndex.get(socketId)?.playerId
  }

  previewRoom(pin: string) {
    const room = this.rooms.get(pin)
    if (!room) {
      const closed = this.closedRoomAck(pin)
      if (closed) return { closedAck: closed }
      return null
    }
    if (room.phase !== 'lobby') return { closed: true as const }
    return {
      pin: room.pin,
      title: room.quiz.title,
      questionCount: room.quiz.questions.length,
      playerCount: room.players.size,
      maxPlayers: MAX_ROOM_PLAYERS,
      locked: room.locked,
      languages: quizLanguages(room.quiz),
      defaultLanguage: quizDefaultLanguage(room.quiz),
      phase: room.phase,
    }
  }

  snapshot(room: Room, forPlayerId?: string) {
    const player = forPlayerId ? room.players.get(forPlayerId) : undefined
    const language = player?.language ?? quizDefaultLanguage(room.quiz)
    const base = {
      pin: room.pin,
      title: room.quiz.title,
      questionCount: room.quiz.questions.length,
      phase: room.phase,
      players: toPublicPlayers(room),
      currentQuestionIndex: room.currentQuestionIndex,
      maxPlayers: MAX_ROOM_PLAYERS,
      locked: room.locked,
      languages: quizLanguages(room.quiz),
      defaultLanguage: quizDefaultLanguage(room.quiz),
      myLanguage: language,
    }

    const myAns = forPlayerId ? room.answers.get(forPlayerId) : undefined

    if (room.phase === 'intro') {
      const q = room.quiz.questions[room.currentQuestionIndex]
      return {
        ...base,
        type: q.type || 'choice',
        introEndsAt: room.introEndsAt,
        durationMs: INTRO_DURATION_MS,
        question: toIntroQuestion(room, language),
      }
    }

    if (room.phase === 'question') {
      return {
        ...base,
        question: toPublicQuestion(room, language),
        answeredCount: room.answers.size,
        myAnswer: myAnswerView(myAns),
      }
    }

    if (room.phase === 'stats' && room.lastRoundStats) {
      const q = room.quiz.questions[room.currentQuestionIndex]
      const fallback = quizDefaultLanguage(room.quiz)
      const loc = resolveLocale(q, language, fallback)
      return {
        ...base,
        question: toPublicQuestion(room, language),
        ...room.lastRoundStats,
        questionText: loc.text,
        correctAnswers: loc.acceptAnswers,
        correctOrder: loc.items,
        options: loc.options,
        myAnswer: myAnswerView(myAns),
        hasNext: room.currentQuestionIndex + 1 < room.quiz.questions.length,
      }
    }

    return base
  }

  backToLobby(pin: string, hostId: string) {
    const room = this.rooms.get(pin)
    if (!room || room.hostId !== hostId) return null
    clearTimers(room)
    room.phase = 'lobby'
    room.currentQuestionIndex = 0
    room.answers.clear()
    room.lastRoundScores.clear()
    room.lastRoundStats = null
    room.shuffledIndices = null
    for (const p of room.players.values()) p.score = 0
    touch(room)
    this.broadcastLobby(room)
    this.io.to(`room:${pin}`).emit('game:reset', { phase: 'lobby' })
    return room
  }

  private pruneClosedRooms() {
    const now = Date.now()
    for (const [pin, info] of this.closedRooms) {
      if (now - info.closedAt >= CLOSED_ROOM_TTL_MS) this.closedRooms.delete(pin)
    }
  }

  private cleanupIdleRooms() {
    this.pruneClosedRooms()
    const now = Date.now()
    for (const [pin, room] of this.rooms) {
      const idle = now - room.lastActiveAt
      if (room.phase === 'finished' && idle >= FINISHED_IDLE_MS) {
        this.destroyRoom(pin, '房间已结束并自动清理')
        continue
      }
      if (room.phase === 'lobby') {
        const empty = room.players.size === 0
        const noHost = !room.hostSocketId
        if ((empty || noHost) && idle >= LOBBY_IDLE_MS) {
          this.destroyRoom(pin, '房间空闲过久，已自动关闭')
        }
        continue
      }
      if (idle >= IN_GAME_IDLE_MS) {
        this.destroyRoom(pin, '房间长时间无活动，已自动关闭')
      }
    }
  }
}
