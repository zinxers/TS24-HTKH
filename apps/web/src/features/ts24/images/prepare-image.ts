import { TS24_IMAGE_MAX_SIDE } from '@ts24-htkh/shared';

/** Thu nhỏ giữ tỉ lệ để cạnh dài ≤ max; ảnh nhỏ giữ nguyên. */
export function fitSize(w: number, h: number, max: number): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * scale), h: Math.round(h * scale) };
}

/** Ảnh gửi đi luôn là JPEG nên đổi đuôi tên file theo. */
export const jpegName = (name: string) => name.replace(/\.[^.]*$/, '') + '.jpg';

/** Vẽ lại qua canvas (bỏ EXIF), cạnh dài ≤ TS24_IMAGE_MAX_SIDE, JPEG 0.85, trả base64 không có tiền tố data URL. */
export async function prepareImage(file: File): Promise<{ name: string; mimeType: 'image/jpeg'; base64: string }> {
  // from-image: theo hướng chụp trong EXIF, ảnh điện thoại không bị xoay.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { w, h } = fitSize(bitmap.width, bitmap.height, TS24_IMAGE_MAX_SIDE);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  // JPEG không có trong suốt: tô trắng để vùng trong suốt của PNG không thành đen.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  if (!blob) throw new Error('Không đọc được ảnh, hãy chọn ảnh khác');
  const dataUrl = await new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => fail(new Error('Không đọc được ảnh, hãy chọn ảnh khác'));
    reader.readAsDataURL(blob);
  });
  return { name: jpegName(file.name), mimeType: 'image/jpeg', base64: dataUrl.slice(dataUrl.indexOf(',') + 1) };
}
