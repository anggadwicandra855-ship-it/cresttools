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

import { serializeDocument, type XmlNode } from "./rbxmx";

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
/** UIStroke ApplyStrokeMode (Enum.ApplyStrokeMode). */
export type StrokeApplyMode = "Border" | "Contextual";
/** ScrollingFrame ScrollingDirection (Enum.ScrollingDirection). */
export type ScrollingDirection = "X" | "Y" | "XY";

/** Modifier = instance anak di Roblox (UICorner/UIStroke/UIPadding/dll). */
export interface GuiModifiers {
  /** UICorner CornerRadius (UDim). null = tidak ada UICorner. */
  cornerRadius: UDim | null;
  /** UIStroke. null = tidak ada UIStroke. */
  stroke: {
    color: string;
    thickness: number;
    transparency: number;
    /** ApplyStrokeMode: Border = tepi kotak, Contextual = ikut teks/gambar. */
    applyStrokeMode: StrokeApplyMode;
  } | null;
  /** UIPadding (offset pixel tiap sisi). null = tidak ada UIPadding. */
  padding: { top: number; bottom: number; left: number; right: number } | null;
  /** UIAspectRatioConstraint AspectRatio (lebar/tinggi). null = tidak ada. */
  aspectRatio: number | null;
  /** UITextSizeConstraint MinTextSize/MaxTextSize. null = tidak ada. */
  textSizeConstraint: { min: number; max: number } | null;
  /** UIScale Scale. null = tidak ada. */
  uiScale: number | null;
}

export const emptyModifiers = (): GuiModifiers => ({
  cornerRadius: null,
  stroke: null,
  padding: null,
  aspectRatio: null,
  textSizeConstraint: null,
  uiScale: null,
});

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
  /** BorderColor3 (hex). Dipakai kalau BorderSizePixel > 0. */
  borderColor: string;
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
  /** TextTransparency 0..1 (terpisah dari BackgroundTransparency). */
  textTransparency: number;
  /** TextStrokeColor3 (hex) + TextStrokeTransparency 0..1 (1 = mati). */
  textStrokeColor: string;
  textStrokeTransparency: number;
  // Gambar (ImageLabel/ImageButton)
  image: string; // "rbxassetid://123" atau kosong
  imageColor: string;
  imageTransparency: number;
  scaleType: ImageScaleType;
  // ScrollingFrame
  canvasSize: UDim2;
  scrollBarThickness: number;
  scrollingDirection: ScrollingDirection;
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

/** Ukuran canvas referensi desain (preset editor). */
export const LOGICAL_CANVAS = { width: 1280, height: 720 } as const;

// ---------------------------------------------------------------------------
// Preview device + safe area/topbar.
//
// Angka topbar/safe inset di sini PERKIRAAN buat preview: di Roblox asli
// GuiService:GetGuiInset()/TopbarInset itu dinamis (tergantung device,
// kontrol CoreGui yang tampil, notch), jadi jangan dianggap janji pixel
// persis. Yang dijaga editor: hubungan IgnoreGuiInset <-> area GUI
// efektif dan tanda elemen yang ketutup/kepotong.
// ---------------------------------------------------------------------------

export interface DevicePreset {
  id: string;
  label: string;
  width: number;
  height: number;
  /** Perkiraan tinggi topbar Roblox (pixel logis). */
  topbarInset: number;
  /** Perkiraan safe inset tepi layar (notch/home indicator). */
  safeInset: { left: number; right: number; bottom: number };
}

export const DEVICE_PRESETS: DevicePreset[] = [
  {
    id: "phone-portrait",
    label: "Mobile Portrait",
    width: 390,
    height: 844,
    topbarInset: 58,
    safeInset: { left: 0, right: 0, bottom: 21 },
  },
  {
    id: "phone-landscape",
    label: "Mobile Landscape",
    width: 844,
    height: 390,
    topbarInset: 58,
    safeInset: { left: 47, right: 47, bottom: 21 },
  },
  {
    id: "reference",
    label: "Referensi editor",
    width: LOGICAL_CANVAS.width,
    height: LOGICAL_CANVAS.height,
    topbarInset: 58,
    safeInset: { left: 0, right: 0, bottom: 0 },
  },
  {
    id: "tablet",
    label: "Tablet",
    width: 820,
    height: 1180,
    topbarInset: 58,
    safeInset: { left: 0, right: 0, bottom: 20 },
  },
  {
    id: "desktop-1080p",
    label: "Desktop 1080p",
    width: 1920,
    height: 1080,
    topbarInset: 58,
    safeInset: { left: 0, right: 0, bottom: 0 },
  },
];

export type DeviceOrientation = "portrait" | "landscape";

export function deviceOrientation(device: {
  width: number;
  height: number;
}): DeviceOrientation {
  return device.width >= device.height ? "landscape" : "portrait";
}

export function devicePresetById(id: string): DevicePreset {
  return (
    DEVICE_PRESETS.find((preset) => preset.id === id) ??
    DEVICE_PRESETS.find((preset) => preset.id === "reference") ??
    DEVICE_PRESETS[0]
  );
}

/**
 * Tukar orientasi device aktif. Mobile Portrait <-> Mobile Landscape
 * memakai preset pasangannya (safe inset notch ikut benar); device lain
 * (termasuk custom) lebar/tingginya ditukar jadi custom.
 */
export function swapDeviceOrientation(device: DevicePreset): DevicePreset {
  if (device.id === "phone-portrait") return devicePresetById("phone-landscape");
  if (device.id === "phone-landscape") return devicePresetById("phone-portrait");
  return customDevice(device.height, device.width);
}

/**
 * Referensi Auto Scale default mengikuti orientasi device aktif:
 * landscape memakai canvas desain landscape 1280x720, portrait memakai
 * Mobile Portrait. Jadi Auto Scale dari landscape tidak diam-diam
 * memakai acuan portrait (dan sebaliknya).
 */
export function defaultAutoScaleReference(device: DevicePreset): DevicePreset {
  return deviceOrientation(device) === "landscape"
    ? devicePresetById("reference")
    : devicePresetById("phone-portrait");
}

export function customDevice(width: number, height: number): DevicePreset {
  const clampSide = (value: number) =>
    Math.max(200, Math.min(3840, Math.round(Number.isFinite(value) ? value : 1280)));
  return {
    id: "custom",
    label: "Custom",
    width: clampSide(width),
    height: clampSide(height),
    topbarInset: 58,
    safeInset: { left: 0, right: 0, bottom: 0 },
  };
}

/**
 * Area GUI efektif ScreenGui di device ini. IgnoreGuiInset=false:
 * GUI mulai di bawah topbar. True: GUI full screen (topbar menutupi
 * bagian atasnya, digambar sebagai overlay peringatan).
 */
export function effectiveRootRect(device: DevicePreset, ignoreGuiInset: boolean): Rect {
  if (ignoreGuiInset) return { x: 0, y: 0, width: device.width, height: device.height };
  return {
    x: 0,
    y: device.topbarInset,
    width: device.width,
    height: Math.max(0, device.height - device.topbarInset),
  };
}

/** Rect safe area perkiraan (di bawah topbar, di dalam notch/home bar). */
export function safeAreaRect(device: DevicePreset): Rect {
  return {
    x: device.safeInset.left,
    y: device.topbarInset,
    width: Math.max(0, device.width - device.safeInset.left - device.safeInset.right),
    height: Math.max(
      0,
      device.height - device.topbarInset - device.safeInset.bottom,
    ),
  };
}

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
    borderColor: "#1b2a35",
    text: defaults.text,
    font: "GothamBold",
    textSize: 20,
    textScaled: false,
    textColor: className === "TextButton" ? "#faf6ee" : "#171717",
    textXAlignment: "Center",
    textYAlignment: "Center",
    textWrapped: true,
    richText: false,
    textTransparency: 0,
    textStrokeColor: "#000000",
    textStrokeTransparency: 1,
    image: "",
    imageColor: "#ffffff",
    imageTransparency: 0,
    scaleType: "Stretch",
    canvasSize: udim2(0, 0, 2, 0),
    scrollBarThickness: 8,
    scrollingDirection: "Y",
    clipsDescendants: false,
    autoButtonColor: true,
    active: true,
    modifiers: emptyModifiers(),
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
    modifiers: { ...emptyModifiers(), cornerRadius: udim(0, 8) },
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
      ...emptyModifiers(),
      cornerRadius: udim(0, 10),
      stroke: { color: "#171717", thickness: 2, transparency: 0, applyStrokeMode: "Border" },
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
      ...emptyModifiers(),
      cornerRadius: udim(0, 10),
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
      ...emptyModifiers(),
      cornerRadius: udim(0.5, 0),
      stroke: { color: "#171717", thickness: 3, transparency: 0, applyStrokeMode: "Border" },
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
      ...emptyModifiers(),
      cornerRadius: udim(0, 10),
      stroke: { color: "#171717", thickness: 2, transparency: 0, applyStrokeMode: "Border" },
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

/**
 * Rect absolut semua elemen (nested), kunci = id. Rotasi tidak dihitung.
 * UIAspectRatioConstraint + UIScale dihormati perkiraan: rect di-fit ke
 * rasio di dalam kotak Size-nya dengan titik anchor tetap (perilaku
 * FitWithinMaxSize), UIScale mengalikan ukuran di sekitar anchor.
 * Tanpa ini preview Auto Scale di HP portrait kelihatan melar padahal
 * di Studio constraint-nya yang menjaga bentuk.
 */
export function absoluteRects(
  children: GuiElement[],
  rootRect: Rect,
): Map<string, Rect> {
  const rects = new Map<string, Rect>();
  const walk = (elements: GuiElement[], parent: Rect) => {
    for (const element of elements) {
      let rect = udim2ToRect(element.position, element.size, element.anchorPoint, parent);
      const anchorPx = rect.x + element.anchorPoint.x * rect.width;
      const anchorPy = rect.y + element.anchorPoint.y * rect.height;
      const ratio = element.modifiers.aspectRatio;
      if (ratio !== null && ratio > 0 && rect.width > 0 && rect.height > 0) {
        let width = Math.min(rect.width, rect.height * ratio);
        let height = width / ratio;
        if (height > rect.height) {
          height = rect.height;
          width = height * ratio;
        }
        rect = {
          x: anchorPx - element.anchorPoint.x * width,
          y: anchorPy - element.anchorPoint.y * height,
          width,
          height,
        };
      }
      const uiScale = element.modifiers.uiScale;
      if (uiScale !== null && uiScale > 0 && uiScale !== 1) {
        const width = rect.width * uiScale;
        const height = rect.height * uiScale;
        rect = {
          x: anchorPx - element.anchorPoint.x * width,
          y: anchorPy - element.anchorPoint.y * height,
          width,
          height,
        };
      }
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
      aspectRatio: element.modifiers.aspectRatio,
      textSizeConstraint: element.modifiers.textSizeConstraint
        ? { ...element.modifiers.textSizeConstraint }
        : null,
      uiScale: element.modifiers.uiScale,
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

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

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
  const textSizeConstraint = isRecord(modifiers.textSizeConstraint)
    ? modifiers.textSizeConstraint
    : null;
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
    backgroundTransparency: clamp01(
      num(value.backgroundTransparency, base.backgroundTransparency),
    ),
    borderSizePixel: Math.max(0, num(value.borderSizePixel, 0)),
    borderColor: str(value.borderColor, base.borderColor),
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
    textTransparency: clamp01(num(value.textTransparency, base.textTransparency)),
    textStrokeColor: str(value.textStrokeColor, base.textStrokeColor),
    textStrokeTransparency: clamp01(
      num(value.textStrokeTransparency, base.textStrokeTransparency),
    ),
    image: str(value.image, ""),
    imageColor: str(value.imageColor, "#ffffff"),
    imageTransparency: clamp01(num(value.imageTransparency, 0)),
    scaleType: (["Stretch", "Slice", "Tile", "Fit", "Crop"].includes(value.scaleType as string)
      ? value.scaleType
      : "Stretch") as ImageScaleType,
    canvasSize: sanitizeUDim2(value.canvasSize, base.canvasSize),
    scrollBarThickness: Math.max(0, num(value.scrollBarThickness, 8)),
    scrollingDirection: (["X", "Y", "XY"].includes(value.scrollingDirection as string)
      ? value.scrollingDirection
      : base.scrollingDirection) as ScrollingDirection,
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
            thickness: Math.max(0, num(stroke.thickness, 2)),
            transparency: clamp01(num(stroke.transparency, 0)),
            applyStrokeMode: (["Border", "Contextual"].includes(
              stroke.applyStrokeMode as string,
            )
              ? stroke.applyStrokeMode
              : "Border") as StrokeApplyMode,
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
      // Field modifier baru (PR device/auto scale): autosave lama yang
      // belum punya field ini jatuh ke null, bukan crash.
      aspectRatio:
        typeof modifiers.aspectRatio === "number" &&
        Number.isFinite(modifiers.aspectRatio) &&
        modifiers.aspectRatio > 0
          ? modifiers.aspectRatio
          : null,
      textSizeConstraint: textSizeConstraint
        ? {
            min: Math.max(1, num(textSizeConstraint.min, 8)),
            max: Math.max(
              Math.max(1, num(textSizeConstraint.min, 8)),
              num(textSizeConstraint.max, 72),
            ),
          }
        : null,
      uiScale:
        typeof modifiers.uiScale === "number" &&
        Number.isFinite(modifiers.uiScale) &&
        modifiers.uiScale > 0
          ? modifiers.uiScale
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

// ---------------------------------------------------------------------------
// Peringatan kepotong / ketutup topbar di device preview.
// ---------------------------------------------------------------------------

export interface RectIssue {
  /** Rect keluar layar device (sebagian/total). */
  clipped: boolean;
  /** Rect masuk strip topbar perkiraan. */
  underTopbar: boolean;
  /** Rect keluar safe area perkiraan (notch/home indicator/topbar). */
  outsideSafeArea: boolean;
  reasons: string[];
}

const EPS = 0.5;

export function analyzeDeviceIssues(
  children: GuiElement[],
  device: DevicePreset,
  ignoreGuiInset: boolean,
): Map<string, RectIssue> {
  const rootRect = effectiveRootRect(device, ignoreGuiInset);
  const safe = safeAreaRect(device);
  const rects = absoluteRects(children, rootRect);
  const issues = new Map<string, RectIssue>();
  const walk = (elements: GuiElement[]) => {
    for (const element of elements) {
      const rect = rects.get(element.id);
      if (rect && element.visible && !element.editorHidden) {
        const clipped =
          rect.x < -EPS ||
          rect.y < -EPS ||
          rect.x + rect.width > device.width + EPS ||
          rect.y + rect.height > device.height + EPS;
        const underTopbar = rect.y < device.topbarInset - EPS;
        const outsideSafeArea =
          rect.x < safe.x - EPS ||
          rect.y < safe.y - EPS ||
          rect.x + rect.width > safe.x + safe.width + EPS ||
          rect.y + rect.height > safe.y + safe.height + EPS;
        if (clipped || underTopbar || outsideSafeArea) {
          const reasons: string[] = [];
          if (clipped) reasons.push(`kepotong layar ${device.label}`);
          if (underTopbar) reasons.push("masuk area topbar Roblox (perkiraan)");
          else if (outsideSafeArea) reasons.push("keluar safe area perkiraan");
          issues.set(element.id, { clipped, underTopbar, outsideSafeArea, reasons });
        }
      }
      walk(element.children);
    }
  };
  walk(children);
  return issues;
}

// ---------------------------------------------------------------------------
// Auto Scale: rencana perubahan murni, ditampilkan dulu sebelum diterapkan.
//
// Inti: Position/Size offset -> scale murni terhadap parent pada device
// REFERENSI desain, jadi rect di referensi dipertahankan persis (anchor
// dihormati rectToUDim2), tapi di device lain elemen ikut mengecil/
// membesar proporsional dan tetap nempel pojoknya. Modifier pendamping:
// UIAspectRatioConstraint, TextScaled + UITextSizeConstraint, UIScale
// di elemen root-level. Semua opsional per jenis lewat options.
// ---------------------------------------------------------------------------

export type AutoScaleScope = "selected" | "subtree" | "all";

export interface AutoScaleOptions {
  scope: AutoScaleScope;
  selectedIds: string[];
  /** Device referensi desain tempat rect dipertahankan persis. */
  reference: DevicePreset;
  convertToScale: boolean;
  aspectRatio: boolean;
  text: boolean;
  uiScale: boolean;
}

export interface AutoScaleChange {
  id: string;
  name: string;
  className: GuiClassName;
  descriptions: string[];
}

export interface AutoScalePlan {
  project: GuiProject;
  changes: AutoScaleChange[];
}

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
const fmt = (value: number) => String(Math.round(value * 1000) / 1000);

export function planAutoScale(
  project: GuiProject,
  options: AutoScaleOptions,
): AutoScalePlan {
  const rootRect = effectiveRootRect(options.reference, project.root.ignoreGuiInset);
  const selected = new Set(options.selectedIds);
  const changes: AutoScaleChange[] = [];

  const transform = (
    elements: GuiElement[],
    parentRect: Rect,
    parentId: string | null,
    insideSelectedSubtree: boolean,
  ): GuiElement[] =>
    elements.map((element) => {
      const rect = udim2ToRect(element.position, element.size, element.anchorPoint, parentRect);
      const isSelected = selected.has(element.id);
      const included =
        options.scope === "all" ||
        (options.scope === "selected" && isSelected) ||
        (options.scope === "subtree" && (isSelected || insideSelectedSubtree));
      const descriptions: string[] = [];
      let next: GuiElement = element;

      if (included) {
        let position = element.position;
        let size = element.size;
        let modifiers = element.modifiers;
        let textScaled = element.textScaled;

        if (options.convertToScale) {
          const converted = rectToUDim2(rect, parentRect, element.anchorPoint);
          const nextPosition: UDim2 = {
            x: { scale: round6(converted.position.x.scale), offset: 0 },
            y: { scale: round6(converted.position.y.scale), offset: 0 },
          };
          const nextSize: UDim2 = {
            x: { scale: round6(converted.size.x.scale), offset: 0 },
            y: { scale: round6(converted.size.y.scale), offset: 0 },
          };
          const hadOffset =
            element.position.x.offset !== 0 ||
            element.position.y.offset !== 0 ||
            element.size.x.offset !== 0 ||
            element.size.y.offset !== 0;
          if (hadOffset) {
            descriptions.push(
              `Position/Size offset → scale (pos ${fmt(nextPosition.x.scale)}, ${fmt(nextPosition.y.scale)} · size ${fmt(nextSize.x.scale)}, ${fmt(nextSize.y.scale)}) — posisi di ${options.reference.label} tetap persis, di device lain ikut proporsional`,
            );
            position = nextPosition;
            size = nextSize;
          }
        }

        if (
          options.aspectRatio &&
          rect.width > 0 &&
          rect.height > 0 &&
          modifiers.aspectRatio === null &&
          // Elemen full-parent: rasio-nya rasio parent, constraint cuma
          // bakal melawan parent-nya sendiri. Elemen sangat lebar/tipis
          // (health bar, label panjang) juga dilewati: constraint di HP
          // portrait bakal memampatkan tingginya jadi tidak terbaca.
          !(element.size.x.scale >= 0.99 && element.size.y.scale >= 0.99) &&
          rect.width / rect.height >= 0.4 &&
          rect.width / rect.height <= 2.5
        ) {
          const ratio = round6(rect.width / rect.height);
          modifiers = { ...modifiers, aspectRatio: ratio };
          descriptions.push(
            `+ UIAspectRatioConstraint ${fmt(ratio)} (bentuk ${Math.round(rect.width)}×${Math.round(rect.height)} dipertahankan)`,
          );
        }

        const isText = element.className === "TextLabel" || element.className === "TextButton";
        if (options.text && isText) {
          const min = Math.max(8, Math.round(element.textSize * 0.5));
          const max = Math.max(min, Math.round(element.textSize * 1.5));
          if (!textScaled) {
            textScaled = true;
            descriptions.push("TextScaled dinyalakan (teks ngikutin kotak)");
          }
          if (!modifiers.textSizeConstraint) {
            modifiers = { ...modifiers, textSizeConstraint: { min, max } };
            descriptions.push(`+ UITextSizeConstraint ${min}–${max} (teks tidak kekecilan/kegedean)`);
          }
        }

        if (options.uiScale && parentId === null && modifiers.uiScale === null) {
          modifiers = { ...modifiers, uiScale: 1 };
          descriptions.push(
            "+ UIScale 1 di elemen root-level (siap diatur responsif; nilai 1 = tampilan sekarang tidak berubah)",
          );
        }

        if (descriptions.length > 0) {
          next = { ...element, position, size, modifiers, textScaled };
          changes.push({
            id: element.id,
            name: element.name,
            className: element.className,
            descriptions,
          });
        }
      }

      const nextChildren = transform(
        element.children,
        rect,
        element.id,
        insideSelectedSubtree || isSelected,
      );
      return nextChildren === element.children && next === element
        ? element
        : { ...next, children: nextChildren };
    });

  const nextChildren = transform(project.root.children, rootRect, null, false);
  return {
    project:
      changes.length === 0
        ? project
        : { ...project, root: { ...project.root, children: nextChildren } },
    changes,
  };
}

// ---------------------------------------------------------------------------
// Template lengkap (PR export): menu utama, shop grid, dialog, loading.
// Semua pakai Position/Size scale + AnchorPoint supaya masuk akal di
// Mobile Landscape maupun Portrait tanpa Auto Scale dulu; offset hanya
// buat jarak tepi yang memang tetap pixel.
// ---------------------------------------------------------------------------

const templateProject = (name: string, children: GuiElement[]): GuiProject => {
  const project = createBlankProject();
  project.root.name = name;
  project.root.children = children;
  return project;
};

const corner = (radius: number): GuiModifiers => ({
  ...emptyModifiers(),
  cornerRadius: udim(0, radius),
});

const cornerStroke = (radius: number, thickness = 2): GuiModifiers => ({
  ...emptyModifiers(),
  cornerRadius: udim(0, radius),
  stroke: { color: "#171717", thickness, transparency: 0, applyStrokeMode: "Border" },
});

export type GuiTemplateKind = "hud" | "blank" | "menu" | "shop" | "dialog" | "loading";

export const GUI_TEMPLATES: { kind: GuiTemplateKind; label: string; hint: string }[] = [
  { kind: "hud", label: "Template HUD", hint: "Health bar + tombol lompat" },
  { kind: "menu", label: "Template Menu Utama", hint: "Judul game + tombol Play/Shop/Setting" },
  { kind: "shop", label: "Template Shop", hint: "Grid item yang bisa di-scroll" },
  { kind: "dialog", label: "Template Dialog", hint: "Popup konfirmasi Ya/Batal" },
  { kind: "loading", label: "Template Loading", hint: "Judul + progress bar" },
  { kind: "blank", label: "Canvas kosong", hint: "ScreenGui kosong dari nol" },
];

export function createMenuTemplate(): GuiProject {
  const title = createElement("TextLabel", {
    name: "GameTitle",
    position: udim2(0.5, 0, 0.22, 0),
    size: udim2(0.8, 0, 0.16, 0),
    anchorPoint: { x: 0.5, y: 0.5 },
    backgroundTransparency: 1,
    text: "CREST ADVENTURE",
    font: "GothamBlack",
    textSize: 56,
    textScaled: true,
    textColor: "#faf6ee",
    modifiers: {
      ...emptyModifiers(),
      textSizeConstraint: { min: 20, max: 72 },
    },
  });
  const subtitle = createElement("TextLabel", {
    name: "Subtitle",
    position: udim2(0.5, 0, 0.33, 0),
    size: udim2(0.7, 0, 0.06, 0),
    anchorPoint: { x: 0.5, y: 0.5 },
    backgroundTransparency: 1,
    text: "Siap main bareng komunitas Crest?",
    textSize: 20,
    textScaled: true,
    textColor: "#7dd3fc",
    modifiers: { ...emptyModifiers(), textSizeConstraint: { min: 12, max: 24 } },
  });
  const menuButton = (name: string, text: string, y: number, color: string) =>
    createElement("TextButton", {
      name,
      position: udim2(0.5, 0, y, 0),
      size: udim2(0.34, 0, 0.09, 0),
      anchorPoint: { x: 0.5, y: 0.5 },
      backgroundColor: color,
      text,
      textSize: 24,
      textScaled: true,
      textColor: "#171717",
      modifiers: {
        ...cornerStroke(12, 3),
        textSizeConstraint: { min: 14, max: 28 },
      },
    });
  const version = createElement("TextLabel", {
    name: "VersionLabel",
    position: udim2(1, -16, 1, -12),
    size: udim2(0.3, 0, 0.045, 0),
    anchorPoint: { x: 1, y: 1 },
    backgroundTransparency: 1,
    text: "v1.0",
    textSize: 14,
    textColor: "#faf6ee",
    textXAlignment: "Right",
  });
  return templateProject("MainMenuGui", [
    title,
    subtitle,
    menuButton("PlayButton", "▶  PLAY", 0.48, "#38bdf8"),
    menuButton("ShopButton", "🛒  SHOP", 0.6, "#fffdf8"),
    menuButton("SettingsButton", "⚙  SETTING", 0.72, "#fffdf8"),
    version,
  ]);
}

export function createShopTemplate(): GuiProject {
  const itemCard = (index: number, label: string, price: string, color: string) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    return createElement("Frame", {
      name: `Item${index + 1}`,
      position: udim2(0.04 + col * 0.32, 0, 0.04 + row * 0.46, 0),
      size: udim2(0.28, 0, 0.4, 0),
      anchorPoint: { x: 0, y: 0 },
      backgroundColor: "#fffdf8",
      modifiers: cornerStroke(12),
      children: [
        createElement("Frame", {
          name: "ItemIcon",
          position: udim2(0.5, 0, 0.36, 0),
          size: udim2(0.62, 0, 0.52, 0),
          anchorPoint: { x: 0.5, y: 0.5 },
          backgroundColor: color,
          modifiers: corner(10),
        }),
        createElement("TextLabel", {
          name: "ItemName",
          position: udim2(0.5, 0, 0.72, 0),
          size: udim2(0.92, 0, 0.16, 0),
          anchorPoint: { x: 0.5, y: 0.5 },
          backgroundTransparency: 1,
          text: label,
          textSize: 16,
          textScaled: true,
          modifiers: { ...emptyModifiers(), textSizeConstraint: { min: 10, max: 18 } },
        }),
        createElement("TextButton", {
          name: "BuyButton",
          position: udim2(0.5, 0, 0.9, 0),
          size: udim2(0.8, 0, 0.16, 0),
          anchorPoint: { x: 0.5, y: 0.5 },
          backgroundColor: "#38bdf8",
          text: price,
          textSize: 15,
          textScaled: true,
          modifiers: {
            ...cornerStroke(8),
            textSizeConstraint: { min: 10, max: 18 },
          },
        }),
      ],
    });
  };
  const items: [string, string, string][] = [
    ["Pedang Kayu", "🪙 100", "#fbbf24"],
    ["Perisai Besi", "🪙 250", "#94a3b8"],
    ["Ramuan HP", "🪙 50", "#f87171"],
    ["Sepatu Lari", "🪙 180", "#4ade80"],
    ["Topi Keren", "🪙 300", "#c084fc"],
    ["Sayap Mini", "🪙 500", "#7dd3fc"],
  ];
  const panel = createElement("Frame", {
    name: "ShopPanel",
    position: udim2(0.5, 0, 0.52, 0),
    size: udim2(0.72, 0, 0.82, 0),
    anchorPoint: { x: 0.5, y: 0.5 },
    backgroundColor: "#171717",
    clipsDescendants: true,
    modifiers: cornerStroke(16, 3),
    children: [
      createElement("TextLabel", {
        name: "ShopTitle",
        position: udim2(0.5, 0, 0.07, 0),
        size: udim2(0.8, 0, 0.1, 0),
        anchorPoint: { x: 0.5, y: 0.5 },
        backgroundTransparency: 1,
        text: "🛒  SHOP",
        font: "GothamBlack",
        textSize: 32,
        textScaled: true,
        textColor: "#faf6ee",
        modifiers: { ...emptyModifiers(), textSizeConstraint: { min: 16, max: 36 } },
      }),
      createElement("TextButton", {
        name: "CloseButton",
        position: udim2(1, -14, 0, 14),
        size: udim2(0, 44, 0, 44),
        anchorPoint: { x: 1, y: 0 },
        backgroundColor: "#f87171",
        text: "✕",
        textSize: 20,
        modifiers: cornerStroke(10),
      }),
      createElement("ScrollingFrame", {
        name: "ItemGrid",
        position: udim2(0.5, 0, 0.56, 0),
        size: udim2(0.94, 0, 0.8, 0),
        anchorPoint: { x: 0.5, y: 0.5 },
        backgroundTransparency: 1,
        borderSizePixel: 0,
        canvasSize: udim2(0, 0, 1.6, 0),
        scrollBarThickness: 6,
        scrollingDirection: "Y",
        children: items.map(([label, price, color], index) =>
          itemCard(index, label, price, color),
        ),
      }),
    ],
  });
  return templateProject("ShopGui", [panel]);
}

export function createDialogTemplate(): GuiProject {
  const backdrop = createElement("Frame", {
    name: "Backdrop",
    position: udim2(0, 0, 0, 0),
    size: udim2(1, 0, 1, 0),
    anchorPoint: { x: 0, y: 0 },
    backgroundColor: "#171717",
    backgroundTransparency: 0.45,
    borderSizePixel: 0,
  });
  const dialog = createElement("Frame", {
    name: "DialogPanel",
    position: udim2(0.5, 0, 0.5, 0),
    size: udim2(0.52, 0, 0.44, 0),
    anchorPoint: { x: 0.5, y: 0.5 },
    backgroundColor: "#fffdf8",
    modifiers: cornerStroke(16, 3),
    children: [
      createElement("TextLabel", {
        name: "DialogTitle",
        position: udim2(0.5, 0, 0.16, 0),
        size: udim2(0.88, 0, 0.2, 0),
        anchorPoint: { x: 0.5, y: 0.5 },
        backgroundTransparency: 1,
        text: "Yakin mau keluar?",
        font: "GothamBlack",
        textSize: 28,
        textScaled: true,
        modifiers: { ...emptyModifiers(), textSizeConstraint: { min: 15, max: 30 } },
      }),
      createElement("TextLabel", {
        name: "DialogMessage",
        position: udim2(0.5, 0, 0.42, 0),
        size: udim2(0.84, 0, 0.26, 0),
        anchorPoint: { x: 0.5, y: 0.5 },
        backgroundTransparency: 1,
        text: "Progres yang belum tersimpan bakal hilang.",
        font: "Gotham",
        textSize: 18,
        textScaled: true,
        textColor: "#525252",
        modifiers: { ...emptyModifiers(), textSizeConstraint: { min: 12, max: 20 } },
      }),
      createElement("TextButton", {
        name: "ConfirmButton",
        position: udim2(0.27, 0, 0.8, 0),
        size: udim2(0.4, 0, 0.24, 0),
        anchorPoint: { x: 0.5, y: 0.5 },
        backgroundColor: "#38bdf8",
        text: "YA, KELUAR",
        textSize: 18,
        textScaled: true,
        modifiers: {
          ...cornerStroke(12, 3),
          textSizeConstraint: { min: 12, max: 20 },
        },
      }),
      createElement("TextButton", {
        name: "CancelButton",
        position: udim2(0.73, 0, 0.8, 0),
        size: udim2(0.4, 0, 0.24, 0),
        anchorPoint: { x: 0.5, y: 0.5 },
        backgroundColor: "#e8e2d4",
        text: "BATAL",
        textSize: 18,
        textScaled: true,
        modifiers: {
          ...cornerStroke(12, 3),
          textSizeConstraint: { min: 12, max: 20 },
        },
      }),
    ],
  });
  return templateProject("DialogGui", [backdrop, dialog]);
}

export function createLoadingTemplate(): GuiProject {
  const title = createElement("TextLabel", {
    name: "LoadingTitle",
    position: udim2(0.5, 0, 0.36, 0),
    size: udim2(0.8, 0, 0.14, 0),
    anchorPoint: { x: 0.5, y: 0.5 },
    backgroundTransparency: 1,
    text: "CREST ADVENTURE",
    font: "GothamBlack",
    textSize: 48,
    textScaled: true,
    textColor: "#faf6ee",
    modifiers: { ...emptyModifiers(), textSizeConstraint: { min: 18, max: 56 } },
  });
  const barBack = createElement("Frame", {
    name: "ProgressBack",
    position: udim2(0.5, 0, 0.56, 0),
    size: udim2(0.56, 0, 0.045, 0),
    anchorPoint: { x: 0.5, y: 0.5 },
    backgroundColor: "#262626",
    clipsDescendants: true,
    modifiers: cornerStroke(999, 2),
    children: [
      createElement("Frame", {
        name: "ProgressFill",
        position: udim2(0, 0, 0, 0),
        size: udim2(0.65, 0, 1, 0),
        anchorPoint: { x: 0, y: 0 },
        backgroundColor: "#38bdf8",
        borderSizePixel: 0,
        modifiers: corner(999),
      }),
    ],
  });
  const status = createElement("TextLabel", {
    name: "LoadingStatus",
    position: udim2(0.5, 0, 0.65, 0),
    size: udim2(0.7, 0, 0.06, 0),
    anchorPoint: { x: 0.5, y: 0.5 },
    backgroundTransparency: 1,
    text: "Memuat dunia… 65%",
    font: "Gotham",
    textSize: 18,
    textScaled: true,
    textColor: "#7dd3fc",
    modifiers: { ...emptyModifiers(), textSizeConstraint: { min: 12, max: 20 } },
  });
  const tip = createElement("TextLabel", {
    name: "LoadingTip",
    position: udim2(0.5, 0, 1, -28),
    size: udim2(0.84, 0, 0.06, 0),
    anchorPoint: { x: 0.5, y: 1 },
    backgroundTransparency: 1,
    text: "Tips: tekan tombol LOMPAT dua kali buat double jump!",
    font: "Gotham",
    textSize: 15,
    textScaled: true,
    textColor: "#a3a3a3",
    modifiers: { ...emptyModifiers(), textSizeConstraint: { min: 11, max: 16 } },
  });
  const project = templateProject("LoadingGui", [title, barBack, status, tip]);
  project.root.ignoreGuiInset = true;
  project.root.resetOnSpawn = false;
  return project;
}

export function createTemplate(kind: GuiTemplateKind): GuiProject {
  switch (kind) {
    case "hud":
      return createHudTemplate();
    case "menu":
      return createMenuTemplate();
    case "shop":
      return createShopTemplate();
    case "dialog":
      return createDialogTemplate();
    case "loading":
      return createLoadingTemplate();
    case "blank":
      return createBlankProject();
  }
}

// ---------------------------------------------------------------------------
// Simpan / buka project JSON + nama file export.
// ---------------------------------------------------------------------------

export function serializeProjectJson(project: GuiProject): string {
  return JSON.stringify(project, null, 2) + "\n";
}

export type ProjectJsonResult =
  | { ok: true; project: GuiProject }
  | { ok: false; error: string };

/** Parse file JSON project dari user; yang rusak ditolak dengan pesan halus. */
export function parseProjectJson(text: string): ProjectJsonResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: "File itu bukan JSON yang valid. Pastikan file hasil tombol Simpan JSON dari GUI Builder.",
    };
  }
  const project = sanitizeProject(parsed);
  if (!project) {
    return {
      ok: false,
      error: "JSON-nya kebaca tapi bukan project GUI Builder (versi/root tidak cocok). Canvas lu tidak berubah.",
    };
  }
  return { ok: true, project };
}

/** Nama file aman dari nama root/project: "Main Menu!" -> "Main-Menu". */
export function exportFileBaseName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || "ScreenGui";
}

// ---------------------------------------------------------------------------
// Export .rbxmx: pohon elemen -> XmlNode -> serialize pakai mesin rbxmx.ts.
//
// Format property mengikuti file Save to File Roblox Studio: enum sebagai
// <token> berisi nilai Enum-nya, Color3 sebagai R/G/B 0..1, UDim2 sebagai
// XS/XO/YS/YO, UDim sebagai S/O, AnchorPoint Vector2 X/Y, Image sebagai
// Content>url. Modifier jadi Item anak beneran (UICorner/UIStroke/
// UIPadding/UIAspectRatioConstraint/UITextSizeConstraint/UIScale).
// Teks/nama di-escape XML (& < >) karena serializer menulis text raw
// apa adanya — itu yang menjaga Source script byte-per-byte di scanner.
// ---------------------------------------------------------------------------

const escapeXmlText = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const xmlElement = (
  tag: string,
  attributes: [string, string][],
  children: XmlNode[],
): XmlNode => ({
  kind: "element",
  tag,
  attributes: attributes.map(([name, value]) => ({ name, value })),
  children,
  raw: "",
  instanceId: null,
});

const xmlText = (value: string): XmlNode => ({
  kind: "text",
  tag: "",
  attributes: [],
  children: [],
  raw: escapeXmlText(value),
  instanceId: null,
});

/** Angka rapi buat XML: bulat tanpa desimal, pecahan maks 6 digit. */
const xmlNumber = (value: number): string => {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 1e6) / 1e6;
  return Object.is(rounded, -0) ? "0" : String(rounded);
};

const prop = (tag: string, name: string, children: XmlNode[]): XmlNode =>
  xmlElement(tag, [["name", name]], children);

const stringProp = (name: string, value: string) => prop("string", name, [xmlText(value)]);
const boolProp = (name: string, value: boolean) =>
  prop("bool", name, [xmlText(value ? "true" : "false")]);
const intProp = (name: string, value: number) =>
  prop("int", name, [xmlText(String(Math.round(value)))]);
const floatProp = (name: string, value: number) =>
  prop("float", name, [xmlText(xmlNumber(value))]);
const tokenProp = (name: string, value: number) =>
  prop("token", name, [xmlText(String(value))]);

function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return { r: 1, g: 1, b: 1 };
  const value = parseInt(match[1], 16);
  return {
    r: ((value >> 16) & 255) / 255,
    g: ((value >> 8) & 255) / 255,
    b: (value & 255) / 255,
  };
}

const color3Prop = (name: string, hex: string) => {
  const { r, g, b } = hexToRgb01(hex);
  return prop("Color3", name, [
    xmlElement("R", [], [xmlText(xmlNumber(r))]),
    xmlElement("G", [], [xmlText(xmlNumber(g))]),
    xmlElement("B", [], [xmlText(xmlNumber(b))]),
  ]);
};

const udim2Prop = (name: string, value: UDim2) =>
  prop("UDim2", name, [
    xmlElement("XS", [], [xmlText(xmlNumber(value.x.scale))]),
    xmlElement("XO", [], [xmlText(xmlNumber(value.x.offset))]),
    xmlElement("YS", [], [xmlText(xmlNumber(value.y.scale))]),
    xmlElement("YO", [], [xmlText(xmlNumber(value.y.offset))]),
  ]);

const udimProp = (name: string, value: UDim) =>
  prop("UDim", name, [
    xmlElement("S", [], [xmlText(xmlNumber(value.scale))]),
    xmlElement("O", [], [xmlText(xmlNumber(value.offset))]),
  ]);

const vector2Prop = (name: string, value: AnchorPoint) =>
  prop("Vector2", name, [
    xmlElement("X", [], [xmlText(xmlNumber(value.x))]),
    xmlElement("Y", [], [xmlText(xmlNumber(value.y))]),
  ]);

const contentProp = (name: string, url: string) =>
  prop("Content", name, [xmlElement("url", [], [xmlText(url)])]);

/** Nilai Enum.Font (legacy) buat font yang disediakan editor. */
const FONT_TOKENS: Record<string, number> = {
  Arial: 1,
  ArialBold: 2,
  SourceSans: 3,
  SourceSansBold: 4,
  Cartoon: 9,
  Code: 10,
  SciFi: 12,
  Arcade: 13,
  Fantasy: 14,
  Gotham: 17,
  GothamBold: 19,
  GothamBlack: 20,
};

const TEXT_X_TOKENS: Record<TextXAlignment, number> = { Left: 0, Center: 1, Right: 2 };
const TEXT_Y_TOKENS: Record<TextYAlignment, number> = { Top: 0, Center: 1, Bottom: 2 };
const SCALE_TYPE_TOKENS: Record<ImageScaleType, number> = {
  Stretch: 0,
  Slice: 1,
  Tile: 2,
  Fit: 3,
  Crop: 4,
};
const APPLY_STROKE_TOKENS: Record<StrokeApplyMode, number> = {
  Contextual: 0,
  Border: 1,
};
const SCROLLING_DIRECTION_TOKENS: Record<ScrollingDirection, number> = {
  X: 1,
  Y: 2,
  XY: 4,
};

interface ReferentCounter {
  next: number;
}

function modifierItems(element: GuiElement, counter: ReferentCounter): XmlNode[] {
  const items: XmlNode[] = [];
  const item = (className: string, properties: XmlNode[]) => {
    const referent = `RBX${counter.next}`;
    counter.next += 1;
    items.push(
      xmlElement(
        "Item",
        [
          ["class", className],
          ["referent", referent],
        ],
        [xmlElement("Properties", [], properties)],
      ),
    );
  };
  const m = element.modifiers;
  if (m.cornerRadius) {
    item("UICorner", [stringProp("Name", "UICorner"), udimProp("CornerRadius", m.cornerRadius)]);
  }
  if (m.stroke) {
    item("UIStroke", [
      stringProp("Name", "UIStroke"),
      tokenProp("ApplyStrokeMode", APPLY_STROKE_TOKENS[m.stroke.applyStrokeMode]),
      color3Prop("Color", m.stroke.color),
      boolProp("Enabled", true),
      floatProp("Thickness", m.stroke.thickness),
      floatProp("Transparency", m.stroke.transparency),
    ]);
  }
  if (m.padding) {
    item("UIPadding", [
      stringProp("Name", "UIPadding"),
      udimProp("PaddingBottom", udim(0, m.padding.bottom)),
      udimProp("PaddingLeft", udim(0, m.padding.left)),
      udimProp("PaddingRight", udim(0, m.padding.right)),
      udimProp("PaddingTop", udim(0, m.padding.top)),
    ]);
  }
  if (m.aspectRatio !== null) {
    item("UIAspectRatioConstraint", [
      stringProp("Name", "UIAspectRatioConstraint"),
      floatProp("AspectRatio", m.aspectRatio),
      // AspectType FitWithinMaxSize = 0, DominantAxis Width = 0 (default Studio).
      tokenProp("AspectType", 0),
      tokenProp("DominantAxis", 0),
    ]);
  }
  if (m.textSizeConstraint) {
    item("UITextSizeConstraint", [
      stringProp("Name", "UITextSizeConstraint"),
      intProp("MaxTextSize", m.textSizeConstraint.max),
      intProp("MinTextSize", m.textSizeConstraint.min),
    ]);
  }
  if (m.uiScale !== null) {
    item("UIScale", [stringProp("Name", "UIScale"), floatProp("Scale", m.uiScale)]);
  }
  return items;
}

function elementItem(element: GuiElement, counter: ReferentCounter): XmlNode {
  const referent = `RBX${counter.next}`;
  counter.next += 1;
  const isText = element.className === "TextLabel" || element.className === "TextButton";
  const isImage = element.className === "ImageLabel" || element.className === "ImageButton";
  const isButton = element.className === "TextButton" || element.className === "ImageButton";

  const properties: XmlNode[] = [
    stringProp("Name", element.name || element.className),
    boolProp("Active", element.active),
    vector2Prop("AnchorPoint", element.anchorPoint),
    ...(isButton ? [boolProp("AutoButtonColor", element.autoButtonColor)] : []),
    color3Prop("BackgroundColor3", element.backgroundColor),
    floatProp("BackgroundTransparency", element.backgroundTransparency),
    color3Prop("BorderColor3", element.borderColor),
    intProp("BorderSizePixel", element.borderSizePixel),
    boolProp("ClipsDescendants", element.clipsDescendants),
    udim2Prop("Position", element.position),
    floatProp("Rotation", element.rotation),
    udim2Prop("Size", element.size),
    boolProp("Visible", element.visible),
    intProp("ZIndex", element.zIndex),
  ];

  if (isText) {
    properties.push(
      tokenProp("Font", FONT_TOKENS[element.font] ?? FONT_TOKENS.GothamBold),
      boolProp("RichText", element.richText),
      stringProp("Text", element.text),
      color3Prop("TextColor3", element.textColor),
      boolProp("TextScaled", element.textScaled),
      floatProp("TextSize", element.textSize),
      color3Prop("TextStrokeColor3", element.textStrokeColor),
      floatProp("TextStrokeTransparency", element.textStrokeTransparency),
      floatProp("TextTransparency", element.textTransparency),
      boolProp("TextWrapped", element.textWrapped),
      tokenProp("TextXAlignment", TEXT_X_TOKENS[element.textXAlignment]),
      tokenProp("TextYAlignment", TEXT_Y_TOKENS[element.textYAlignment]),
    );
  }
  if (isImage) {
    properties.push(
      contentProp("Image", element.image),
      color3Prop("ImageColor3", element.imageColor),
      floatProp("ImageTransparency", element.imageTransparency),
      tokenProp("ScaleType", SCALE_TYPE_TOKENS[element.scaleType]),
    );
  }
  if (element.className === "ScrollingFrame") {
    properties.push(
      udim2Prop("CanvasSize", element.canvasSize),
      intProp("ScrollBarThickness", element.scrollBarThickness),
      tokenProp("ScrollingDirection", SCROLLING_DIRECTION_TOKENS[element.scrollingDirection]),
    );
  }

  return xmlElement(
    "Item",
    [
      ["class", element.className],
      ["referent", referent],
    ],
    [
      xmlElement("Properties", [], properties),
      ...modifierItems(element, counter),
      ...element.children.map((child) => elementItem(child, counter)),
    ],
  );
}

/**
 * Export project jadi isi file .rbxmx siap download + drag ke StarterGui.
 * wrapInModel (dari project, bisa ditimpa options) membungkus ScreenGui
 * dalam Model bernama sama biar rapi di Explorer.
 */
export function exportProjectRbxmx(
  project: GuiProject,
  options: { wrapInModel?: boolean } = {},
): string {
  const wrapInModel = options.wrapInModel ?? project.wrapInModel;
  const counter: ReferentCounter = { next: 0 };
  const screenGuiReferent = `RBX${counter.next}`;
  counter.next += 1;
  const screenGui = xmlElement(
    "Item",
    [
      ["class", "ScreenGui"],
      ["referent", screenGuiReferent],
    ],
    [
      xmlElement("Properties", [], [
        stringProp("Name", project.root.name || "ScreenGui"),
        intProp("DisplayOrder", project.root.displayOrder),
        boolProp("Enabled", true),
        boolProp("IgnoreGuiInset", project.root.ignoreGuiInset),
        boolProp("ResetOnSpawn", project.root.resetOnSpawn),
        // ZIndexBehavior Sibling = 0 (default ScreenGui sekarang).
        tokenProp("ZIndexBehavior", 0),
      ]),
      ...project.root.children.map((child) => elementItem(child, counter)),
    ],
  );

  let topItem = screenGui;
  if (wrapInModel) {
    // Model jadi RBX terakhir biar referent ScreenGui tetap RBX0? Tidak:
    // urutan referent bebas, yang penting unik. Model mengambil nomor
    // berikutnya supaya tidak menggeser penomoran isi ScreenGui.
    const modelReferent = `RBX${counter.next}`;
    counter.next += 1;
    topItem = xmlElement(
      "Item",
      [
        ["class", "Model"],
        ["referent", modelReferent],
      ],
      [
        xmlElement("Properties", [], [
          stringProp("Name", project.root.name || "ScreenGui"),
        ]),
        screenGui,
      ],
    );
  }

  const roblox = xmlElement(
    "roblox",
    [
      ["xmlns:xmime", "http://www.w3.org/2005/05/xmlmime"],
      ["xmlns:xsi", "http://www.w3.org/2001/XMLSchema-instance"],
      ["xsi:noNamespaceSchemaLocation", "http://www.roblox.com/roblox.xsd"],
      ["version", "4"],
    ],
    [
      xmlElement("External", [], [xmlText("null")]),
      xmlElement("External", [], [xmlText("nil")]),
      topItem,
    ],
  );
  const declaration: XmlNode = {
    kind: "pi",
    tag: "",
    attributes: [],
    children: [],
    raw: 'xml version="1.0" encoding="utf-8"',
    instanceId: null,
  };
  return serializeDocument([declaration, roblox]);
}
