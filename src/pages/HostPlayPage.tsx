import { useEffect, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { FullscreenToggle } from '../components/FullscreenToggle'
import { HostCloseControl } from '../components/HostCloseControl'
import { HostRoomAuthGate } from '../components/HostRoomAuthGate'
import { QuestionIntro } from '../components/QuestionIntro'
import { RoundStatsPanel } from '../components/RoundStatsPanel'
import { BrandHeader, StatusScreen } from '../components/BrandHeader'
import { AnswerShape, CountdownRing } from '../components/ui'
import { useGame } from '../context/GameContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { ANSWER_COLORS } from '../data/mock'
import { exitPlayFullscreen } from '../lib/fullscreen'

export default function HostPlayPage() {
  const navigate = useNavigate()
  const {
    role,
    phase,
    pin,
    questionCount,
    currentQuestion,
    currentQuestionIndex,
    timeLeft,
    players,
    answeredCount,
    introProgress,
    introType,
    roundStats,
    nextQuestion,
    reconnecting,
    connected,
  } = useGame()
  const { t, questionTypeLabel } = useUiLanguage()

  useEffect(() => {
    if (role !== 'host' || !pin) navigate('/host', { replace: true })
  }, [pin, role, navigate])

  useEffect(() => {
    return () => {
      void exitPlayFullscreen()
    }
  }, [])

  useEffect(() => {
    if (role !== 'host' || !pin) return
    if (phase === 'finished') navigate('/game-over')
    if (phase === 'lobby') navigate('/host/lobby')
  }, [phase, pin, role, navigate])

  const withExit = (node: ReactNode) => (
    <HostRoomAuthGate>
      <HostCloseControl />
      <FullscreenToggle />
      {node}
    </HostRoomAuthGate>
  )

  if (phase === 'intro' && introType) {
    return withExit(
      <QuestionIntro
        type={introType}
        index={currentQuestionIndex}
        total={questionCount}
        progress={introProgress}
        questionText={currentQuestion?.text}
      />,
    )
  }

  if (phase === 'stats' && roundStats) {
    return withExit(
      <div className="bg-kahoot-gradient min-h-dvh px-4 py-6 pt-16">
        <div className="mx-auto mb-4 flex max-w-4xl items-center justify-between gap-3 sm:pr-28">
          <BrandHeader className="min-w-0 flex-1" />
          <span className="rounded-lg bg-white/15 px-3 py-1 text-sm font-bold text-white">
            PIN {pin}
          </span>
        </div>
        <RoundStatsPanel
          stats={roundStats}
          players={players}
          isHost
          options={roundStats.options ?? currentQuestion?.options}
          onNext={() => void nextQuestion().catch(() => undefined)}
        />
      </div>,
    )
  }

  if (!currentQuestion) {
    return withExit(
      <StatusScreen>
        <p>{reconnecting || !connected ? t('common.reconnect') : t('host.waitingQuestion')}</p>
      </StatusScreen>,
    )
  }

  const type = currentQuestion.type || 'choice'

  return withExit(
    <div className="bg-kahoot-gradient min-h-dvh px-4 py-4 pt-16 sm:py-6">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3 sm:pr-28">
          <BrandHeader className="min-w-0 flex-1" />
          <div className="rounded-lg bg-white/15 px-3 py-1.5 text-sm font-bold text-white">
            {t('host.meta', {
              pin: pin || '',
              type: questionTypeLabel(type),
              n: currentQuestionIndex + 1,
              total: questionCount,
            })}
          </div>
        </header>

        {(!connected || reconnecting) && (
          <p className="rounded-xl bg-amber-500/90 px-3 py-2 text-center text-sm font-bold text-white">
            {t('common.reconnectWait')}
          </p>
        )}

        {phase === 'question' && (
          <>
            <div className="h-2 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-white transition-[width] duration-1000 linear"
                style={{
                  width: `${
                    currentQuestion.timeLimit > 0
                      ? (timeLeft / currentQuestion.timeLimit) * 100
                      : 0
                  }%`,
                }}
              />
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4">
              <h1 className="max-w-3xl flex-1 font-display text-2xl font-black leading-snug text-white sm:text-4xl">
                {currentQuestion.text}
              </h1>
              <CountdownRing timeLeft={timeLeft} total={currentQuestion.timeLimit} size={96} />
            </div>

            <p className="text-sm font-bold text-white/70">
              {t('host.answered', { a: answeredCount, total: players.length })}
            </p>

            {(type === 'choice' || type === 'truefalse') && (
              <div className={`grid gap-3 ${type === 'truefalse' ? 'sm:grid-cols-2' : 'sm:grid-cols-2'}`}>
                {(currentQuestion.options ?? []).map((opt, i) => {
                  const color =
                    type === 'truefalse'
                      ? i === 0
                        ? 'bg-answer-green'
                        : 'bg-answer-red'
                      : ANSWER_COLORS[i].bg
                  return (
                    <div
                      key={i}
                      className={`animate-pop-in flex min-h-24 items-center gap-3 rounded-2xl px-4 py-4 text-white shadow-lg ${color}`}
                    >
                      {type === 'choice' && <AnswerShape index={i} className="h-10 w-10 shrink-0" />}
                      <span className="flex-1 text-left text-lg font-black sm:text-xl">{opt}</span>
                    </div>
                  )
                })}
              </div>
            )}

            {type === 'fill' && (
              <div className="rounded-2xl bg-white/10 p-5 text-white">
                <p className="font-bold text-white/80">{t('host.playersFilling')}</p>
              </div>
            )}

            {type === 'order' && (
              <div className="rounded-2xl bg-white/10 p-5 text-white">
                <p className="font-bold text-white/80">{t('host.playersOrdering')}</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>,
  )
}
