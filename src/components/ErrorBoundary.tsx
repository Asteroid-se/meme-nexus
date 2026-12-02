import { Component, type ReactNode } from 'react'

type State = { error: Error | null }

/** Bir ekran çökerse bembeyaz sayfa yerine hatayı ve yeniden dene butonunu gösterir. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('Meme Nexus hata:', error)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="screen center" style={{ justifyContent: 'center' }}>
        <h1 className="title">Bir şeyler ters gitti.</h1>
        <pre style={{ whiteSpace: 'pre-wrap', textAlign: 'left', fontSize: '.8rem', color: 'var(--muted)' }}>
          {this.state.error.message}
        </pre>
        <button className="btn btn-primary" onClick={() => location.reload()}>
          Sayfayı yenile
        </button>
      </div>
    )
  }
}
