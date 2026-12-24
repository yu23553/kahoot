import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { v4 as uuid } from 'uuid'
import {
  DRAW_LIST_MAX_NAMES,
  DRAW_TITLE_MAX,
  uniqueDrawNames,
  type DrawList,
} from './drawTypes.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = join(__dirname, '..', 'data')
/** 抽签名单单独存放，读写时不改 db.json 里的测验、用户和题目 */
const DRAW_FILE = join(DATA_DIR, 'draw.json')

type DrawDbShape = {
  lists: DrawList[]
}

function emptyDrawDb(): DrawDbShape {
  return { lists: [] }
}

function ensureDrawDb(): DrawDbShape {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })
  if (!existsSync(DRAW_FILE)) {
    const db = emptyDrawDb()
    writeFileSync(DRAW_FILE, JSON.stringify(db, null, 2))
    return db
  }
  const parsed = JSON.parse(readFileSync(DRAW_FILE, 'utf-8')) as Partial<DrawDbShape>
  return { lists: Array.isArray(parsed.lists) ? parsed.lists : [] }
}

function save(db: DrawDbShape) {
  writeFileSync(DRAW_FILE, JSON.stringify(db, null, 2))
}

function normalizeTitle(title: string) {
  return title.trim().slice(0, DRAW_TITLE_MAX)
}

function normalizeNames(names: unknown): string[] {
  if (!Array.isArray(names)) return []
  return uniqueDrawNames(
    names
      .map((item) => String(item ?? '').trim().replace(/\s+/g, ' '))
      .filter(Boolean)
      .map((name) => name.slice(0, 40)),
  ).slice(0, DRAW_LIST_MAX_NAMES)
}

export const drawDb = {
  listLists(ownerId: string) {
    return ensureDrawDb()
      .lists.filter((item) => item.ownerId === ownerId)
      .sort((a, b) => b.updatedAt - a.updatedAt)
  },
  getList(id: string) {
    return ensureDrawDb().lists.find((item) => item.id === id)
  },
  createList(ownerId: string, title: string, names: unknown): DrawList {
    const data = ensureDrawDb()
    const now = Date.now()
    const list: DrawList = {
      id: uuid(),
      ownerId,
      title: normalizeTitle(title) || '抽签名单',
      names: normalizeNames(names),
      createdAt: now,
      updatedAt: now,
    }
    data.lists.push(list)
    save(data)
    return list
  },
  updateList(id: string, ownerId: string, title: string, names: unknown): DrawList | null {
    const data = ensureDrawDb()
    const idx = data.lists.findIndex((item) => item.id === id && item.ownerId === ownerId)
    if (idx < 0) return null
    data.lists[idx] = {
      ...data.lists[idx],
      title: normalizeTitle(title) || data.lists[idx].title,
      names: normalizeNames(names),
      updatedAt: Date.now(),
    }
    save(data)
    return data.lists[idx]
  },
  deleteList(id: string, ownerId: string) {
    const data = ensureDrawDb()
    const before = data.lists.length
    data.lists = data.lists.filter((item) => !(item.id === id && item.ownerId === ownerId))
    save(data)
    return data.lists.length < before
  },
}
