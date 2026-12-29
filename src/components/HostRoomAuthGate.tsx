import { useEffect, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { hostLoginPath } from '../lib/hostSession'

export function HostRoomAuthGate({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, loading } = useAuth()
  const { t } = useUiLanguage()

  useEffect(() => {
    if (loading) return
    if (!user) navigate(hostLoginPath(location.pathname), { replace: true })
  }, [loading, location.pathname, navigate, user])

  if (loading || !user) {
    return (
      <div className="bg-kahoot-gradient flex min-h-dvh items-center justify-center text-white">
        {t('common.loading')}
      </div>
    )
  }

  return children
}
