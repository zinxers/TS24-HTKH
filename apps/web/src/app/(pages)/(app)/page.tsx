'use client';

import { runningMonthPeriod, toVnDate, tsWeekNumber, weekPeriod } from '@ts24-htkh/shared';
import Link from 'next/link';
import { useState } from 'react';
import { LoadError } from '../../../components/LoadError';
import { NavGlyph } from '../../../components/shell/icons';
import { navFor } from '../../../components/shell/nav';
import { ROLE_LABEL } from '../../../features/accounts/labels';
import { StatCardView } from '../../../features/home/StatCardView';
import { useHomeStats } from '../../../features/home/useHomeStats';
import { WeekLine } from '../../../features/schedule/WeekLine';
import { useCurrentUser } from '../../../lib/current-user';

const LINK_DESC: Record<string, string> = {
  '/kpi': 'Nhập ticket kỳ đang chạy',
  '/ts24': 'Tạo, đóng ticket, gửi email',
  '/kpi/mine': 'Các kỳ đã gửi, kết quả',
  '/kpi/rates': 'Đơn giá theo loại việc',
  '/schedule': 'Trực T7, OFF chiều theo tuần',
  '/team': 'So sánh team, chi tiết người',
  '/reports': 'WR/MR/QR/YR, đối soát, xlsx',
  '/evaluation': 'Chấm điểm, duyệt, xuất Excel',
  '/accounts': 'Thêm, khoá, phân team',
};

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export default function Page() {
  const { me: user } = useCurrentUser();
  const [today] = useState(() => toVnDate(new Date()));
  const { cards, error, retry } = useHomeStats(user, today);
  const month = runningMonthPeriod(today);
  const week = weekPeriod(today);
  const loading = !cards && !error;

  return (
    <>
      <section className="home-hello">
        <h1>Xin chào, {user.fullName}</h1>
        <p>
          <span className="role">{ROLE_LABEL[user.role]}</span>
          <span className="dot">{`Kỳ tháng ${Number(month.end.slice(5, 7))}: ${dm(month.start)} – ${dm(month.end)}`}</span>
          <span className="dot">{`Tuần ${tsWeekNumber(week.start)}: ${dm(week.start)} – ${dm(week.end)}`}</span>
        </p>
      </section>

      <WeekLine />

      <h2 className="home-sec visually-hidden" id="home-stats-h">
        Số liệu
      </h2>
      <section className="home-stats" aria-labelledby="home-stats-h" aria-busy={loading}>
        {error && <LoadError message={error} onRetry={retry} />}
        {loading && (
          <>
            <span role="status" className="visually-hidden">
              Đang tải số liệu
            </span>
            {Array.from({ length: user.role === 'head' ? 4 : 3 }, (_, i) => (
              <div key={i} className="home-stat sk" aria-hidden="true" />
            ))}
          </>
        )}
        {cards?.map((c) => <StatCardView key={c.key} card={c} />)}
      </section>

      <h2 className="home-sec visually-hidden" id="home-links-h">
        Lối tắt
      </h2>
      <nav className="home-links" aria-labelledby="home-links-h">
        {navFor(user.role)
          .filter((i) => i.href !== '/')
          .map((i) => (
            <Link key={i.href} className="home-link" href={i.href}>
              <span className="ic">
                <NavGlyph name={i.icon} />
              </span>
              <span className="tx">
                <span className="t">{i.label}</span>
                <span className="d">{LINK_DESC[i.href]}</span>
              </span>
              <span className="go" aria-hidden="true">
                ›
              </span>
            </Link>
          ))}
      </nav>
    </>
  );
}
