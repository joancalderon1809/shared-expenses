/** Todos los montos van en céntimos enteros: con decimales, 0.1 + 0.2 no da 0.3. */
export interface Expense {
  id: string
  title: string
  amount: number
  payer: string
  among: string[]
}

export interface Group {
  name: string
  people: { id: string; name: string }[]
  expenses: Expense[]
}

export interface Payment {
  from: string
  to: string
  amount: number
}

/** Reparte sin perder céntimos: S/ 10 entre 3 es 3.34, 3.33 y 3.33. */
export function shares(amount: number, among: string[]): Map<string, number> {
  const base = Math.floor(amount / among.length)
  const extra = amount - base * among.length
  return new Map(among.map((id, i) => [id, base + (i < extra ? 1 : 0)]))
}

/** Positivo: le deben. Negativo: debe. La suma siempre es cero. */
export function balances(group: Group): Map<string, number> {
  const result = new Map(group.people.map((p) => [p.id, 0]))
  group.expenses.forEach((expense, turn) => {
    if (expense.among.length === 0) return
    // El céntimo sobrante rota entre las personas para que no lo pague siempre la misma.
    const order = expense.among.map((_, i) => expense.among[(i + turn) % expense.among.length])
    result.set(expense.payer, result.get(expense.payer)! + expense.amount)
    for (const [id, share] of shares(expense.amount, order)) result.set(id, result.get(id)! - share)
  })
  return result
}

function pairUp(people: [string, number][]): Payment[] {
  const debtors = people.filter(([, b]) => b < 0).map(([id, b]) => ({ id, left: -b }))
  const creditors = people.filter(([, b]) => b > 0).map(([id, b]) => ({ id, left: b }))
  const payments: Payment[] = []
  while (debtors.length > 0) {
    debtors.sort((a, b) => b.left - a.left)
    creditors.sort((a, b) => b.left - a.left)
    const [from, to] = [debtors[0], creditors[0]]
    const amount = Math.min(from.left, to.left)
    payments.push({ from: from.id, to: to.id, amount })
    from.left -= amount
    to.left -= amount
    if (from.left === 0) debtors.shift()
    if (to.left === 0) creditors.shift()
  }
  return payments
}

export const EXACT_LIMIT = 14

/**
 * Menor cantidad de pagos posible.
 *
 * Un subgrupo de k personas cuyos saldos suman cero se arregla con k - 1 pagos, así que
 * conviene partir el grupo en la mayor cantidad de subgrupos que sumen cero. Se resuelve
 * con programación dinámica sobre conjuntos de personas (cada bit de `mask` es una).
 * Cuesta 2^n · n; sobre 14 personas se usa solo el emparejamiento, que da a lo sumo n - 1.
 */
export function settle(all: Map<string, number>): Payment[] {
  const people = [...all].filter(([, balance]) => balance !== 0)
  const n = people.length
  if (n === 0) return []
  if (n > EXACT_LIMIT) return pairUp(people)
  const size = 1 << n
  const sum = new Float64Array(size)
  const groups = new Int8Array(size)
  const last = new Int8Array(size)
  for (let mask = 1; mask < size; mask++) {
    const low = 31 - Math.clz32(mask & -mask)
    sum[mask] = sum[mask & (mask - 1)] + people[low][1]
    let best = -1
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i) && groups[mask ^ (1 << i)] > best) {
        best = groups[mask ^ (1 << i)]
        last[mask] = i
      }
    }
    groups[mask] = best + (sum[mask] === 0 ? 1 : 0)
  }
  // Al quitar personas de una en una, cada vez que lo restante suma cero termina un subgrupo.
  const payments: Payment[] = []
  let current: [string, number][] = []
  for (let mask = size - 1; mask > 0; ) {
    current.push(people[last[mask]])
    mask ^= 1 << last[mask]
    if (sum[mask] === 0) {
      payments.push(...pairUp(current))
      current = []
    }
  }
  return payments
}

export function parseAmount(text: string): number | null {
  const match = /^\s*(?:s\/\.?\s*)?(\d{1,7})(?:[.,](\d{1,2}))?\s*$/i.exec(text)
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return cents > 0 ? cents : null
}

export const money = (cents: number) => `S/ ${(cents / 100).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** El grupo viaja dentro del enlace, después de #, y nunca llega a un servidor. */
export function encode(group: Group): string {
  const index = new Map(group.people.map((p, i) => [p.id, i]))
  const compact = [group.name, group.people.map((p) => p.name), group.expenses.map((e) => [e.title, e.amount, index.get(e.payer), e.among.map((id) => index.get(id))])]
  const bytes = new TextEncoder().encode(JSON.stringify(compact))
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export function decode(text: string): Group | null {
  try {
    const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'))
    const [name, names, expenses] = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))))
    if (typeof name !== 'string' || !Array.isArray(names) || !names.every((n) => typeof n === 'string') || names.length > 40) return null
    const known = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < names.length
    const people = names.map((n: string, i: number) => ({ id: `p${i}`, name: n.slice(0, 40) }))
    const list = expenses.map(([title, amount, payer, among]: [unknown, unknown, unknown, unknown[]], i: number): Expense => {
      if (typeof title !== 'string' || !Number.isSafeInteger(amount) || (amount as number) <= 0 || !known(payer) || among.length === 0 || !among.every(known)) throw new Error()
      return { id: `e${i}`, title: title.slice(0, 80), amount: amount as number, payer: `p${payer}`, among: [...new Set(among as number[])].map((p) => `p${p}`) }
    })
    return { name: name.slice(0, 60), people, expenses: list }
  } catch {
    return null
  }
}
