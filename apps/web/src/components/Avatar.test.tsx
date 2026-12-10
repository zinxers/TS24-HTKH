import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithUser } from '../test/render-with-user';
import { Avatar, initials } from './Avatar';

const props = { userId: 'u1', fullName: 'Lê Văn Một', size: 36 } as const;
const img = (c: HTMLElement) => c.querySelector('img');

describe('initials', () => {
  it.each([
    ['Lê Văn Một', 'LM'],
    ['  Một ', 'M'],
    ['', ''],
  ])('%j → %j', (name, expected) => expect(initials(name)).toBe(expected));
});

describe('Avatar', () => {
  it('chưa có ảnh: chữ cái đầu, không có img', () => {
    const { container } = render(<Avatar {...props} avatarKey={null} />);
    expect(container).toHaveTextContent('LM');
    expect(img(container)).toBeNull();
  });

  it('có ảnh: img trang trí, đúng src', () => {
    const { container } = render(<Avatar {...props} avatarKey="k1" />);
    expect(img(container)).toHaveAttribute('src', '/api/v1/users/u1/avatar?v=k1');
    expect(img(container)).toHaveAttribute('alt', '');
  });

  it('ảnh của chính mình lấy theo phiên, dữ liệu màn hình có thể cũ', () => {
    const me = { id: 'u1', email: 'a@example.com', fullName: 'Lê Văn Một', role: 'staff', teamId: null, avatarKey: 'moi' } as const;
    const { container } = renderWithUser(<Avatar {...props} avatarKey="cu" />, me);
    expect(img(container)).toHaveAttribute('src', '/api/v1/users/u1/avatar?v=moi');
  });

  it('chính mình nhưng dữ liệu không có ảnh (đã rời team): không hiện ảnh theo phiên', () => {
    const me = { id: 'u1', email: 'a@example.com', fullName: 'Lê Văn Một', role: 'staff', teamId: null, avatarKey: 'moi' } as const;
    const { container } = renderWithUser(<Avatar {...props} avatarKey={null} />, me);
    expect(img(container)).toBeNull();
    expect(container).toHaveTextContent('LM');
  });

  it('người khác: theo dữ liệu màn hình', () => {
    const me = { id: 'toi', email: 'a@example.com', fullName: 'Tôi', role: 'staff', teamId: null, avatarKey: 'moi' } as const;
    const { container } = renderWithUser(<Avatar {...props} avatarKey="k1" />, me);
    expect(img(container)).toHaveAttribute('src', '/api/v1/users/u1/avatar?v=k1');
  });

  it('tải lười', () => {
    const { container } = render(<Avatar {...props} avatarKey="k1" />);
    expect(img(container)).toHaveAttribute('loading', 'lazy');
  });

  it('là trang trí: ẩn với trình đọc màn hình, nhận cỡ', () => {
    const { container } = render(<Avatar {...props} size={96} avatarKey="k1" />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.firstElementChild).toHaveClass('avatar', 's96');
  });

  it('ảnh lỗi: lùi về chữ cái đầu; khóa mới thì thử lại', () => {
    const { container, rerender } = render(<Avatar {...props} avatarKey="k1" />);
    fireEvent.error(img(container)!);
    expect(img(container)).toBeNull();
    expect(container).toHaveTextContent('LM');
    rerender(<Avatar {...props} avatarKey="k2" />);
    expect(img(container)).toHaveAttribute('src', '/api/v1/users/u1/avatar?v=k2');
  });

  it('ảnh lỗi: cùng ô đổi sang người khác thì thử lại', () => {
    const { container, rerender } = render(<Avatar {...props} avatarKey="k1" />);
    fireEvent.error(img(container)!);
    rerender(<Avatar {...props} userId="u2" avatarKey="k1" />);
    expect(img(container)).toHaveAttribute('src', '/api/v1/users/u2/avatar?v=k1');
  });
});
