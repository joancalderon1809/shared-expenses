import { describe, expect, test } from 'vitest'
import { balances, decode, encode, parseAmount, settle, shares, type Group, type Payment } from '../src/split'

const group = (names: string, ...expenses: [string, number, string][]): Group => ({
  name: 'Viaje',
  people: [...names].map((n) => ({ id: n, name: n })),
  expenses: expenses.map(([payer, amount, among], i) => ({ id: String(i), title: `Gasto ${i}`, payer, amount, among: [...among] })),
})
const apply = (start: Map<string, number>, payments: Payment[]) => {
  const left = new Map(start)
  for (const { from, to, amount } of payments) {
    expect(amount).toBeGreaterThan(0)
    left.set(from, left.get(from)! + amount)
    left.set(to, left.get(to)! - amount)
  }
  return [...left.values()]
}

test('reparte sin perder céntimos', () => {
  expect([...shares(1000, ['a', 'b', 'c']).values()]).toEqual([334, 333, 333])
})

test('el céntimo sobrante rota', () => {
  const g = group('abc', ['a', 100, 'abc'], ['a', 100, 'abc'], ['a', 100, 'abc'])
  expect([...balances(g).values()]).toEqual([200, -100, -100])
})

test('quien paga por otros sin participar recupera todo', () => {
  expect(Object.fromEntries(balances(group('ab', ['a', 500, 'b'])))).toEqual({ a: 500, b: -500 })
})

describe('pagos', () => {
  test('sin deudas no hay pagos', () => {
    expect(settle(new Map([['a', 0], ['b', 0]]))).toEqual([])
  })
  test('encuentra menos pagos que emparejar al mayor con el mayor', () => {
    // a+b+c y d+e suman cero por separado: 3 pagos. Emparejar mayor con mayor usa 4.
    const all = new Map([['a', 60], ['b', -30], ['c', -30], ['d', 50], ['e', -50]])
    const payments = settle(all)
    expect(payments).toHaveLength(3)
    expect(apply(all, payments).every((v) => v === 0)).toBe(true)
  })
  test('coincide con una búsqueda exhaustiva en 300 grupos al azar', () => {
    let state = 7
    const random = (n: number) => (state = (state * 48271) % 2147483647) % n
    /** Prueba todos los subgrupos que suman cero. */
    const zeroGroups = (list: number[]): number => {
      if (list.length === 0) return 0
      let best = 1
      const [first, ...rest] = list
      for (let mask = 0; mask < 1 << rest.length; mask++) {
        const inside = rest.filter((_, i) => mask & (1 << i))
        if (first + inside.reduce((a, b) => a + b, 0) === 0) best = Math.max(best, 1 + zeroGroups(rest.filter((_, i) => !(mask & (1 << i)))))
      }
      return best
    }
    for (let round = 0; round < 300; round++) {
      const values = Array.from({ length: 1 + random(6) }, () => random(13) - 6)
      values.push(-values.reduce((a, b) => a + b, 0))
      const all = new Map(values.map((v, i) => [String(i), v]))
      const owing = values.filter((v) => v !== 0)
      const payments = settle(all)
      expect(apply(all, payments).every((v) => v === 0)).toBe(true)
      expect(payments.length, values.join()).toBe(owing.length === 0 ? 0 : owing.length - zeroGroups(owing))
    }
  })
  test('con muchas personas sigue siendo rápido y correcto', () => {
    const all = new Map(Array.from({ length: 39 }, (_, i) => [String(i), i - 19]))
    const payments = settle(all)
    expect(payments.length).toBeLessThan(39)
    expect(apply(all, payments).every((v) => v === 0)).toBe(true)
    const start = performance.now()
    settle(new Map(Array.from({ length: 14 }, (_, i) => [String(i), i < 13 ? i + 1 : -91])))
    expect(performance.now() - start).toBeLessThan(500)
  })
})

test.each([['10', 1000], ['10.5', 1050], ['S/ 7,25', 725], ['0', null], ['-3', null], ['1.234', null], ['abc', null], ['', null]])('monto %s', (text, expected) => {
  expect(parseAmount(text)).toBe(expected)
})

describe('enlace', () => {
  test('conserva tildes, eñes y emojis', () => {
    const g = group('ab', ['a', 1250, 'ab'])
    g.name = 'Año nuevo en Máncora 🏖'
    const back = decode(encode(g))!
    expect(back.name).toBe(g.name)
    expect([...balances(back).values()]).toEqual([...balances(g).values()])
  })
  test('rechaza enlaces dañados o con datos imposibles', () => {
    const bad = (value: unknown) => btoa(JSON.stringify(value))
    for (const text of ['', '%%%', 'abc', bad(null), bad(['x', ['a'], [['t', 100, 5, [0]]]]), bad(['x', ['a'], [['t', -1, 0, [0]]]]), bad(['x', ['a'], [['t', 5, 0, []]]])]) {
      expect(decode(text)).toBeNull()
    }
  })
})
