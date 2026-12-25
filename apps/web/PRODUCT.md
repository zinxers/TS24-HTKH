# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Nhân viên, Quản lý (Phó phòng phụ trách team) và Trưởng phòng của Phòng Hỗ trợ khách hàng (HTKH), Công ty CP TS24. Họ dùng app mỗi ngày trong giờ làm việc trên máy tính văn phòng (Windows, trình duyệt hoặc app desktop Tauri mở cùng web), đôi khi trên điện thoại (375px).

Việc chính: nhân viên gửi báo cáo KPI và xem KPI của mình, xem lịch làm việc, tạo và đóng ticket TS24 hàng loạt (từ ảnh, Excel, email). Quản lý và Trưởng phòng theo dõi KPI theo team, xuất báo cáo WR/MR/QR/YR, sửa và công bố lịch, quản lý tài khoản.

## Product Purpose

TS24-HTKH đã thay thế hệ thống cũ HTKH-KPI (Google Apps Script + Google Sheet, dừng 2026-12-17). Thành công là phòng HTKH làm hết việc báo cáo và hỗ trợ khách hàng trên một app nhanh, rõ, không gián đoạn so với bản cũ.

## Operating Context

Dùng trong ca làm việc, xen giữa các cuộc gọi và ticket. Nhiều thao tác chạy theo lô (tạo ticket, gửi email) cần thấy trạng thái từng dòng. Kỳ báo cáo theo lịch TS24 (tuần thứ Sáu → thứ Năm, tháng 16 → 15). Báo cáo xuất ra file Excel theo mẫu gốc.

## Capabilities and Constraints

- Next.js web (apps/web) và app desktop Tauri 2 là vỏ mỏng mở cùng web; giao diện chỉ gợi ý quyền, backend mới là luật.
- Mọi thao tác thay đổi dữ liệu qua hộp xác nhận (ConfirmDialog), trừ thêm dòng trống.
- Có giao diện sáng, tối và theo hệ thống (người dùng chọn).
- Toàn bộ chữ giao diện bằng tiếng Việt có dấu; ngày giờ theo Asia/Ho_Chi_Minh.
- Thuật ngữ: xem docs/GLOSSARY.md.

## Brand Commitments

- Tên app `TS24-HTKH`; logo hiện có ở `apps/web/src/components/Logo.tsx`.
- Ảnh và icon team ở `apps/web/public/teams/`.
- Mốc 13 (2026-12-14): người dùng chọn giao diện theo phong cách mẫu "Glassy Dashboard v2" của CodeXr UI (kính mờ ấm trên ảnh nền nội thất). Tự viết CSS/component, không dùng mã hay ảnh của CodeXr.

## Evidence on Hand

Dữ liệu thật của phòng nằm trong DB production (project Supabase vẫn mang tên `ts24-htkh-staging`, ADR-0017); mẫu giao diện dùng dữ liệu giả có ghi rõ. Không bịa số liệu, lời khen hay cam kết.

## Product Principles

1. Nhanh và rõ cho việc lặp lại hằng ngày hơn là trang trí.
2. Không mất dữ liệu: mọi thao tác ghi đều hỏi lại, lô chạy dở không mất khi rời trang.
3. Trạng thái luôn thấy được: đang chạy, đã xong, lỗi, chưa rõ.
4. Một app cho web, điện thoại và desktop.

## Accessibility & Inclusion

Tương phản chữ đạt WCAG AA trên nền kính mờ; tôn trọng `prefers-reduced-motion` và `prefers-reduced-transparency`; điều khiển được bằng bàn phím (focus thấy rõ).
