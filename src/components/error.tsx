import { Component, type ReactNode } from 'react';
import { Button } from './ui';
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(e: Error) { console.error(e); }
  render() {
    if (!this.state.error) return this.props.children;
    const chunk = /dynamically imported module|Loading chunk|importing a module/i.test(this.state.error.message);
    return (
      <div role="alert" className="max-w-xl py-10">
        <h1 className="text-xl font-semibold">{chunk ? 'A new version is available' : 'This page hit a problem'}</h1>
        <p className="mt-2 text-sm text-ink-2">{chunk ? 'The app was updated while this tab was open. Reload to continue. Your work is saved.' : 'Your saved work is safe in this browser. Reloading usually fixes it.'}</p>
        {!chunk && <pre className="mt-3 overflow-x-auto rounded-lg bg-muted p-3 text-xs">{this.state.error.message}</pre>}
        <div className="mt-4 flex gap-2"><Button variant="primary" onClick={() => location.reload()}>Reload</Button><Button onClick={() => this.setState({ error: null })}>Try again</Button></div>
      </div>
    );
  }
}
