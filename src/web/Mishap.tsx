import { Component, type ReactNode } from 'react'

// Fängt auf, was sonst eine leere Seite hinterließe: ein Fehler beim Zeichnen oder ein Blatt, das sich nicht laden ließ, etwa weil es seit dem Öffnen eine neue Fassung gibt
export class Mishap extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  override render() {
    return this.state.broken ? (
      <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6 text-center">
        <h1 className="m-0 text-2xl font-extrabold">Da hat etwas nicht geklappt</h1>
        <p className="m-0 text-lg">Eure Sachen sind gespeichert. Einmal neu laden hilft meistens.</p>
        <button className="btn btn-go w-full" onClick={() => location.reload()}>Neu laden</button>
      </main>
    ) : this.props.children
  }
}
