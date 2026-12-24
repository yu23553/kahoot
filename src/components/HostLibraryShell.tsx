import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useUiLanguage } from '../context/UiLanguageContext'
import { Logo } from './ui'

type Library = 'quiz' | 'draw'

type Props = {
  library: Library
  title: string
  subtitle: string
  createLabel: string
  onCreate: () => void
  createDisabled?: boolean
  children: ReactNode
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

  const itemClass = (active: boolean) =>
    `flex w-full items-center gap-2 rounded-xl px-3 py-3 text-left text-sm font-black transition ${
      active ? 'bg-white text-kahoot-purple' : 'text-white/85 hover:bg-white/10'
    }`

  return (
    <div className="bg-kahoot-gradient min-h-dvh">
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col md:flex-row">
        <aside className="flex shrink-0 flex-col border-b border-white/10 bg-black/15 px-3 py-4 md:w-52 md:border-b-0 md:border-r md:px-4 md:py-6">
          <div className="mb-4 flex items-center justify-between gap-2 pr-24 md:mb-8 md:pr-0">
            <Logo size="sm" />
          </div>
          <nav className="flex gap-2 md:flex-col" aria-label={t('dash.libraryNav')}>
            <Link to="/host" className={itemClass(library === 'quiz')} aria-current={library === 'quiz' ? 'page' : undefined}>
              <span aria-hidden>📝</span>
              <span>{t('dash.quizLib')}</span>
            </Link>
            <Link
              to="/host/draw"
              className={itemClass(library === 'draw')}
              aria-current={library === 'draw' ? 'page' : undefined}
            >
              <span aria-hidden>🎲</span>
              <span>{t('dash.drawLib')}</span>
            </Link>
          </nav>
          <div className="mt-4 hidden md:mt-auto md:block">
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
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3 pr-24 sm:pr-28">
            <div className="min-w-0">
              <h1 className="font-display text-3xl font-black text-white">{title}</h1>
              <p className="text-white/70">{subtitle}</p>
            </div>
            <button
              type="button"
              disabled={createDisabled}
              onClick={onCreate}
              className="rounded-xl bg-kahoot-magenta px-4 py-3 font-black text-white hover:brightness-110 disabled:opacity-60"
            >
              {createLabel}
            </button>
          </div>

          {children}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 md:hidden">
            <span className="text-sm font-bold text-white/80">{user?.username}</span>
            <button
              type="button"
              onClick={() => {
                logout()
                navigate('/')
              }}
              className="rounded-lg bg-white/10 px-3 py-2 text-sm font-bold text-white"
            >
              {t('dash.logout')}
            </button>
          </div>

          <Link to="/" className="mt-6 inline-block text-sm font-bold text-white/70 hover:text-white">
            {t('dash.backHome')}
          </Link>
        </div>
      </div>
    </div>
  )
}
