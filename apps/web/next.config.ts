import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Hướng dẫn agent nằm ở CLAUDE.md; không để Next sinh AGENTS.md.
  agentRules: false,
  // Chỉ ở dev: nút của Next mặc định góc dưới trái, che avatar ở chân thanh bên.
  devIndicators: { position: 'bottom-right' },
  // Monorepo: trace từ gốc repo để chép templates/*.xlsx vào route tải file.
  outputFileTracingRoot: path.join(__dirname, '../..'),
  outputFileTracingIncludes: {
    '/api/v1/reports/[type]/file': ['../../templates/*.xlsx'],
    '/api/v1/reports/reconcile/file': ['../../templates/doi-soat.xlsx'],
    '/api/v1/schedules/[month]/file': ['../../templates/lich-lam-viec.xlsx'],
    '/api/v1/schedules/year-plan/[year]': ['../../templates/ke-hoach-nam.xlsx'],
    '/api/v1/evaluations/[month]/file': ['../../templates/danh-gia-nhan-vien.xlsx'],
    '/api/v1/ts24/excel/ticket/template': ['../../templates/ts24-ticket-mau.xlsx'],
    '/api/v1/ts24/excel/email/template': ['../../templates/ts24-email-mau.xlsx'],
  },
  // Tên file không có mã băm: đổi ảnh nền thì đặt tên file mới (public/bg/CREDITS.md).
  headers: async () => [
    { source: '/bg/:file*.webp', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
  ],
  transpilePackages: [
    '@ts24-htkh/shared',
    '@ts24-htkh/platform',
    '@ts24-htkh/core',
    '@ts24-htkh/db',
    '@ts24-htkh/storage',
    '@ts24-htkh/xlsx-report',
  ],
};

export default nextConfig;
