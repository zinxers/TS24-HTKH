import path from 'node:path';
import { isoDate, reportPeriods, type ReportNotes } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { ForbiddenError } from '../../errors';
import { err, Fake, H, M, S, T1, T2, WEEK } from './report.service.fakes';
import { FsTemplateStore } from './template-store';

const W1 = isoDate('2026-11-13');
const W2 = isoDate('2026-11-06');
const W3 = isoDate('2026-10-30');
const label = (start: string) => reportPeriods('WR', isoDate('2026-11-23')).find((p) => p.start === start)!.label;
const prev = (n: ReportNotes, scope: string) => n.scopes.find((s) => s.scope === scope)!.previous;


describe('ReportService chữ kỳ trước', () => {
  it('kỳ đang chạy chưa lưu: mỗi phạm vi nhận chữ kỳ gần nhất có chữ, fields vẫn rỗng', async () => {
    const f = new Fake();
    f.seed('WR', W1, null, { sla: '98%' }, 1);
    f.seed('WR', W1, T1, {}, 2); // đã lưu trống: lùi tiếp
    f.seed('WR', W2, T1, { sla: '97%', keHoach: 'k' }, 1);
    const { notes } = await f.service().preview(H, 'WR', WEEK);
    expect(notes.scopes[0]).toMatchObject({ fields: {}, version: null, previous: { label: label(W1), fields: { sla: '98%' } } });
    expect(prev(notes, T1)).toEqual({ label: label(W2), fields: { sla: '97%', keHoach: 'k' } });
    expect(prev(notes, T2)).toBeNull();
  });

  it('đã lưu (kể cả lưu trống) thì previous null', async () => {
    const f = new Fake();
    f.seed('WR', W1, T1, { sla: '98%' }, 1);
    f.seed('WR', WEEK, T1, {}, 1);
    expect(prev(await f.service().notes(H, 'WR', WEEK), T1)).toBeNull();
  });

  it('kỳ vừa kết thúc chưa lưu: nhận chữ kỳ trước nó, không lấy chữ kỳ đang chạy', async () => {
    const f = new Fake();
    f.seed('WR', W2, T1, { sla: '97%' }, 1);
    f.seed('WR', WEEK, T1, { sla: 'kỳ đang chạy' }, 1);
    const { notes } = await f.service().preview(H, 'WR', W1);
    expect(notes.scopes.find((s) => s.scope === T1)).toMatchObject({ fields: {}, version: null, previous: { label: label(W2), fields: { sla: '97%' } } });
    expect(prev(notes, T2)).toBeNull();
  });

  it('kỳ vừa kết thúc đã lưu trống: previous null', async () => {
    const f = new Fake();
    f.seed('WR', W2, T1, { sla: '97%' }, 1);
    f.seed('WR', W1, T1, {}, 1);
    expect(prev(await f.service().notes(H, 'WR', W1), T1)).toBeNull();
  });

  it('kỳ cũ hơn kỳ vừa kết thúc: previous null', async () => {
    const f = new Fake();
    f.seed('WR', W3, T1, { sla: '98%' }, 1);
    expect(prev(await f.service().notes(H, 'WR', W2), T1)).toBeNull();
  });

  it('kỳ cũ hơn danh sách 12 tuần: không lấy', async () => {
    const f = new Fake();
    f.seed('WR', isoDate('2026-08-28'), T1, { sla: '98%' }, 1);
    expect(prev(await f.service().notes(H, 'WR', WEEK), T1)).toBeNull();
  });

  it('bỏ khóa không còn trong biểu mẫu', async () => {
    const f = new Fake();
    f.seed('WR', W1, T1, { sla: '98%', khoaCu: 'x' }, 1);
    expect(prev(await f.service().notes(H, 'WR', WEEK), T1)!.fields).toEqual({ sla: '98%' });
  });

  it('Quản lý chỉ nhận chữ team mình; Nhân viên 403', async () => {
    const f = new Fake();
    f.seed('WR', W1, null, { sla: 'mật phòng' }, 1);
    f.seed('WR', W1, T1, { sla: 'của T1' }, 1);
    f.seed('WR', W1, T2, { sla: 'mật T2' }, 1);
    const notes = await f.service().notes(M, 'WR', WEEK);
    expect(notes.scopes.map((s) => s.scope)).toEqual([T1]);
    expect(JSON.stringify(notes)).not.toContain('mật');
    expect(await err(f.service().notes(S, 'WR', WEEK))).toBeInstanceOf(ForbiddenError);
  });

  it('lưu trống khi chưa có dòng: tạo dòng, không nạp lại; phạm vi khác vẫn có previous', async () => {
    const f = new Fake();
    f.seed('WR', W1, T1, { sla: '98%' }, 1);
    f.seed('WR', W1, T2, { sla: '97%' }, 1);
    const out = await f.service().saveNotes(H, 'WR', { start: WEEK, scope: T1, fields: { sla: '' }, expectedVersion: null });
    expect(out.scopes.find((s) => s.scope === T1)).toMatchObject({ fields: {}, version: 1, previous: null });
    expect(prev(out, T2)).toEqual({ label: label(W1), fields: { sla: '97%' } });
  });

  it('file không dùng chữ nạp sẵn', async () => {
    const f = new Fake();
    const templates = new FsTemplateStore(path.resolve(process.cwd(), '..', '..', 'templates'));
    const empty = await f.service(templates).file(H, 'WR', WEEK);
    f.seed('WR', W1, null, { sla: 'CHU-KY-TRUOC' }, 1);
    expect((await f.service(templates).file(H, 'WR', WEEK)).bytes).toEqual(empty.bytes);
  });
});
