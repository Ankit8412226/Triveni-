'use client';
import { Table2, ChartNoAxesColumn } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { COLORS } from '@apna-mart/shared-utils';
import { compact } from '@/lib/utils';
import { Button } from './ui/controls';
import { Card, Empty } from './ui/display';

export interface Point { label: string; value: number }
interface Props { title: string; subtitle?: string; data: Point[]; format: (n: number) => string; valueName: string; kind: 'line' | 'column' | 'bar'; emptyText: string; axis?: (n: number) => string }
const tick = { fontSize: 12, fill: COLORS.muted };

function Tip({ active, payload, label, format, name }: { active?: boolean; payload?: readonly { value?: unknown }[]; label?: ReactNode; format: (n: number) => string; name: string }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-xl border border-line bg-white px-3 py-2 text-sm shadow-card"><p className="text-muted">{label}</p><p className="font-semibold">{format(Number(payload[0]!.value))} <span className="font-normal text-muted">{name}</span></p></div>;
}

/** Every chart shows one measure in one colour: the axis labels carry identity, never colour. Each has a table view. */
export function ChartCard({ title, subtitle, data, format, valueName, kind, emptyText, axis = (n) => compact(n) }: Props) {
  const [table, setTable] = useState(false);
  const empty = data.every((d) => d.value === 0);
  const tooltip = <Tooltip cursor={kind === 'line' ? { stroke: COLORS.muted, strokeDasharray: '3 3' } : { fill: COLORS.light, opacity: 0.5 }} content={(p) => <Tip active={p.active} payload={p.payload} label={p.label} format={format} name={valueName} />} />;
  const height = kind === 'bar' ? Math.max(160, data.length * 38) : 260;
  return (
    <Card>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div><h2 className="font-semibold">{title}</h2>{subtitle && <p className="text-xs text-muted">{subtitle}</p>}</div>
        {!empty && <Button size="sm" variant="ghost" onClick={() => setTable(!table)}>{table ? <ChartNoAxesColumn /> : <Table2 />}{table ? 'Chart' : 'Table'}</Button>}
      </div>
      {empty ? <Empty title="Nothing to show yet" text={emptyText} /> : table ? (
        <div className="max-h-72 overflow-y-auto"><table className="w-full text-sm"><tbody>{data.map((d) => <tr key={d.label} className="border-b border-line last:border-0"><th scope="row" className="py-2 text-left font-normal text-muted">{d.label}</th><td className="py-2 text-right tabular-nums">{format(d.value)}</td></tr>)}</tbody></table></div>
      ) : (
        <div role="img" aria-label={`${title}. Use the Table button for exact values.`}>
          <ResponsiveContainer width="100%" height={height}>
            {kind === 'bar' ? (
              <BarChart data={data} layout="vertical" margin={{ left: 0, right: 56, top: 0, bottom: 0 }}>
                <XAxis type="number" hide /><YAxis type="category" dataKey="label" width={124} tick={{ ...tick, fill: COLORS.text }} axisLine={false} tickLine={false} />{tooltip}
                <Bar dataKey="value" fill={COLORS.primary} radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}><LabelList dataKey="value" position="right" formatter={(v) => format(Number(v))} style={{ fontSize: 12, fill: COLORS.text }} /></Bar>
              </BarChart>
            ) : kind === 'column' ? (
              <BarChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={COLORS.border} /><XAxis dataKey="label" tick={tick} axisLine={{ stroke: COLORS.border }} tickLine={false} minTickGap={24} /><YAxis tick={tick} axisLine={false} tickLine={false} width={52} tickFormatter={axis} />{tooltip}
                <Bar dataKey="value" fill={COLORS.primary} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              </BarChart>
            ) : (
              <AreaChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={COLORS.border} /><XAxis dataKey="label" tick={tick} axisLine={{ stroke: COLORS.border }} tickLine={false} minTickGap={24} /><YAxis tick={tick} axisLine={false} tickLine={false} width={40} allowDecimals={false} tickFormatter={axis} />{tooltip}
                <Area dataKey="value" stroke={COLORS.primary} strokeWidth={2} fill={COLORS.primary} fillOpacity={0.1} dot={data.length < 3} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
