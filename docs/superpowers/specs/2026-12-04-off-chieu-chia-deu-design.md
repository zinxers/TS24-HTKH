# OFF chiều: T6 mặc định, tuần T6 cao điểm hoặc lễ xoay T3–T5 chia đều; nút Tính lại 2 lựa chọn. Thiết kế

Ngày: 2026-12-04. Module `schedule` (`docs/specs/lich-lam-viec.md`). Thiết kế này thay phần chọn ngày OFF chiều của Mốc 10a và của `docs/superpowers/specs/2026-12-03-tinh-lai-tu-tuan-1-design.md`.

## Vì sao

Trên staging, Trưởng phòng đã tạo lịch 01–12/2027. Có 20 tuần dồn 10–11 người OFF chiều vào cùng một ngày, còn các ngày T3–T6 khác bỏ trống. Ví dụ: tuần 1 tháng 02/2027 là `11/0/0/0`; tuần 3 tháng 02/2027 là `0/11/0/0`, dù T3–T5 tuần đó không có cao điểm.

Có ba nguyên nhân, đều nằm trong `packages/shared/src/schedule/build.ts`:

1. Né cao điểm được ưu tiên hơn chia đều.
2. Tháng sau nối tiếp từ ngày OFF đã bị dồn, nên cả nhóm xoay cùng nhau mãi.
3. Không có hạn mức theo team.

Người dùng cũng muốn quay về cách làm của hệ thống cũ HTKH-KPI (`scheduleCells`): ai trực sáng T7 thì OFF chiều T6. Chỉ những tuần T6 không OFF được mới xoay sang ngày khác.

## Luật (người dùng chốt ngày 2026-12-04)

1. **Trực T7 bắt buộc, xoay tua:** mỗi người đổi phiên mỗi tuần. Giữ nguyên như hiện nay.
2. **Tuần thường**, tức T6 không phải cao điểm và không phải ngày lễ: mọi người trực T7 OFF chiều T6 (`pm = 3`), giống HTKH-KPI.
3. **Tuần đặc biệt**, tức T6 là cao điểm (`isPeak`) hoặc ngày lễ: OFF chiều xoay tua tuần tự trong T3 → T4 → T5 → T3. Áp hai ràng buộc:
   - **Chia đều trong từng team** (ưu tiên số một). Ví dụ team 7 người trực T7 thì chia `3-2-2` cho T3–T5. Nếu một ngày bị loại thì chia cho các ngày còn lại.
   - **Né cao điểm và ngày lễ:** chỉ chia vào các ngày T3–T5 không cao điểm và không lễ.
     - Nếu T3–T5 đều là cao điểm (ví dụ thứ Sáu 28: T3 25, T4 26, T5 27), chia đều vào các ngày T3–T5 không lễ và để cảnh báo `peak` hiện như hiện nay.
     - Nếu T3–T5 đều là lễ thì `pm = null`. Tuần có lễ đã được phép lệch 40h nên không cảnh báo.
4. **Xoay tua tuần tự, nối tiếp tháng trước:**
   - Mỗi người tiếp tục từ lần OFF gần nhất ở tuần đặc biệt, cộng thêm 1 (T5 thì quay về T3).
   - Lần OFF gần nhất là ô `pm ∈ {0, 1, 2}` gần nhất của người đó. Tìm trong tháng này trước, rồi đến nháp tháng trước.
   - Ô ở tuần thường luôn là `3`, nên không làm lệch bộ đếm.
5. **Tối đa 2 Quản lý OFF mỗi chiều**, tính trên cả phòng. Tuần thường luôn đạt vì mỗi tuần chỉ 2 Quản lý trực T7.

## Mục tiêu

- Thuật toán mới thay `plannedPm`, `pickDay` và `assignPm` ở cả hai đường:
  - Tạo tháng / Tạo lại (`buildSchedulePlan`).
  - Tính lại từ tuần 1 (`recalcFromFirstWeek`).
- Bỏ nút **Tạo lại**. Nút **Tính lại** mở hộp thoại cho chọn một trong hai:
  - **Từ tuần 1 tháng này:** gọi `recalculate`, như PR #34.
  - **Từ 2 tuần cuối tháng trước:** gọi `regenerate`, API không đổi. Chỉ bật khi tháng liền trước đã có lịch.
- Đóng PR #35, không merge. Thiết kế này đã bao gồm phần sửa của PR đó.

## Ngoài phạm vi

- Không đổi luật T7 (`firstSats`, `satSeries`).
- Không đổi `placeNewPerson` (Cập nhật nhân sự). Lý do: chỉ thêm 1 người nên không dồn. Hàm vẫn dùng `pickDay` cũ.
- Không tự sửa dữ liệu 2027 trên staging. Trưởng phòng tự bấm Tính lại, rồi Công bố lại.
- Không đổi API `regenerate`, `recalculate`. Không đổi schema DB.
- Không đổi `check.ts`. Cảnh báo `peak`, `hours`, `pm-managers` giữ như cũ.

## Cách làm

Có ba phương án:

- **Phương án 1 (người dùng chọn).** Mỗi người có bộ đếm xoay riêng, chỉ tăng ở tuần đặc biệt, kèm hạn mức theo team. Đúng cả "xoay tua tuần tự" lẫn "chia đều".
- **Phương án 2 (loại).** Chia đều theo thứ tự dòng, điểm bắt đầu dịch mỗi tuần đặc biệt. Cách này đơn giản hơn, nhưng từng người không xoay đúng +1.
- **Phương án 3 (loại).** Dời cả team về ngày gần nhất trước T6. Cách này vẫn dồn người, trái luật chia đều.

## Thuật toán

Xếp lần lượt từng tuần `w`, từ tuần đầu cần xếp đến hết tháng. Gọi `friday` là thứ Sáu của tuần `w`.

1. **Phân loại tuần.** Đặt `t6 = scheduleDay(friday, 3)`. Tuần là tuần đặc biệt khi `isPeak(t6)` hoặc `t6` là ngày lễ.
2. **Tuần thường:** mọi người có `sat = true` nhận `pm = 3`. Người có `sat = false` nhận `pm = null`.
3. **Tuần đặc biệt:**
   1. **Chọn ngày được xếp** `D`:
      - `D` = các ngày `d ∈ {0, 1, 2}` không lễ và không cao điểm.
      - Nếu `D` rỗng: `D` = các ngày `{0, 1, 2}` không lễ (chấp nhận cao điểm).
      - Nếu vẫn rỗng: mọi người `pm = null`.
   2. **Ngày muốn** của mỗi người trực T7:
      - Có ô `pm ∈ {0, 1, 2}` gần nhất (`last`, tìm trong `weeks[0..w-1]` của tháng này, rồi nháp tháng trước theo `userId`) thì ngày muốn là `(last + 1) % 3`.
      - Không có thì dùng mặc định `(hạng trong nhóm + chỉ số team) % 3`. Khóa nhóm giống `plannedPm` hiện nay: `teamId | Quản lý/Nhân viên | phía T7 tuần 1`.
   3. **Hạn mức** của mỗi nhóm `teamId`. Trưởng phòng (`teamId = null`) là một nhóm riêng.
      - Gọi `n` là số người trực T7 của nhóm, `k = |D|`.
      - Mỗi ngày trong `D` nhận `⌊n/k⌋`.
      - Phần dư `n mod k` chia thêm cho các ngày có nhiều người muốn hơn trước. Hòa thì theo thứ tự T3 → T5.
   4. **Xếp người** theo thứ tự dòng.
      - Mỗi người duyệt `wanted, wanted+1, wanted+2` (mod 3) và lấy ngày đầu tiên thỏa đủ: thuộc `D`, còn hạn mức, và nếu là Quản lý thì ngày đó có ít hơn 2 Quản lý OFF.
      - Không ngày nào thỏa thì bỏ điều kiện Quản lý và duyệt lại.

**Tính lại từ tuần 1:**
- Giữ nguyên tuần 1 và xếp từ tuần 2.
- Bộ đếm xoay lấy ô thật của tuần 1 và các tuần trước đó (tháng trước).
- Bỏ cách "xoay theo ngày dự kiến khi tuần 1 chạm cao điểm" của PR #34.

## Giao diện

- Bỏ nút `Tạo lại`.
- Nút `Tính lại` hiện khi tháng có hơn 1 tuần, hoặc khi tháng trước đã có lịch.

```
┌ Tính lại lịch 02/2027 ──────────────────────────────┐
│ (•) Từ tuần 1 tháng này                             │
│     Giữ tuần 1, xếp lại tuần 2–4.                   │
│ ( ) Từ 2 tuần cuối tháng trước                      │
│     Xếp lại cả tháng, nối tiếp lịch 01/2027.        │
│ Chỉnh tay ở các tuần được tính lại sẽ mất.          │
│                                [Hủy]  [Tính lại]    │
└─────────────────────────────────────────────────────┘
```

- Tháng trước chưa có lịch: tắt lựa chọn 2, hiện dòng `Tháng 01/2027 chưa có lịch`.
- Tháng chỉ có 1 tuần: tắt lựa chọn 1.
- `ScheduleView` thêm `hasPrev?: boolean`, chỉ gửi cho Trưởng phòng. Giá trị là `true` khi tháng liền trước có dòng `work_schedule`.

## Test

**Shared**
- **Chuỗi 13 tháng** (12/2026 → 12/2027, fixture `T12`, có ngày lễ mẫu, trong đó có ít nhất một T6 lễ không cao điểm):
  - Tuần thường: mọi người trực T7 có `pm = 3`.
  - Tuần đặc biệt: không ai có `pm = 3`. Mỗi nhóm có số người mỗi ngày trong `D` nằm trong `[⌊n/k⌋, ⌈n/k⌉]`. Không ai OFF vào ngày lễ.
- **Thứ Sáu 26/02/2027** (T6 cao điểm, T3 23 và T4 24 không cao điểm, T5 25 cao điểm): mỗi team chỉ OFF T3 và T4, chia đều.
- **Thứ Sáu 01/01/2027** (T6 là lễ): người trực T7 xoay vào T3–T5, chia đều.
- **Xoay tua:** người không bị đẩy vì hạn mức OFF `(last + 1) % 3` ở tuần đặc biệt kế tiếp. Có test nối tháng: tháng trước người `x` có `pm = 2` ở tuần đặc biệt cuối, tháng này tuần đặc biệt đầu tiên `x` OFF T3.
- **Nháp tháng trước bị dồn** (dữ liệu cũ, mọi ô `pm = 0`): tháng mới vẫn đúng hạn mức.
- **`recalcFromFirstWeek`:** tuần 1 giữ nguyên; các tuần sau theo đúng luật trên.
- **Quản lý:** mỗi chiều tối đa 2 Quản lý nghỉ.
- **Test cũ:** khẳng định hành vi cũ thì cập nhật, còn đúng luật thì giữ.

**Core**
- `get` trả `hasPrev` đúng, và chỉ cho Trưởng phòng.

**Web**
- Không còn nút Tạo lại.
- Hộp thoại có 2 lựa chọn, gọi đúng API.
- Lựa chọn 2 tắt khi `hasPrev` là `false`.

## Để người làm tự quyết

Tên hàm nội bộ, cách tách file (`build.ts` đang khoảng 260 dòng, nên tách `pm-assign.ts`), và component hộp thoại. Kết quả phải đúng các luật trên.
