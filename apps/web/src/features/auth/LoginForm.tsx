'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { ShieldMark } from '../../components/Logo';
import { ApiError, apiClient } from '../../lib/api-client';
import { clearOdooOptions } from '../ts24/useOdooOptions';
import { tiltFor } from './tilt';

const ic = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

// Chỉ nhớ lựa chọn ô tick (đúng/sai), không lưu email hay mật khẩu (ADR-0014).
const REMEMBER_KEY = 'ts24-htkh:login-remember';

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [shown, setShown] = useState(false);
  const [remember, setRemember] = useState(false);

  // Đọc sau khi mount để HTML server và client khớp nhau. localStorage bị chặn thì bỏ qua.
  // Bấm gửi trước khi đọc xong thì gửi remember = false: hướng an toàn, chấp nhận.
  useEffect(() => {
    try {
      if (localStorage.getItem(REMEMBER_KEY) === '1') setRemember(true);
    } catch {
      /* không đọc được thì để mặc định */
    }
  }, []);

  function onRememberChange(checked: boolean) {
    setRemember(checked);
    try {
      localStorage.setItem(REMEMBER_KEY, checked ? '1' : '0');
    } catch {
      /* không lưu được thì thôi */
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await apiClient.auth.login({ email, password, remember });
      clearOdooOptions();
      router.replace('/');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Lỗi hệ thống, vui lòng thử lại');
      setPending(false);
    }
  }

  // Nghiêng 3D theo con trỏ, chỉ với chuột và khi không giảm chuyển động. Khung đo một lần lúc vào thẻ:
  // đo lại khi thẻ đang nghiêng thì góc tự nuôi góc, thẻ rung ở mép.
  const tiltBox = useRef<DOMRect | null>(null);
  function onTiltStart(e: PointerEvent<HTMLFormElement>) {
    const off = e.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    tiltBox.current = off ? null : e.currentTarget.getBoundingClientRect();
  }
  function onTilt(e: PointerEvent<HTMLFormElement>) {
    if (!tiltBox.current) return;
    const { rx, ry } = tiltFor(e.clientX, e.clientY, tiltBox.current);
    const card = e.currentTarget;
    card.dataset.tilt = '';
    card.style.setProperty('--rx', `${rx}deg`);
    card.style.setProperty('--ry', `${ry}deg`);
  }
  function onTiltEnd(e: PointerEvent<HTMLFormElement>) {
    tiltBox.current = null;
    delete e.currentTarget.dataset.tilt;
  }

  return (
    <form className="login-card" onSubmit={onSubmit} onPointerEnter={onTiltStart} onPointerMove={onTilt} onPointerLeave={onTiltEnd} onPointerCancel={onTiltEnd} noValidate>
      {/* Viền sáng chạy quanh, vệt sáng lướt một lần khi vào trang (chỉ trang trí). */}
      <span className="login-rim" aria-hidden="true" />
      <span className="login-rim glow" aria-hidden="true" />
      <span className="login-sheen" aria-hidden="true" />
      {/* Mảnh kính nằm ở hai góc vát (chỉ trang trí). */}
      <span className="login-shard tl" aria-hidden="true" />
      <span className="login-shard br" aria-hidden="true" />
      <div className="login-head">
        <span className="login-logo" role="img" aria-label="TS24 Hỗ trợ khách hàng">
          <ShieldMark />
        </span>
        <h1>
          Đăng <span className="accent">nhập</span>
        </h1>
      </div>
      <p className="sub">Báo cáo và KPI của Phòng Hỗ trợ khách hàng.</p>
      <div className="login-field">
        <label htmlFor="email">Email</label>
        <div className="login-input">
          <svg {...ic} aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2.5" />
            <path d="m4 7 8 6 8-6" />
          </svg>
          <input
            id="email"
            type="email"
            autoComplete="username"
            placeholder="ten@ts24corp.com"
            required
            disabled={pending}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
      </div>
      <div className="login-field">
        <label htmlFor="password">Mật khẩu</label>
        <div className="login-input">
          <svg {...ic} aria-hidden="true">
            <rect x="5" y="11" width="14" height="10" rx="2.5" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          <input
            id="password"
            type={shown ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Nhập mật khẩu"
            required
            disabled={pending}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            className="login-reveal"
            aria-controls="password"
            aria-label={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            disabled={pending}
            onClick={() => setShown((v) => !v)}
          >
            <svg {...ic} aria-hidden="true">
              <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
              <circle cx="12" cy="12" r="3" />
              {shown && <path d="M4 4l16 16" />}
            </svg>
          </button>
        </div>
      </div>
      {/* Dòng nhắc là mô tả (aria-describedby), không nằm trong tên ô tick để trình đọc màn hình đọc gọn. */}
      <div className="login-remember">
        <input
          id="remember"
          type="checkbox"
          aria-describedby="remember-hint"
          checked={remember}
          disabled={pending}
          onChange={(e) => onRememberChange(e.target.checked)}
        />
        <span>
          <label htmlFor="remember">Ghi nhớ đăng nhập trên máy này</label>
          <small id="remember-hint">Giữ đăng nhập tới 30 ngày. Không chọn khi dùng máy chung.</small>
        </span>
      </div>
      {error && (
        <div className="login-error" role="alert">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M8 4.2v4.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="8" cy="11.4" r="1" fill="currentColor" />
          </svg>
          <span>{error}</span>
        </div>
      )}
      <button className="login-submit" type="submit" disabled={pending} aria-busy={pending}>
        {pending && <span className="spinner" aria-hidden="true" />}
        {pending ? 'Đang đăng nhập…' : 'Đăng nhập'}
        {!pending && (
          <svg {...ic} aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        )}
      </button>
      <div className="login-note">
        <p>
          Quên mật khẩu? <b>Nhờ Trưởng phòng hoặc Quản lý team đặt lại.</b>
        </p>
        <p>Nhập sai 10 lần thì phải chờ 15 phút mới thử lại được.</p>
      </div>
    </form>
  );
}
