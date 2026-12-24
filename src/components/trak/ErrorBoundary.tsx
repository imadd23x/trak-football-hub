import { Component, type ReactNode } from 'react'
import * as Sentry from '@sentry/react'
import { isStaleBuildError, page, reloadForNewBuild } from '@/lib/stale-build'
import { i18n } from '@/lib/i18n'
import { Button } from '@/components/arc/button/button'

interface Props {
  children: ReactNode
  fallback?: ReactNode
}

interface State {
  hasError: boolean
  error?: Error
  /** TRAK-192: a screen from the previous release couldn't load. */
  staleBuild?: boolean
  /** TRAK-909: a screen's file couldn't load because the device is offline. */
  offline?: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error): State {
    const staleBuild = isStaleBuildError(error)
    return { hasError: true, error, staleBuild, offline: staleBuild && !navigator.onLine }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // TRAK-192: after a deploy, reloading fetches the new release. That isn't
    // a fault; one that comes back straight after a reload is, so report it.
    // Offline, the file failed for want of signal: not a fault either.
    if (isStaleBuildError(error) && (!navigator.onLine || reloadForNewBuild())) return
    Sentry.captureException(error, { extra: { componentStack: info.componentStack } })
  }

  render() {
    if (this.state.hasError && this.state.offline) {
      // Retry reloads only once the signal is back; offline it would land on the browser's no-connection page.
      return (
        <div className="mx-auto max-w-[430px] min-h-screen bg-ground px-5 flex flex-col items-center justify-center gap-4">
          <p className="text-heading text-ink font-normal text-center max-w-[280px]">{i18n.t('common:offlineTryAgain')}</p>
          <Button type="button"
            onClick={() => { if (navigator.onLine) page.reload() }} className="arc">
            {i18n.t('common:retry')}
          </Button>
        </div>
      )
    }
    if (this.state.hasError && this.state.staleBuild) {
      return (
        <div className="mx-auto max-w-[430px] min-h-screen bg-ground px-5 flex flex-col items-center justify-center gap-4">
          <p className="text-heading text-ink font-normal">{i18n.t('events:updatedTitle')}</p>
          <p className="text-note text-ink-3 text-center max-w-[280px]">{i18n.t('events:updatedText')}</p>
          <Button type="button"
            onClick={() => window.location.reload()} className="arc">
            {i18n.t('events:reload')}
          </Button>
        </div>
      )
    }
    if (this.state.hasError) {
      return this.props.fallback || (
        <div className="mx-auto max-w-[430px] min-h-screen bg-ground px-5 flex flex-col items-center justify-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[hsl(0,65%,55%)]/10 flex items-center justify-center">
            <span className="text-card">!</span>
          </div>
          <p className="text-heading text-ink font-normal">{i18n.t('events:wentWrong')}</p>
          <p className="text-note text-ink-3 text-center max-w-[280px]">
            {this.state.error?.message || i18n.t('events:unexpected')}
          </p>
          <Button type="button"
            onClick={() => { this.setState({ hasError: false }); window.location.reload() }} className="arc">
            {i18n.t('events:reload')}
          </Button>
        </div>
      )
    }
    return this.props.children
  }
}
