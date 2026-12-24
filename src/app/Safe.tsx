// One part that cannot be drawn does not take the house with it: it stays away, and everything around it goes on.
import { Component, type ReactNode } from 'react';

interface Props { /** Somewhere else, or something else on: it is tried again. */ at?: unknown; onBreak?: () => void; children: ReactNode }
interface State { broken: boolean; at: unknown }
export class Safe extends Component<Props, State> {
  override state: State = { broken: false, at: this.props.at };
  static getDerivedStateFromError(): Partial<State> { return { broken: true }; }
  static getDerivedStateFromProps(p: Props, s: State): State | null { return p.at === s.at ? null : { broken: false, at: p.at }; }
  override componentDidCatch(): void { this.props.onBreak?.(); } // the console has it already
  override render(): ReactNode { return this.state.broken ? null : this.props.children; }
}
