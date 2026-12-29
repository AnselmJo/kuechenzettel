// Ist die Tastatur offen, füllt ein Blatt den ganzen Rest bis fast zum oberen Rand (styles.css, data-keys).
// Handys verkleinern dafür nur den sichtbaren Ausschnitt, die Seite selbst merkt davon nichts
export function watchKeyboard() {
  const view = window.visualViewport, root = document.documentElement
  if (!view) return
  let full = view.height, width = view.width
  const set = () => {
    if (view.scale > 1.05) return // herangezoomt, keine Tastatur
    if (view.width !== width) { width = view.width; full = view.height } // gedreht
    full = Math.max(full, view.height)
    root.style.setProperty('--view', `${Math.round(view.height)}px`)
    root.style.setProperty('--top', `${Math.max(0, Math.round(view.offsetTop))}px`) // das iPhone schiebt die Seite beim Tippen hoch
    root.toggleAttribute('data-keys', full - view.height > 140)
  }
  view.addEventListener('resize', set); view.addEventListener('scroll', set); set()
}
