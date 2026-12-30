import type { Group, Payment } from './split'
import { money } from './split'

const SIZE = 460
const COLORS = ['#e4572e', '#17869e', '#7a4fbf', '#2e8b57', '#c2417c', '#8a6a1f', '#3a5fcd', '#55606e']

export const colorOf = (index: number) => COLORS[index % COLORS.length]

export function Ring({ group, totals, payments }: { group: Group; totals: Map<string, number>; payments: Payment[] }) {
  const n = group.people.length
  const radius = n > 9 ? 185 : 160
  const dot = n > 9 ? 23 : 35
  const at = new Map(group.people.map((p, i) => {
    const angle = (i / n) * 2 * Math.PI - Math.PI / 2
    return [p.id, { x: SIZE / 2 + radius * Math.cos(angle), y: SIZE / 2 + radius * Math.sin(angle), color: colorOf(i) }]
  }))
  return (
    <svg className="ring" viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={payments.map((p) => `${name(group, p.from)} le paga ${money(p.amount)} a ${name(group, p.to)}`).join('. ') || 'Sin pagos pendientes'}>
      {payments.map((p) => {
        const [a, b] = [at.get(p.from)!, at.get(p.to)!]
        const length = Math.hypot(b.x - a.x, b.y - a.y)
        const [ux, uy] = [(b.x - a.x) / length, (b.y - a.y) / length]
        const [x1, y1, x2, y2] = [a.x + ux * (dot + 5), a.y + uy * (dot + 5), b.x - ux * (dot + 14), b.y - uy * (dot + 14)]
        // La curva se dobla hacia el centro para que dos pagos no se tapen.
        const bend = 0.22
        const [cx, cy] = [(x1 + x2) / 2 + (SIZE / 2 - (x1 + x2) / 2) * bend, (y1 + y2) / 2 + (SIZE / 2 - (y1 + y2) / 2) * bend]
        const d = `M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`
        return (
          <g key={`${p.from}-${p.to}-${p.amount}`} className="payment">
            <path d={d} fill="none" stroke={a.color} strokeWidth="3.5" pathLength="1" />
            <path d="M-7-7L6 0L-7 7z" fill={a.color} transform={`translate(${x2} ${y2}) rotate(${(Math.atan2(y2 - cy, x2 - cx) * 180) / Math.PI})`} />
            <circle r="6" fill="#fff" stroke="#1d1a26" strokeWidth="2" className="coin"><animateMotion dur="2.6s" repeatCount="indefinite" path={d} /></circle>
          </g>
        )
      })}
      {group.people.map((p) => {
        const { x, y, color } = at.get(p.id)!
        const total = totals.get(p.id)!
        return (
          <g key={p.id} transform={`translate(${x} ${y})`}>
            <circle r={dot} fill={color} />
            <text y={n > 9 ? 4 : -1} textAnchor="middle" fill="#fff" fontWeight="700" fontSize={n > 9 ? 12 : 14}>{p.name.length > 9 ? `${p.name.slice(0, 8)}…` : p.name}</text>
            {n <= 9 && <text y="15" textAnchor="middle" fill="#fff" fontSize="11.5">{total === 0 ? 'al día' : `${total > 0 ? '+' : '−'}${(Math.abs(total) / 100).toFixed(2)}`}</text>}
          </g>
        )
      })}
    </svg>
  )
}

export const name = (group: Group, id: string) => group.people.find((p) => p.id === id)?.name ?? '?'
