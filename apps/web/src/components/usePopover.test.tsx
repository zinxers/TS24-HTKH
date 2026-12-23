import { fireEvent, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePopover } from './usePopover';

function Menu() {
  const { pos, container, triggerRef, menuRef, toggle } = usePopover(260);
  return (
    <>
      <button ref={triggerRef} onClick={toggle}>
        Mở
      </button>
      {pos &&
        createPortal(
          <div ref={menuRef} data-testid="menu" style={pos}>
            <button role="menuitem">Đăng xuất</button>
          </div>,
          container,
        )}
    </>
  );
}

/** Nút 224×52 tại `top`, menu cao 150, cửa sổ jsdom cao 768. */
function openAt(top: number) {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(150);
  vi.spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(12, top, 224, 52));
  fireEvent.click(screen.getByText('Mở'));
  return screen.getByTestId('menu');
}

afterEach(() => vi.restoreAllMocks());

describe('usePopover', () => {
  it('đủ chỗ: mở xuống dưới nút', () => {
    render(<Menu />);
    expect(openAt(100)).toHaveStyle({ top: '156px' });
  });

  it('nút ở đáy màn hình: mở lên trên nút', () => {
    render(<Menu />);
    expect(openAt(700)).toHaveStyle({ top: '546px' });
  });

  it('nút trong dialog modal: menu nằm trong dialog, không bị trơ', () => {
    render(
      <dialog open data-testid="dlg">
        <Menu />
      </dialog>,
    );
    expect(screen.getByTestId('dlg')).toContainElement(openAt(100));
  });

  it('ô nhập khác tự cuộn chữ: menu vẫn mở; khung chứa nút hoặc trang cuộn: đóng', () => {
    render(
      <>
        <input aria-label="Ô khác" />
        <div data-testid="khung">
          <Menu />
        </div>
      </>,
    );
    openAt(100);
    fireEvent.scroll(screen.getByLabelText('Ô khác'));
    expect(screen.getByTestId('menu')).toBeInTheDocument();
    fireEvent.scroll(screen.getByTestId('khung'));
    expect(screen.queryByTestId('menu')).toBeNull();
    openAt(100);
    fireEvent.scroll(document);
    expect(screen.queryByTestId('menu')).toBeNull();
  });

  it('ngoài dialog: menu gắn vào body', () => {
    render(<Menu />);
    expect(openAt(100).parentElement).toBe(document.body);
  });
});
