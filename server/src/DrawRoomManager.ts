import { randomInt } from 'node:crypto'
import type { Server } from 'socket.io'
import {
  DRAW_CODE_ALPHABET,
  DRAW_CODE_LENGTH,
  DRAW_IDLE_MS,
  DRAW_NAME_MAX,
  DRAW_ROOM_MAX_NAMES,
  isDrawCode,
  sanitizeDrawName,
  type DrawList,
  type DrawParticipant,
  type DrawPhase,
  type DrawRoom,
  type PublicDrawName,
} from './drawTypes.js'

function generateDrawCode(existing: Set<string>) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    let code = ''
    for (let i = 0; i < DRAW_CODE_LENGTH; i += 1) {
      code += DRAW_CODE_ALPHABET[randomInt(DRAW_CODE_ALPHABET.length)]
    }
    if (isDrawCode(code) && !existing.has(code)) return code
  }
  throw new Error('无法生成抽签码')
}

function publicNames(room: DrawRoom): PublicDrawName[] {
  return [...room.participants.values()].map((p) => ({ id: p.id, name: p.name }))
}

function touch(room: DrawRoom) {
  room.lastActiveAt = Date.now()
}

type Fail = { ok: false; code: string; message: string }

function fail(code: string, message: string): Fail {
  return { ok: false, code, message }
}

export class DrawRoomManager {
  private rooms = new Map<string, DrawRoom>()
  private hostSocketIndex = new Map<string, string>()
  private participantSocketIndex = new Map<string, { code: string; participantId: string }>()
  private cleanupTimer: NodeJS.Timeout | null = null

  constructor(private io: Server) {
    this.cleanupTimer = setInterval(() => this.cleanupIdleRooms(), 60_000)
  }

  getRoom(code: string) {
    return this.rooms.get(code)
  }

  snapshot(room: DrawRoom) {
    return {
      code: room.code,
      title: room.title,
      phase: room.phase as DrawPhase,
      locked: room.locked,
      started: room.started,
      names: publicNames(room),
      winner: room.winner,
      nameCount: room.participants.size,
    }
  }

  createRoom(hostId: string, hostSocketId: string, opts: { title?: string; list?: DrawList }) {
    for (const [code, room] of this.rooms) {
      if (room.hostId === hostId) this.destroyRoom(code)
    }

    const taken = new Set(this.rooms.keys())
    const code = generateDrawCode(taken)
    const now = Date.now()
    const room: DrawRoom = {
      code,
      hostId,
      hostSocketId,
      title: (opts.list?.title || opts.title || '抽签').slice(0, 40),
      listId: opts.list?.id ?? null,
      participants: new Map(),
      locked: false,
      phase: 'idle',
      started: false,
      winner: null,
      createdAt: now,
      lastActiveAt: now,
    }

    for (const name of opts.list?.names ?? []) {
      const clean = sanitizeDrawName(name)
      if (!clean) continue
      if ([...room.participants.values()].some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
        continue
      }
      const participant: DrawParticipant = {
        id: crypto.randomUUID(),
        name: clean,
        socketId: null,
        seeded: true,
      }
      room.participants.set(participant.id, participant)
    }

    this.rooms.set(code, room)
    this.hostSocketIndex.set(hostSocketId, code)
    return room
  }

  destroyRoom(code: string) {
    const room = this.rooms.get(code)
    if (!room) return
    this.io.to(`draw:${code}`).emit('draw:closed', { code })
    for (const participant of room.participants.values()) {
      if (participant.socketId) this.participantSocketIndex.delete(participant.socketId)
    }
    if (room.hostSocketId) this.hostSocketIndex.delete(room.hostSocketId)
    this.rooms.delete(code)
  }

  closeRoomByHost(code: string, hostId: string) {
    const room = this.rooms.get(code)
    // 房间已不存在时允许原操作者离开页面；仍在的房间必须由房主关闭
    if (!room) return { ok: true as const, alreadyClosed: true as const }
    if (room.hostId !== hostId) return fail('NO_PERMISSION', '无权限')
    this.destroyRoom(code)
    return { ok: true as const }
  }

  attachHost(code: string, hostId: string, socketId: string) {
    const room = this.rooms.get(code)
    if (!room || room.hostId !== hostId) return null
    if (room.hostSocketId) this.hostSocketIndex.delete(room.hostSocketId)
    room.hostSocketId = socketId
    this.hostSocketIndex.set(socketId, code)
    touch(room)
    return room
  }

  preview(code: string) {
    const room = this.rooms.get(code)
    if (!room) return null
    return {
      code: room.code,
      title: room.title,
      phase: room.phase,
      locked: room.locked,
      nameCount: room.participants.size,
    }
  }

  join(code: string, rawName: string, socketId: string) {
    const room = this.rooms.get(code)
    if (!room) return fail('DRAW_NOT_FOUND', '抽签房间不存在')
    if (room.phase !== 'idle' || room.locked) {
      return fail('DRAW_LOCKED', '房间已锁定，无法加入')
    }
    if (room.participants.size >= DRAW_ROOM_MAX_NAMES) {
      return fail('DRAW_FULL', `房间已满（最多 ${DRAW_ROOM_MAX_NAMES} 人）`)
    }
    const name = sanitizeDrawName(rawName)
    if (!name) return fail('DRAW_NEED_NAME', '请输入名字')
    if ([...room.participants.values()].some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return fail('DRAW_NAME_TAKEN', '这个名字已经在名单里')
    }

    const participant: DrawParticipant = {
      id: crypto.randomUUID(),
      name: name.slice(0, DRAW_NAME_MAX),
      socketId,
      seeded: false,
    }
    room.participants.set(participant.id, participant)
    this.participantSocketIndex.set(socketId, { code, participantId: participant.id })
    touch(room)
    this.broadcast(room)
    return { ok: true as const, participant, room }
  }

  rejoinParticipant(code: string, participantId: string, socketId: string) {
    const room = this.rooms.get(code)
    if (!room) return fail('DRAW_NOT_FOUND', '抽签房间不存在')
    const participant = room.participants.get(participantId)
    if (!participant) return fail('DRAW_REJOIN_FAILED', '请重新填写名字加入')
    if (participant.socketId && participant.socketId !== socketId) {
      this.participantSocketIndex.delete(participant.socketId)
    }
    participant.socketId = socketId
    this.participantSocketIndex.set(socketId, { code, participantId })
    touch(room)
    return { ok: true as const, participant, room }
  }

  private hostRoomOrFail(code: string, hostId: string) {
    const room = this.rooms.get(code)
    // 房间已被空闲清理或服务重启清掉时，不要回成无权限，方便主持人离开
    if (!room) return { error: fail('DRAW_NOT_FOUND', '抽签房间不存在') }
    if (room.hostId !== hostId) return { error: fail('NO_PERMISSION', '无权限') }
    return { room }
  }

  setLocked(code: string, hostId: string, locked: boolean) {
    const owned = this.hostRoomOrFail(code, hostId)
    if ('error' in owned) return owned.error
    const room = owned.room
    if (room.phase === 'rolling') return fail('DRAW_BUSY', '正在抽签，无法改锁定')
    if (locked) {
      if (room.participants.size === 0) return fail('DRAW_NEED_NAMES', '还没有人加入')
      room.locked = true
      room.phase = room.phase === 'result' ? 'result' : 'ready'
    } else {
      if (room.phase === 'result') return fail('DRAW_BUSY', '请先再抽一次或结束本轮')
      room.locked = false
      room.phase = 'idle'
      room.winner = null
    }
    touch(room)
    this.broadcast(room)
    return { ok: true as const, snapshot: this.snapshot(room) }
  }

  startRoll(code: string, hostId: string) {
    const owned = this.hostRoomOrFail(code, hostId)
    if ('error' in owned) return owned.error
    const room = owned.room
    if (!room.locked && room.phase !== 'ready' && room.phase !== 'result') {
      return fail('DRAW_NEED_LOCK', '请先锁定房间')
    }
    if (room.phase !== 'ready' && room.phase !== 'result') {
      return fail('DRAW_BUSY', '当前不能开始抽签')
    }
    if (room.participants.size === 0) return fail('DRAW_NEED_NAMES', '还没有人加入')
    room.locked = true
    room.phase = 'rolling'
    room.started = true
    room.winner = null
    touch(room)
    this.broadcast(room)
    return { ok: true as const, snapshot: this.snapshot(room) }
  }

  /** 服务端在锁定名单中抽取中奖人，主持端不能指定结果 */
  stopRoll(code: string, hostId: string) {
    const owned = this.hostRoomOrFail(code, hostId)
    if ('error' in owned) return owned.error
    const room = owned.room
    if (room.phase !== 'rolling') return fail('DRAW_NOT_ROLLING', '当前没有在滚动')
    const names = [...room.participants.values()]
    if (names.length === 0) return fail('DRAW_NEED_NAMES', '还没有人加入')
    const picked = names[randomInt(names.length)]
    room.winner = { id: picked.id, name: picked.name }
    room.phase = 'result'
    room.locked = true
    touch(room)
    this.broadcast(room)
    return { ok: true as const, snapshot: this.snapshot(room) }
  }

  drawAgain(code: string, hostId: string) {
    const owned = this.hostRoomOrFail(code, hostId)
    if ('error' in owned) return owned.error
    const room = owned.room
    if (room.phase !== 'result') return fail('DRAW_BUSY', '请先完成本轮抽签')
    room.winner = null
    room.locked = true
    room.phase = 'ready'
    touch(room)
    this.broadcast(room)
    return { ok: true as const, snapshot: this.snapshot(room) }
  }

  kickParticipant(code: string, hostId: string, participantId: string) {
    const owned = this.hostRoomOrFail(code, hostId)
    if ('error' in owned) return owned.error
    const room = owned.room
    // 锁定后名单冻结：不能靠踢人改抽签名单，也不能因此解锁或改阶段
    if (room.locked || room.phase !== 'idle') {
      return fail('DRAW_LOCKED', '名单已锁定，无法踢人')
    }
    const participant = room.participants.get(participantId)
    if (!participant) return fail('DRAW_NOT_FOUND', '该名字不在名单中')

    const kickedSocketId = participant.socketId
    room.participants.delete(participantId)
    if (kickedSocketId) {
      this.participantSocketIndex.delete(kickedSocketId)
      this.io.to(kickedSocketId).emit('draw:kicked', {
        code: room.code,
        reason: '你已被主持人移出抽签',
      })
      const kickedSocket = this.io.sockets.sockets.get(kickedSocketId)
      if (kickedSocket) void kickedSocket.leave(`draw:${code}`)
    }
    touch(room)
    this.broadcast(room)
    return { ok: true as const, snapshot: this.snapshot(room) }
  }

  removeSocket(socketId: string) {
    const hostCode = this.hostSocketIndex.get(socketId)
    if (hostCode) {
      const room = this.rooms.get(hostCode)
      if (room) {
        room.hostSocketId = null
        this.hostSocketIndex.delete(socketId)
        touch(room)
      }
      return
    }

    const info = this.participantSocketIndex.get(socketId)
    if (!info) return
    this.participantSocketIndex.delete(socketId)
    const room = this.rooms.get(info.code)
    if (!room) return
    const participant = room.participants.get(info.participantId)
    if (participant) participant.socketId = null
    touch(room)
  }

  broadcast(room: DrawRoom) {
    this.io.to(`draw:${room.code}`).emit('draw:update', this.snapshot(room))
  }

  private cleanupIdleRooms() {
    const now = Date.now()
    for (const [code, room] of this.rooms) {
      const idle = now - room.lastActiveAt
      if (idle >= DRAW_IDLE_MS && !room.hostSocketId) {
        this.destroyRoom(code)
      }
    }
  }
}
