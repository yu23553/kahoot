type TFn = (key: string, params?: Record<string, string | number>) => string

export type SurveyQrPosterContent = {
  title: string
  intro?: string
  fillUrl: string
  qrSvg: SVGSVGElement
  t: TFn
}

const PAGE_WIDTH = 900
const CARD_X = 56
const CARD_Y = 56
const CARD_W = PAGE_WIDTH - CARD_X * 2
const CARD_PAD = 56
const CONTENT_WIDTH = CARD_W - CARD_PAD * 2
const QR_SIZE = 380
const FONT =
  '"Noto Sans", "Noto Sans Thai", "Noto Sans Lao", "WenQuanYi Micro Hei", "Droid Sans Fallback", sans-serif'
const INK = '#2a1848'
const MUTED = '#5d5278'
const ACCENT = '#46178f'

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

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function paintBackground(ctx: CanvasRenderingContext2D, pageHeight: number, cardH: number) {
  const wash = ctx.createLinearGradient(0, 0, PAGE_WIDTH, pageHeight)
  wash.addColorStop(0, '#efe6ff')
  wash.addColorStop(0.45, '#f7f1ff')
  wash.addColorStop(1, '#fde7f3')
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, PAGE_WIDTH, pageHeight)

  ctx.fillStyle = 'rgba(70, 23, 143, 0.10)'
  ctx.beginPath()
  ctx.arc(80, 90, 150, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(226, 27, 116, 0.10)'
  ctx.beginPath()
  ctx.arc(PAGE_WIDTH - 70, pageHeight - 80, 170, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(19, 104, 206, 0.08)'
  ctx.beginPath()
  ctx.arc(PAGE_WIDTH - 40, 160, 110, 0, Math.PI * 2)
  ctx.fill()

  ctx.save()
  ctx.shadowColor = 'rgba(70, 23, 143, 0.16)'
  ctx.shadowBlur = 28
  ctx.shadowOffsetY = 10
  roundRect(ctx, CARD_X, CARD_Y, CARD_W, cardH, 36)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.restore()

  roundRect(ctx, CARD_X, CARD_Y, CARD_W, cardH, 36)
  ctx.strokeStyle = 'rgba(70, 23, 143, 0.12)'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = ACCENT
  ctx.fillRect(CARD_X + 36, CARD_Y, CARD_W - 72, 10)
  ctx.fillStyle = '#e21b74'
  ctx.fillRect(CARD_X + 36, CARD_Y + cardH - 10, CARD_W - 72, 10)
}

export async function renderSurveyQrPoster(content: SurveyQrPosterContent) {
  if (document.fonts?.ready) await document.fonts.ready
  const qrImage = await loadSvgImage(content.qrSvg)
  const measure = document.createElement('canvas').getContext('2d')
  if (!measure) throw new Error('canvas')
  const title = content.title.trim() || content.t('survey.defaultTitle')
  measure.font = `700 22px ${FONT}`
  const scanLines = wrapText(measure, content.t('survey.scanFill'), CONTENT_WIDTH)
  measure.font = `800 36px ${FONT}`
  const titleLines = wrapText(measure, title, CONTENT_WIDTH)
  measure.font = `600 18px ${FONT}`
  const urlLines = wrapText(measure, content.fillUrl, CONTENT_WIDTH)
  const intro = content.intro?.trim() ?? ''
  measure.font = `700 22px ${FONT}`
  const introLines = intro ? wrapText(measure, intro, CONTENT_WIDTH) : []

  const scanHeight = scanLines.length * 32
  const titleHeight = titleLines.length * 48
  const urlHeight = urlLines.length * 28
  const introHeight = introLines.length ? 28 + introLines.length * 32 : 0
  const blockHeight = scanHeight + 18 + titleHeight + 36 + QR_SIZE + 28 + introHeight + urlHeight
  const cardH = Math.max(920, blockHeight + 112)
  const pageHeight = cardH + CARD_Y * 2

  const canvas = document.createElement('canvas')
  const scale = 2
  canvas.width = PAGE_WIDTH * scale
  canvas.height = pageHeight * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.scale(scale, scale)
  ctx.textBaseline = 'top'
  ctx.textAlign = 'center'

  paintBackground(ctx, pageHeight, cardH)

  let y = CARD_Y + Math.max(48, (cardH - blockHeight) / 2)

  ctx.fillStyle = ACCENT
  ctx.font = `700 22px ${FONT}`
  for (const line of scanLines) {
    ctx.fillText(line, PAGE_WIDTH / 2, y)
    y += 32
  }

  y += 18
  ctx.fillStyle = INK
  ctx.font = `800 36px ${FONT}`
  for (const line of titleLines) {
    ctx.fillText(line, PAGE_WIDTH / 2, y)
    y += 48
  }

  y += 36
  const qrX = (PAGE_WIDTH - QR_SIZE) / 2
  ctx.fillStyle = '#ffffff'
  roundRect(ctx, qrX - 18, y - 18, QR_SIZE + 36, QR_SIZE + 36, 20)
  ctx.fill()
  ctx.strokeStyle = 'rgba(70, 23, 143, 0.16)'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.drawImage(qrImage, qrX, y, QR_SIZE, QR_SIZE)

  y += QR_SIZE + 28
  if (introLines.length) {
    ctx.fillStyle = INK
    ctx.font = `700 22px ${FONT}`
    for (const line of introLines) {
      ctx.fillText(line, PAGE_WIDTH / 2, y)
      y += 32
    }
    y += 28
  }
  ctx.fillStyle = MUTED
  ctx.font = `600 18px ${FONT}`
  for (const line of urlLines) {
    ctx.fillText(line, PAGE_WIDTH / 2, y)
    y += 28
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
