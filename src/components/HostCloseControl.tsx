import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useGame } from '../context/GameContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { hostLoginPath, isNeedLoginError } from '../lib/hostSession'

export function HostCloseControl({
  variant = 'play',
}: {
  variant?: 'play' | 'lobby'
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const { logout } = useAuth()
  const { closeRoom, leaveHostRoom } = useGame()
  const { t } = useUiLanguage()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [canLeave, setCanLeave] = useState(false)

  const leaveToDashboard = () => {
    leaveHostRoom()
    navigate('/host', { replace: true })
  }

  const goRelogin = () => {
    logout()
    navigate(hostLoginPath(location.pathname), { replace: true })
  }

  const onConfirm = async () => {
    setBusy(true)
    setError('')
    setCanLeave(false)
    try {
      await closeRoom()
      navigate('/host', { replace: true })
    } catch (e) {
      if (isNeedLoginError(e)) {
        goRelogin()
        return
      }
      setError(e instanceof Error ? e.message : t('host.exitFailed'))
      setCanLeave(true)
      setBusy(false)
    }
  }

  const triggerClass =
    variant === 'lobby'
      ? 'rounded-lg bg-white/10 px-3 py-2 text-sm font-bold text-white hover:bg-white/20'
      : 'rounded-lg bg-black/35 px-3 py-2 text-sm font-black text-white shadow-lg backdrop-blur hover:bg-black/50'

  return (
    <>
      {variant === 'play' ? (
        <div className="fixed left-3 top-3 z-40 sm:left-4 sm:top-4">
          <button type="button" onClick={() => setConfirming(true)} className={triggerClass}>
            {t('host.exit')}
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={triggerClass}>
          {t('lobby.closeRoom')}
        </button>
      )}

      {confirming && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 px-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-kahoot-purple shadow-2xl">
            <p className="text-lg font-black">{t('host.exitConfirm')}</p>
            <p className="mt-2 text-sm font-bold text-kahoot-purple/70">{t('host.exitConfirmHint')}</p>
            {error && <p className="mt-3 text-sm font-bold text-answer-red">{error}</p>}
            {canLeave && (
              <p className="mt-2 text-sm font-bold text-kahoot-purple/70">{t('host.exitLeaveHint')}</p>
            )}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (!busy) {
                    setConfirming(false)
                    setError('')
                    setCanLeave(false)
                  }
                }}
                className="flex-1 rounded-xl bg-kahoot-purple/10 py-3 font-black text-kahoot-purple disabled:opacity-50"
              >
                {t('host.exitCancel')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onConfirm()}
                className="flex-1 rounded-xl bg-kahoot-magenta py-3 font-black text-white hover:brightness-110 disabled:opacity-50"
              >
                {busy ? t('host.exitClosing') : t('host.exitConfirmYes')}
              </button>
            </div>
            {canLeave && (
              <button
                type="button"
                onClick={leaveToDashboard}
                className="mt-2 w-full rounded-xl bg-kahoot-purple py-3 font-black text-white hover:brightness-110"
              >
                {t('host.exitLeave')}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}
