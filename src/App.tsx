import { useEffect, useMemo, useState } from 'react'
import { colorOf, name, Ring } from './Ring'
import { balances, decode, encode, money, parseAmount, settle, type Group } from './split'

const KEY = 'shared-expenses'
const id = () => crypto.randomUUID()

const EMPTY: Group = { name: '', people: [], expenses: [] }
const EXAMPLE: Group = {
  name: 'Fin de semana en Paracas',
  people: ['Lucía', 'Mateo', 'Ximena', 'Bruno', 'Dana'].map((n, i) => ({ id: `p${i}`, name: n })),
  expenses: [
    { id: 'e1', title: 'Casa por dos noches', amount: 62000, payer: 'p0', among: ['p0', 'p1', 'p2', 'p3', 'p4'] },
    { id: 'e2', title: 'Pasajes', amount: 35000, payer: 'p3', among: ['p0', 'p1', 'p2', 'p3', 'p4'] },
    { id: 'e3', title: 'Mercado', amount: 18640, payer: 'p1', among: ['p0', 'p1', 'p2', 'p3', 'p4'] },
    { id: 'e4', title: 'Tour a las islas', amount: 18000, payer: 'p2', among: ['p0', 'p2', 'p4'] },
  ],
}

function stored(): Group | null {
  try { return decode(localStorage.getItem(KEY) ?? '') } catch { return null }
}

export function App() {
  const [start] = useState(() => {
    const [shared, own] = [decode(location.hash.slice(1)), stored()]
    // Abrir un enlace no debe borrar el grupo que la persona ya tenía.
    const replaced = shared && own && own.expenses.length > 0 && encode(own) !== encode(shared) ? own : null
    return { group: shared ?? own ?? EXAMPLE, replaced }
  })
  const [group, setGroup] = useState(start.group)
  const [notice, setNotice] = useState(start.replaced ? 'Abriste un grupo compartido. El tuyo sigue aquí.' : '')
  const [undo, setUndo] = useState(start.replaced)
  const totals = useMemo(() => balances(group), [group])
  const payments = useMemo(() => settle(totals), [totals])
  const spent = group.expenses.reduce((sum, e) => sum + e.amount, 0)

  useEffect(() => { try { localStorage.setItem(KEY, encode(group)) } catch { /* no es indispensable */ } }, [group])
  useEffect(() => { if (location.hash) history.replaceState(null, '', location.pathname) }, [])

  const change = (next: Group, removed = false) => { setUndo(removed ? group : null); setNotice(''); setGroup(next) }
  const addPerson = (text: string) => {
    const clean = text.trim()
    if (!clean) return
    if (group.people.some((p) => p.name.toLowerCase() === clean.toLowerCase())) return setNotice(`${clean} ya está en el grupo.`)
    change({ ...group, people: [...group.people, { id: id(), name: clean }] })
  }
  const removePerson = (person: string) => {
    if (group.expenses.some((e) => e.payer === person || e.among.includes(person))) return setNotice(`${name(group, person)} aparece en un gasto. Borra ese gasto primero.`)
    change({ ...group, people: group.people.filter((p) => p.id !== person) }, true)
  }
  const share = async () => {
    const url = `${location.origin}${location.pathname}#${encode(group)}`
    const lines = payments.map((p) => `${name(group, p.from)} le paga ${money(p.amount)} a ${name(group, p.to)}`)
    const text = `${group.name || 'Gastos del grupo'}\n${lines.join('\n') || 'Todos están al día.'}\n${url}`
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ text })
      await navigator.clipboard.writeText(text)
      setNotice('Copiado. Pégalo en el chat del grupo.')
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setNotice(`No se pudo copiar. El enlace es: ${url}`)
    }
  }
  return (
    <div className="page">
      <section className="result">
        <input className="title" aria-label="Nombre del grupo" placeholder="Nombre del grupo" maxLength={60} value={group.name} onChange={(e) => change({ ...group, name: e.target.value })} />
        <p className="sum">{group.expenses.length === 0 ? 'Agrega personas y gastos para ver quién paga.' : `${money(spent)} en total. ${payments.length === 0 ? 'Todos están al día.' : payments.length === 1 ? 'Se arregla con un pago.' : `Se arregla con ${payments.length} pagos.`}`}</p>
        {group.people.length > 1 && <Ring group={group} totals={totals} payments={payments} />}
        <ul className="payments">
          {payments.map((p, i) => <li key={i}><span><b>{name(group, p.from)}</b> le paga a <b>{name(group, p.to)}</b></span><strong>{money(p.amount)}</strong></li>)}
        </ul>
        {group.expenses.length > 0 && <button className="main" onClick={() => void share()}>Compartir con el grupo</button>}
        <p role="status" className="notice">{notice}{undo && <button onClick={() => { setGroup(undo); setUndo(null); setNotice('') }}>{undo === start.replaced ? 'Volver al mío' : 'Deshacer'}</button>}</p>
      </section>
      <section className="edit">
        <h1>Shared Expenses</h1>
        <h2>Personas</h2>
        <ul className="people">
          {group.people.map((p, i) => <li key={p.id}><i style={{ background: colorOf(i) }} />{p.name}<button aria-label={`Quitar a ${p.name}`} onClick={() => removePerson(p.id)}>×</button></li>)}
        </ul>
        <form className="add" onSubmit={(e) => { e.preventDefault(); const input = e.currentTarget.elements.namedItem('person') as HTMLInputElement; addPerson(input.value); input.value = '' }}>
          <input name="person" aria-label="Nombre de la persona" placeholder="Nombre" maxLength={40} autoComplete="off" /><button>Agregar</button>
        </form>
        <h2>Gastos</h2>
        {group.people.length < 2 ? <p className="soft">Agrega al menos dos personas.</p> : <ExpenseForm key={group.people.map((p) => p.id).join()} group={group} onAdd={(expense) => change({ ...group, expenses: [...group.expenses, { ...expense, id: id() }] })} />}
        <ul className="expenses">
          {[...group.expenses].reverse().map((e) => (
            <li key={e.id}>
              <div><b>{e.title}</b><span>Pagó {name(group, e.payer)}, entre {e.among.length === group.people.length ? 'todos' : e.among.map((a) => name(group, a)).join(', ')}</span></div>
              <strong>{money(e.amount)}</strong>
              <button aria-label={`Borrar ${e.title}`} onClick={() => change({ ...group, expenses: group.expenses.filter((x) => x.id !== e.id) }, true)}>×</button>
            </li>
          ))}
        </ul>
        <div className="reset">
          {group.expenses.length + group.people.length > 0 && <button onClick={() => change(EMPTY, true)}>Empezar de cero</button>}
          {group.people.length === 0 && <button onClick={() => change(EXAMPLE)}>Ver un ejemplo</button>}
        </div>
        <p className="soft">Los datos se guardan en este navegador. El enlace compartido lleva una copia del grupo, no una lista en vivo.</p>
      </section>
    </div>
  )
}

function ExpenseForm({ group, onAdd }: { group: Group; onAdd: (expense: { title: string; amount: number; payer: string; among: string[] }) => void }) {
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [payer, setPayer] = useState(group.people[0].id)
  const [among, setAmong] = useState(() => new Set(group.people.map((p) => p.id)))
  const [error, setError] = useState('')
  const submit = () => {
    const cents = parseAmount(amount)
    if (!title.trim()) return setError('Escribe en qué se gastó.')
    if (cents === null) return setError('Escribe un monto, por ejemplo 45.50.')
    if (among.size === 0) return setError('Marca al menos a una persona.')
    onAdd({ title: title.trim(), amount: cents, payer, among: group.people.map((p) => p.id).filter((p) => among.has(p)) })
    setTitle(''); setAmount(''); setError('')
  }
  return (
    <form className="expense" onSubmit={(e) => { e.preventDefault(); submit() }}>
      <label>En qué<input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Taxi" /></label>
      <label>Cuánto<input value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} placeholder="S/ 0.00" /></label>
      <label>Quién pagó<select value={payer} onChange={(e) => setPayer(e.target.value)}>{group.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <fieldset><legend>Entre quiénes</legend>
        {group.people.map((p) => <label key={p.id}><input type="checkbox" checked={among.has(p.id)} onChange={() => { const next = new Set(among); if (!next.delete(p.id)) next.add(p.id); setAmong(next) }} />{p.name}</label>)}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <button className="main">Agregar gasto</button>
    </form>
  )
}
