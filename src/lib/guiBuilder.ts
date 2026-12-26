// Model data + geometri GUI Builder.
//
// Satu pohon elemen jadi sumber kebenaran tunggal: canvas merender dari
// state ini, dan export .rbxmx (PR berikutnya) akan membaca pohon yang
// sama persis — tidak ada representasi kedua yang bisa drift. Struktur
// parent-child dipertahankan apa adanya supaya hasil export nanti bisa
// di-drag ke StarterGui, atau dibungkus Model biar rapi (wrapInModel).
//
// Semua fungsi di file ini murni (tidak menyentuh DOM/localStorage) dan
// immutable: operasi pohon mengembalikan array baru, input tidak diubah.

export type GuiClassName =
  | "Frame"
  | "TextLabel"
  | "TextButton"
  | "ImageLabel"
  | "ImageButton"
  | "ScrollingFrame";

export const GUI_CLASS_NAMES: GuiClassName[] = [
  "Frame",
  "TextLabel",
  "TextButton",
  "ImageLabel",
  "ImageButton",
  "ScrollingFrame",
];

export interface UDim {
  scale: number;
  offset: number;
}

export interface UDim2 {
  x: UDim;
  y: UDim;
}

export interface AnchorPoint {
  x: number;
  y: number;
}

/** Rect absolut dalam pixel canvas logis (kiri-atas + ukuran). */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type TextXAlignment = "Left" | "Center" | "Right";
export type TextYAlignment = "Top" | "Center" | "Bottom";
export type ImageScaleType = "Stretch" | "Slice" | "Tile" | "Fit" | "Crop";

/** Modifier = instance anak di Roblox (UICorner/UIStroke/UIPadding). */
export interface GuiModifiers {
  /** UICorner CornerRadius (UDim). null = tidak ada UICorner. */
  cornerRadius: UDim | null;
  /** UIStroke. null = tidak ada UIStroke. */
  stroke: { color: string; thickness: number; transparency: number } | null;
  /** UIPadding (offset pixel tiap sisi). null = tidak ada UIPadding. */
  padding: { top: number; bottom: number; left: number; right: number } | null;
}

export interface GuiElement {
  id: string;
  className: GuiClassName;
  name: string;
  position: UDim2;
  size: UDim2;
  anchorPoint: AnchorPoint;
  rotation: number;
  zIndex: number;
  /** Properti Visible Roblox (ikut diexport). */
  visible: boolean;
  /** Sembunyi hanya di editor, tidak mengubah Visible. */
  editorHidden: boolean;
  /** Kunci hanya di editor: tidak bisa digeser/dihapus dari canvas. */
  editorLocked: boolean;
  backgroundColor: string; // hex "#rrggbb" -> Color3 saat export
  backgroundTransparency: number; // 0..1
  borderSizePixel: number;
  // Teks (TextLabel/TextButton)
  text: string;
  font: string;
  textSize: number;
  textScaled: boolean;
  textColor: string;
  textXAlignment: TextXAlignment;
  textYAlignment: TextYAlignment;
  textWrapped: boolean;
  richText: boolean;
  // Gambar (ImageLabel/ImageButton)
  image: string; // "rbxassetid://123" atau kosong
  imageColor: string;
  imageTransparency: number;
  scaleType: ImageScaleType;
  // ScrollingFrame
  canvasSize: UDim2;
  scrollBarThickness: number;
  // Pengaturan khusus per class (properti Roblox asli, siap export nanti)
  /** Frame/ScrollingFrame: anak yang keluar kotak dipotong. */
  clipsDescendants: boolean;
  /** TextButton/ImageButton: warna berubah saat hover/tekan. */
  autoButtonColor: boolean;
  /** TextButton/ImageButton: tombol aktif menerima input di game. */
  active: boolean;
  modifiers: GuiModifiers;
  children: GuiElement[];
}

export interface ScreenGuiRoot {
  name: string;
  ignoreGuiInset: boolean;
  displayOrder: number;
  resetOnSpawn: boolean;
  children: GuiElement[];
}

export interface GuiProject {
  version: 1;
  root: ScreenGuiRoot;
  /** Opsi export nanti: bungkus ScreenGui dalam Model biar rapi. */
  wrapInModel: boolean;
}

/** Ukuran canvas logis fondasi. Preview device menyusul di PR berikutnya. */
export const LOGICAL_CANVAS = { width: 1280, height: 720 } as const;

export const ROBLOX_FONTS = [
  "GothamBold",
  "Gotham",
  "GothamBlack",
  "ArialBold",
  "Arial",
  "SourceSansBold",
  "SourceSans",
  "Fantasy",
  "SciFi",
  "Arcade",
  "Cartoon",
  "Code",
] as const;

let idCounter = 0;
export function createElementId(): string {
  idCounter += 1;
  return `el-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.floor(
    Math.random() * 0xffffff,
  ).toString(36)}`;
}

const udim = (scale: number, offset: number): UDim => ({ scale, offset });
export const udim2 = (
  xScale: number,
  xOffset: number,
  yScale: number,
  yOffset: number,
): UDim2 => ({ x: udim(xScale, xOffset), y: udim(yScale, yOffset) });

const CLASS_DEFAULTS: Record<
  GuiClassName,
  { name: string; size: UDim2; backgroundColor: string; text: string }
> = {
  Frame: { name: "Frame", size: udim2(0, 240, 0, 160), backgroundColor: "#38bdf8", text: "" },
  TextLabel: { name: "TextLabel", size: udim2(0, 220, 0, 44), backgroundColor: "#fffdf8", text: "Teks label" },
  TextButton: { name: "TextButton", size: udim2(0, 200, 0, 56), backgroundColor: "#171717", text: "Tombol" },
  ImageLabel: { name: "ImageLabel", size: udim2(0, 160, 0, 160), backgroundColor: "#e8e2d4", text: "" },
  ImageButton: { name: "ImageButton", size: udim2(0, 120, 0, 120), backgroundColor: "#e8e2d4", text: "" },
  ScrollingFrame: { name: "ScrollingFrame", size: udim2(0, 280, 0, 320), backgroundColor: "#fffdf8", text: "" },
};

export function createElement(
  className: GuiClassName,
  overrides: Partial<GuiElement> = {},
): GuiElement {
  const defaults = CLASS_DEFAULTS[className];
  const isText = className === "TextLabel" || className === "TextButton";
  return {
    id: createElementId(),
    className,
    name: defaults.name,
    position: udim2(0.5, 0, 0.5, 0),
    size: defaults.size,
    anchorPoint: { x: 0.5, y: 0.5 },
    rotation: 0,
    zIndex: 1,
    visible: true,
    editorHidden: false,
    editorLocked: false,
    backgroundColor: defaults.backgroundColor,
    backgroundTransparency: isText && className === "TextLabel" ? 1 : 0,
    borderSizePixel: 0,
    text: defaults.text,
    font: "GothamBold",
    textSize: 20,
    textScaled: false,
    textColor: className === "TextButton" ? "#faf6ee" : "#171717",
    textXAlignment: "Center",
    textYAlignment: "Center",
    textWrapped: true,
    richText: false,
    image: "",
    imageColor: "#ffffff",
    imageTransparency: 0,
    scaleType: "Stretch",
    canvasSize: udim2(0, 0, 2, 0),
    scrollBarThickness: 8,
    clipsDescendants: false,
    autoButtonColor: true,
    active: true,
    modifiers: { cornerRadius: null, stroke: null, padding: null },
    children: [],
    ...overrides,
  };
}

export function createBlankProject(): GuiProject {
  return {
    version: 1,
    wrapInModel: false,
    root: {
      name: "ScreenGui",
      ignoreGuiInset: false,
      displayOrder: 0,
      resetOnSpawn: true,
      children: [],
    },
  };
}

/** Template HUD dasar: health bar kiri-bawah + tombol kanan-bawah. */
export function createHudTemplate(): GuiProject {
  const healthFill = createElement("Frame", {
    name: "HealthFill",
    position: udim2(0, 4, 0, 4),
    size: udim2(0.72, -8, 1, -8),
    anchorPoint: { x: 0, y: 0 },
    backgroundColor: "#4ade80",
    modifiers: { cornerRadius: udim(0, 8), stroke: null, padding: null },
  });
  const healthText = createElement("TextLabel", {
    name: "HealthText",
    position: udim2(0.5, 0, 0.5, 0),
    size: udim2(1, 0, 1, 0),
    anchorPoint: { x: 0.5, y: 0.5 },
    backgroundTransparency: 1,
    text: "HP 72 / 100",
    textSize: 16,
    textColor: "#171717",
    zIndex: 2,
  });
  const healthBar = createElement("Frame", {
    name: "HealthBar",
    position: udim2(0, 24, 1, -24),
    size: udim2(0, 320, 0, 36),
    anchorPoint: { x: 0, y: 1 },
    backgroundColor: "#171717",
    modifiers: {
      cornerRadius: udim(0, 10),
      stroke: { color: "#171717", thickness: 2, transparency: 0 },
      padding: null,
    },
    children: [healthFill, healthText],
  });
  const coinLabel = createElement("TextLabel", {
    name: "CoinLabel",
    position: udim2(0, 24, 0, 24),
    size: udim2(0, 200, 0, 40),
    anchorPoint: { x: 0, y: 0 },
    backgroundColor: "#171717",
    backgroundTransparency: 0.15,
    text: "🪙 1.250",
    textSize: 20,
    textColor: "#faf6ee",
    textXAlignment: "Left",
    modifiers: {
      cornerRadius: udim(0, 10),
      stroke: null,
      padding: { top: 0, bottom: 0, left: 14, right: 14 },
    },
  });
  const jumpButton = createElement("TextButton", {
    name: "JumpButton",
    position: udim2(1, -24, 1, -24),
    size: udim2(0, 96, 0, 96),
    anchorPoint: { x: 1, y: 1 },
    backgroundColor: "#38bdf8",
    text: "LOMPAT",
    textSize: 18,
    textColor: "#171717",
    modifiers: {
      cornerRadius: udim(0.5, 0),
      stroke: { color: "#171717", thickness: 3, transparency: 0 },
      padding: null,
    },
  });
  const menuButton = createElement("TextButton", {
    name: "MenuButton",
    position: udim2(1, -24, 0, 24),
    size: udim2(0, 120, 0, 44),
    anchorPoint: { x: 1, y: 0 },
    backgroundColor: "#fffdf8",
    text: "MENU",
    textSize: 18,
    textColor: "#171717",
    modifiers: {
      cornerRadius: udim(0, 10),
      stroke: { color: "#171717", thickness: 2, transparency: 0 },
      padding: null,
    },
  });
  const project = createBlankProject();
  project.root.children = [healthBar, coinLabel, jumpButton, menuButton];
  return project;
}

// ---------------------------------------------------------------------------
// Geometri: rect absolut <-> UDim2 terhadap parent + AnchorPoint.
//
// Rumus Roblox: ukuran = size.scale * ukuranParent + size.offset;
// titik anchor elemen ditaruh di position.scale * ukuranParent +
// position.offset (relatif kiri-atas parent), lalu kiri-atas rect =
// titik itu dikurangi anchor * ukuran elemen.
// ---------------------------------------------------------------------------

export function udim2ToRect(
  position: UDim2,
  size: UDim2,
  anchor: AnchorPoint,
  parent: Rect,
): Rect {
  const width = size.x.scale * parent.width + size.x.offset;
  const height = size.y.scale * parent.height + size.y.offset;
  const anchorX = parent.x + position.x.scale * parent.width + position.x.offset;
  const anchorY = parent.y + position.y.scale * parent.height + position.y.offset;
  return {
    x: anchorX - anchor.x * width,
    y: anchorY - anchor.y * height,
    width,
    height,
  };
}

/**
 * Rect -> UDim2. Kalau `base` diberikan (drag/resize), scale lama
 * dipertahankan dan hanya offset yang berubah, supaya elemen yang
 * dipasang pakai scale (mis. nempel kanan bawah) tidak kehilangan
 * perilaku responsifnya gara-gara digeser sekali. Tanpa base, hasilnya
 * murni scale (offset 0).
 */
export function rectToUDim2(
  rect: Rect,
  parent: Rect,
  anchor: AnchorPoint,
  base?: { position: UDim2; size: UDim2 },
): { position: UDim2; size: UDim2 } {
  const sizeScaleX = base ? base.size.x.scale : parent.width === 0 ? 0 : rect.width / parent.width;
  const sizeScaleY = base ? base.size.y.scale : parent.height === 0 ? 0 : rect.height / parent.height;
  const posScaleX = base
    ? base.position.x.scale
    : parent.width === 0
      ? 0
      : (rect.x - parent.x + anchor.x * rect.width) / parent.width;
  const posScaleY = base
    ? base.position.y.scale
    : parent.height === 0
      ? 0
      : (rect.y - parent.y + anchor.y * rect.height) / parent.height;
  return {
    size: {
      x: udim(sizeScaleX, rect.width - sizeScaleX * parent.width),
      y: udim(sizeScaleY, rect.height - sizeScaleY * parent.height),
    },
    position: {
      x: udim(posScaleX, rect.x - parent.x + anchor.x * rect.width - posScaleX * parent.width),
      y: udim(posScaleY, rect.y - parent.y + anchor.y * rect.height - posScaleY * parent.height),
    },
  };
}

/** Rect absolut semua elemen (nested), kunci = id. Rotasi tidak dihitung. */
export function absoluteRects(
  children: GuiElement[],
  rootRect: Rect,
): Map<string, Rect> {
  const rects = new Map<string, Rect>();
  const walk = (elements: GuiElement[], parent: Rect) => {
    for (const element of elements) {
      const rect = udim2ToRect(element.position, element.size, element.anchorPoint, parent);
      rects.set(element.id, rect);
      walk(element.children, rect);
    }
  };
  walk(children, rootRect);
  return rects;
}

export interface SnapResult {
  rect: Rect;
  /** Garis bantu vertikal (x) / horizontal (y) yang sedang aktif. */
  guideX: number | null;
  guideY: number | null;
}

/**
 * Snap rect yang sedang digeser: tepi kiri/tengah/kanan (dan atas/
 * tengah/bawah) dicocokkan ke target (tepi/tengah parent + sibling),
 * kalau tidak ada yang dekat baru snap ke grid. Threshold dalam pixel
 * canvas logis.
 */
export function snapRect(
  rect: Rect,
  targetsX: number[],
  targetsY: number[],
  grid: number,
  threshold: number,
): SnapResult {
  const snapAxis = (
    start: number,
    length: number,
    targets: number[],
  ): { start: number; guide: number | null } => {
    const probes = [start, start + length / 2, start + length];
    let best: { delta: number; guide: number } | null = null;
    for (const probe of probes) {
      for (const target of targets) {
        const delta = target - probe;
        if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) {
          best = { delta, guide: target };
        }
      }
    }
    if (best) return { start: start + best.delta, guide: best.guide };
    if (grid > 0) {
      const snapped = Math.round(start / grid) * grid;
      if (Math.abs(snapped - start) <= threshold) return { start: snapped, guide: null };
    }
    return { start, guide: null };
  };
  const x = snapAxis(rect.x, rect.width, targetsX);
  const y = snapAxis(rect.y, rect.height, targetsY);
  return {
    rect: { ...rect, x: x.start, y: y.start },
    guideX: x.guide,
    guideY: y.guide,
  };
}

// ---------------------------------------------------------------------------
// Operasi pohon (immutable).
// ---------------------------------------------------------------------------

export interface FoundElement {
  element: GuiElement;
  /** null = anak langsung ScreenGui root. */
  parentId: string | null;
  index: number;
  siblings: GuiElement[];
}

export function findElement(children: GuiElement[], id: string): FoundElement | null {
  const walk = (
    elements: GuiElement[],
    parentId: string | null,
  ): FoundElement | null => {
    for (let i = 0; i < elements.length; i += 1) {
      const element = elements[i];
      if (element.id === id) return { element, parentId, index: i, siblings: elements };
      const found = walk(element.children, element.id);
      if (found) return found;
    }
    return null;
  };
  return walk(children, null);
}

export function isDescendantOf(
  children: GuiElement[],
  ancestorId: string,
  candidateId: string,
): boolean {
  const ancestor = findElement(children, ancestorId);
  if (!ancestor) return false;
  return findElement(ancestor.element.children, candidateId) !== null;
}

export function updateElement(
  children: GuiElement[],
  id: string,
  patch: Partial<GuiElement>,
): GuiElement[] {
  return children.map((element) => {
    if (element.id === id) return { ...element, ...patch, id: element.id };
    if (element.children.length === 0) return element;
    const nextChildren = updateElement(element.children, id, patch);
    return nextChildren === element.children
      ? element
      : { ...element, children: nextChildren };
  });
}

/** Tambah elemen sebagai anak parentId (null = root). Parent tak ketemu = tidak berubah. */
export function addElement(
  children: GuiElement[],
  parentId: string | null,
  element: GuiElement,
): GuiElement[] {
  if (parentId === null) return [...children, element];
  let added = false;
  const walk = (elements: GuiElement[]): GuiElement[] =>
    elements.map((el) => {
      if (el.id === parentId) {
        added = true;
        return { ...el, children: [...el.children, element] };
      }
      return el.children.length ? { ...el, children: walk(el.children) } : el;
    });
  const next = walk(children);
  return added ? next : children;
}

/** Hapus elemen (beserta subtree-nya). Id turunan dari id lain ikut terhapus. */
export function removeElements(children: GuiElement[], ids: string[]): GuiElement[] {
  const idSet = new Set(ids);
  const walk = (elements: GuiElement[]): GuiElement[] =>
    elements
      .filter((el) => !idSet.has(el.id))
      .map((el) => (el.children.length ? { ...el, children: walk(el.children) } : el));
  return walk(children);
}

export function cloneWithNewIds(element: GuiElement): GuiElement {
  return {
    ...element,
    id: createElementId(),
    position: {
      x: { ...element.position.x },
      y: { ...element.position.y },
    },
    size: { x: { ...element.size.x }, y: { ...element.size.y } },
    anchorPoint: { ...element.anchorPoint },
    canvasSize: {
      x: { ...element.canvasSize.x },
      y: { ...element.canvasSize.y },
    },
    modifiers: {
      cornerRadius: element.modifiers.cornerRadius
        ? { ...element.modifiers.cornerRadius }
        : null,
      stroke: element.modifiers.stroke ? { ...element.modifiers.stroke } : null,
      padding: element.modifiers.padding ? { ...element.modifiers.padding } : null,
    },
    children: element.children.map(cloneWithNewIds),
  };
}

/**
 * Duplikat elemen terpilih di parent yang sama, digeser offset pixel.
 * Mengembalikan pohon baru + id hasil duplikat (buat seleksi baru).
 */
export function duplicateElements(
  children: GuiElement[],
  ids: string[],
  offset = 16,
): { children: GuiElement[]; newIds: string[] } {
  const idSet = new Set(ids);
  const newIds: string[] = [];
  const walk = (elements: GuiElement[]): GuiElement[] => {
    const next: GuiElement[] = [];
    for (const el of elements) {
      const withChildren = el.children.length
        ? { ...el, children: walk(el.children) }
        : el;
      next.push(withChildren);
      if (idSet.has(el.id)) {
        const copy = cloneWithNewIds(el);
        copy.position = {
          x: udim(copy.position.x.scale, copy.position.x.offset + offset),
          y: udim(copy.position.y.scale, copy.position.y.offset + offset),
        };
        copy.name = uniqueNameAmong(
          [...elements.map((sibling) => sibling.name), ...next.map((sibling) => sibling.name)],
          `${el.name} Copy`,
        );
        newIds.push(copy.id);
        next.push(copy);
      }
    }
    return next;
  };
  return { children: walk(children), newIds };
}

/** Geser urutan sibling (arah -1 = lebih awal/bawah, +1 = lebih akhir/atas). */
export function reorderElement(
  children: GuiElement[],
  id: string,
  direction: -1 | 1,
): GuiElement[] {
  const walk = (elements: GuiElement[]): GuiElement[] => {
    const index = elements.findIndex((el) => el.id === id);
    if (index >= 0) {
      const target = index + direction;
      if (target < 0 || target >= elements.length) return elements;
      const next = [...elements];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    }
    return elements.map((el) =>
      el.children.length ? { ...el, children: walk(el.children) } : el,
    );
  };
  return walk(children);
}

/**
 * Pindah elemen ke parent baru (null = root), opsional di index tertentu.
 * Mengembalikan null kalau tidak valid: elemen/parent tidak ketemu, atau
 * parent tujuan adalah elemen itu sendiri / turunannya (siklus).
 */
export function reparentElement(
  children: GuiElement[],
  id: string,
  newParentId: string | null,
  index?: number,
): GuiElement[] | null {
  const found = findElement(children, id);
  if (!found) return null;
  if (newParentId !== null) {
    if (newParentId === id) return null;
    if (!findElement(children, newParentId)) return null;
    if (isDescendantOf(children, id, newParentId)) return null;
  }
  const without = removeElements(children, [id]);
  if (newParentId === null) {
    const next = [...without];
    const at = index === undefined ? next.length : Math.max(0, Math.min(index, next.length));
    next.splice(at, 0, found.element);
    return next;
  }
  let inserted = false;
  const walk = (elements: GuiElement[]): GuiElement[] =>
    elements.map((el) => {
      if (el.id === newParentId) {
        inserted = true;
        const kids = [...el.children];
        const at = index === undefined ? kids.length : Math.max(0, Math.min(index, kids.length));
        kids.splice(at, 0, found.element);
        return { ...el, children: kids };
      }
      return el.children.length ? { ...el, children: walk(el.children) } : el;
    });
  const next = walk(without);
  return inserted ? next : null;
}

/** Nama unik dari daftar nama yang sudah dipakai: Frame, Frame2, Frame3, ... */
export function uniqueNameAmong(existingNames: string[], desired: string): string {
  const taken = new Set(existingNames);
  if (!taken.has(desired)) return desired;
  let suffix = 2;
  while (taken.has(`${desired}${suffix}`)) suffix += 1;
  return `${desired}${suffix}`;
}

/** Semua nama elemen di pohon (buat cek duplikat + nama unik elemen baru). */
export function collectElementNames(children: GuiElement[]): string[] {
  return children.flatMap((el) => [el.name, ...collectElementNames(el.children)]);
}

/** Nama unik buat elemen baru di pohon ini. */
export function uniqueElementName(children: GuiElement[], desired: string): string {
  return uniqueNameAmong(collectElementNames(children), desired);
}

/** Berapa elemen lain yang memakai nama yang sama (Roblox membolehkan, script susah). */
export function countDuplicateNames(
  children: GuiElement[],
  name: string,
  excludeId: string,
): number {
  let count = 0;
  const walk = (elements: GuiElement[]) => {
    for (const el of elements) {
      if (el.id !== excludeId && el.name === name) count += 1;
      walk(el.children);
    }
  };
  walk(children);
  return count;
}

export function countElements(children: GuiElement[]): number {
  return children.reduce((total, el) => total + 1 + countElements(el.children), 0);
}

// ---------------------------------------------------------------------------
// Sanitasi project dari localStorage (data lama/rusak tidak boleh bikin
// editor crash; yang tidak valid dibuang ke default).
// ---------------------------------------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const num = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const str = (value: unknown, fallback: string): string =>
  typeof value === "string" ? value : fallback;

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

function sanitizeUDim(value: unknown, fallback: UDim): UDim {
  if (!isRecord(value)) return { ...fallback };
  return { scale: num(value.scale, fallback.scale), offset: num(value.offset, fallback.offset) };
}

function sanitizeUDim2(value: unknown, fallback: UDim2): UDim2 {
  if (!isRecord(value)) return { x: { ...fallback.x }, y: { ...fallback.y } };
  return { x: sanitizeUDim(value.x, fallback.x), y: sanitizeUDim(value.y, fallback.y) };
}

function sanitizeElement(value: unknown, depth: number): GuiElement | null {
  if (!isRecord(value) || depth > 24) return null;
  const className = GUI_CLASS_NAMES.includes(value.className as GuiClassName)
    ? (value.className as GuiClassName)
    : "Frame";
  const base = createElement(className);
  const modifiers = isRecord(value.modifiers) ? value.modifiers : {};
  const stroke = isRecord(modifiers.stroke) ? modifiers.stroke : null;
  const padding = isRecord(modifiers.padding) ? modifiers.padding : null;
  const children = Array.isArray(value.children)
    ? value.children
        .map((child) => sanitizeElement(child, depth + 1))
        .filter((child): child is GuiElement => child !== null)
    : [];
  return {
    ...base,
    id: str(value.id, base.id) || base.id,
    name: str(value.name, base.name),
    position: sanitizeUDim2(value.position, base.position),
    size: sanitizeUDim2(value.size, base.size),
    anchorPoint: isRecord(value.anchorPoint)
      ? { x: num(value.anchorPoint.x, 0), y: num(value.anchorPoint.y, 0) }
      : base.anchorPoint,
    rotation: num(value.rotation, 0),
    zIndex: num(value.zIndex, 1),
    visible: bool(value.visible, true),
    editorHidden: bool(value.editorHidden, false),
    editorLocked: bool(value.editorLocked, false),
    backgroundColor: str(value.backgroundColor, base.backgroundColor),
    backgroundTransparency: num(value.backgroundTransparency, base.backgroundTransparency),
    borderSizePixel: num(value.borderSizePixel, 0),
    text: str(value.text, base.text),
    font: str(value.font, base.font),
    textSize: num(value.textSize, base.textSize),
    textScaled: bool(value.textScaled, false),
    textColor: str(value.textColor, base.textColor),
    textXAlignment: (["Left", "Center", "Right"].includes(value.textXAlignment as string)
      ? value.textXAlignment
      : base.textXAlignment) as TextXAlignment,
    textYAlignment: (["Top", "Center", "Bottom"].includes(value.textYAlignment as string)
      ? value.textYAlignment
      : base.textYAlignment) as TextYAlignment,
    textWrapped: bool(value.textWrapped, true),
    richText: bool(value.richText, false),
    image: str(value.image, ""),
    imageColor: str(value.imageColor, "#ffffff"),
    imageTransparency: num(value.imageTransparency, 0),
    scaleType: (["Stretch", "Slice", "Tile", "Fit", "Crop"].includes(value.scaleType as string)
      ? value.scaleType
      : "Stretch") as ImageScaleType,
    canvasSize: sanitizeUDim2(value.canvasSize, base.canvasSize),
    scrollBarThickness: num(value.scrollBarThickness, 8),
    clipsDescendants: bool(value.clipsDescendants, base.clipsDescendants),
    autoButtonColor: bool(value.autoButtonColor, base.autoButtonColor),
    active: bool(value.active, base.active),
    modifiers: {
      cornerRadius: modifiers.cornerRadius
        ? sanitizeUDim(modifiers.cornerRadius, udim(0, 8))
        : null,
      stroke: stroke
        ? {
            color: str(stroke.color, "#171717"),
            thickness: num(stroke.thickness, 2),
            transparency: num(stroke.transparency, 0),
          }
        : null,
      padding: padding
        ? {
            top: num(padding.top, 0),
            bottom: num(padding.bottom, 0),
            left: num(padding.left, 0),
            right: num(padding.right, 0),
          }
        : null,
    },
    children,
  };
}

export function sanitizeProject(value: unknown): GuiProject | null {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.root)) return null;
  const root = value.root;
  const children = Array.isArray(root.children)
    ? root.children
        .map((child) => sanitizeElement(child, 0))
        .filter((child): child is GuiElement => child !== null)
    : [];
  return {
    version: 1,
    wrapInModel: bool(value.wrapInModel, false),
    root: {
      name: str(root.name, "ScreenGui"),
      ignoreGuiInset: bool(root.ignoreGuiInset, false),
      displayOrder: num(root.displayOrder, 0),
      resetOnSpawn: bool(root.resetOnSpawn, true),
      children,
    },
  };
}
