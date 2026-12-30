import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { UiLanguageSwitcher } from './UiLanguageSwitcher'
import { useUiLanguage } from '../context/UiLanguageContext'
import type { QuestionType } from '../types'

const TYPE_VISUAL: Record<
  QuestionType,
  { bg: string; shapes: string[]; accent: string }
> = {
  choice: {
    bg: 'from-[#e21b3c] via-[#1368ce] to-[#26890c]',
    shapes: ['▲', '◆', '●', '■'],
    accent: '#c039f3',
  },
  truefalse: {
    bg: 'from-[#26890c] to-[#e21b3c]',
    shapes: ['✓', '✗'],
    accent: '#26890c',
  },
  fill: {
    bg: 'from-[#1368ce] to-[#46178f]',
    shapes: ['A_', '…'],
    accent: '#1368ce',
  },
  order: {
    bg: 'from-[#d89e00] to-[#ff6b35]',
    shapes: ['1', '2', '3'],
    accent: '#d89e00',
  },
}

const INTRO_REVEAL_MS = 1000
const INTRO_MS = 5000

function IntroQuestionText({ text }: { text: string }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLParagraphElement>(null)
  const [fontPx, setFontPx] = useState(32)

  useLayoutEffect(() => {
    const box = boxRef.current
    const el = textRef.current
    if (!box || !el) return

    const fit = () => {
      const width = box.clientWidth || 320
      const max = Math.min(38, Math.max(26, Math.round(width * 0.092)))
      const min = 16
      let size = max
      el.style.fontSize = `${size}px`
      el.style.lineHeight = '1.28'
      const overflows = () =>
        el.scrollHeight > box.clientHeight + 1 || el.scrollWidth > box.clientWidth + 1
      while (size > min && overflows()) {
        size -= 1
        el.style.fontSize = `${size}px`
      }
      // 极长题干在最小字号仍超出时允许换行撑开，避免裁切
      box.style.overflow = overflows() ? 'visible' : 'hidden'
      setFontPx(size)
    }

    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(box)
    return () => observer.disconnect()
  }, [text])

  return (
    <div
      ref={boxRef}
      className="flex h-[34dvh] max-h-[260px] min-h-[7.5rem] w-full max-w-md items-center justify-center overflow-hidden px-1"
    >
      <p
        ref={textRef}
        className="animate-intro-question w-full break-words text-center font-display font-black text-[#ffe566]"
        style={{
          fontSize: fontPx,
          lineHeight: 1.28,
          overflowWrap: 'anywhere',
          textShadow: '0 2px 0 rgba(20, 6, 40, 0.35), 0 0 18px rgba(255, 214, 70, 0.38)',
        }}
      >
        {text}
      </p>
    </div>
  )
}

export function QuestionIntro({
  type,
  index,
  total,
  progress,
  questionText,
}: {
  type: QuestionType
  index: number
  total: number
  /** 0–1 remaining */
  progress: number
  /** 导读屏展示当前题干：前 1 秒题型说明，之后突出题目 */
  questionText?: string
}) {
  const { t, questionTypeLabel, questionTypeHint } = useUiLanguage()
  const visual = TYPE_VISUAL[type] || TYPE_VISUAL.choice
  const showQuestionPreview = Boolean(questionText)
  const [holdType, setHoldType] = useState(true)

  useEffect(() => {
    setHoldType(true)
    const timer = window.setTimeout(() => setHoldType(false), INTRO_REVEAL_MS)
    return () => window.clearTimeout(timer)
  }, [index, type, questionText])

  const elapsedByProgress = (1 - Math.max(0, Math.min(1, progress))) * INTRO_MS
  const revealQuestion =
    showQuestionPreview && Boolean(questionText) && (!holdType || elapsedByProgress >= INTRO_REVEAL_MS)

  return (
    <div className="bg-kahoot-gradient relative flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-8 text-center sm:gap-8">
      <div className="absolute right-4 top-3 sm:hidden">
        <UiLanguageSwitcher />
      </div>
      <p className="text-sm font-bold uppercase tracking-[0.25em] text-white/55">
        {t('intro.question', { n: index + 1, total })}
      </p>

      <div
        className={`animate-intro-burst relative flex items-center justify-center rounded-[2rem] bg-gradient-to-br shadow-2xl ${
          revealQuestion ? 'h-28 w-28 sm:h-36 sm:w-36' : 'h-40 w-40 sm:h-52 sm:w-52'
        } ${visual.bg}`}
      >
        <div className="absolute inset-3 rounded-[1.5rem] border-2 border-white/25" />
        <div
          className={`flex flex-wrap items-center justify-center gap-2 px-4 font-black text-white ${
            revealQuestion ? 'text-3xl sm:text-4xl' : 'text-4xl sm:text-5xl'
          }`}
        >
          {visual.shapes.map((s) => (
            <span key={s} className="animate-pop-in drop-shadow-lg">
              {s}
            </span>
          ))}
        </div>
      </div>

      {revealQuestion && questionText ? (
        <IntroQuestionText text={questionText} />
      ) : (
        <div className="animate-pop-in space-y-2">
          <h1 className="font-display text-4xl font-black text-white sm:text-5xl">
            {questionTypeLabel(type)}
          </h1>
          <p className="mx-auto max-w-sm text-base font-bold text-white/75 sm:text-lg">
            {questionTypeHint(type)}
          </p>
        </div>
      )}

      <div className="w-full max-w-md space-y-2">
        <div className="h-3 overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-white transition-[width] duration-200 ease-linear"
            style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%`, background: visual.accent }}
          />
        </div>
        <p className="text-xs font-bold text-white/50">{t('intro.starting')}</p>
      </div>
    </div>
  )
}
