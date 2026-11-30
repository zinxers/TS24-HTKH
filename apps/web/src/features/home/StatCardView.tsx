import { Sparkline } from '../../components/Sparkline';
import type { StatCard } from './stats';

/** Một thẻ số liệu trang chủ: nhãn, số, câu phụ (có % tăng/giảm), sparkline hoặc thanh tỉ lệ. */
export function StatCardView({ card }: { card: StatCard }) {
  const { delta } = card;
  const up = delta && delta.pct > 0;
  return (
    <div className="home-stat">
      <span className="k">{card.label}</span>
      <span className="v">
        {card.value}
        {card.unit && <small>{card.unit}</small>}
      </span>
      <span className="sub">
        {delta?.pct === 0 && <span className="home-delta">Không đổi </span>}
        {delta && delta.pct !== 0 && (
          <>
            <span className={`home-delta ${up ? 'up' : 'down'}`}>
              <span aria-hidden="true">{up ? '▲' : '▼'} </span>
              <span className="visually-hidden">{up ? 'tăng ' : 'giảm '}</span>
              {Math.abs(delta.pct)}%
            </span>{' '}
          </>
        )}
        {card.sub}
      </span>
      {card.series && (
        <span className="foot">
          <Sparkline values={card.series.values} label={card.series.label} />
        </span>
      )}
      {card.meter && (
        <span className="foot">
          <span className="home-meter" role="img" aria-label={card.meter.label}>
            <span style={{ width: `${card.meter.ratio * 100}%` }} />
          </span>
        </span>
      )}
    </div>
  );
}
