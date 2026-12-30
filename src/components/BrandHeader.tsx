import type { ReactNode } from 'react'
import { UiLanguageSwitcher } from './UiLanguageSwitcher'
import { Logo } from './ui'

type LogoSize = 'sm' | 'md' | 'lg'

export function BrandHeader({
  size = 'sm',
  className = '',
  centered = false,
}: {
  size?: LogoSize
  className?: string
  centered?: boolean
}) {
  const switcher = (
    <div className="shrink-0 sm:hidden">
      <UiLanguageSwitcher />
    </div>
  )

  if (centered) {
    return (
      <div className={`relative flex w-full items-center justify-center ${className}`}>
        <Logo size={size} />
        <div className="absolute right-0 top-1/2 -translate-y-1/2">{switcher}</div>
      </div>
    )
  }

  return (
    <div className={`flex items-center justify-between gap-3 ${className}`}>
      <Logo size={size} />
      {switcher}
    </div>
  )
}

export function StatusScreen({ children }: { children: ReactNode }) {
  return (
    <div className="bg-kahoot-gradient relative flex min-h-dvh items-center justify-center px-4 text-white">
      <div className="absolute right-4 top-3 sm:hidden">
        <UiLanguageSwitcher />
      </div>
      {children}
    </div>
  )
}
