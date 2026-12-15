const MAX = 6; // độ nghiêng tối đa mỗi trục, đo từ mẫu glassy login v3

/** Góc nghiêng 3D của thẻ theo vị trí con trỏ: thẻ ngả về phía con trỏ, giữa thẻ thì phẳng. */
export function tiltFor(x: number, y: number, r: { left: number; top: number; width: number; height: number }) {
  const clamp = (v: number) => Math.max(-0.5, Math.min(0.5, v));
  const px = clamp((x - r.left) / r.width - 0.5);
  const py = clamp((y - r.top) / r.height - 0.5);
  return { rx: Math.round(-py * 2 * MAX * 100) / 100 || 0, ry: Math.round(px * 2 * MAX * 100) / 100 || 0 };
}
