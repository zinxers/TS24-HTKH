'use client';

import type { Period, Team } from '@ts24-htkh/shared';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { LoadError } from '../../components/LoadError';
import { PageHead } from '../../components/PageHead';
import { ContentSkeleton } from '../../components/shell/PageSkeleton';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../accounts/labels';
import { useCurrentUser } from '../../lib/current-user';
import { ExportButton } from '../kpi/ExportButton';
import { PeriodPicker, defaultPeriod } from '../kpi/PeriodPicker';
import { DeptOverviewPanel } from './DeptOverviewPanel';
import { FollowUpCard } from './FollowUpCard';
import { TeamCard } from './TeamCard';
import { TeamTable } from './TeamTable';

const DEPT = 'dept';
const PANEL = 'team-tabpanel';
const DEPT_ICON = (
  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 21V6l8-3 8 3v15M2 21h20M9 9h.01M15 9h.01M9 13h.01M15 13h.01M10 21v-4h4v4" />
  </svg>
);

/**
 * Trang /team. Trưởng phòng: tab mọi team + "Tổng quan phòng". Người khác: thẻ team mình, không có tab.
 * Ẩn/hiện chỉ là gợi ý; API kiểm quyền (Nhân viên nhận 403 và thấy thông báo).
 */
export function TeamKpiScreen() {
  const { me } = useCurrentUser();
  const [range, setRange] = useState<Period>(defaultPeriod);
  const [teams, setTeams] = useState<Team[]>([]);
  const [tab, setTab] = useState<string | null>(null);
  const [ownTeam, setOwnTeam] = useState<Team | null>(); // undefined: đang chờ, null: tải lỗi
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null); // lỗi xuất file
  const [followedTeam, setFollowedTeam] = useState<string | null>(null); // team có thẻ theo dõi đã tải xong hoặc lỗi
  const isHead = me.role === 'head';

  useEffect(() => {
    if (!isHead) return;
    let stale = false;
    setLoadError(null);
    apiClient.teams.list().then(
      (list) => {
        if (stale) return;
        setTeams(list);
        setTab((t) => t ?? list[0]?.id ?? DEPT);
      },
      (e: unknown) => !stale && setLoadError(errorMessage(e)),
    );
    return () => {
      stale = true;
    };
  }, [isHead, reloadKey]);

  // null = tải lỗi: giữ thẻ đã có, chưa có thì bỏ khung chờ.
  const onOwnTeam = (team: Team | null) => setOwnTeam((cur) => team ?? cur ?? null);

  const teamId = isHead ? (tab === DEPT ? null : tab) : (me.teamId ?? null);
  const tabs = [...teams.map((t) => ({ id: t.id, label: t.shortName, title: t.name })), { id: DEPT, label: 'Tổng quan phòng', title: undefined }];
  const showTabs = isHead && teams.length > 0;

  // Mẫu tablist WAI-ARIA: ←/→ vòng quanh, Home/End; chọn ngay khi chuyển focus.
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === tab);
    const next = ({ ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 } as Record<string, number>)[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const id = tabs[(next + tabs.length) % tabs.length]!.id;
    setTab(id);
    document.getElementById(`tab-${id}`)?.focus();
  };

  const followUp = !!teamId && me.role !== 'staff';
  const content = (
    <>
      {isHead && !tab && !loadError && <ContentSkeleton cards={3} />}
      {isHead && tab === DEPT && <DeptOverviewPanel range={range} />}
      {followUp && <FollowUpCard key={`fu-${teamId}`} teamId={teamId} range={range} onSettled={() => setFollowedTeam(teamId)} />}
      {/* Thẻ phía trên chưa rõ cao bao nhiêu thì bảng còn ở khung chờ, để số không nhảy chỗ. */}
      {teamId && <TeamTable key={teamId} teamId={teamId} range={range} hold={followUp && followedTeam !== teamId} onTeam={isHead ? undefined : onOwnTeam} />}
    </>
  );

  return (
    <>
      <PageHead title="KPI theo team" desc="Kết quả từng thành viên theo kỳ.">
        {teamId && <ExportButton load={() => apiClient.kpi.teamFile(teamId, { from: range.start, to: range.end })} onError={setError} />}
      </PageHead>

      {showTabs && (
        <div className="team-cards" role="tablist" aria-label="Chọn team" onKeyDown={onTabKey}>
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              className="team-card"
              type="button"
              role="tab"
              title={t.title}
              aria-label={t.label}
              aria-selected={tab === t.id}
              aria-controls={tab === t.id ? PANEL : undefined}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
            >
              <TeamCard shortName={t.label} name={t.title ?? 'So sánh các team'} icon={t.id === DEPT ? DEPT_ICON : undefined} />
            </button>
          ))}
        </div>
      )}

      {ownTeam && (
        <div className="team-card">
          <TeamCard shortName={ownTeam.shortName} name={ownTeam.name} />
        </div>
      )}
      {me.role === 'manager' && me.teamId && ownTeam === undefined && (
        <div className="team-card" aria-hidden="true">
          <span className="team-card-ic sk" />
          <span className="team-card-sk">
            <span className="sk" />
            <span className="sk" />
          </span>
        </div>
      )}

      <PeriodPicker value={range} onChange={setRange} />

      {loadError && <LoadError message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />}
      {error && (
        <p role="alert" className="banner-error">
          {error}
        </p>
      )}
      {!isHead && !me.teamId && (
        <p role="alert" className="banner-error">
          Bạn không có quyền xem báo cáo team
        </p>
      )}
      {showTabs ? (
        <div role="tabpanel" id={PANEL} aria-labelledby={`tab-${tab}`} tabIndex={0}>
          {content}
        </div>
      ) : (
        content
      )}
    </>
  );
}
