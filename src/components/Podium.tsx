import { useEffect, useState } from 'react'
import { useUiLanguage } from '../context/UiLanguageContext'
import type { Player } from '../types'

const PODIUM_RISE_MS = 1200
const PODIUM_FLASH_MS = 500
const PODIUM_THIRD_MS = 1000
const PODIUM_THIRD_FLASH_MS = PODIUM_THIRD_MS + PODIUM_RISE_MS
const PODIUM_SECOND_MS = PODIUM_THIRD_FLASH_MS + PODIUM_FLASH_MS + 1000
const PODIUM_SECOND_FLASH_MS = PODIUM_SECOND_MS + PODIUM_RISE_MS
const PODIUM_FIRST_MS = PODIUM_SECOND_FLASH_MS + PODIUM_FLASH_MS + 1500
const PODIUM_FIRST_FLASH_MS = PODIUM_FIRST_MS + PODIUM_RISE_MS
export const PODIUM_RANKING_MS = PODIUM_FIRST_FLASH_MS + PODIUM_FLASH_MS
const PODIUM_CROWN_MS = PODIUM_RANKING_MS + 1000

const FLAG_COLORS = ['#ffd700', '#c039f3', '#e21b3c', '#1368ce', '#26890c', '#ffffff', '#f5a623', '#ff6bd6']
const CROWN_FLAGS = Array.from({ length: 32 }, (_, i) => ({
  left: `${4 + ((i * 29) % 92)}%`,
  delay: `${(i % 10) * 70}ms`,
  duration: `${2400 + (i % 6) * 220}ms`,
  drift: `${((i % 9) - 4) * 16}px`,
  color: FLAG_COLORS[i % FLAG_COLORS.length],
  width: 11 + (i % 4) * 3,
  spin: 420 + (i % 5) * 80,
}))

export function Podium({
  players,
  highlightId,
}: {
  players: Player[]
  highlightId?: string | null
}) {
  const [step, setStep] = useState(0)
  const top3 = players.slice(0, 3)
  const first = top3[0]
  const second = top3[1]
  const third = top3[2]

  useEffect(() => {
    setStep(0)
    const timers = [
      window.setTimeout(() => setStep(1), PODIUM_THIRD_MS),
      window.setTimeout(() => setStep(2), PODIUM_THIRD_FLASH_MS),
      window.setTimeout(() => setStep(3), PODIUM_SECOND_MS),
      window.setTimeout(() => setStep(4), PODIUM_SECOND_FLASH_MS),
      window.setTimeout(() => setStep(5), PODIUM_FIRST_MS),
      window.setTimeout(() => setStep(6), PODIUM_FIRST_FLASH_MS),
      window.setTimeout(() => setStep(7), PODIUM_CROWN_MS),
    ]
    return () => {
      for (const timer of timers) window.clearTimeout(timer)
    }
  }, [players])

  return (
    <div className="relative w-full max-w-xl">
      {step >= 7 && first ? <CrownFlags /> : null}
      <div className="flex items-end justify-center gap-3 sm:gap-5" style={{ minHeight: 280 }}>
        <PodiumColumn
          player={second}
          place={2}
          height={140}
          visible={step >= 3}
          flash={step >= 4}
          highlight={highlightId === second?.id}
        />
        <PodiumColumn
          player={first}
          place={1}
          height={200}
          visible={step >= 5}
          flash={step >= 6}
          highlight={highlightId === first?.id}
          crown={step >= 7}
        />
        <PodiumColumn
          player={third}
          place={3}
          height={110}
          visible={step >= 1}
          flash={step >= 2}
          highlight={highlightId === third?.id}
        />
      </div>
    </div>
  )
}

function CrownFlags() {
  return (
    <div className="pointer-events-none absolute inset-x-[-12%] -top-10 z-10 h-[560px] overflow-hidden" aria-hidden>
      {CROWN_FLAGS.map((flag, index) => (
        <span
          key={index}
          className="podium-flag"
          style={{
            left: flag.left,
            width: flag.width,
            height: Math.round(flag.width * 1.45),
            background: flag.color,
            animationDelay: flag.delay,
            animationDuration: flag.duration,
            ['--drift' as string]: flag.drift,
            ['--spin' as string]: `${flag.spin}deg`,
          }}
        />
      ))}
    </div>
  )
}

function PodiumColumn({
  player,
  place,
  height,
  visible,
  flash,
  highlight,
  crown,
}: {
  player?: Player
  place: 1 | 2 | 3
  height: number
  visible: boolean
  flash?: boolean
  highlight?: boolean
  crown?: boolean
}) {
  const { t } = useUiLanguage()
  const colors = {
    1: 'from-[#ffd700] to-[#f5a623]',
    2: 'from-[#c0c7d1] to-[#8e9aab]',
    3: 'from-[#cd7f32] to-[#a05a2c]',
  } as const

  if (!player) {
    return <div className="w-24 sm:w-28" />
  }

  return (
    <div
      className={`flex w-24 flex-col items-center sm:w-28 ${visible ? 'animate-podium-rise' : 'opacity-0'}`}
    >
      <div className="relative mb-2 flex flex-col items-center">
        {crown && (
          <div className="animate-pop-in absolute -top-7 text-2xl" aria-hidden>
            👑
          </div>
        )}
        <div
          className={`flex h-14 w-14 items-center justify-center rounded-full text-xl font-black text-white shadow-lg ring-4 ${
            highlight ? 'ring-kahoot-magenta' : 'ring-white/40'
          }`}
          style={{ background: player.avatarColor }}
        >
          <span className={flash ? 'animate-pop-in' : 'opacity-0'} aria-hidden={!flash}>
            {player.nickname.slice(0, 1)}
          </span>
        </div>
        <p
          className={`mt-2 max-w-full truncate text-center text-sm font-black text-white ${
            flash ? 'animate-pop-in' : 'opacity-0'
          }`}
          aria-hidden={!flash}
        >
          {player.nickname}
        </p>
        <p
          className={`text-xs font-bold text-white/70 ${flash ? 'animate-pop-in' : 'opacity-0'}`}
          aria-hidden={!flash}
        >
          {t('podium.points', { n: player.score })}
        </p>
      </div>
      <div
        className={`relative flex w-full items-start justify-center overflow-hidden rounded-t-2xl bg-gradient-to-b pt-3 font-display text-3xl font-black text-white/90 shadow-inner ${colors[place]} ${
          flash ? 'animate-podium-flash' : ''
        }`}
        style={{ height }}
      >
        {place}
        {flash && (
          <span
            className="animate-podium-shine pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/80 to-transparent"
            aria-hidden
          />
        )}
      </div>
    </div>
  )
}
