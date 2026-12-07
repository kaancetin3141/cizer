// Temel 2B vektör matematiği (platformdan bağımsız)
export interface Vec2 {
  x: number;
  y: number;
}

export const v = (x: number, y: number): Vec2 => ({ x, y });
export const clone = (a: Vec2): Vec2 => ({ x: a.x, y: a.y });
export const add = (a: Vec2, b: Vec2): Vec2 => v(a.x + b.x, a.y + b.y);
export const sub = (a: Vec2, b: Vec2): Vec2 => v(a.x - b.x, a.y - b.y);
export const mul = (a: Vec2, s: number): Vec2 => v(a.x * s, a.y * s);
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;
export const len = (a: Vec2): number => Math.hypot(a.x, a.y);
export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const norm = (a: Vec2): Vec2 => {
  const l = Math.hypot(a.x, a.y);
  return l < 1e-12 ? v(0, 0) : v(a.x / l, a.y / l);
};
export const perp = (a: Vec2): Vec2 => v(-a.y, a.x); // 90 derece sola döndür
export const angleOf = (a: Vec2): number => Math.atan2(a.y, a.x);
export const fromAngle = (rad: number, r = 1): Vec2 => v(Math.cos(rad) * r, Math.sin(rad) * r);
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => v(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
export const eq = (a: Vec2, b: Vec2, eps = 1e-9): boolean => Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps;

export const TAU = Math.PI * 2;

/** Açıyı [0, 2pi) aralığına normalize eder */
export const angleNorm = (a: number): number => {
  const r = a % TAU;
  return r < 0 ? r + TAU : r;
};

/** Saat yönünün tersine (CCW) from -> to tarama açısı [0, 2pi) */
export const angleCCW = (from: number, to: number): number => angleNorm(to - from);

/** İki açı arasındaki en küçük işaretli fark (-pi..pi) */
export const angleDelta = (from: number, to: number): number => {
  let d = angleNorm(to - from);
  if (d > Math.PI) d -= TAU;
  return d;
};

/** p noktasını c merkez etrafında radyan döndürür */
export const rotAround = (p: Vec2, c: Vec2, rad: number): Vec2 => {
  const s = Math.sin(rad);
  const co = Math.cos(rad);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return v(c.x + dx * co - dy * s, c.y + dx * s + dy * co);
};

/** Doğrultma (ortho): p'yi base'e göre eksene hizalar */
export const orthoProject = (p: Vec2, base: Vec2): Vec2 => {
  const dx = Math.abs(p.x - base.x);
  const dy = Math.abs(p.y - base.y);
  return dx >= dy ? v(p.x, base.y) : v(base.x, p.y);
};

export const distToSegment = (p: Vec2, a: Vec2, b: Vec2): number => {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < 1e-12) return dist(p, a);
  let t = dot(sub(p, a), ab) / l2;
  t = Math.max(0, Math.min(1, t));
  return dist(p, add(a, mul(ab, t)));
};

export const pointOnSegment = (p: Vec2, a: Vec2, b: Vec2, t: number): Vec2 => add(a, mul(sub(b, a), t));
