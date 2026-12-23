'use client';

import type { AccountView, Team } from '@ts24-htkh/shared';
import { useEffect, useState } from 'react';
import { LoadError } from '../../components/LoadError';
import { Avatar } from '../../components/Avatar';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageHead } from '../../components/PageHead';
import { PageSkeleton } from '../../components/shell/PageSkeleton';
import { ApiError, apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { CreateAccountDialog, EditAccountDialog, PasswordDialog, TransferDialog } from './AccountDialogs';
import { ROLE_LABEL, STATUS_LABEL, errorMessage } from './labels';
import { RowMenu, type RowMenuItem } from './RowMenu';
import { useConfirmAction } from '../../components/useConfirmAction';

type Form =
  | { kind: 'create' }
  | { kind: 'edit'; account: AccountView }
  | { kind: 'password'; account: AccountView }
  | { kind: 'transfer' };

const who = (a: AccountView) => `${a.fullName} (${a.email})`;

/** Màn hình quản lý tài khoản. Ẩn/hiện nút chỉ là gợi ý; API mới là luật. */
export function AccountsScreen() {
  const { me, leave } = useCurrentUser();
  const [accounts, setAccounts] = useState<AccountView[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [form, setForm] = useState<Form | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);

  const action = useConfirmAction(() => void leave());

  useEffect(() => {
    setLoadError(null);
    Promise.all([apiClient.accounts.list(), apiClient.teams.list()]).then(
      ([list, teamList]) => {
        setAccounts(list);
        setTeams(teamList);
        setLoaded(true);
      },
      (e: unknown) => {
        if (e instanceof ApiError && e.status === 401) void leave();
        else setLoadError(errorMessage(e));
      },
    );
  }, [leave, reloadKey]);

  const reload = async () => setAccounts(await apiClient.accounts.list());
  // Khóa/mở khóa xong: nháy nền dòng đó một lần để mắt bắt được thay đổi.
  const changeStatus = async (a: AccountView, status: AccountView['status']) => {
    await apiClient.accounts.setStatus(a.id, status);
    await reload();
    setFlashId(a.id);
  };
  const done = async () => {
    setForm(null);
    await reload();
  };

  if (!loaded) return loadError ? <LoadError message={loadError} onRetry={() => setReloadKey((k) => k + 1)} /> : <PageSkeleton />;

  const head = me.role === 'head';
  const ownStaff = (a: AccountView) => me.role === 'manager' && a.role === 'staff' && a.teamId === me.teamId;
  const canManage = (a: AccountView) => a.id !== me.id && a.role !== 'head' && (head || ownStaff(a));
  const common = { error: action.error, busy: action.busy, onCancel: () => setForm(null) };
  const banner = form ? null : action.error;

  return (
    <>
      <PageHead title="Quản lý tài khoản" desc="Thêm, sửa, khóa tài khoản và chuyển Trưởng phòng." count={`${accounts.length} tài khoản`}>
        {head && (
          <button className="btn btn-secondary" type="button" onClick={() => setForm({ kind: 'transfer' })}>
            Bàn giao Trưởng phòng
          </button>
        )}
        <button className="btn btn-primary" type="button" onClick={() => setForm({ kind: 'create' })}>
          Tạo tài khoản
        </button>
      </PageHead>
      {banner && (
        <p role="alert" className="banner-error">
          {banner}
        </p>
      )}
      <div className="table-wrap">
        <table className="accounts-table" aria-label="Tài khoản">
          <colgroup>
            <col className="c-name" />
            <col className="c-email" />
            <col className="c-role" />
            <col className="c-team" />
            <col className="c-status" />
            <col className="c-actions" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Họ tên</th>
              <th scope="col">Email</th>
              <th scope="col">Vai trò</th>
              <th scope="col">Team</th>
              <th scope="col">Trạng thái</th>
              <th scope="col">
                <span className="visually-hidden">Thao tác</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => {
              const locked = a.status === 'locked';
              const items: RowMenuItem[] = [];
              if (head) items.push({ label: 'Sửa…', onSelect: () => setForm({ kind: 'edit', account: a }) });
              if (canManage(a)) {
                items.push(
                  { label: 'Đặt mật khẩu…', onSelect: () => setForm({ kind: 'password', account: a }) },
                  locked
                    ? {
                        label: 'Mở khóa',
                        onSelect: () =>
                          action.ask({
                            title: 'Mở khóa tài khoản?',
                            message: `${who(a)} đăng nhập lại được.`,
                            confirmLabel: 'Mở khóa',
                            run: () => changeStatus(a, 'active'),
                          }),
                      }
                    : {
                        label: 'Khóa…',
                        onSelect: () =>
                          action.ask({
                            title: 'Khóa tài khoản?',
                            message: `${who(a)} bị đăng xuất ngay và không đăng nhập được cho tới khi mở khóa.`,
                            confirmLabel: 'Khóa',
                            danger: true,
                            run: () => changeStatus(a, 'locked'),
                          }),
                      },
                  {
                    label: 'Xóa…',
                    destructive: true,
                    onSelect: () =>
                      action.ask({
                        title: 'Xóa tài khoản?',
                        message: `${who(a)} bị đăng xuất và không còn trong danh sách. Báo cáo đã gửi vẫn giữ nguyên.`,
                        confirmLabel: 'Xóa',
                        danger: true,
                        run: async () => {
                          await apiClient.accounts.remove(a.id);
                          await reload();
                        },
                      }),
                  },
                );
              }
              const shown = a.id === me.id ? me : a;
              const team = a.teamName ? ` · ${a.teamName}` : '';
              return (
                <tr
                  key={a.id}
                  className={[locked && 'is-locked', flashId === a.id && 'flash'].filter(Boolean).join(' ') || undefined}
                  onAnimationEnd={() => setFlashId(null)}
                >
                  <td className="cell-name">
                    <div className="with-avatar">
                      <Avatar userId={a.id} fullName={shown.fullName} avatarKey={shown.avatarKey} size={28} />
                      <div>
                        <span className="name">{shown.fullName}</span>
                        {a.id === me.id && <span className="me"> (bạn)</span>}
                        <span className="sub">
                          {a.email}
                          <br />
                          {ROLE_LABEL[a.role]}
                          {team}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>{a.email}</td>
                  <td>{ROLE_LABEL[a.role]}</td>
                  <td>{a.teamName ?? '—'}</td>
                  <td className="status">{locked && <span className="state-locked">{STATUS_LABEL.locked}</span>}</td>
                  <td className="actions">
                    {items.length > 0 && <RowMenu label={`Thao tác cho ${a.fullName}`} items={items} />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {form?.kind === 'create' && (
        <CreateAccountDialog
          me={me}
          teams={teams}
          {...common}
          onSubmit={(input) =>
            action.ask({
              title: 'Xác nhận tạo tài khoản',
              message: `Tạo tài khoản ${input.fullName} (${input.email}) với vai trò ${ROLE_LABEL[input.role]}?`,
              confirmLabel: 'Tạo',
              run: async () => {
                await apiClient.accounts.create(input);
                await done();
              },
            })
          }
        />
      )}
      {form?.kind === 'edit' && (
        <EditAccountDialog
          me={me}
          teams={teams}
          account={form.account}
          {...common}
          onSubmit={(input) => {
            if (Object.keys(input).length === 0) return setForm(null);
            action.ask({
              title: 'Lưu thay đổi',
              message: `Lưu thay đổi cho ${who(form.account)}?${input.role || input.teamId ? ' Đổi vai trò hoặc team sẽ đăng xuất người này.' : ''}`,
              confirmLabel: 'Lưu',
              run: async () => {
                await apiClient.accounts.update(form.account.id, input);
                await done();
              },
            });
          }}
        />
      )}
      {form?.kind === 'password' && (
        <PasswordDialog
          account={form.account}
          {...common}
          onSubmit={(password) =>
            action.ask({
              title: 'Đặt mật khẩu',
              message: `Đặt mật khẩu mới cho ${who(form.account)}?`,
              confirmLabel: 'Đặt mật khẩu',
              run: async () => {
                await apiClient.accounts.setPassword(form.account.id, password);
                setForm(null);
              },
            })
          }
        />
      )}
      {form?.kind === 'transfer' && (
        <TransferDialog
          me={me}
          teams={teams}
          accounts={accounts}
          {...common}
          onSubmit={(input) => {
            const to = accounts.find((a) => a.id === input.toUserId);
            action.ask({
              title: 'Bàn giao Trưởng phòng',
              message: `Bàn giao vai trò Trưởng phòng cho ${to ? who(to) : ''}? Bạn trở thành ${ROLE_LABEL[input.newRole]} và cả hai bị đăng xuất ngay.`,
              confirmLabel: 'Bàn giao',
              danger: true,
              run: async () => {
                await apiClient.accounts.transferHead(input);
                await leave();
              },
            });
          }}
        />
      )}
      <ConfirmDialog {...action.dialogProps} />
    </>
  );
}
