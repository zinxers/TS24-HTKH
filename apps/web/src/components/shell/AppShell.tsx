'use client';

import type { CurrentUser } from '@ts24-htkh/shared';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, apiClient } from '../../lib/api-client';
import { CurrentUserContext, type CurrentUserValue } from '../../lib/current-user';
import { errorMessage } from '../../lib/errors';
import { LoadError } from '../LoadError';
import { PageSkeleton } from './PageSkeleton';
import { activeSection } from './nav';
import { Rail } from './Rail';
import { SubDock } from './SubDock';
import { TopBar } from './TopBar';

// --t-exit 150ms, --ease-in của bản cũ.
const NOTICE_EXIT = { opacity: 0, y: -6, transition: { duration: 0.15, ease: [0.4, 0, 1, 1] } } as const;

interface AppShellProps {
  userMenu: ReactNode; // dùng useCurrentUser(): chỉ render khi đã có `me`
  badges?: Record<string, ReactNode>; // số trên tab dock theo href (lớp app/ truyền vào, components/ không import features/)
  passwordGate: ReactNode; // thay nội dung khi còn phải đổi mật khẩu
  children: ReactNode;
}

/** Khung app kính mờ: lấy người dùng một lần, cấp context; AppBar, rail | panel, dock tab con, thông báo dạng toast. Cả trang cuộn. */
export function AppShell({ userMenu, badges, passwordGate, children }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<CurrentUser | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [gated, setGated] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Xóa cookie cũ trước, nếu không proxy sẽ đưa /login về lại trang này.
  const leave = useCallback(async () => {
    try {
      await apiClient.auth.logout();
    } catch (e) {
      setNotice(errorMessage(e));
      return;
    }
    router.replace('/login');
  }, [router]);

  // Mỗi lần tải (hoặc gỡ khung) tăng `gen`; phản hồi của lần cũ bị bỏ, tránh setState sau unmount và leave() chạy đôi dưới StrictMode.
  const gen = useRef(0);
  const main = useRef<HTMLElement>(null);
  const load = useCallback(() => {
    const mine = ++gen.current;
    apiClient.auth.me().then(
      (user) => mine === gen.current && setMe(user),
      (e: unknown) => {
        if (mine !== gen.current) return;
        if (e instanceof ApiError && e.status === 401) void leave();
        else if (e instanceof ApiError && e.code === 'PASSWORD_CHANGE_REQUIRED') setGated(true);
        else setLoadError(errorMessage(e));
      },
    );
  }, [leave]);

  useEffect(() => {
    load();
    return () => {
      gen.current++;
    };
  }, [load]);

  // Thông báo chung chỉ có nghĩa ở trang đã sinh ra nó.
  useEffect(() => setNotice(null), [pathname]);

  const value = useMemo<CurrentUserValue | null>(
    () => (me ? { me, setMe, notice, setNotice, leave } : null),
    [me, notice, leave],
  );

  const retry = () => {
    setLoadError(null);
    load();
  };

  const role = me?.role ?? null;
  const menu = me ? userMenu : undefined;

  let body: ReactNode;
  if (me) body = children;
  else if (gated) body = passwordGate;
  else if (loadError)
    body = <LoadError message={loadError} onRetry={retry} />;
  else body = notice ? null : <PageSkeleton />;

  const section = activeSection(pathname);

  return (
    <MotionConfig reducedMotion="user">
      <CurrentUserContext.Provider value={value}>
        <button type="button" className="btn btn-primary skip" onClick={() => main.current!.focus()}>
          Bỏ qua tới nội dung
        </button>
        <div className="shell">
          <TopBar role={role} userMenu={menu} />
          {/* Một dock duy nhất: desktop cố định giữa đáy, màn hẹp nằm ngay dưới AppBar. */}
          {me && section && <SubDock section={section} role={me.role} badges={badges} />}
          {/* Màn hẹp: dock nằm trong dòng trang, giữ sẵn chỗ để trang không bị đẩy xuống khi có người dùng. */}
          {!me && !loadError && section?.tabs && <div className="dock-hold" aria-hidden="true" />}
          <div className="frame">
            <Rail role={role} />
            <main ref={main} tabIndex={-1} className="panel">
              <div className="panel-bg" aria-hidden="true" />
              {/* Chỉ phần này có transform; AppBar, rail ở ngoài để menu position:fixed đo đúng. */}
              <div key={pathname} className="content wide view-enter">
                {body}
              </div>
            </main>
          </div>
          <div className="toasts">
            {/* Vào: CSS toastIn. Ra: motion, vì CSS không chạy được khi phần tử bị gỡ. */}
            <AnimatePresence initial={false}>
              {notice && (
                <motion.div key="notice" data-notice role="alert" className="toast" exit={NOTICE_EXIT}>
                  <span className="ti" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 8v5M12 16.5v.5" />
                      <circle cx="12" cy="12" r="9" />
                    </svg>
                  </span>
                  <p className="msg">{notice}</p>
                  <button type="button" aria-label="Đóng thông báo" onClick={() => setNotice(null)}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </CurrentUserContext.Provider>
    </MotionConfig>
  );
}
