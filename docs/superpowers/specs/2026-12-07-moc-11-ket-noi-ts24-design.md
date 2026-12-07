# Mốc 11: Kết nối TS24 (Odoo 15)

Ngày: 2026-12-07 · Trạng thái: đã duyệt 2026-12-07 · Mockup: `2026-12-07-moc-11-ts24-mockup.html`

Nguồn nghiệp vụ (repo cũ, chỉ đọc): `HTKH-KPI/docs/superpowers/specs/2026-11-10-tao-ticket-ts24-design.md` (v1),
`2026-11-12-ts24-template-excel-email-design.md` (v2, ghi đè v1 chỗ khác nhau), code `HTKH-KPI/app/src/Ts24.js`,
`Pure.js` (quy tắc thuần) và test `app/tests/ts24-server.test.js`, `client.test.js`. Chỗ tài liệu này im lặng: theo v2 rồi v1.

## 1. Mục đích

Đưa toàn bộ tính năng TS24 của HTKH-KPI sang TS24-HTKH, và làm **tạo ticket từ ảnh** nhanh hơn hẳn.
Một lần tạo từ ảnh có 50–150 ảnh. Bản cũ chạy tuần tự trên Apps Script, mỗi ticket 5–6 lệnh Odoo, chờ 1 giây trước khi đóng,
nghỉ 2 giây giữa hai ảnh (chỉ để an toàn, không phải do TS24 từng chặn): khoảng 8–10 giây mỗi ticket, 20–25 phút mỗi lô (ước lượng, chưa đo).

Thêm màn **Cấu hình TS24**: kiểm tra đăng nhập Odoo (đăng nhập, đăng xuất) và Cấu hình Template (chuyển từ bản cũ vào đây).

## 2. Mục tiêu, ngoài phạm vi, điều cấm

Mục tiêu:
- Đủ tính năng cũ: đăng nhập phiên TS24, Template (Ticket, Email thông báo), tạo từ ảnh, tạo từ Excel ticket, tạo từ Excel email (Reply cho khách), kiểm tra và đóng ticket của mình, tìm khách theo MST.
- Lô 150 ảnh xong trong vài phút (mục tiêu ước lượng 2–4 phút, chốt sau khi đo).

Ngoài phạm vi: chép dữ liệu cũ (tab `TICKET_TS24`, Template trong Script Properties) sang; tạo thủ công (v2 đã bỏ);
hàng đợi chạy nền khi đóng tab.

Điều cấm (giữ từ CLAUDE.md và v1):
- Không lưu, không log mật khẩu TS24. `session_id` chỉ ở server, mã hóa khi lưu.
- Hết phiên trả lỗi mã `TS24_AUTH`.
- **Không bao giờ tự gửi lại** `create` hay `message_post` sau lỗi mạng: báo "không rõ".
- Client không được gọi model/method Odoo tùy ý: server chỉ có các lệnh cố định ở mục 5.3.
- Không đụng repo cũ, không dùng chung secret.

## 3. Phương án đã cân nhắc (tạo từ ảnh)

| | Cách | Được | Mất |
|---|---|---|---|
| **A (chọn)** | Trình duyệt chia việc: mỗi ảnh một request, chạy N ticket cùng lúc | Dựng đơn giản, đúng kiến trúc hiện có, từng ticket hiện kết quả ngay | Phải giữ tab mở |
| B | Đưa lô vào hàng đợi DB + Storage, worker chạy nền | Đóng tab vẫn chạy | Thêm bảng việc, kho ảnh, worker, màn theo dõi; khó giữ luật "không tự gửi lại" khi worker chạy lại |
| C | Một request dài xử lý cả lô | — | Loại: Vercel giới hạn body 4,5 MB và thời gian chạy |

Người dùng chọn A, kèm cảnh báo khi bấm nhầm hoặc đóng tab (mục 6.3).

## 4. Chia mốc

Mỗi phần một spec con ngắn nếu cần, một plan, một session thực thi, một PR, theo thứ tự:
- **11a – Nền kết nối và Cấu hình:** client Odoo, phiên TS24, màn Cấu hình (kết nối + Template), ADR.
- **11b – Tạo từ ảnh:** đo hiệu năng thật, rồi màn tạo từ ảnh chạy song song.
- **11c – Excel và đóng ticket:** Excel ticket, Excel email (Reply), tìm khách theo MST, kiểm tra và đóng ticket của mình.

## 5. Server

### 5.1 Vị trí code

- `packages/core/src/integrations/ts24/odoo-client.ts`: class `OdooClient` (gọi HTTP JSON-RPC, gắn cookie `session_id`, timeout, ánh xạ lỗi). Chỉ biết Odoo, không biết nghiệp vụ.
- `packages/core/src/modules/ts24/`: `ts24.service.ts` (+ tách file theo nghiệp vụ khi quá 200 dòng: phiên, Template, ticket), `ts24.policy.ts`, DTO.
- Quy tắc thuần (tiêu đề, tên ảnh, MST 13 số, log note, dòng nháp…) chuyển từ `Pure.js` sang `packages/shared/src/ts24/`, chuyển kèm test.
- Repository trong `packages/db`: `ts24-session.repository.ts`, `ts24-template.repository.ts`, `ts24-ticket.repository.ts`.
- Route `apps/web/src/app/api/v1/ts24/**`, màn hình `apps/web/src/features/ts24/`, trang `(app)/ts24/...`.
- Cấu hình Odoo: `TS24_URL` (`https://web.ts24.com.vn`), `TS24_DB` (`web.ts24.com.vn`), `TS24_SESSION_KEY` (khóa mã hóa) là biến môi trường server, đọc qua `packages/core/src/config` như `getStorageEnv`; thiếu thì chỉ route TS24 báo lỗi.

### 5.2 Phiên TS24

- Đăng nhập: `POST /web/session/authenticate {db, login, password}` → lấy `session_id` từ cookie trả về, `uid`, tên. Mật khẩu chỉ đi qua bộ nhớ request.
- Lưu bảng `ts24_session` (một dòng mỗi `app_user`): `user_id`, `session_id_enc` (AES-256-GCM, khóa `TS24_SESSION_KEY`), `odoo_uid`, `odoo_login`, `odoo_name`, `created_at`, `checked_at`. RLS bật, không policy cho client (giống các bảng khác).
- Kiểm tra: `/web/session/get_session_info` (1 lệnh) → còn phiên thì cập nhật `checked_at`, trả kèm độ trễ ms; hết phiên thì xóa dòng, trả `TS24_AUTH`.
- Đăng xuất: `/web/session/destroy` (lỗi mạng bỏ qua) rồi xóa dòng.
- Bất kỳ lệnh nào gặp `odoo.http.SessionExpiredException`, mã 100, hoặc HTTP 404 có session → xóa dòng, ném lỗi mã `TS24_AUTH` (401).
- Thay đổi này đụng xác thực và lưu bí mật: 11a viết **ADR-0012** (phiên TS24 lưu mã hóa trong DB), cập nhật `docs/architecture.md`, `.dependency-cruiser.cjs` nếu cần, `.env.example`.

### 5.3 Lệnh Odoo cố định

Tất cả qua `POST /web/dataset/call_kw/<model>/<method>`, `AbortSignal.timeout` cho mỗi lệnh (người dựng chọn số, gợi ý 30 giây), tái dùng kết nối (fetch của Node giữ keep-alive khi function còn ấm).

| Việc | Lệnh |
|---|---|
| Tìm khách cả lô | `res.partner.search_read` với `vat in [MST...]` (một lệnh cho cả lô, chia nhóm nếu quá dài); MST không thấy thì `name ilike` từng MST (như v2) |
| Danh mục cho Template | `search_read` ticket type, tag, team, subject type, category, `res.users` (gọi song song bằng `Promise.all`) |
| Tạo ticket | `helpdesk.ticket.create` |
| Tên ticket | `helpdesk.ticket.read [name]`, chạy **song song** với bước đính ảnh |
| Đính ảnh + log note | `ir.attachment.create` rồi `mail.message.create` (log note có `attachment_ids`). Người dựng thử gộp thành một lệnh (`mail.message.create` với lệnh `(0,0,vals)` cho ảnh, hoặc `message_post` có `attachment_ids`); chỉ gộp nếu kiểm thật thấy ảnh gắn đúng ticket |
| Đóng | `helpdesk.ticket.write [ids] {close_by, stage_id: 1}`: **một lệnh cho nhiều ticket** |
| Kiểm tra stage | `helpdesk.ticket.search_read` với `id in ids` |
| Reply email | `helpdesk.ticket.message_post` (như v2, không gửi `subject`) |

Bỏ `Utilities.sleep(1000)` trước khi đóng và bỏ nghỉ 2 giây giữa ảnh. Nếu đo thật cho thấy đóng ngay sau tạo lỗi thì đưa lại khoảng chờ, ghi số đo vào spec.

### 5.4 Lưu trữ

- `ts24_template`: `user_id`, `kind` (`ticket` | `email`), `data` jsonb (các ô `{id, name}`, danh sách trường sửa tay, tên viết tắt, kênh mặc định, mẫu log note…), `updated_at`. Khóa `(user_id, kind)`.
- `ts24_ticket` (thay tab `TICKET_TS24`): `user_id`, `odoo_id`, `name` (`TICKET/…`), `mst`, `kenh`, `title`, `kind` (`image` | `excel` | `email`), `status` (`created` | `closed`), `created_at`, `closed_at`. Ghi **ngay sau khi `create` thành công**, trước các bước sau, để rời trang không làm mất dấu.
- Nhật ký: thao tác TS24 không ghi `audit_log` (bảng đó dành cho tài khoản); `ts24_ticket` là nhật ký.

### 5.5 Route (API `/api/v1/ts24`)

- `GET session` (trạng thái + độ trễ), `POST session` (đăng nhập), `DELETE session` (đăng xuất).
- `GET templates`, `PUT templates/[kind]`, `GET catalog` (danh mục + giá trị tự điền theo tên).
- `POST partners/lookup` (tối đa 200 MST).
- `POST tickets` (multipart: một ảnh hoặc không ảnh + trường; một ticket mỗi request; trả `{odooId, name, closed:false}` hoặc lỗi; lỗi mạng sau khi đã gửi `create` trả mã `TS24_UNKNOWN`).
- `POST tickets/close` (`ids`, tối đa 50 mỗi lần), `GET tickets/mine` (danh sách + stage đọc từ Odoo).
- Mỗi route gọi `requireUser()`, kiểm zod, `export const maxDuration` vừa đủ (gợi ý 60).

### 5.6 Quyền

`Ts24Policy`: mọi tài khoản đang hoạt động được dùng TS24 bằng tài khoản Odoo của chính mình (`ts24.use`); chỉ đóng và xem ticket do mình tạo (`ts24_ticket.user_id`). Test cho tài khoản bị chặn (người khác đóng ticket không phải của mình, tài khoản khóa) và được phép.

## 6. Giao diện

Mockup đã duyệt: `docs/superpowers/specs/2026-12-07-moc-11-ts24-mockup.html`. Thanh bên thêm nhóm **TS24**: Tạo từ ảnh (11b), Tạo từ Excel và Ticket của tôi (11c), Cấu hình (11a).

### 6.1 Cấu hình TS24 (`/ts24/settings`, 11a)

- Thẻ **Kết nối**: trạng thái, tài khoản Odoo, lần kiểm tra cuối, độ trễ; nút Kiểm tra lại, Đăng xuất TS24 (qua `ConfirmDialog`). Chưa đăng nhập: form chỉ hỏi mật khẩu; tài khoản TS24 luôn là email web của người dùng (code cũ `ts24Login_`; Odoo trả username khác email thì báo lỗi).
- Thẻ **Template của tôi**: tab Ticket và Email thông báo, trường và mặc định theo v2 (Team `Hỗ trợ kỹ thuật`, Team Head = Trưởng phòng tìm theo họ tên, Subject Type theo team, Category `Hỗ trợ`, Sub Category `Hỗ trợ kỹ thuật`, Tags `Hỗ trợ sử dụng`, Email Ticket Type `Email HT (1500)`; tìm theo tên, không đúng một kết quả thì để trống). Bắt buộc khi lưu: Ticket Type, Team, Tags. Xem trước tiêu đề, mẫu log note, nút "Dùng mẫu log note chuẩn". Lưu qua `ConfirmDialog`.

### 6.2 Tạo từ ảnh (`/ts24/images`, 11b)

1. Chọn/kéo thả ảnh, chọn ngày. Đọc tên ảnh `MST-C|PI-Nội dung.<ext>` (quy tắc v2). Thu nhỏ ảnh trên trình duyệt (cạnh dài tối đa khoảng 1600px, dùng lại `features/profile/resize-image.ts`; quyết định của người viết spec, giảm tải lên và dung lượng Odoo).
2. Một lệnh tìm khách cho cả lô → bảng xem trước (✓ / ✗ kèm lý do). Bấm Tạo → `ConfirmDialog`: "Tạo N ticket, Odoo gửi email cho khách, không thu hồi được".
3. Chạy: hàng đợi trên trình duyệt, N request cùng lúc (mục 7). Mỗi dòng: ✓ `TICKET/…` · ⟳ đang gửi · ? không rõ · ✗ lỗi.
4. Cuối lô (hoặc khi bấm Dừng xong): đọc tên còn thiếu, đóng các ticket vừa tạo bằng `tickets/close` theo nhóm 50, thêm 2 dòng nháp mỗi ticket vào Báo cáo KPI (bản nháp `useKpiDraft` trên máy), tóm tắt "Đã tạo X (đã đóng Z), thêm K dòng nháp vào Báo cáo; lỗi Y".

### 6.3 Cảnh báo khi lô đang chạy (đã duyệt)

- Đóng tab, tải lại, gõ địa chỉ khác: `beforeunload` (hộp mặc định của trình duyệt).
- Bấm điều hướng trong app: `ConfirmDialog` "Đang tạo X/Y ticket. Rời trang sẽ dừng các ảnh chưa gửi; ticket đang gửi dở có thể đã được tạo. Vẫn rời?"
- Nút Dừng: `ConfirmDialog`; dừng = không gửi ảnh mới, request đang chạy chạy nốt.
- Dải nhắc cố định "Đang tạo ticket – giữ tab này mở" + tiến độ X/Y.
- Phiên hết hạn giữa lô (`TS24_AUTH`): tạm dừng, mở hộp đăng nhập, đăng nhập xong chạy tiếp ảnh còn lại; ảnh bị `TS24_AUTH` chưa được tạo nên gửi lại an toàn.
- Ticket đã tạo luôn có trong `ts24_ticket`, hiện ở "Ticket của tôi" để đóng sau nếu lô bị dừng trước bước đóng.

## 7. Hiệu năng và số chạy cùng lúc

Bước đầu của 11b là **đo**, rồi mới chốt số:
1. Đo độ trễ từ Vercel `sin1` tới Odoo bằng lệnh chỉ đọc (`search_read`), chạy cùng lúc 1, 2, 4, 6. An toàn, không tạo gì.
2. Thử một lô nhỏ ticket thật (Odoo gửi email cho khách mỗi lần tạo). TS24 **chỉ có bản thật**, không có Odoo thử. Người dùng (2026-12-07) cho phép thử trên bản thật để nghiệm thu; tài khoản Odoo và email khách dùng để thử do người dùng cung cấp lúc chạy. Mật khẩu TS24 do người dùng tự gõ vào form đăng nhập, Claude không nhập hộ, không ghi vào file hay chat.
3. Ghi số đo vào `docs/specs/ts24.md`; đặt hằng số số chạy cùng lúc (dự kiến 3–4).

Tự hạ tải: request gặp timeout hoặc lỗi 5xx từ Odoo thì giảm số chạy cùng lúc một nửa (tối thiểu 1) cho phần còn lại của lô. Lỗi `TS24_UNKNOWN` không gửi lại.

Ước lượng (giả định, chưa đo): mỗi ticket 3 lệnh nối tiếp (create → read‖đính ảnh → log note), cộng 3 lệnh cho cả lô. Với 4 cùng lúc: 150 ảnh khoảng 2–4 phút.

Rủi ro cần đo: nhiều request cùng một `session_id` cùng lúc trên Odoo 15 (lưu phiên dạng file) có thể ghi đè nhau; nếu gặp, hạ số chạy cùng lúc.

## 8. Kiểm thử

- Quy tắc thuần trong `shared`: chuyển test từ repo cũ, TDD.
- `OdooClient`, `Ts24Service`: test với `fetch` giả (ánh xạ lỗi, `TS24_AUTH`, không gửi lại `create`, đóng nhiều id một lệnh).
- Repository: test DB như các mốc trước. Mã hóa `session_id`: test giải mã đúng, sai khóa thì lỗi.
- Giao diện: hàng đợi song song (giới hạn N, hạ tải, dừng, tạm dừng khi `TS24_AUTH`), cảnh báo rời trang.
- Thử thật trên Odoo bản thật: người dùng đã cho phép để nghiệm thu (mục 7); mỗi lần chạy vẫn báo trước lô sẽ tạo (số ticket, khách) rồi mới chạy.
- Chụp web desktop, 375px; Tauri ghi rõ chưa kiểm nếu chưa chạy được.

## 9. Quyết định của người viết spec (người dùng kiểm khi đọc)

1. Không chép Template cũ: mỗi người cấu hình lại; phần lớn trường tự điền nên tốn ít công.
2. Thu nhỏ ảnh tới khoảng 1600px trước khi gửi.
3. Ticket đóng theo lô ở cuối (một lệnh mỗi 50), không đóng từng cái giữa chừng.
4. Mọi tài khoản đang hoạt động được dùng TS24.
5. Khóa mã hóa phiên là biến môi trường riêng `TS24_SESSION_KEY`, không dùng chung `SESSION_SECRET`. Đổi khóa: xóa hết dòng `ts24_session`, mọi người đăng nhập TS24 lại (ghi trong ADR-0012 và runbook).
6. Task đầu của 11a: thử gọi `/web/webclient/version_info` và `session/authenticate` từ Vercel staging (`sin1`). Không gọi được (vd TS24 chặn IP) thì dừng mốc, báo người dùng.
7. Nếu đo thấy nhiều request cùng `session_id` hỏng phiên: chạy 1 ticket mỗi lúc (vẫn nhanh hơn bản cũ vì bỏ nghỉ 2+1 giây, gom tìm khách và đóng theo lô, máy chủ gần Odoo), ghi kết quả đo vào spec.
8. v1/v2 và code cũ khác nhau: **code cũ đang chạy** (`Ts24.js`, `Pure.js` và test) là chuẩn, vì nó là bản người dùng đang dùng.
9. Kiểm tra stage chỉ ở `GET tickets/mine`; "đã đóng Z" trong tóm tắt đếm theo kết quả lệnh `write` thành công.
10. Hai dòng nháp mỗi ticket: theo `ts24DraftRows` của `Pure.js`, ánh xạ vào các trường bản nháp KPI hiện có (`ticket`, `kenh`, `phanLoai`, `noiDung`).

## 10. Để người dựng quyết

Timeout cụ thể, cách gộp đính ảnh + log note, cách chia file trong module, tên hằng số, cách hiển thị bảng dài (150 dòng) trên 375px.
