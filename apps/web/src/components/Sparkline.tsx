const W = 120;
const H = 40;

/** Biểu đồ đường nhỏ vẽ SVG tay (Mốc 8c): một polyline + vùng tô, chuẩn hóa theo giá trị lớn nhất. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const v = values.length ? values : [0];
  const max = Math.max(1, ...v);
  const pts = v.map((n, i) => [v.length === 1 ? W : (i * W) / (v.length - 1), H - 2 - (n / max) * (H - 6)] as const);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [ex, ey] = pts[pts.length - 1]!;
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <polygon className="area" points={`0,${H} ${line} ${W},${H}`} />
      <polyline className="line" points={line} pathLength={1} />
      <circle className="end" cx={ex} cy={ey} r={3} />
    </svg>
  );
}
