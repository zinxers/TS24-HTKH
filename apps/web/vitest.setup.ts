import '@testing-library/jest-dom/vitest';

// jsdom chưa cài showModal/close của <dialog>; test môi trường node không có HTMLDialogElement.
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
}

// jsdom không có matchMedia; MotionConfig và ngăn kéo cần.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

// jsdom không có scrollIntoView; dock tab con cuộn tab đang chọn vào khung.
if (typeof Element !== 'undefined') {
  Element.prototype.scrollIntoView ??= () => {};
}
