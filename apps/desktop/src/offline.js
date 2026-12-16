const button = document.getElementById('retry');
const label = document.getElementById('retry-label');

button.addEventListener('click', async () => {
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  label.textContent = 'Đang thử…';
  let up = false;
  try {
    up = await window.__TAURI_INTERNALS__.invoke('retry');
  } catch {
    up = false;
  }
  // Lên thì Rust đã chuyển cửa sổ sang web; còn lại cho bấm lại.
  if (!up) {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    label.textContent = 'Thử lại';
  }
});
