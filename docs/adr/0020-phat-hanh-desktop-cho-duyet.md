# ADR-0020: Phát hành desktop chờ chủ repo duyệt

- Ngày: 2026-12-24
- Trạng thái: Đã chấp nhận
- Người quyết định: Trưởng phòng HTKH
- Bổ sung: ADR-0013 (nơi giữ khóa ký, điều kiện phát hành)

## Bối cảnh
App desktop tự cập nhật từ GitHub Release, nên mỗi lần phát hành tới thẳng máy của mọi nhân viên. Theo ADR-0013, đẩy tag `desktop-vX.Y.Z` là phát hành ngay. Workflow Restore đã dùng GitHub Environment có người duyệt (ADR-0018); phát hành desktop dùng cùng cách đó.

## Quyết định
1. Job trong `release-desktop.yml` chạy trong Environment `release-desktop`: chủ repo duyệt, chỉ nhận nhánh `main` và tag `desktop-v*`.
2. Hai secret `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` **chỉ** nằm trong Environment đó, không để ở cấp repo.
3. Workflow chỉ phát hành commit đã nằm trong `main`; kiểm ngay sau checkout, trước khi cài gói hay chạy test.
4. Ruleset `.github/rulesets/protect-desktop-tags.json`: chỉ admin của repo tạo, sửa, xóa được tag `desktop-v*`.

## Hệ quả
- Mỗi lần phát hành và mỗi lần build thử (`workflow_dispatch`) đều phải bấm duyệt.
- Build thử chỉ chạy được trên `main`, không chạy trên nhánh khác.
- Environment phải được tạo trước khi merge workflow; thứ tự cài đặt ở `docs/runbooks/phat-hanh-desktop.md` mục 2.
- **Rủi ro còn lại:** ai chiếm được tài khoản GitHub của chủ repo vẫn tự duyệt được. Giảm bằng xác thực hai lớp.
- Whiteboard: thêm Environment `release-desktop`.

## Phương án đã cân nhắc
| Phương án | Lý do không chọn |
|---|---|
| Giữ secret ở cấp repo, chỉ thêm ruleset tag | Không có bước duyệt trước khi dùng khóa ký |
| Build và ký trên máy chủ repo | Không cần khóa trên GitHub, nhưng thao tác tay nhiều, khó lặp lại |
