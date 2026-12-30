import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { Logo } from './ui'

type Library = 'quiz' | 'draw' | 'survey'

type Props = {
  library: Library
  title: string
  subtitle: string
  createLabel: string
  onCreate: () => void
  createDisabled?: boolean
  children: ReactNode
}

/** 本次打开期间记住折叠状态；整页刷新后回到展开。不写入 localStorage。 */
let hostSidebarCollapsed = false

function SidebarToggle({
  collapsed,
  onToggle,
  className = '',
}: {
  collapsed: boolean
  onToggle: () => void
  className?: string
}) {
  const { t } = useUiLanguage()
  const label = collapsed ? t('dash.expandSidebar') : t('dash.collapseSidebar')

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      aria-label={label}
      title={label}
      className={`hidden items-center justify-center rounded-lg bg-white/10 p-2 text-white hover:bg-white/20 md:inline-flex ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
        {collapsed ? (
          <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
      <span className="sr-only">{label}</span>
    </button>
  )
}

export function HostLibraryShell({
  library,
  title,
  subtitle,
  createLabel,
  onCreate,
  createDisabled,
  children,
}: Props) {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { t } = useUiLanguage()
  const [collapsed, setCollapsed] = useState(hostSidebarCollapsed)

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      hostSidebarCollapsed = next
      return next
    })
  }

  const itemClass = (active: boolean) =>
    `flex min-h-12 w-full items-center gap-2 rounded-xl px-3 py-3 text-left text-base font-black transition sm:min-h-0 sm:text-sm ${
      collapsed ? 'md:justify-center md:px-2' : ''
    } ${active ? 'bg-white text-kahoot-purple' : 'text-white hover:bg-white/10 sm:text-white/85'}`

  return (
    <div className="bg-kahoot-gradient min-h-dvh md:flex">
      <aside
        className={`flex shrink-0 flex-col border-b border-white/10 bg-black/15 px-3 py-4 md:sticky md:top-0 md:h-dvh md:border-b-0 md:border-r md:py-6 ${
          collapsed ? 'md:w-16 md:px-2' : 'md:w-60 md:px-4'
        }`}
      >
        <div className="mb-4 flex items-center justify-between gap-2 pr-32 sm:pr-36 md:mb-8 md:pr-0">
          <div className={`shrink-0 ${collapsed ? 'md:hidden' : ''}`}>
            <Logo size="sm" />
          </div>
          <SidebarToggle
            collapsed={collapsed}
            onToggle={toggleCollapsed}
            className={collapsed ? 'md:mx-auto' : 'ml-auto'}
          />
        </div>
        <nav className="flex flex-wrap gap-2 md:flex-col" aria-label={t('dash.libraryNav')}>
          <Link
            to="/host"
            className={itemClass(library === 'quiz')}
            aria-current={library === 'quiz' ? 'page' : undefined}
            title={collapsed ? t('dash.quizLib') : undefined}
          >
            <span aria-hidden>📝</span>
            <span className={collapsed ? 'md:hidden' : ''}>{t('dash.quizLib')}</span>
          </Link>
          <Link
            to="/host/draw"
            className={itemClass(library === 'draw')}
            aria-current={library === 'draw' ? 'page' : undefined}
            title={collapsed ? t('dash.drawLib') : undefined}
          >
            <span aria-hidden>🎲</span>
            <span className={collapsed ? 'md:hidden' : ''}>{t('dash.drawLib')}</span>
          </Link>
          <Link
            to="/host/survey"
            className={itemClass(library === 'survey')}
            aria-current={library === 'survey' ? 'page' : undefined}
            title={collapsed ? t('dash.surveyLib') : undefined}
          >
            <span aria-hidden>📋</span>
            <span className={collapsed ? 'md:hidden' : ''}>{t('dash.surveyLib')}</span>
          </Link>
        </nav>
        <div className={`mt-4 hidden md:mt-auto ${collapsed ? 'md:hidden' : 'md:block'}`}>
          <p className="truncate text-sm font-bold text-white/70">{user?.username}</p>
          <button
            type="button"
            onClick={() => {
              logout()
              navigate('/')
            }}
            className="mt-2 rounded-lg bg-white/10 px-3 py-2 text-sm font-bold text-white hover:bg-white/20"
          >
            {t('dash.logout')}
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 px-4 py-5 sm:py-8">
        <div className="mb-6 space-y-4">
          <div className="min-w-0 pr-32 sm:pr-36">
            <h1 className="font-display text-[1.65rem] font-black leading-snug text-white sm:text-3xl">{title}</h1>
            <p className="mt-1 max-w-3xl text-base leading-relaxed text-white/95 sm:mt-0 sm:text-white/70">{subtitle}</p>
          </div>
          <button
            type="button"
            disabled={createDisabled}
            onClick={onCreate}
            className="min-h-12 w-full max-w-md rounded-xl bg-kahoot-magenta px-4 py-3 text-base font-black text-white hover:brightness-110 disabled:opacity-60 sm:min-h-0 sm:w-auto"
          >
            {createLabel}
          </button>
        </div>

        {children}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 md:hidden">
          <span className="text-base font-bold text-white">{user?.username}</span>
          <button
            type="button"
            onClick={() => {
              logout()
              navigate('/')
            }}
            className="min-h-11 rounded-lg bg-white/15 px-4 py-2.5 text-base font-bold text-white sm:min-h-0 sm:bg-white/10 sm:px-3 sm:py-2 sm:text-sm"
          >
            {t('dash.logout')}
          </button>
        </div>

        <Link to="/" className="mt-6 inline-flex min-h-11 items-center text-base font-bold text-white hover:text-white sm:min-h-0 sm:text-sm sm:text-white/70">
          {t('dash.backHome')}
        </Link>
      </div>
    </div>
  )
}
