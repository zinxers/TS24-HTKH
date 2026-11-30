/* eslint-disable @next/next/no-img-element -- ảnh tĩnh trang trí đã cắt sẵn, không cần tối ưu của next/image */
import type { ReactNode } from 'react';
import { TEAM_ART } from './team-art';

/** Ruột thẻ team, đặt trong `<button role="tab">` hoặc `<div>` có class `team-card`. Team lạ: chữ cái đầu. */
export function TeamCard({ shortName, name, icon }: { shortName: string; name?: string; icon?: ReactNode }) {
  const art = TEAM_ART[shortName];
  return (
    <>
      {art && (
        <span className="team-card-art">
          <img src={art.art} alt="" width={160} height={112} loading="lazy" />
        </span>
      )}
      <span className="team-card-ic">
        {art ? <img src={art.icon} alt="" width={56} height={56} loading="lazy" /> : (icon ?? <span aria-hidden="true">{shortName.charAt(0).toUpperCase()}</span>)}
      </span>
      <span className="team-card-tx">
        <b>{shortName}</b>
        {name && <span>{name}</span>}
      </span>
    </>
  );
}
