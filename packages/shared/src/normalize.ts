/**
 * Chuẩn hóa Unicode cho chữ người dùng nhập. Giữ tối đa 30 dấu ghép liền nhau (mức Stream-Safe của Unicode, UAX #15):
 * normalize() phải sắp lại cả chuỗi dấu liền nhau nên chậm rất nhanh khi chuỗi đó dài. Chữ thật không bao giờ tới mức này.
 */
export function normalizeText(s: string, form: 'NFC' | 'NFD'): string {
  return s.replace(/(\p{M}{30})\p{M}+/gu, '$1').normalize(form);
}
