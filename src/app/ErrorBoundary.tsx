import { Component, type ReactNode } from 'react';
import { Button, Card } from '../ui';

export class ErrorBoundary extends Component<{ children: ReactNode; onHome(): void; onDiscard?(): void }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(error);
  }

  private recover = (also?: () => void) => {
    also?.();
    this.props.onHome();
    this.setState({ error: null });
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="boot">
        <Card className="empty" role="alert">
          <h1 className="bb-display">That was a no ball</h1>
          <p>Something broke on this screen. Your career is safe.</p>
          <div className="row">
            <Button variant="brass" onClick={() => this.recover()}>
              Back to home
            </Button>
            <Button onClick={() => location.reload()}>Reload</Button>
          </div>
          {this.props.onDiscard && (
            <Button variant="ghost" onClick={() => this.recover(this.props.onDiscard)}>
              Delete the saved game and go home
            </Button>
          )}
        </Card>
      </div>
    );
  }
}
