import { useEffect, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { AccumulationPoint, WithdrawalPoint } from '../lib/finance'
import { formatManYen } from '../lib/format'

function useNarrowScreen() {
  const [narrow, setNarrow] = useState(() => window.innerWidth <= 800)
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth <= 800)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return narrow
}

function yearTicks(maxYear: number, narrow: boolean): number[] {
  const max = Math.max(1, Math.ceil(maxYear))
  const step = narrow ? (max <= 12 ? 2 : 5) : max <= 10 ? 1 : max <= 20 ? 2 : max <= 40 ? 5 : 10
  const ticks: number[] = []
  for (let year = 0; year <= max; year += step) ticks.push(year)
  if (ticks[ticks.length - 1] !== max) ticks.push(max)
  return ticks
}

function ChartLegend({ payload }: { payload?: Array<{ value?: string; color?: string }> }) {
  return (
    <ul className="chart-legend">
      {payload?.map((entry) => (
        <li key={entry.value}>
          <span style={{ background: entry.color }} />
          {entry.value}
        </li>
      ))}
    </ul>
  )
}

const axisStyle = { fill: '#6b7280', fontSize: 12, fontFamily: 'Noto Sans JP, sans-serif' }

function yearTick(value: number) {
  const rounded = Number.isInteger(value) ? value : Number(value.toFixed(1))
  return `${rounded}年`
}

export function AccumulationChart({ data }: { data: AccumulationPoint[] }) {
  const narrow = useNarrowScreen()
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height={narrow ? 340 : 320}>
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
          <CartesianGrid stroke="#e7e1d6" strokeDasharray="3 6" />
          <XAxis dataKey="year" ticks={yearTicks(data.at(-1)?.year ?? 0, narrow)} tickFormatter={yearTick} tick={axisStyle} axisLine={{ stroke: '#d7d0c4' }} tickLine={false} />
          <YAxis tickFormatter={(value: number) => formatManYen(value, 0)} tick={axisStyle} axisLine={false} tickLine={false} width={48} />
          <Tooltip
            formatter={(value, name) => [`${formatManYen(Number(value))}万円`, String(name)]}
            labelFormatter={(label) => `${label}年目`}
            contentStyle={{ borderRadius: 12, borderColor: '#e4ddd0', fontFamily: 'Noto Sans JP, sans-serif' }}
          />
          <Legend verticalAlign="bottom" height={narrow ? 56 : 36} content={<ChartLegend />} />
          <Area type="monotone" dataKey="initial" name="初期投資額" stackId="assets" stroke="#1d3b4f" fill="#1d3b4f" fillOpacity={0.92} isAnimationActive={false} />
          <Area type="monotone" dataKey="contributions" name="積立元本" stackId="assets" stroke="#2f7d74" fill="#2f7d74" fillOpacity={0.88} isAnimationActive={false} />
          <Area type="monotone" dataKey="gain" name="運用益" stackId="assets" stroke="#c4a46a" fill="#d7b56d" fillOpacity={0.9} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function WithdrawalChart({ data }: { data: WithdrawalPoint[] }) {
  const narrow = useNarrowScreen()
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height={narrow ? 360 : 320}>
        <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
          <CartesianGrid stroke="#e7e1d6" strokeDasharray="3 6" />
          <XAxis dataKey="year" ticks={yearTicks(data.at(-1)?.year ?? 0, narrow)} tickFormatter={yearTick} tick={axisStyle} axisLine={{ stroke: '#d7d0c4' }} tickLine={false} />
          <YAxis tickFormatter={(value: number) => formatManYen(value, 0)} tick={axisStyle} axisLine={false} tickLine={false} width={52} />
          <Tooltip
            formatter={(value, name) => [`${formatManYen(Number(value))}万円`, String(name)]}
            labelFormatter={(label) => `${Number(label).toFixed(Number.isInteger(Number(label)) ? 0 : 1)}年目`}
            contentStyle={{ borderRadius: 12, borderColor: '#e4ddd0', fontFamily: 'Noto Sans JP, sans-serif' }}
          />
          <Legend verticalAlign="bottom" height={narrow ? 64 : 36} content={<ChartLegend />} />
          <Line type="monotone" dataKey="invested" name="運用しながら取り崩した場合" stroke="#1d3b4f" strokeWidth={2.4} dot={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="cash" name="運用せず取り崩した場合" stroke="#c4a46a" strokeWidth={2.4} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
