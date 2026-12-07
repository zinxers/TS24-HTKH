import { ApiError } from '../../lib/api-client';

/** Phiên TS24 hết hạn (khác phiên đăng nhập web). */
export const isTs24Auth = (e: unknown) => e instanceof ApiError && e.code === 'TS24_AUTH';
