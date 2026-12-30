// Gemeinsame Typen. Alles hier ist reines Datenformat, keine Logik.
import type { Course } from './course.ts'
import type { Mark } from './marks.ts'

export type Dimension = 'mass' | 'volume' | 'count' | 'other'

// Menge in Grundeinheit: Gramm, Milliliter, Stück oder die Einheit selbst ("Dose")
export interface Amount {
  value: number
  unit: string
  dimension: Dimension
  spoon?: boolean // aus TL/EL entstanden, dann auch so anzeigen
}

export interface Ingredient {
  name: string
  amount?: Amount
  note?: string // kaufrelevant, z. B. "laktosefrei"
  prep?: string // nur fürs Kochen, z. B. "gewürfelt"
  staple?: boolean // Grundzutat: kommt nicht auf die Einkaufsliste
  raw?: string
}

export interface ParsedItem extends Ingredient {
  raw: string
  check?: string // gesetzt = unklar, Text sagt warum
}

export type RecipeSource = 'own' | 'cookidoo' | 'web' | 'ai'

export interface Recipe {
  id?: string
  title: string
  source: RecipeSource
  url?: string
  imageUrl?: string
  servings?: number
  minutes?: number
  difficulty?: 'einfach' | 'mittel' | 'schwer'
  tags?: string[]
  course?: Course
  ingredients: Ingredient[]
  steps?: string[]
  notes?: string
  rating?: number
  favorite?: boolean
  blocked?: boolean // "nie wieder"
  lastCooked?: string
}

export interface PlanEntry {
  id: string
  date: string | null // null = Ideen-Ablage
  title: string // auch Freitext wie "Reste"
  course?: Course // leer = Hauptgericht
  recipeId?: string
  servings?: number
  cook?: string
  cooked?: boolean
  shop?: boolean // false = Zutaten dieses Gerichts nicht einkaufen
  note?: string
}

export interface PantryItem {
  id: string
  name: string
  state: 'have' | 'low' | 'out'
  always?: boolean // immer vorhanden
  amount?: Amount
  minimum?: Amount
  expires?: string
}

// Ein Artikel, wie er auf der Bring!-Liste steht
export interface BringItem {
  uuid?: string
  itemId: string
  specification: string
  marks?: Mark[]
}

// ATTRIBUTE_UPDATE setzt nur die Markierungen, der Artikel muss dafür schon dastehen
export type BringOperation = 'TO_PURCHASE' | 'TO_RECENTLY' | 'REMOVE' | 'ATTRIBUTE_UPDATE'

export interface BringChange {
  itemId: string
  spec: string
  uuid?: string
  operation: BringOperation
  marks?: Mark[] // nur bei ATTRIBUTE_UPDATE: so soll es danach sein, leer = keine
  was?: string // umbenannt: so hieß der Artikel vorher. Geht nicht an Bring!
}
