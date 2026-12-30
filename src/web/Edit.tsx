// Rezept bearbeiten: Zutaten und Schritte je Zeile als Text, dazu ein paar Angaben. Den Namen ändert man im Gericht-Blatt.
import { useRef, useState } from 'react'
import { editPatch, toForm, type RecipeForm } from '../core/edit.ts'
import { shrink } from './photo.ts'
import { useStore } from './store.ts'
import { Icon, IconButton, reason, Sheet, Stepper, useToast } from './ui.tsx'

const LEVELS = ['einfach', 'mittel', 'schwer']

export function Edit({ id, onClose }: { id: string; onClose: () => void }) {
  const store = useStore(), toast = useToast(), r = store.recipeMap.get(id)
  const [first] = useState(() => (r ? toForm(r, store.settings.servings) : undefined)), [form, setForm] = useState(first), [photo, setPhoto] = useState<string | null>(), [busy, setBusy] = useState(false), pick = useRef<HTMLInputElement>(null)
  if (!r || !first || !form) return null
  const set = (more: Partial<RecipeForm>) => setForm({ ...form, ...more }), image = photo === undefined ? r.imageUrl : photo
  const load = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try { setPhoto(await store.backend.putImage(await shrink(file))) } catch (error) { toast({ text: reason(error), tone: 'bad' }) }
    setBusy(false)
  }
  const save = () => {
    const patch = { ...editPatch(r, first, form), ...(photo !== undefined && photo !== (r.imageUrl ?? null) && { imageUrl: photo }) }
    onClose()
    if (Object.keys(patch).length) { const seq = store.do(`${r.title} geändert`, [{ type: 'recipe', id, patch }], { items: [r.title] }); toast({ text: 'Rezept geändert', undo: () => store.undo(seq) }) }
  }
  const label = (text: string, field: string) => <label className="block pt-4 pb-1.5 font-semibold" htmlFor={field}>{text}</label>
  return (
    <Sheet tall label={`${r.title} bearbeiten`} title={r.title} onClose={onClose} footer={<button className="btn btn-go w-full" disabled={busy} onClick={save}>{busy ? 'Foto wird geladen …' : 'Fertig'}</button>}>
      <div className="flex items-end justify-between"><label className="pb-1.5 font-semibold" htmlFor="zutaten">Zutaten</label><Stepper label="Portionen" value={form.servings} onChange={(servings) => set({ servings })} /></div>
      <textarea id="zutaten" className="field mt-1.5 field-sizing-content min-h-32 resize-none !py-3" placeholder={'250 g Linsen\n1 Dose Kokosmilch'} value={form.ingredients} onChange={(e) => set({ ingredients: e.target.value })} />
      {label('Zubereitung', 'schritte')}
      <textarea id="schritte" className="field field-sizing-content min-h-24 resize-none !py-3" placeholder="Je Schritt eine Zeile" value={form.steps} onChange={(e) => set({ steps: e.target.value })} />
      {label('Zeit in Minuten', 'zeit')}
      <input id="zeit" className="field" inputMode="numeric" autoComplete="off" value={form.minutes} onChange={(e) => set({ minutes: e.target.value })} />
      <p className="m-0 pt-4 pb-1.5 font-semibold">Schwierigkeit</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Schwierigkeit">{LEVELS.map((l) => <button key={l} className="chip" aria-pressed={form.difficulty === l} onClick={() => set({ difficulty: form.difficulty === l ? '' : l })}>{l}</button>)}</div>
      {label('Schlagwörter', 'worte')}
      <input id="worte" className="field" autoComplete="off" placeholder="schnell, Winter, Gäste" value={form.tags} onChange={(e) => set({ tags: e.target.value })} />
      {label('Link', 'adresse')}
      <input id="adresse" className="field" inputMode="url" autoComplete="off" placeholder="https://" value={form.url} onChange={(e) => set({ url: e.target.value })} />
      <p className="m-0 pt-4 pb-1.5 font-semibold">Foto</p>
      <input ref={pick} type="file" accept="image/*" className="hidden" aria-label="Foto wählen" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = '' }} />
      {image && <div className="relative mb-2"><img src={image} alt="" referrerPolicy="no-referrer" className="block h-40 w-full rounded-2xl object-cover" /><IconButton name="trash" label="Foto entfernen" soft className="absolute top-2 right-2 text-bad" onClick={() => setPhoto(null)} /></div>}
      <button className="btn w-full" disabled={busy} onClick={() => pick.current?.click()}><Icon name="image" size={22} className="text-blue" />{image ? 'Anderes Foto' : 'Foto wählen'}</button>
    </Sheet>
  )
}
