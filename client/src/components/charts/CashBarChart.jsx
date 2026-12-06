import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compact, fmtDate, rupee } from '../../lib/format.js';

function Tip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const inc = payload.find((p) => p.dataKey === 'income')?.value ?? 0;
  const exp = payload.find((p) => p.dataKey === 'expense')?.value ?? 0;
  return (
    <div className="chart-tip">
      <span className="chart-tip-label">{fmtDate(label)}</span>
      <span className="tip-row"><i style={{ background: 'var(--chart-income)' }} />Sales <b className="tnum">{rupee(inc)}</b></span>
      <span className="tip-row"><i style={{ background: 'var(--chart-expense)' }} />Expenses <b className="tnum">{rupee(exp)}</b></span>
    </div>
  );
}

export default function CashBarChart({ data, height = 240 }) {
  const many = data.length > 16;
  return (
    <div style={{ height }} className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: -6, right: 4, top: 10, bottom: 0 }} barGap={1} barCategoryGap={many ? '14%' : '22%'}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 5" />
          <XAxis dataKey="date" tickFormatter={fmtDate} interval="preserveStartEnd" minTickGap={many ? 36 : 28} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis tickFormatter={compact} tick={{ fill: 'var(--muted)', fontSize: 11 }} width={44} tickLine={false} axisLine={false} />
          <Tooltip content={<Tip />} cursor={{ fill: 'var(--chart-cursor)' }} />
          <Bar dataKey="income" fill="var(--chart-income)" radius={[5, 5, 0, 0]} maxBarSize={16} animationDuration={900} />
          <Bar dataKey="expense" fill="var(--chart-expense)" radius={[5, 5, 0, 0]} maxBarSize={16} animationDuration={900} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
