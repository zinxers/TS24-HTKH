'use client';

import { toVnDate, type CurrentUser } from '@ts24-htkh/shared';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, apiClient } from '../../lib/api-client';
import { CurrentUserContext, type CurrentUserValue } from '../../lib/current-user';
import { errorMessage } from '../../lib/errors';
import { saveSidebar } from '../../lib/sidebar';
import { Drawer } from './Drawer';
import { PageSkeleton } from './PageSkeleton';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { useMediaQuery } from './useMediaQuery';

// --t-exit 150ms, --ease-in của bản cũ.
const NOTICE_EXIT = { opacity: 0, y: -6, transition: { duration: 0.15, ease: [0.4, 0, 1, 1] } } as const;

interface AppShellProps {
  initialCollapsed: boolean;
  tabs?: ReactNode; // nhóm nút AppBar của mục TS24, chỉ hiện ở /ts24/*
  userMenu: ReactNode; // dùng useCurrentUser(): chỉ render khi đã có `me`
  children: ReactNode;
}

/** Khung app: lấy người dùng một lần, cấp context, thanh bên | tấm nội dung, ngăn kéo khi màn hẹp. */
export function AppShell({ initialCollapsed, userMenu, tabs, children }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const narrow = useMediaQuery('(max-width: 767px)');
  const [me, setMe] = useState<CurrentUser | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);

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
  const load = useCallback(() => {
    const mine = ++gen.current;
    apiClient.auth.me().then(
      (user) => mine === gen.current && setMe(user),
      (e: unknown) => {
        if (mine !== gen.current) return;
        if (e instanceof ApiError && e.status === 401) void leave();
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

  // Màn rộng ra thì bỏ trạng thái mở, để hẹp lại ngăn kéo không tự mở.
  useEffect(() => {
    if (!narrow) setDrawerOpen(false);
  }, [narrow]);

  const value = useMemo<CurrentUserValue | null>(
    () => (me ? { me, setMe, notice, setNotice, leave } : null),
    [me, notice, leave],
  );

  const toggle = () => {
    setCollapsed(!collapsed);
    saveSidebar(!collapsed);
  };
  const retry = () => {
    setLoadError(null);
    load();
  };

  const role = me?.role ?? null;
  const menu = me ? userMenu : undefined;

  let body: ReactNode;
  if (me) body = children;
  else if (loadError)
    body = (
      <div className="load-error">
        <p role="alert">{loadError}</p>
        <button type="button" className="text-btn" onClick={retry}>
          Thử lại
        </button>
      </div>
    );
  else body = notice ? null : <PageSkeleton />;

  return (
    <MotionConfig reducedMotion="user">
      <CurrentUserContext.Provider value={value}>
        <div className="app">
          {narrow ? (
            <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)}>
              <Sidebar role={role} collapsed={false} onNavigate={() => setDrawerOpen(false)} userMenu={menu} />
            </Drawer>
          ) : (
            <Sidebar role={role} collapsed={collapsed} onToggle={toggle} userMenu={menu} />
          )}
          <main className="panel">
            <TopBar
              today={toVnDate(new Date())}
              onMenu={narrow ? () => setDrawerOpen(true) : undefined}
              menuOpen={drawerOpen}
              tabs={pathname.startsWith('/ts24') ? tabs : undefined}
            />
            {/* Chỉ phần này có transform; TopBar, thanh bên ở ngoài để menu position:fixed đo đúng. */}
            <div key={pathname} className="content wide view-enter">
              {/* Vào: CSS .banner-error (motion.css). Ra: motion, vì CSS không chạy được khi phần tử bị gỡ. */}
              <AnimatePresence initial={false}>
                {notice && (
                  <motion.p key="notice" data-notice role="alert" className="banner-error" exit={NOTICE_EXIT}>
                    {notice}
                  </motion.p>
                )}
              </AnimatePresence>
              {body}
            </div>
          </main>
        </div>
      </CurrentUserContext.Provider>
    </MotionConfig>
  );
}
