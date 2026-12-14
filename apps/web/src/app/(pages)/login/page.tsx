import type { Metadata } from 'next';
import { LoginForm } from '../../../features/auth/LoginForm';

export const metadata: Metadata = { title: 'Đăng nhập · TS24-HTKH' };

/** Đăng nhập (Mốc 13a): một thẻ kính giữa màn trên ảnh nền chung. */
export default function LoginPage() {
  return (
    <main className="login-page">
      <LoginForm />
      <p className="login-foot">Công ty Cổ phần TS24 · Phòng Hỗ trợ Khách hàng</p>
    </main>
  );
}
