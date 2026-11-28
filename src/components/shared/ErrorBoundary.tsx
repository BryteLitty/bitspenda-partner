import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorState } from './ErrorState';

interface Props {
  children: ReactNode;
  /** Changing this resets the boundary (e.g. the route path). */
  resetKey?: string;
  fallback?: (reset: () => void) => ReactNode;
}

interface State {
  error: Error | null;
  resetKey?: string;
}

/** Catches render errors so one broken page or widget doesn't blank the whole app. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.resetKey) return { error: null, resetKey: props.resetKey };
    return null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Render error caught by ErrorBoundary', error, info.componentStack);
  }

  reset = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(this.reset);
    return (
      <div className="rounded-xl border bg-card">
        <ErrorState
          title="Something went wrong on this page"
          message="The rest of the app still works. Try again, or go to another page."
          onRetry={this.reset}
        />
      </div>
    );
  }
}
