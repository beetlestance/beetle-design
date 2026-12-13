/* The sample's made-up product, "Mossy", a small task list: two skins and the parts its screens
   share (sidebar, phone bars, buttons, pills, toggles). Every shape is drawn here; nothing is copied. */
import { Canvas, textWidth, type Rgb } from './canvas.js';

export type Skin = 'light' | 'dark';
export type Viewport = 'desktop' | 'phone';

export interface Palette {
  bg: Rgb;
  surface: Rgb;
  ink: Rgb;
  muted: Rgb;
  faint: Rgb;
  line: Rgb;
  accent: Rgb;
  onAccent: Rgb;
  /** Tag text that is too pale on light surfaces: the sample's one contrast finding. */
  paleTag: Rgb;
}

export const palettes: Record<Skin, Palette> = {
  light: {
    bg: [246, 244, 239],
    surface: [255, 255, 255],
    ink: [31, 35, 40],
    muted: [120, 126, 134],
    faint: [236, 233, 226],
    line: [225, 221, 212],
    accent: [47, 111, 94],
    onAccent: [255, 255, 255],
    paleTag: [196, 200, 190],
  },
  dark: {
    bg: [21, 23, 26],
    surface: [30, 33, 38],
    ink: [232, 230, 225],
    muted: [140, 146, 154],
    faint: [40, 44, 50],
    line: [48, 52, 58],
    accent: [95, 179, 154],
    onAccent: [16, 32, 28],
    paleTag: [150, 200, 180],
  },
};

export const sizes: Record<Viewport, { width: number; height: number }> = {
  desktop: { width: 1280, height: 800 },
  phone: { width: 390, height: 844 },
};

export const sidebarWidth = 232;

export function blank(skin: Skin, viewport: Viewport): { c: Canvas; p: Palette } {
  const p = palettes[skin];
  return { c: new Canvas(sizes[viewport].width, sizes[viewport].height, p.bg), p };
}

/** The product mark: a rounded square with a leaf-like dot. */
export function mark(c: Canvas, p: Palette, x: number, y: number, size: number) {
  c.round({ x: x, y: y, w: size, h: size }, Math.round(size / 4), p.accent);
  c.circle(x + size / 2, y + size / 2, Math.round(size / 4), p.onAccent);
  c.circle(x + size / 2 + size / 8, y + size / 2 - size / 8, Math.round(size / 8), p.accent);
}

export interface Button {
  x: number;
  y: number;
  w: number;
  label: string;
  radius?: number;
  quiet?: boolean;
}

export function button(c: Canvas, p: Palette, b: Button) {
  const h = 40;
  const fill = b.quiet ? p.faint : p.accent;
  c.round({ x: b.x, y: b.y, w: b.w, h: h }, b.radius ?? 8, fill);
  const ink = b.quiet ? p.ink : p.onAccent;
  c.text(b.x + Math.round((b.w - textWidth(b.label, 2)) / 2), b.y + 13, b.label, 2, ink);
}

/** A small rounded label; returns its width. */
export function pill(c: Canvas, x: number, y: number, label: string, colors: { fill: Rgb; ink: Rgb }) {
  const w = textWidth(label, 1) + 16;
  c.round({ x: x, y: y, w: w, h: 18 }, 9, colors.fill);
  c.text(x + 8, y + 6, label, 1, colors.ink);
  return w;
}

export function toggle(c: Canvas, p: Palette, x: number, y: number, on: boolean) {
  c.round({ x: x, y: y, w: 44, h: 24 }, 12, on ? p.accent : p.line);
  c.circle(on ? x + 32 : x + 12, y + 12, 9, on ? p.onAccent : p.surface);
}

export function checkbox(c: Canvas, p: Palette, cx: number, cy: number, done: boolean) {
  c.circle(cx, cy, 10, done ? p.accent : p.muted);
  if (!done) c.circle(cx, cy, 8, p.surface);
  else c.circle(cx, cy, 4, p.onAccent);
}

/** A text field with its label above it. */
export function field(c: Canvas, p: Palette, at: { x: number; y: number; w: number }, label: string) {
  c.text(at.x, at.y, label, 2, p.muted);
  c.outline({ x: at.x, y: at.y + 22, w: at.w, h: 44 }, 8, { line: p.line, fill: p.surface });
}

const navItems = ['Inbox', 'Today', 'Projects', 'Settings'] as const;
export type Nav = (typeof navItems)[number];

export function sidebar(c: Canvas, p: Palette, active: Nav) {
  c.rect({ x: 0, y: 0, w: sidebarWidth, h: c.height }, p.surface);
  c.rect({ x: sidebarWidth - 1, y: 0, w: 1, h: c.height }, p.line);
  mark(c, p, 24, 24, 28);
  c.text(64, 32, 'Mossy', 2, p.ink);
  navItems.forEach((item, n) => {
    const y = 96 + n * 44;
    if (item === active) c.round({ x: 12, y: y, w: sidebarWidth - 24, h: 36 }, 8, p.faint);
    c.circle(36, y + 18, 5, item === active ? p.accent : p.muted);
    c.text(52, y + 11, item, 2, item === active ? p.ink : p.muted);
  });
  c.circle(40, c.height - 40, 14, p.faint);
  c.lines(64, c.height - 44, [96], p.line);
}

/** Phone: the title row at the top and four tabs at the bottom. */
export function phoneBars(c: Canvas, p: Palette, title: string, active: Nav) {
  c.text(20, 64, title, 3, p.ink);
  c.circle(c.width - 36, 74, 16, p.faint);
  const top = c.height - 76;
  c.rect({ x: 0, y: top, w: c.width, h: 76 }, p.surface);
  c.rect({ x: 0, y: top, w: c.width, h: 1 }, p.line);
  navItems.forEach((item, n) => {
    const cx = Math.round((c.width / 4) * (n + 0.5));
    c.circle(cx, top + 24, 7, item === active ? p.accent : p.muted);
    c.text(cx - Math.round(textWidth(item, 1) / 2), top + 42, item, 1, item === active ? p.ink : p.muted);
  });
}
