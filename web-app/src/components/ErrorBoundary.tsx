import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  failed: boolean;
}

/**
 * Catches a crash in any screen and shows a friendly page instead of a blank one.
 * Reloading fetches the newest version of the app, which also fixes the case where the app was
 * updated while the page was open.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Kept in the browser console so a tester can copy it into a report.
    console.error('Screen crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="center-page">
        <section className="card stack auth-card" role="alert" style={{ textAlign: 'center' }}>
          <h1>Something went wrong</h1>
          <p className="muted">
            Sorry, this page could not be shown. Your changes that were already saved are safe.
            Please reload the page. If it keeps happening, tell the person who invited you to test.
          </p>
          <button type="button" className="btn btn-primary btn-block" onClick={() => window.location.reload()}>
            Reload the page
          </button>
          <a className="btn btn-secondary btn-block" href="/">Go to the home page</a>
        </section>
      </div>
    );
  }
}
