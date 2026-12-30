import { useNavigate } from 'react-router-dom'
import { useGame } from '../context/GameContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { BrandHeader } from './BrandHeader'

export function RoomClosedNotice({ destination }: { destination: 'home' | 'host' }) {
  const navigate = useNavigate()
  const { dismissRoomClosed, closedByHost } = useGame()
  const { t } = useUiLanguage()
  const title = closedByHost ? t('room.hostClosed') : t('room.closed')

  const onLeave = () => {
    dismissRoomClosed()
    navigate(destination === 'host' ? '/host' : '/', { replace: true })
  }

  return (
    <div className="bg-kahoot-gradient flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <div className="w-full max-w-md">
        <BrandHeader centered />
      </div>
      <div className="animate-pop-in w-full max-w-md rounded-2xl bg-white px-6 py-8 text-kahoot-purple shadow-xl">
        <p className="font-display text-3xl font-black leading-snug">{title}</p>
        <p className="mt-3 text-sm font-bold text-kahoot-purple/70">{t('room.hostClosedHint')}</p>
        <button
          type="button"
          onClick={onLeave}
          className="mt-6 w-full rounded-xl bg-kahoot-magenta py-3 font-black text-white hover:brightness-110"
        >
          {destination === 'host' ? t('room.backToDashboard') : t('room.backToJoin')}
        </button>
      </div>
    </div>
  )
}
