import { AVATAR_MAX_BYTES } from '@ts24-htkh/shared';

const SIDE = 256;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const QUALITIES = [0.9, 0.7, 0.5];

/** Phần vuông lớn nhất ở giữa ảnh. */
export function cropSquare(w: number, h: number): { sx: number; sy: number; size: number } {
  const size = Math.min(w, h);
  return { sx: (w - size) / 2, sy: (h - size) / 2, size };
}

/** Cắt vuông giữa, thu về 256×256 JPEG tối đa 100 KB; vẽ lại qua canvas nên bỏ EXIF (vị trí chụp). Lỗi mang thông báo tiếng Việt. */
export async function resizeAvatar(file: File): Promise<Blob> {
  if (file.size > MAX_FILE_BYTES) throw new Error('Ảnh tối đa 10 MB');
  const blob = await toJpeg(file).catch(() => null);
  if (!blob) throw new Error('Không đọc được ảnh, hãy chọn ảnh khác');
  return blob;
}

async function toJpeg(file: File): Promise<Blob | null> {
  // from-image: theo hướng chụp trong EXIF, ảnh điện thoại không bị xoay.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const ctx = canvas.getContext('2d')!;
  // JPEG không có trong suốt: tô trắng để vùng trong suốt của PNG không thành đen.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, SIDE, SIDE);
  ctx.imageSmoothingQuality = 'high';
  const { sx, sy, size } = cropSquare(bitmap.width, bitmap.height);
  ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, SIDE, SIDE);
  bitmap.close();
  for (const quality of QUALITIES) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (blob && blob.size <= AVATAR_MAX_BYTES) return blob;
  }
  return null;
}
