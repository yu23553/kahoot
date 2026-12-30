import { useEffect, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { StatusScreen } from './BrandHeader'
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
    return <StatusScreen>{t('common.loading')}</StatusScreen>
  }

  return children
}
