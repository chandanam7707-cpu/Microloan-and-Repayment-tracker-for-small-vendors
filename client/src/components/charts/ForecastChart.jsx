import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compact, fmtDate, signedRupee } from '../../lib/format.js';

function Tip({ active, payload, label, name }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <span className="chart-tip-label">{fmtDate(label)}</span>
      <strong className="tnum">{signedRupee(payload[0].value)}</strong>
      <span className="chart-tip-name">{name}</span>
    </div>
  );
}

export default function ForecastChart({ data, height = 220, name = 'Expected net' }) {
  return (
    <div style={{ height }} className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ left: -6, right: 8, top: 10, bottom: 14 }}>
          <defs>
            <linearGradient id="fc-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.4} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 5" />
          <XAxis dataKey="date" tickFormatter={fmtDate} interval="preserveStartEnd" minTickGap={44} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis tickFormatter={compact} tick={{ fill: 'var(--muted)', fontSize: 11 }} width={44} tickLine={false} axisLine={false} />
          <ReferenceLine y={0} stroke="var(--line-strong)" />
          <Tooltip content={<Tip name={name} />} cursor={{ stroke: 'var(--chart-1)', strokeOpacity: 0.35, strokeDasharray: '3 3' }} />
          <Area type="monotone" dataKey="net" stroke="var(--chart-1)" strokeWidth={2.5} fill="url(#fc-fill)" activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface)', fill: 'var(--chart-1)' }} animationDuration={1100} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
