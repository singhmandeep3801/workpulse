import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { reportClientError } from '@/lib/monitoring'

/** Keeps a failing page from taking down the whole shell; the error is recorded for admins. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportClientError('react.render', error)
    console.error(error, info.componentStack)
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="glass mx-auto mt-10 max-w-lg rounded-2xl p-6 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" />
        <h2 className="mt-3 text-base font-semibold">This view hit a problem</h2>
        <p className="mt-1 text-sm text-muted-foreground">Your data is safe. The error has been recorded for your administrators.</p>
        <p className="mt-2 font-mono text-xs text-muted-foreground">{this.state.error.message}</p>
        <button type="button" onClick={() => this.setState({ error: null })} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
          <RotateCcw className="h-3.5 w-3.5" /> Try again
        </button>
      </div>
    )
  }
}
