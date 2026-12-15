import type { Metadata } from 'next';
import { Space_Grotesk } from 'next/font/google';
import { LoginForm } from '../../../features/auth/LoginForm';

export const metadata: Metadata = { title: 'Đăng nhập · TS24-HTKH' };

// Chữ tiêu đề riêng của trang đăng nhập (mẫu glassy login v3).
const display = Space_Grotesk({ subsets: ['latin', 'vietnamese'], weight: ['700'], variable: '--font-display', display: 'swap' });

/** Đăng nhập: thẻ kính tối góc vát giữa màn trên ảnh nền chung. */
export default function LoginPage() {
  return (
    <main className={`login-page ${display.variable}`}>
      <LoginForm />
      <p className="login-foot">Công ty Cổ phần TS24 · Phòng Hỗ trợ Khách hàng</p>
    </main>
  );
}
