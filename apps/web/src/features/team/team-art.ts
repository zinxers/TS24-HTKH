/** Ảnh team trong `public/teams`, khóa theo `shortName` (mã ổn định trong DB). */
export const TEAM_ART: Record<string, { icon: string; art: string } | undefined> = {
  TaxOnline: { icon: '/teams/taxonline-icon.webp', art: '/teams/taxonline-art.webp' },
  iBHXH: { icon: '/teams/ibhxh-icon.webp', art: '/teams/ibhxh-art.webp' },
  iXHD: { icon: '/teams/ixhd-icon.webp', art: '/teams/ixhd-art.webp' },
};
