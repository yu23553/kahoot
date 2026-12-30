import {
  isRequired,
  multiMaxSelect,
  type SurveyQuestion,
  type SurveyQuestionType,
} from './survey'

type TFn = (key: string, params?: Record<string, string | number>) => string

export type SurveyQrPosterContent = {
  title: string
  intro?: string
  closing?: string
  questions: SurveyQuestion[]
  fillUrl: string
  qrSvg: SVGSVGElement
  t: TFn
}

const PAGE_WIDTH = 920
const PAGE_PAD = 48
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_PAD * 2
const CARD_INSET = 16
const CARD_WIDTH = CONTENT_WIDTH - CARD_INSET * 2
const QR_SIZE = 280
const FONT =
  '"Noto Sans", "Noto Sans Thai", "Noto Sans Lao", "WenQuanYi Micro Hei", "Droid Sans Fallback", sans-serif'
const INK = '#2b2150'
const MUTED = '#6b6288'
const ACCENT = '#46178f'
const RULE = '#e4ddf5'
const CARD = '#f7f4ff'

function questionTypeKey(type: SurveyQuestionType) {
  if (type === 'fill') return 'survey.typeFill'
  if (type === 'multi') return 'survey.typeMulti'
  if (type === 'order') return 'survey.typeOrder'
  if (type === 'scale') return 'survey.typeScale'
  if (type === 'matrix') return 'survey.typeMatrix'
  return 'survey.typeChoice'
}

function optionMark(type: SurveyQuestionType) {
  return type === 'multi' ? '☐' : '○'
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = []
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n')
  for (const paragraph of paragraphs) {
    if (!paragraph) {
      lines.push('')
      continue
    }
    let current = ''
    for (const char of paragraph) {
      const next = current + char
      if (current && ctx.measureText(next).width > maxWidth) {
        const breakAt = current.lastIndexOf(' ')
        if (breakAt > 0 && current.length - breakAt <= 18) {
          lines.push(current.slice(0, breakAt))
          current = `${current.slice(breakAt + 1)}${char}`
        } else {
          lines.push(current)
          current = char
        }
      } else {
        current = next
      }
    }
    if (current) lines.push(current)
  }
  return lines.length ? lines : ['']
}

function loadSvgImage(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement
  if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const xml = new XMLSerializer().serializeToString(clone)
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('qr image'))
    }
    image.src = url
  })
}

function questionNotes(question: SurveyQuestion, optionCount: number, t: TFn) {
  const notes = [
    t(questionTypeKey(question.type)),
    isRequired(question) ? t('survey.required') : t('survey.optional'),
  ]
  if (question.type === 'multi') {
    notes.push(
      multiMaxSelect(question) >= optionCount
        ? t('survey.multiHintAll')
        : t('survey.multiHint', { n: multiMaxSelect(question) }),
    )
  }
  if (question.type === 'order') notes.push(t('survey.orderHint'))
  if (question.type === 'matrix') notes.push(t('survey.matrixHint'))
  return notes.join(' · ')
}

type TextOp = {
  kind: 'text'
  text: string
  size: number
  weight: number
  color: string
  lineHeight: number
  x: number
  align: CanvasTextAlign
}

type DrawOp =
  | { kind: 'gap'; height: number }
  | { kind: 'rule' }
  | { kind: 'qr'; image: HTMLImageElement }
  | { kind: 'card'; top: number; bottom: number }
  | TextOp

function collectLayout(content: SurveyQrPosterContent, qrImage: HTMLImageElement, measure: CanvasRenderingContext2D) {
  const { t, title, intro, closing, questions, fillUrl } = content
  const ops: DrawOp[] = []
  let y = PAGE_PAD

  const addLines = (
    text: string,
    size: number,
    weight: number,
    color: string,
    lineHeight: number,
    width: number,
    x: number,
    align: CanvasTextAlign = 'left',
  ) => {
    measure.font = `${weight} ${size}px ${FONT}`
    for (const line of wrapText(measure, text, width)) {
      ops.push({ kind: 'text', text: line, size, weight, color, lineHeight, x, align })
      y += lineHeight
    }
  }

  const addCenter = (text: string, size: number, weight: number, color: string, lineHeight: number) => {
    addLines(text, size, weight, color, lineHeight, CONTENT_WIDTH, PAGE_WIDTH / 2, 'center')
  }

  const addBody = (text: string, size: number, weight: number, color: string, lineHeight: number) => {
    addLines(text, size, weight, color, lineHeight, CONTENT_WIDTH, PAGE_PAD, 'left')
  }

  const addCard = (text: string, size: number, weight: number, color: string, lineHeight: number) => {
    addLines(text, size, weight, color, lineHeight, CARD_WIDTH, PAGE_PAD + CARD_INSET, 'left')
  }

  addCenter(t('survey.scanFill'), 18, 700, ACCENT, 26)
  y += 10
  ops.push({ kind: 'gap', height: 10 })
  addCenter(title.trim() || t('survey.defaultTitle'), 30, 800, INK, 40)
  y += 18
  ops.push({ kind: 'gap', height: 18 })
  ops.push({ kind: 'qr', image: qrImage })
  y += QR_SIZE + 14
  addCenter(fillUrl, 15, 600, MUTED, 22)

  if (intro?.trim()) {
    y += 22
    ops.push({ kind: 'gap', height: 22 })
    ops.push({ kind: 'rule' })
    y += 18
    addBody(intro.trim(), 16, 600, INK, 24)
  }

  y += 26
  ops.push({ kind: 'gap', height: 26 })
  ops.push({ kind: 'rule' })
  y += 18

  questions.forEach((question, index) => {
    const options = question.options ?? []
    const filledOptions = options.map((item) => item.trim()).filter(Boolean)
    const rows = (question.rows ?? []).map((item) => item.trim()).filter(Boolean)
    const cardTop = y
    y += 16
    ops.push({ kind: 'gap', height: 16 })
    addCard(`${t('survey.questionN', { n: index + 1 })}  ${question.text}`, 20, 800, INK, 28)
    y += 4
    ops.push({ kind: 'gap', height: 4 })
    addCard(questionNotes(question, filledOptions.length, t), 14, 700, MUTED, 20)
    if (question.hint?.trim()) {
      y += 6
      ops.push({ kind: 'gap', height: 6 })
      addCard(question.hint.trim(), 15, 600, MUTED, 22)
    }

    if (question.type === 'fill') {
      y += 8
      ops.push({ kind: 'gap', height: 8 })
      addCard('______________________________', 16, 600, MUTED, 24)
    }

    if (question.type === 'matrix') {
      if (rows.length) {
        y += 10
        ops.push({ kind: 'gap', height: 10 })
        addCard(t('survey.matrixRows'), 15, 800, ACCENT, 22)
        rows.forEach((row, rowIndex) => {
          addCard(`${rowIndex + 1}. ${row}`, 16, 600, INK, 24)
        })
      }
      if (filledOptions.length) {
        y += 8
        ops.push({ kind: 'gap', height: 8 })
        addCard(t('survey.matrixCols'), 15, 800, ACCENT, 22)
        filledOptions.forEach((option) => {
          addCard(`○  ${option}`, 16, 600, INK, 24)
        })
      }
    } else if (question.type !== 'fill') {
      const linkedSets = question.linkedFrom?.optionSets
      const hasLinked = Boolean(linkedSets && Object.keys(linkedSets).length)
      if (!hasLinked && filledOptions.length) {
        y += 10
        ops.push({ kind: 'gap', height: 10 })
        const mark = optionMark(question.type)
        options.forEach((option, optionIndex) => {
          const label = option.trim()
          if (!label) return
          addCard(`${mark}  ${label}`, 16, 600, INK, 24)
          if (question.otherOptionIndex === optionIndex) {
            addCard(`     ${t('survey.otherSpecify')}：____________________`, 15, 600, MUTED, 22)
          }
        })
      }
      if (hasLinked && linkedSets) {
        const source = questions.find((item) => item.id === question.linkedFrom?.questionId)
        Object.entries(linkedSets)
          .sort(([a], [b]) => Number(a) - Number(b))
          .forEach(([rawIndex, linkedOptions]) => {
            const labels = linkedOptions.map((item) => item.trim()).filter(Boolean)
            if (!labels.length) return
            const sourceIndex = Number(rawIndex)
            const sourceLabel = source?.options?.[sourceIndex]?.trim() || String(sourceIndex + 1)
            y += 8
            ops.push({ kind: 'gap', height: 8 })
            addCard(t('survey.linkedOptionsFor', { label: sourceLabel }), 14, 700, MUTED, 20)
            labels.forEach((option) => {
              addCard(`○  ${option}`, 16, 600, INK, 24)
            })
          })
      }
    }

    y += 16
    ops.push({ kind: 'gap', height: 16 })
    ops.push({ kind: 'card', top: cardTop, bottom: y })
    y += 14
    ops.push({ kind: 'gap', height: 14 })
  })

  if (closing?.trim()) {
    ops.push({ kind: 'rule' })
    y += 18
    addBody(closing.trim(), 16, 600, INK, 24)
  }

  y += PAGE_PAD
  return { ops, height: y }
}

function paintCard(ctx: CanvasRenderingContext2D, top: number, bottom: number) {
  const x = PAGE_PAD - 8
  const w = CONTENT_WIDTH + 16
  const h = Math.max(24, bottom - top)
  const r = 16
  ctx.fillStyle = CARD
  ctx.strokeStyle = RULE
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(x + r, top)
  ctx.arcTo(x + w, top, x + w, top + h, r)
  ctx.arcTo(x + w, top + h, x, top + h, r)
  ctx.arcTo(x, top + h, x, top, r)
  ctx.arcTo(x, top, x + w, top, r)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

export async function renderSurveyQrPoster(content: SurveyQrPosterContent) {
  if (document.fonts?.ready) await document.fonts.ready
  const qrImage = await loadSvgImage(content.qrSvg)
  const measureCanvas = document.createElement('canvas')
  const measure = measureCanvas.getContext('2d')
  if (!measure) throw new Error('canvas')

  const { ops, height } = collectLayout(content, qrImage, measure)
  const scale = height > 14000 ? 1 : 2
  const canvas = document.createElement('canvas')
  canvas.width = PAGE_WIDTH * scale
  canvas.height = Math.max(1, Math.ceil(height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.scale(scale, scale)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, PAGE_WIDTH, height)
  ctx.textBaseline = 'top'

  for (const op of ops) {
    if (op.kind === 'card') paintCard(ctx, op.top, op.bottom)
  }

  let y = PAGE_PAD
  for (const op of ops) {
    if (op.kind === 'gap') {
      y += op.height
      continue
    }
    if (op.kind === 'card') continue
    if (op.kind === 'rule') {
      ctx.strokeStyle = RULE
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(PAGE_PAD, y)
      ctx.lineTo(PAGE_WIDTH - PAGE_PAD, y)
      ctx.stroke()
      y += 18
      continue
    }
    if (op.kind === 'qr') {
      const x = (PAGE_WIDTH - QR_SIZE) / 2
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(x - 10, y - 10, QR_SIZE + 20, QR_SIZE + 20)
      ctx.strokeStyle = RULE
      ctx.lineWidth = 2
      ctx.strokeRect(x - 10, y - 10, QR_SIZE + 20, QR_SIZE + 20)
      ctx.drawImage(op.image, x, y, QR_SIZE, QR_SIZE)
      y += QR_SIZE + 14
      continue
    }
    ctx.font = `${op.weight} ${op.size}px ${FONT}`
    ctx.fillStyle = op.color
    ctx.textAlign = op.align
    ctx.fillText(op.text, op.x, y)
    y += op.lineHeight
  }

  ctx.textAlign = 'left'
  return canvas
}

export function surveyPosterFilename(title: string) {
  const safe = title.replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 60)
  return `${safe || 'survey'}-qr.png`
}

export async function downloadSurveyQrPoster(content: SurveyQrPosterContent) {
  const canvas = await renderSurveyQrPoster(content)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('png')
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = surveyPosterFilename(content.title)
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}
