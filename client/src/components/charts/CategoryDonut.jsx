import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { catColor } from './catColor.js';
import { rupee } from '../../lib/format.js';

export { catColor } from './catColor.js';

function Tip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  return (
    <div className="chart-tip">
      <span className="chart-tip-label" style={{ textTransform: 'capitalize' }}>{p.name}</span>
      <strong className="tnum">{rupee(p.value)}</strong>
    </div>
  );
}

export default function CategoryDonut({ data, total, label, height = 200 }) {
  return (
    <div className="donut" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="total" nameKey="category" innerRadius="66%" outerRadius="94%" paddingAngle={data.length > 1 ? 3 : 0} cornerRadius={6} stroke="none" startAngle={90} endAngle={-270} animationDuration={900}>
            {data.map((d, i) => <Cell key={d.category} fill={catColor(i)} />)}
          </Pie>
          <Tooltip content={<Tip />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="donut-center"><span>{label}</span><strong className="tnum">{rupee(total, { round: true })}</strong></div>
    </div>
  );
}
