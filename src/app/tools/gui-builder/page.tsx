"use client";

// GUI Builder — fondasi editor (PR 1) + preview device & Auto Scale (PR 2)
// + export .rbxmx & katalog CREST-09 (PR 3). Canvas, layers, properties,
// dan export semua membaca/menulis pohon elemen yang sama di
// src/lib/guiBuilder.ts — yang dilihat user = yang diexport.
//
// Sidebar: semua toolbar/menu edit/tools tinggal di sidebar kiri. Di HP
// default-nya ciut jadi rel ikon saja (teks hilang), bisa dibuka jadi
// ikon + teks. Layers/properties di HP jadi drawer dari ikon sidebar.
// Pola ini disiapkan dari fondasi supaya plugin/tools GUI berikutnya
// tinggal masuk sidebar yang sama.

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  FilePlus,
  Frame,
  GalleryVertical,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  ListIndentDecrease,
  ListIndentIncrease,
  Lock,
  LockOpen,
  Magnet,
  Package,
  Maximize,
  MonitorSmartphone,
  Minus,
  MousePointerClick,
  PanelLeftClose,
  Pencil,
  Plus,
  PanelLeftOpen,
  Redo2,
  RotateCcw,
  Scaling,
  Save,
  SlidersHorizontal,
  Trash,
  TriangleAlert,
  Type,
  Upload,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  DEVICE_PRESETS,
  GUI_TEMPLATES,
  GUI_CLASS_NAMES,
  ROBLOX_FONTS,
  absoluteRects,
  analyzeDeviceIssues,
  addElement,
  countDuplicateNames,
  countElements,
  createElement,
  createTemplate,
  customDevice,
  defaultAutoScaleReference,
  deviceOrientation,
  devicePresetById,
  duplicateElements,
  effectiveRootRect,
  exportFileBaseName,
  exportProjectRbxmx,
  findElement,
  isDescendantOf,
  parseProjectJson,
  planAutoScale,
  rectToUDim2,
  removeElements,
  reorderElement,
  reparentElement,
  safeAreaRect,
  sanitizeProject,
  serializeProjectJson,
  snapRect,
  swapDeviceOrientation,
  uniqueElementName,
  updateElement,
  type AutoScaleScope,
  type DevicePreset,
  type GuiClassName,
  type GuiElement,
  type GuiProject,
  type GuiTemplateKind,
  type Rect,
} from "@/lib/guiBuilder";
import { parseAssetInput } from "@/lib/assetIdParser";

const AUTOSAVE_KEY = "cresttools-gui-builder-autosave-v1";
const DEVICE_KEY = "cresttools-gui-builder-device-v1";
const GRID = 8;

const CLASS_ICONS: Record<GuiClassName, React.ComponentType<{ className?: string }>> = {
  Frame: Frame,
  TextLabel: Type,
  TextButton: MousePointerClick,
  ImageLabel: ImageIcon,
  ImageButton: MousePointerClick,
  ScrollingFrame: GalleryVertical,
};

const CLASS_LABELS: Record<GuiClassName, string> = {
  Frame: "Frame",
  TextLabel: "TextLabel",
  TextButton: "TextButton",
  ImageLabel: "ImageLabel",
  ImageButton: "ImageButton",
  ScrollingFrame: "ScrollingFrame",
};

function hexToRgba(hex: string, alpha: number): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return hex;
  const value = parseInt(match[1], 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

const round = (value: number, digits = 4) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

type SidebarMode = "auto" | "open" | "closed";
type MobilePanel = "layers" | "properties" | "device" | "autoscale" | "export" | null;
type RightPanel = "properties" | "device" | "autoscale" | "export";

interface DragState {
  kind: "move" | "resize";
  handle: string;
  startX: number;
  startY: number;
  startProject: GuiProject;
  /** Rect awal tiap elemen yang ikut bergerak + rect parent-nya. */
  items: { id: string; rect: Rect; parentRect: Rect; element: GuiElement }[];
  primaryId: string;
  moved: boolean;
}

export default function GuiBuilderPage() {
  const [project, setProject] = useState<GuiProject>(() => createTemplate("hud"));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [sidebarMode, setSidebarMode] = useState<SidebarMode>("auto");
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>(null);
  const [rightPanel, setRightPanel] = useState<RightPanel>("properties");
  const [deviceId, setDeviceId] = useState<string>("reference");
  const [customSize, setCustomSize] = useState({ width: 390, height: 844 });
  const [showOverlay, setShowOverlay] = useState(true);
  const [autoScaleScope, setAutoScaleScope] = useState<AutoScaleScope>("all");
  const [autoScaleReferenceId, setAutoScaleReferenceId] = useState<string>("auto");
  const [autoScaleAfter, setAutoScaleAfter] = useState<string>("current");
  const [autoScaleOptions, setAutoScaleOptions] = useState({
    convertToScale: true,
    aspectRatio: true,
    text: true,
    uiScale: true,
  });
  const [zoom, setZoom] = useState(1);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const renameCancelledRef = useRef(false);
  const [autosavedAt, setAutosavedAt] = useState<string | null>(null);
  const [canvasArea, setCanvasArea] = useState({ width: 960, height: 540 });

  const [history, setHistory] = useState<{ past: GuiProject[]; future: GuiProject[] }>({
    past: [],
    future: [],
  });
  const [transientSnapshot, setTransientSnapshot] = useState<GuiProject | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [autosaveLoaded, setAutosaveLoaded] = useState(false);
  const canvasAreaRef = useRef<HTMLDivElement | null>(null);

  const children = project.root.children;
  const device: DevicePreset =
    deviceId === "custom"
      ? customDevice(customSize.width, customSize.height)
      : devicePresetById(deviceId);
  const rootRect = useMemo(
    () => effectiveRootRect(device, project.root.ignoreGuiInset),
    [device, project.root.ignoreGuiInset],
  );
  const rects = useMemo(() => absoluteRects(children, rootRect), [children, rootRect]);
  const deviceIssues = useMemo(
    () => analyzeDeviceIssues(children, device, project.root.ignoreGuiInset),
    [children, device, project.root.ignoreGuiInset],
  );
  const clippedCount = useMemo(
    () => [...deviceIssues.values()].filter((issue) => issue.clipped).length,
    [deviceIssues],
  );
  const autoScaleReference: DevicePreset =
    autoScaleReferenceId === "auto"
      ? defaultAutoScaleReference(device)
      : autoScaleReferenceId === "current"
        ? device
        : devicePresetById(autoScaleReferenceId);
  // Rencana Auto Scale dihitung terus tapi TIDAK diterapkan sampai user
  // klik Terapkan — panelnya menampilkan daftar perubahannya dulu.
  const autoScalePlan = useMemo(
    () =>
      planAutoScale(project, {
        scope: autoScaleScope,
        selectedIds,
        reference: autoScaleReference,
        ...autoScaleOptions,
      }),
    [autoScaleOptions, autoScaleReference, autoScaleScope, project, selectedIds],
  );
  const primaryId = selectedIds[selectedIds.length - 1] ?? null;
  const primary = primaryId ? findElement(children, primaryId)?.element ?? null : null;
  const elementCount = useMemo(() => countElements(children), [children]);

  const fitScale = Math.min(
    Math.max(canvasArea.width - 32, 160) / device.width,
    Math.max(canvasArea.height - 32, 120) / device.height,
  );
  const scale = fitScale * zoom;

  // --- riwayat undo/redo -------------------------------------------------
  const pushHistory = useCallback((snapshot: GuiProject) => {
    setHistory((current) => ({
      past: [...current.past.slice(-59), snapshot],
      future: [],
    }));
  }, []);

  const commit = useCallback(
    (next: GuiProject) => {
      setTransientSnapshot(null);
      pushHistory(project);
      setProject(next);
    },
    [project, pushHistory],
  );

  const commitChildren = useCallback(
    (nextChildren: GuiElement[]) => {
      if (nextChildren === children) return;
      commit({ ...project, root: { ...project.root, children: nextChildren } });
    },
    [children, commit, project],
  );

  const undo = useCallback(() => {
    const past = history.past;
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setHistory({
      past: past.slice(0, -1),
      future: [project, ...history.future],
    });
    setProject(previous);
    setSelectedIds((ids) =>
      ids.filter((id) => findElement(previous.root.children, id) !== null),
    );
  }, [history, project]);

  const redo = useCallback(() => {
    const future = history.future;
    if (future.length === 0) return;
    const [next, ...rest] = future;
    setHistory({ future: rest, past: [...history.past, project] });
    setProject(next);
  }, [history, project]);

  // Edit berkelanjutan (ketik di properties): snapshot diambil saat fokus,
  // riwayat baru dicatat saat blur — undo tidak spam per ketikan.
  const beginTransient = useCallback(() => {
    setTransientSnapshot((current) => current ?? project);
  }, [project]);

  const endTransient = useCallback(() => {
    if (transientSnapshot && transientSnapshot !== project) {
      pushHistory(transientSnapshot);
    }
    setTransientSnapshot(null);
  }, [project, pushHistory, transientSnapshot]);

  const patchPrimary = useCallback(
    (patch: Partial<GuiElement>, record = false) => {
      if (!primaryId) return;
      const nextChildren = updateElement(children, primaryId, patch);
      if (record) commitChildren(nextChildren);
      else setProject({ ...project, root: { ...project.root, children: nextChildren } });
    },
    [children, commitChildren, primaryId, project],
  );

  // --- autosave localStorage --------------------------------------------
  useEffect(() => {
    // Baca autosave sekali setelah mount (localStorage tidak ada di server).
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(AUTOSAVE_KEY);
        if (raw) {
          const restored = sanitizeProject(JSON.parse(raw));
          if (restored) {
            setProject(restored);
            setNotice("Project terakhir lu kebuka lagi dari autosave browser ini.");
          }
        }
      } catch {
        /* autosave rusak: abaikan, mulai dari template */
      }
      setAutosaveLoaded(true);
    });
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(DEVICE_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw) as {
          deviceId?: string;
          customSize?: { width?: number; height?: number };
          showOverlay?: boolean;
        };
        if (saved.deviceId) setDeviceId(saved.deviceId);
        if (saved.customSize) {
          setCustomSize({
            width: saved.customSize.width ?? 390,
            height: saved.customSize.height ?? 844,
          });
        }
        if (typeof saved.showOverlay === "boolean") setShowOverlay(saved.showOverlay);
      } catch {
        /* pilihan device rusak: pakai referensi */
      }
    });
  }, []);

  useEffect(() => {
    if (!autosaveLoaded) return;
    try {
      localStorage.setItem(DEVICE_KEY, JSON.stringify({ deviceId, customSize, showOverlay }));
    } catch {
      /* storage diblokir: preview tetap jalan */
    }
  }, [autosaveLoaded, customSize, deviceId, showOverlay]);

  useEffect(() => {
    if (!autosaveLoaded) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(project));
        setAutosavedAt(
          new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
        );
      } catch {
        /* storage penuh/diblokir: editor tetap jalan tanpa autosave */
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [autosaveLoaded, project]);

  // --- ukur area canvas buat skala fit -----------------------------------
  useEffect(() => {
    const node = canvasAreaRef.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setCanvasArea({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // --- aksi elemen --------------------------------------------------------
  const addNewElement = useCallback(
    (className: GuiClassName) => {
      const parentId =
        primary && !primary.editorLocked ? primary.id : null;
      const element = createElement(className, {
        name: uniqueElementName(children, className),
      });
      if (parentId) {
        element.position = { x: { scale: 0.5, offset: 0 }, y: { scale: 0.5, offset: 0 } };
        setExpandedIds((ids) => (ids.includes(parentId) ? ids : [...ids, parentId]));
      }
      commitChildren(addElement(children, parentId, element));
      setSelectedIds([element.id]);
      setNotice(
        parentId
          ? `${element.name} ditambah di dalam ${primary?.name}.`
          : `${element.name} ditambah ke ScreenGui.`,
      );
    },
    [children, commitChildren, primary],
  );

  const deleteSelected = useCallback(() => {
    const deletable = selectedIds.filter((id) => {
      const found = findElement(children, id);
      return found && !found.element.editorLocked;
    });
    if (deletable.length === 0) return;
    commitChildren(removeElements(children, deletable));
    setSelectedIds([]);
  }, [children, commitChildren, selectedIds]);

  const duplicateSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const result = duplicateElements(children, selectedIds);
    if (result.newIds.length === 0) return;
    commitChildren(result.children);
    setSelectedIds(result.newIds);
  }, [children, commitChildren, selectedIds]);

  const replaceProject = useCallback(
    (next: GuiProject, message: string) => {
      commit(next);
      setSelectedIds([]);
      setExpandedIds([]);
      setNotice(message);
    },
    [commit],
  );

  const loadTemplate = useCallback(
    (kind: GuiTemplateKind) => {
      if (
        elementCount > 0 &&
        !window.confirm(
          "Ganti isi canvas sekarang? Project yang lagi dibuka bakal ketimpa (masih bisa undo).",
        )
      ) {
        return;
      }
      const label = GUI_TEMPLATES.find((template) => template.kind === kind)?.label;
      replaceProject(
        createTemplate(kind),
        kind === "blank"
          ? "Canvas kosong siap. Tambah elemen dari sidebar."
          : `${label ?? "Template"} dimuat. Cek preview Mobile Landscape/Portrait, lalu export kalau sudah pas.`,
      );
    },
    [elementCount, replaceProject],
  );

  // --- export .rbxmx + simpan/buka JSON -----------------------------------
  const downloadTextFile = useCallback((filename: string, text: string, type: string) => {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  const downloadRbxmx = useCallback(() => {
    const filename = `${exportFileBaseName(project.root.name)}.rbxmx`;
    downloadTextFile(filename, exportProjectRbxmx(project), "application/xml");
    setNotice(
      project.wrapInModel
        ? `${filename} ke-download, isinya Model > ${project.root.name}. Di Studio: drag file-nya ke StarterGui, lalu pindahkan ScreenGui di dalam Model ke StarterGui (Model-nya boleh dihapus).`
        : `${filename} ke-download. Di Studio: drag file-nya langsung ke StarterGui, lalu Play buat cek hasilnya.`,
    );
  }, [downloadTextFile, project]);

  const downloadProjectJson = useCallback(() => {
    const filename = `${exportFileBaseName(project.root.name)}.crestgui.json`;
    downloadTextFile(filename, serializeProjectJson(project), "application/json");
    setNotice(`${filename} ke-download. Simpan baik-baik — file itu project lu, bisa dibuka lagi dari panel Export.`);
  }, [downloadTextFile, project]);

  const importProjectJson = useCallback(
    async (file: File) => {
      const text = await file.text();
      const result = parseProjectJson(text);
      if (!result.ok) {
        setNotice(result.error);
        return;
      }
      if (
        elementCount > 0 &&
        !window.confirm(
          `Buka project "${result.project.root.name}" dari ${file.name}? Canvas sekarang bakal ketimpa (masih bisa undo).`,
        )
      ) {
        return;
      }
      replaceProject(
        result.project,
        `Project "${result.project.root.name}" kebuka dari ${file.name}.`,
      );
    },
    [elementCount, replaceProject],
  );

  const resetAutosave = useCallback(() => {
    if (
      !window.confirm(
        "Hapus autosave dan balik ke template HUD? Ini tidak bisa di-undo dari storage, tapi canvas sekarang masih bisa di-undo sekali.",
      )
    ) {
      return;
    }
    try {
      localStorage.removeItem(AUTOSAVE_KEY);
    } catch {
      /* abaikan */
    }
    replaceProject(createTemplate("hud"), "Autosave dihapus, template HUD dimuat ulang.");
  }, [replaceProject]);

  // --- keyboard -----------------------------------------------------------
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (typing) return;
      if (mod && event.key.toLowerCase() === "d") {
        event.preventDefault();
        duplicateSelected();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        deleteSelected();
        return;
      }
      if (event.key === "Escape") {
        setSelectedIds([]);
        setMobilePanel(null);
        return;
      }
      const arrows: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const arrow = arrows[event.key];
      if (arrow && selectedIds.length > 0) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        let nextChildren = children;
        for (const id of selectedIds) {
          const found = findElement(nextChildren, id);
          if (!found || found.element.editorLocked) continue;
          const el = found.element;
          nextChildren = updateElement(nextChildren, id, {
            position: {
              x: { scale: el.position.x.scale, offset: el.position.x.offset + arrow[0] * step },
              y: { scale: el.position.y.scale, offset: el.position.y.offset + arrow[1] * step },
            },
          });
        }
        commitChildren(nextChildren);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [children, commitChildren, deleteSelected, duplicateSelected, redo, selectedIds, undo]);

  // --- drag & resize di canvas -------------------------------------------
  const toLogical = useCallback(
    (event: React.PointerEvent) => {
      const canvas = (event.currentTarget as HTMLElement).closest(
        "[data-gui-canvas]",
      );
      const rect = canvas?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (event.clientX - rect.left) / scale,
        y: (event.clientY - rect.top) / scale,
      };
    },
    [scale],
  );

  /** Elemen terpilih yang tidak ikut terangkut parent-nya sendiri. */
  const topLevelSelected = useCallback(
    (ids: string[]) =>
      ids.filter(
        (id) =>
          !ids.some((other) => other !== id && isDescendantOf(children, other, id)),
      ),
    [children],
  );

  const startDrag = useCallback(
    (
      event: React.PointerEvent,
      kind: "move" | "resize",
      handle: string,
      clickedId: string,
    ) => {
      const clicked = findElement(children, clickedId);
      if (!clicked) return;
      let ids = selectedIds;
      if (kind === "move" && !ids.includes(clickedId)) {
        ids = event.shiftKey ? [...ids, clickedId] : [clickedId];
        setSelectedIds(ids);
      }
      if (kind === "resize") ids = [clickedId];
      const movable = topLevelSelected(ids).filter((id) => {
        const found = findElement(children, id);
        return found && !found.element.editorLocked && !found.element.editorHidden;
      });
      if (movable.length === 0) return;
      const items = movable.map((id) => {
        const found = findElement(children, id)!;
        const parentRect = found.parentId
          ? rects.get(found.parentId) ?? rootRect
          : rootRect;
        return {
          id,
          rect: rects.get(id) ?? rootRect,
          parentRect,
          element: found.element,
        };
      });
      const point = toLogical(event);
      setDrag({
        kind,
        handle,
        startX: point.x,
        startY: point.y,
        startProject: project,
        items,
        primaryId: clickedId,
        moved: false,
      });
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    },
    [children, project, rects, rootRect, selectedIds, toLogical, topLevelSelected],
  );

  const snapTargetsFor = useCallback(
    (primaryItem: DragState["items"][number]) => {
      const found = findElement(children, primaryItem.id);
      const targetsX = [
        primaryItem.parentRect.x,
        primaryItem.parentRect.x + primaryItem.parentRect.width / 2,
        primaryItem.parentRect.x + primaryItem.parentRect.width,
      ];
      const targetsY = [
        primaryItem.parentRect.y,
        primaryItem.parentRect.y + primaryItem.parentRect.height / 2,
        primaryItem.parentRect.y + primaryItem.parentRect.height,
      ];
      if (found) {
        for (const sibling of found.siblings) {
          if (sibling.id === primaryItem.id) continue;
          const siblingRect = rects.get(sibling.id);
          if (!siblingRect) continue;
          targetsX.push(
            siblingRect.x,
            siblingRect.x + siblingRect.width / 2,
            siblingRect.x + siblingRect.width,
          );
          targetsY.push(
            siblingRect.y,
            siblingRect.y + siblingRect.height / 2,
            siblingRect.y + siblingRect.height,
          );
        }
      }
      return { targetsX, targetsY };
    },
    [children, rects],
  );

  const onCanvasPointerMove = useCallback(
    (event: React.PointerEvent) => {
      if (!drag) return;
      const point = toLogical(event);
      const dx = point.x - drag.startX;
      const dy = point.y - drag.startY;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 1.5) return;
      if (!drag.moved) setDrag({ ...drag, moved: true });
      const primaryItem =
        drag.items.find((item) => item.id === drag.primaryId) ?? drag.items[0];
      let nextChildren = drag.startProject.root.children;

      if (drag.kind === "move") {
        let proposed: Rect = {
          ...primaryItem.rect,
          x: primaryItem.rect.x + dx,
          y: primaryItem.rect.y + dy,
        };
        let guideX: number | null = null;
        let guideY: number | null = null;
        if (snapEnabled) {
          const { targetsX, targetsY } = snapTargetsFor(primaryItem);
          const snapped = snapRect(proposed, targetsX, targetsY, GRID, 7);
          proposed = snapped.rect;
          guideX = snapped.guideX;
          guideY = snapped.guideY;
        }
        setGuides({ x: guideX, y: guideY });
        const appliedDx = proposed.x - primaryItem.rect.x;
        const appliedDy = proposed.y - primaryItem.rect.y;
        for (const item of drag.items) {
          const rect: Rect = {
            ...item.rect,
            x: item.rect.x + appliedDx,
            y: item.rect.y + appliedDy,
          };
          const converted = rectToUDim2(rect, item.parentRect, item.element.anchorPoint, {
            position: item.element.position,
            size: item.element.size,
          });
          nextChildren = updateElement(nextChildren, item.id, {
            position: {
              x: { scale: converted.position.x.scale, offset: round(converted.position.x.offset, 2) },
              y: { scale: converted.position.y.scale, offset: round(converted.position.y.offset, 2) },
            },
          });
        }
      } else {
        const item = primaryItem;
        let { x, y, width, height } = item.rect;
        const handle = drag.handle;
        if (handle.includes("e")) width = item.rect.width + dx;
        if (handle.includes("s")) height = item.rect.height + dy;
        if (handle.includes("w")) {
          x = item.rect.x + dx;
          width = item.rect.width - dx;
        }
        if (handle.includes("n")) {
          y = item.rect.y + dy;
          height = item.rect.height - dy;
        }
        if (snapEnabled) {
          const { targetsX, targetsY } = snapTargetsFor(item);
          const snapEdge = (value: number, targets: number[]) => {
            let best = value;
            let bestDelta = 7;
            for (const target of targets) {
              if (Math.abs(target - value) < bestDelta) {
                bestDelta = Math.abs(target - value);
                best = target;
              }
            }
            if (best === value) {
              const gridValue = Math.round(value / GRID) * GRID;
              if (Math.abs(gridValue - value) <= 7) best = gridValue;
            }
            return best;
          };
          if (handle.includes("e")) width = snapEdge(x + width, targetsX) - x;
          if (handle.includes("w")) {
            const snappedX = snapEdge(x, targetsX);
            width += x - snappedX;
            x = snappedX;
          }
          if (handle.includes("s")) height = snapEdge(y + height, targetsY) - y;
          if (handle.includes("n")) {
            const snappedY = snapEdge(y, targetsY);
            height += y - snappedY;
            y = snappedY;
          }
        }
        width = Math.max(8, width);
        height = Math.max(8, height);
        if (handle.includes("w")) x = item.rect.x + item.rect.width - width;
        if (handle.includes("n")) y = item.rect.y + item.rect.height - height;
        const converted = rectToUDim2(
          { x, y, width, height },
          item.parentRect,
          item.element.anchorPoint,
          { position: item.element.position, size: item.element.size },
        );
        nextChildren = updateElement(nextChildren, item.id, {
          position: {
            x: { scale: converted.position.x.scale, offset: round(converted.position.x.offset, 2) },
            y: { scale: converted.position.y.scale, offset: round(converted.position.y.offset, 2) },
          },
          size: {
            x: { scale: converted.size.x.scale, offset: round(converted.size.x.offset, 2) },
            y: { scale: converted.size.y.scale, offset: round(converted.size.y.offset, 2) },
          },
        });
      }
      setProject({
        ...drag.startProject,
        root: { ...drag.startProject.root, children: nextChildren },
      });
    },
    [drag, snapEnabled, snapTargetsFor, toLogical],
  );

  const endDrag = useCallback(() => {
    setGuides({ x: null, y: null });
    if (drag?.moved) pushHistory(drag.startProject);
    setDrag(null);
  }, [drag, pushHistory]);

  const selectFromCanvas = useCallback(
    (event: React.PointerEvent, id: string) => {
      event.stopPropagation();
      if (event.shiftKey) {
        setSelectedIds((ids) =>
          ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id],
        );
        return;
      }
      if (!selectedIds.includes(id)) setSelectedIds([id]);
      startDrag(event, "move", "", id);
    },
    [selectedIds, startDrag],
  );

  // --- render elemen canvas ----------------------------------------------
  const renderElement = (element: GuiElement): React.ReactNode => {
    const rect = rects.get(element.id);
    if (!rect) return null;
    const isText = element.className === "TextLabel" || element.className === "TextButton";
    const isImage = element.className === "ImageLabel" || element.className === "ImageButton";
    const ghost = element.editorHidden || !element.visible;
    const corner = element.modifiers.cornerRadius;
    const borderRadius = corner
      ? Math.max(0, corner.scale * Math.min(rect.width, rect.height) + corner.offset) * scale
      : 0;
    const stroke = element.modifiers.stroke;
    const padding = element.modifiers.padding;
    const fontSize = element.textScaled
      ? Math.max(8, rect.height * 0.42) * scale
      : element.textSize * scale;
    return (
      <div
        key={element.id}
        role="button"
        aria-label={`${element.className} ${element.name}`}
        tabIndex={-1}
        onPointerDown={(event) => selectFromCanvas(event, element.id)}
        className={`absolute touch-none select-none ${
          element.editorLocked ? "cursor-not-allowed" : "cursor-move"
        } ${
          (element.className === "TextButton" || element.className === "ImageButton") &&
          element.autoButtonColor &&
          element.active
            ? "hover:brightness-95 active:brightness-90"
            : ""
        }`}
        style={{
          left: rect.x * scale,
          top: rect.y * scale,
          width: Math.max(2, rect.width * scale),
          height: Math.max(2, rect.height * scale),
          zIndex: element.zIndex,
          transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
          backgroundColor: hexToRgba(
            element.backgroundColor,
            1 - element.backgroundTransparency,
          ),
          border:
            element.borderSizePixel > 0
              ? `${element.borderSizePixel * scale}px solid ${element.borderColor}`
              : undefined,
          borderRadius,
          boxShadow: stroke
            ? `inset 0 0 0 ${Math.max(1, stroke.thickness * scale)}px ${hexToRgba(
                stroke.color,
                1 - stroke.transparency,
              )}`
            : undefined,
          opacity: ghost ? 0.3 : 1,
          outline: ghost ? "1px dashed #0369a1" : undefined,
          outlineOffset: -1,
          // ClipsDescendants dihormati apa adanya; tanpa itu anak boleh
          // keluar kotak seperti di Studio.
          overflow: element.clipsDescendants ? "hidden" : "visible",
          display: "flex",
          alignItems:
            element.textYAlignment === "Top"
              ? "flex-start"
              : element.textYAlignment === "Bottom"
                ? "flex-end"
                : "center",
          justifyContent:
            element.textXAlignment === "Left"
              ? "flex-start"
              : element.textXAlignment === "Right"
                ? "flex-end"
                : "center",
          padding: padding
            ? `${padding.top * scale}px ${padding.right * scale}px ${padding.bottom * scale}px ${padding.left * scale}px`
            : undefined,
        }}
      >
        {isText && (
          <span
            className="pointer-events-none w-full"
            style={{
              color: hexToRgba(element.textColor, 1 - element.textTransparency),
              WebkitTextStroke:
                element.textStrokeTransparency < 1
                  ? `${Math.max(1, scale)}px ${hexToRgba(
                      element.textStrokeColor,
                      1 - element.textStrokeTransparency,
                    )}`
                  : undefined,
              fontSize,
              fontWeight: element.font.toLowerCase().includes("bold") ||
              element.font.toLowerCase().includes("black")
                ? 800
                : 500,
              textAlign:
                element.textXAlignment === "Left"
                  ? "left"
                  : element.textXAlignment === "Right"
                    ? "right"
                    : "center",
              whiteSpace: element.textWrapped ? "pre-wrap" : "nowrap",
              overflow: "hidden",
              lineHeight: 1.15,
            }}
          >
            {element.text}
          </span>
        )}
        {isImage && (
          <span
            className="pointer-events-none flex h-full w-full flex-col items-center justify-center gap-1 text-center"
            style={{
              color: element.imageColor === "#ffffff" ? "#0369a1" : element.imageColor,
              fontSize: Math.max(9, 11 * scale),
              opacity: 1 - element.imageTransparency,
              backgroundImage:
                "repeating-conic-gradient(rgba(23,23,23,0.08) 0% 25%, transparent 0% 50%)",
              backgroundSize: `${16 * scale}px ${16 * scale}px`,
            }}
          >
            <ImageIcon className="h-5 w-5" />
            <span className="max-w-full truncate px-1 font-mono">
              {element.image || "belum ada Image ID"}
            </span>
          </span>
        )}
        {element.className === "ScrollingFrame" &&
          element.scrollingDirection !== "X" && (
            <span
              className="pointer-events-none absolute top-1 right-1 bottom-1 rounded-full bg-[#171717]/35"
              style={{ width: Math.max(3, element.scrollBarThickness * scale) }}
            />
          )}
        {element.className === "ScrollingFrame" &&
          element.scrollingDirection !== "Y" && (
            <span
              className="pointer-events-none absolute right-1 bottom-1 left-1 rounded-full bg-[#171717]/35"
              style={{ height: Math.max(3, element.scrollBarThickness * scale) }}
            />
          )}
        {element.children.map(renderElement)}
      </div>
    );
  };

  const handles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
  const handleCursor: Record<string, string> = {
    nw: "cursor-nwse-resize",
    se: "cursor-nwse-resize",
    ne: "cursor-nesw-resize",
    sw: "cursor-nesw-resize",
    n: "cursor-ns-resize",
    s: "cursor-ns-resize",
    e: "cursor-ew-resize",
    w: "cursor-ew-resize",
  };
  const handlePosition = (handle: string, rect: Rect) => {
    const x = handle.includes("w")
      ? rect.x
      : handle.includes("e")
        ? rect.x + rect.width
        : rect.x + rect.width / 2;
    const y = handle.includes("n")
      ? rect.y
      : handle.includes("s")
        ? rect.y + rect.height
        : rect.y + rect.height / 2;
    return { left: x * scale - 6, top: y * scale - 6 };
  };

  // --- sidebar -------------------------------------------------------------
  const labelClass =
    sidebarMode === "open"
      ? "inline"
      : sidebarMode === "closed"
        ? "hidden"
        : "hidden lg:inline";
  const sidebarWidthClass =
    sidebarMode === "open"
      ? "w-52"
      : sidebarMode === "closed"
        ? "w-14"
        : "w-14 lg:w-56";
  const toggleSidebar = () => {
    if (sidebarMode === "auto") {
      setSidebarMode(window.innerWidth >= 1024 ? "closed" : "open");
    } else {
      setSidebarMode(sidebarMode === "open" ? "closed" : "open");
    }
  };

  const sidebarButton = (
    key: string,
    icon: React.ReactNode,
    label: string,
    onClick: () => void,
    options: { disabled?: boolean; active?: boolean; className?: string } = {},
  ) => (
    <button
      key={key}
      type="button"
      title={label}
      aria-label={label}
      disabled={options.disabled}
      onClick={onClick}
      className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-35 lg:min-h-10 lg:text-xs ${
        options.active
          ? "bg-[#38bdf8] text-[#171717]"
          : "text-[#faf6ee] hover:bg-white/10"
      } ${options.className ?? ""}`}
    >
      <span className="shrink-0">{icon}</span>
      <span className={`truncate ${labelClass}`}>{label}</span>
    </button>
  );

  const sidebarSection = (title: string) => (
    <p
      className={`px-2.5 pt-3 pb-1 font-mono text-[10px] font-bold tracking-widest text-[#38bdf8] uppercase ${
        sidebarMode === "closed" ? "hidden" : "hidden lg:block"
      } ${sidebarMode === "open" ? "!block" : ""}`}
    >
      {title}
    </p>
  );

  // --- layers ---------------------------------------------------------------
  const toggleExpanded = (id: string) =>
    setExpandedIds((ids) =>
      ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id],
    );

  const patchById = (id: string, patch: Partial<GuiElement>) =>
    commitChildren(updateElement(children, id, patch));

  const startRename = (element: GuiElement) => {
    renameCancelledRef.current = false;
    setRenamingId(element.id);
    setRenameText(element.name);
    setSelectedIds([element.id]);
  };

  const finishRename = (element: GuiElement) => {
    if (renameCancelledRef.current) {
      renameCancelledRef.current = false;
      setRenamingId(null);
      return;
    }
    const nextName = renameText.trim() || element.className;
    setRenamingId(null);
    if (nextName !== element.name) patchById(element.id, { name: nextName });
  };

  const indentElement = (id: string) => {
    const found = findElement(children, id);
    if (!found || found.index === 0) return;
    const previousSibling = found.siblings[found.index - 1];
    const next = reparentElement(children, id, previousSibling.id);
    if (next) {
      commitChildren(next);
      setExpandedIds((ids) =>
        ids.includes(previousSibling.id) ? ids : [...ids, previousSibling.id],
      );
    }
  };

  const outdentElement = (id: string) => {
    const found = findElement(children, id);
    if (!found || found.parentId === null) return;
    const parent = findElement(children, found.parentId);
    if (!parent) return;
    const next = reparentElement(children, id, parent.parentId, parent.index + 1);
    if (next) commitChildren(next);
  };

  const renderLayerRows = (elements: GuiElement[], depth: number): React.ReactNode =>
    elements.map((element) => {
      const Icon = CLASS_ICONS[element.className];
      const expanded = expandedIds.includes(element.id);
      const selected = selectedIds.includes(element.id);
      return (
        <div key={element.id}>
          <div
            className={`group flex items-center gap-1 rounded-lg pr-1 ${
              selected ? "bg-[#38bdf8]/25" : "hover:bg-black/5"
            }`}
            style={{ paddingLeft: 4 + depth * 14 }}
          >
            <button
              type="button"
              aria-label={expanded ? "Ciutkan" : "Buka anak elemen"}
              className={`shrink-0 rounded p-0.5 text-neutral-500 ${
                element.children.length === 0 ? "invisible" : ""
              }`}
              onClick={() => toggleExpanded(element.id)}
            >
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            {renamingId === element.id ? (
              <span className="flex min-w-0 flex-1 items-center gap-1.5 py-1">
                <Icon className="h-4 w-4 shrink-0 text-[#0369a1]" />
                <input
                  autoFocus
                  value={renameText}
                  aria-label={`Nama ${element.className}`}
                  enterKeyHint="done"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  onChange={(event) => setRenameText(event.target.value)}
                  onFocus={(event) => event.currentTarget.select()}
                  onBlur={() => finishRename(element)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                    if (event.key === "Escape") {
                      renameCancelledRef.current = true;
                      event.currentTarget.blur();
                    }
                  }}
                  className="min-h-11 min-w-0 flex-1 rounded-lg border-2 border-[#0369a1] bg-white px-2 text-base font-bold outline-none lg:min-h-9 lg:text-sm"
                />
              </span>
            ) : (
              <button
                type="button"
                className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 py-1.5 text-left lg:min-h-9"
                onClick={(event) => {
                  if (event.shiftKey) {
                    setSelectedIds((ids) =>
                      ids.includes(element.id)
                        ? ids.filter((other) => other !== element.id)
                        : [...ids, element.id],
                    );
                  } else {
                    setSelectedIds([element.id]);
                  }
                }}
                onDoubleClick={() => startRename(element)}
              >
                <Icon className="h-4 w-4 shrink-0 text-[#0369a1]" />
                <span
                  className={`truncate text-sm font-bold lg:text-xs ${
                    element.editorHidden || !element.visible
                      ? "text-neutral-400 line-through"
                      : "text-neutral-900"
                  }`}
                >
                  {element.name}
                </span>
                <span className="shrink-0 font-mono text-[9px] text-neutral-400">
                  {element.className}
                </span>
                {deviceIssues.has(element.id) && (
                  <span
                    title={deviceIssues.get(element.id)?.reasons.join(" · ")}
                    className="shrink-0 text-rose-600"
                  >
                    <TriangleAlert className="h-4 w-4" />
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              title="Ganti nama"
              aria-label={`Ganti nama ${element.name}`}
              className="flex min-h-11 min-w-10 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-[#38bdf8]/20 hover:text-[#0369a1] lg:min-h-9 lg:min-w-8"
              onClick={() => startRename(element)}
            >
              <Pencil className="h-4 w-4" />
            </button>
            <span className="flex shrink-0 items-center">
              <button
                type="button"
                title="Naikkan urutan (lebih di atas)"
                aria-label={`Naikkan ${element.name}`}
                className="rounded p-1 text-neutral-500 hover:text-[#0369a1]"
                onClick={() => commitChildren(reorderElement(children, element.id, 1))}
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Turunkan urutan"
                aria-label={`Turunkan ${element.name}`}
                className="rounded p-1 text-neutral-500 hover:text-[#0369a1]"
                onClick={() => commitChildren(reorderElement(children, element.id, -1))}
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Masukkan ke elemen di atasnya (jadi anak)"
                aria-label={`Jadikan ${element.name} anak elemen di atasnya`}
                className="rounded p-1 text-neutral-500 hover:text-[#0369a1]"
                onClick={() => indentElement(element.id)}
              >
                <ListIndentIncrease className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Keluarkan dari parent"
                aria-label={`Keluarkan ${element.name} dari parent`}
                className="rounded p-1 text-neutral-500 hover:text-[#0369a1]"
                onClick={() => outdentElement(element.id)}
              >
                <ListIndentDecrease className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title={element.editorLocked ? "Buka kunci" : "Kunci di editor"}
                aria-label={`${element.editorLocked ? "Buka kunci" : "Kunci"} ${element.name}`}
                className="rounded p-1 text-neutral-500 hover:text-[#0369a1]"
                onClick={() =>
                  patchById(element.id, { editorLocked: !element.editorLocked })
                }
              >
                {element.editorLocked ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <LockOpen className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                title={element.editorHidden ? "Tampilkan di editor" : "Sembunyikan di editor"}
                aria-label={`${element.editorHidden ? "Tampilkan" : "Sembunyikan"} ${element.name}`}
                className="rounded p-1 text-neutral-500 hover:text-[#0369a1]"
                onClick={() =>
                  patchById(element.id, { editorHidden: !element.editorHidden })
                }
              >
                {element.editorHidden ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </span>
          </div>
          {expanded && element.children.length > 0 && (
            <div>{renderLayerRows(element.children, depth + 1)}</div>
          )}
        </div>
      );
    });

  const layersPanel = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b-2 border-[#171717]/10 px-3 py-2.5">
        <h2 className="flex items-center gap-2 text-sm font-black text-[#0369a1]">
          <Layers className="h-4 w-4" /> Layers
        </h2>
        <p className="mt-0.5 font-mono text-[10px] text-neutral-500">
          {project.root.name} · {elementCount} elemen
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {children.length === 0 ? (
          <p className="px-2 py-4 text-xs leading-relaxed text-neutral-500">
            Masih kosong bree. Tambah Frame/TextLabel dari sidebar, nanti
            pohon parent-child-nya muncul di sini.
          </p>
        ) : (
          renderLayerRows(children, 0)
        )}
      </div>
      <p className="border-t-2 border-[#171717]/10 px-3 py-2 text-[10px] leading-relaxed text-neutral-500">
        Ketuk pensil atau double-klik nama buat ganti nama. Shift-klik
        buat pilih banyak, panah indent buat masukin elemen jadi anak
        elemen di atasnya.
      </p>
    </div>
  );

  // --- properties ------------------------------------------------------------
  const flattenOptions = (
    elements: GuiElement[],
    depth: number,
  ): { id: string; label: string }[] =>
    elements.flatMap((element) => [
      { id: element.id, label: `${"— ".repeat(depth)}${element.name} (${element.className})` },
      ...flattenOptions(element.children, depth + 1),
    ]);

  const propertiesPanel = (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onFocus={beginTransient}
      onBlur={endTransient}
    >
      <div className="border-b-2 border-[#171717]/10 px-3 py-2.5">
        <h2 className="flex items-center gap-2 text-sm font-black text-[#0369a1]">
          <SlidersHorizontal className="h-4 w-4" /> Properties
        </h2>
        <p className="mt-0.5 truncate font-mono text-[10px] text-neutral-500">
          {primary
            ? `${primary.className} · ${primary.name}`
            : "ScreenGui root — klik elemen buat edit"}
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {!primary ? (
          <div className="space-y-4">
            <Section title="ScreenGui">
              <TextField
                label="Name"
                value={project.root.name}
                onChange={(value) =>
                  setProject({ ...project, root: { ...project.root, name: value } })
                }
              />
              <NumberField
                label="DisplayOrder"
                value={project.root.displayOrder}
                step={1}
                onChange={(value) =>
                  setProject({
                    ...project,
                    root: { ...project.root, displayOrder: Math.round(value) },
                  })
                }
              />
              <ToggleField
                label="IgnoreGuiInset"
                hint="GUI tembus area topbar Roblox"
                checked={project.root.ignoreGuiInset}
                onChange={(checked) =>
                  commit({
                    ...project,
                    root: { ...project.root, ignoreGuiInset: checked },
                  })
                }
              />
              <ToggleField
                label="ResetOnSpawn"
                hint="GUI dibuat ulang tiap respawn"
                checked={project.root.resetOnSpawn}
                onChange={(checked) =>
                  commit({
                    ...project,
                    root: { ...project.root, resetOnSpawn: checked },
                  })
                }
              />
              <ToggleField
                label="Bungkus Model saat export"
                hint="Hasil export dibungkus Model > ScreenGui biar rapi di Explorer"
                checked={project.wrapInModel}
                onChange={(checked) => commit({ ...project, wrapInModel: checked })}
              />
            </Section>
            <p className="rounded-xl border-2 border-dashed border-[#0284c7]/50 bg-[#38bdf8]/10 p-3 text-xs leading-relaxed text-neutral-700">
              Klik elemen di canvas atau layers buat edit Position/Size
              UDim2, AnchorPoint, warna, teks, dan modifier-nya. Geser
              langsung di canvas juga bisa — scale-nya dipertahankan, yang
              berubah offset-nya.
            </p>
          </div>
        ) : (
          <ElementProperties
            key={primary.id}
            element={primary}
            parentId={findElement(children, primary.id)?.parentId ?? null}
            parentOptions={flattenOptions(children, 0).filter(
              (option) =>
                option.id !== primary.id &&
                !isDescendantOf(children, primary.id, option.id),
            )}
            onPatch={patchPrimary}
            onReparent={(newParentId) => {
              const next = reparentElement(children, primary.id, newParentId);
              if (next) {
                commitChildren(next);
                if (newParentId) {
                  setExpandedIds((ids) =>
                    ids.includes(newParentId) ? ids : [...ids, newParentId],
                  );
                }
              } else {
                setNotice("Parent tujuan tidak valid (siklus) — elemen tidak dipindah.");
              }
            }}
            duplicateNameCount={countDuplicateNames(children, primary.name, primary.id)}
            onDuplicate={duplicateSelected}
            onDelete={deleteSelected}
            onNotice={setNotice}
          />
        )}
      </div>
    </div>
  );


  // --- panel device + auto scale -------------------------------------------
  const openPanel = (panel: RightPanel) => {
    setRightPanel(panel);
    if (window.innerWidth < 1024) setMobilePanel(panel);
  };

  const swapOrientation = () => {
    const swapped = swapDeviceOrientation(device);
    if (swapped.id === "custom") {
      setCustomSize({ width: swapped.width, height: swapped.height });
      setDeviceId("custom");
    } else {
      setDeviceId(swapped.id);
    }
    setNotice(
      `Preview sekarang ${swapped.label} ${swapped.width}×${swapped.height} (${deviceOrientation(swapped)}). Project tidak berubah.`,
    );
  };

  const devicePanel = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b-2 border-[#171717]/10 px-3 py-2.5">
        <h2 className="flex items-center gap-2 text-sm font-black text-[#0369a1]">
          <MonitorSmartphone className="h-4 w-4" /> Preview Device
        </h2>
        <p className="mt-0.5 text-xs leading-snug text-neutral-500">
          Ganti device cuma preview — project lu tidak berubah. Angka
          topbar/safe area perkiraan, di Roblox asli inset itu dinamis.
        </p>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Preset device">
          {DEVICE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={deviceId === preset.id}
              onClick={() => setDeviceId(preset.id)}
              className={`flex min-h-11 flex-col items-start justify-center rounded-xl border-2 px-3 py-2 text-left ${
                deviceId === preset.id
                  ? "border-[#171717] bg-[#38bdf8]"
                  : "border-[#171717]/25 bg-white hover:border-[#0369a1]"
              }`}
            >
              <span className="text-sm font-extrabold lg:text-xs">{preset.label}</span>
              <span className="font-mono text-[11px] text-neutral-600">
                {preset.width}×{preset.height}
              </span>
            </button>
          ))}
          <button
            type="button"
            aria-pressed={deviceId === "custom"}
            onClick={() => setDeviceId("custom")}
            className={`flex min-h-11 flex-col items-start justify-center rounded-xl border-2 px-3 py-2 text-left ${
              deviceId === "custom"
                ? "border-[#171717] bg-[#38bdf8]"
                : "border-[#171717]/25 bg-white hover:border-[#0369a1]"
            }`}
          >
            <span className="text-sm font-extrabold lg:text-xs">Custom</span>
            <span className="font-mono text-[11px] text-neutral-600">
              {customSize.width}×{customSize.height}
            </span>
          </button>
        </div>
        {deviceId === "custom" && (
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label="Lebar (px)"
              min={200}
              max={3840}
              step={10}
              value={customSize.width}
              onChange={(value) =>
                setCustomSize((current) => ({ ...current, width: Math.round(value) }))
              }
            />
            <NumberField
              label="Tinggi (px)"
              min={200}
              max={3840}
              step={10}
              value={customSize.height}
              onChange={(value) =>
                setCustomSize((current) => ({ ...current, height: Math.round(value) }))
              }
            />
          </div>
        )}
        <button
          type="button"
          onClick={swapOrientation}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-[#38bdf8] px-3 text-sm font-extrabold shadow-[3px_3px_0_#171717] lg:min-h-10 lg:text-xs"
        >
          <ArrowLeftRight className="h-4 w-4" />
          Tukar orientasi Portrait ⇄ Landscape
        </button>
        <p className="-mt-1 text-center text-xs font-bold text-neutral-600">
          Sekarang: {device.label} {device.width}×{device.height} ·{" "}
          {deviceOrientation(device)}
        </p>
        <ToggleField
          label="Overlay topbar + safe area"
          hint="Strip topbar Roblox ±58px (perkiraan) dan garis safe area di canvas"
          checked={showOverlay}
          onChange={setShowOverlay}
        />
        <ToggleField
          label="IgnoreGuiInset"
          hint="Nyala: GUI full screen, topbar menutupi atasnya. Mati: GUI mulai di bawah topbar"
          checked={project.root.ignoreGuiInset}
          onChange={(checked) =>
            commit({ ...project, root: { ...project.root, ignoreGuiInset: checked } })
          }
        />
        <div className="rounded-xl border-2 border-[#171717]/12 bg-white/60 p-3">
          <p className="text-sm font-extrabold text-neutral-900 lg:text-xs">
            {deviceIssues.size === 0
              ? `Aman di ${device.label} — tidak ada elemen kepotong/ketutup.`
              : `${deviceIssues.size} elemen bermasalah di ${device.label}${clippedCount > 0 ? ` (${clippedCount} kepotong layar)` : ""}:`}
          </p>
          {deviceIssues.size > 0 && (
            <ul className="mt-2 space-y-1.5">
              {[...deviceIssues.entries()].map(([id, issue]) => {
                const found = findElement(children, id);
                if (!found) return null;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-left text-sm font-bold text-rose-900 lg:min-h-9 lg:text-xs"
                      onClick={() => {
                        setSelectedIds([id]);
                        openPanel("properties");
                      }}
                    >
                      <TriangleAlert className="h-4 w-4 shrink-0" />
                      <span className="min-w-0">
                        {found.element.name}
                        <span className="block truncate text-xs font-semibold text-rose-700">
                          {issue.reasons.join(" · ")}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-2 text-xs leading-relaxed text-neutral-500">
            Elemen kepotong ditandai garis merah putus-putus di canvas dan
            ikon peringatan di Layers. Ketuk namanya buat langsung edit.
          </p>
        </div>
      </div>
    </div>
  );

  const autoScalePanel = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b-2 border-[#171717]/10 px-3 py-2.5">
        <h2 className="flex items-center gap-2 text-sm font-black text-[#0369a1]">
          <Scaling className="h-4 w-4" /> Auto Scale
        </h2>
        <p className="mt-0.5 text-xs leading-snug text-neutral-500">
          Offset diubah jadi scale biar GUI proporsional di semua device.
          Lihat dulu daftar perubahannya, baru terapkan — bisa di-undo
          sekali langkah.
        </p>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        <div>
          <p className={LABEL_CLASS}>Cakupan</p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Cakupan Auto Scale">
            {(
              [
                ["selected", "Terpilih"],
                ["subtree", "+ Anaknya"],
                ["all", "Semua"],
              ] as [AutoScaleScope, string][]
            ).map(([scope, label]) => (
              <button
                key={scope}
                type="button"
                aria-pressed={autoScaleScope === scope}
                onClick={() => setAutoScaleScope(scope)}
                className={`flex min-h-11 items-center justify-center rounded-xl border-2 px-2 text-sm font-extrabold lg:min-h-10 lg:text-xs ${
                  autoScaleScope === scope
                    ? "border-[#171717] bg-[#38bdf8]"
                    : "border-[#171717]/25 bg-white hover:border-[#0369a1]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {autoScaleScope !== "all" && selectedIds.length === 0 && (
            <p className="mt-1.5 text-xs font-semibold text-amber-800">
              Belum ada elemen dipilih — klik elemen di canvas/layers dulu,
              atau pilih cakupan Semua.
            </p>
          )}
        </div>
        <SelectField
          label="Device referensi desain"
          value={autoScaleReferenceId}
          options={[
            {
              value: "auto",
              label: `Otomatis ikut orientasi device aktif (${autoScaleReference.label} ${autoScaleReference.width}×${autoScaleReference.height})`,
            },
            { value: "reference", label: "Referensi editor 1280×720" },
            { value: "current", label: `Device preview sekarang (${device.label} ${device.width}×${device.height})` },
            ...DEVICE_PRESETS.filter((preset) => preset.id !== "reference").map(
              (preset) => ({
                value: preset.id,
                label: `${preset.label} ${preset.width}×${preset.height}`,
              }),
            ),
          ]}
          onChange={setAutoScaleReferenceId}
        />
        <p className="-mt-1 text-xs leading-relaxed text-neutral-500">
          Posisi/ukuran di device referensi dipertahankan persis; di device
          lain elemen ikut proporsional dan tetap nempel pojoknya.
        </p>
        <ToggleField
          label="Position/Size offset → scale"
          hint="Inti Auto Scale: pixel tetap jadi persen parent"
          checked={autoScaleOptions.convertToScale}
          onChange={(checked) =>
            setAutoScaleOptions((current) => ({ ...current, convertToScale: checked }))
          }
        />
        <ToggleField
          label="UIAspectRatioConstraint"
          hint="Bentuk elemen (lebar:tinggi) dipertahankan"
          checked={autoScaleOptions.aspectRatio}
          onChange={(checked) =>
            setAutoScaleOptions((current) => ({ ...current, aspectRatio: checked }))
          }
        />
        <ToggleField
          label="TextScaled + batas ukuran teks"
          hint="Teks ngikutin kotak, dibatasi UITextSizeConstraint"
          checked={autoScaleOptions.text}
          onChange={(checked) =>
            setAutoScaleOptions((current) => ({ ...current, text: checked }))
          }
        />
        <ToggleField
          label="UIScale elemen root-level"
          hint="Ditambah nilai 1 (tampilan tidak berubah), siap diatur responsif"
          checked={autoScaleOptions.uiScale}
          onChange={(checked) =>
            setAutoScaleOptions((current) => ({ ...current, uiScale: checked }))
          }
        />
        <div className="rounded-xl border-2 border-[#171717]/12 bg-white/60 p-3">
          <p className="text-sm font-extrabold text-neutral-900 lg:text-xs">
            {autoScalePlan.changes.length === 0
              ? "Tidak ada perubahan — elemen di cakupan ini sudah scale/modifier-nya lengkap."
              : `Preview: ${autoScalePlan.changes.length} elemen bakal berubah`}
          </p>
          {autoScalePlan.changes.length > 0 && (
            <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
              {autoScalePlan.changes.map((change) => (
                <li key={change.id} className="text-xs leading-relaxed">
                  <strong>
                    {change.name}{" "}
                    <span className="font-mono text-[10px] text-neutral-500">
                      {change.className}
                    </span>
                  </strong>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-neutral-600">
                    {change.descriptions.map((description) => (
                      <li key={description}>{description}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>
        <SelectField
          label="Sesudah terapkan, lihat hasil di"
          value={autoScaleAfter}
          options={[
            {
              value: "current",
              label: `Device aktif sekarang — ${device.label} ${device.width}×${device.height} (${deviceOrientation(device)})`,
            },
            { value: "phone-portrait", label: "Mobile Portrait 390×844" },
            { value: "phone-landscape", label: "Mobile Landscape 844×390" },
          ]}
          onChange={setAutoScaleAfter}
        />
        <div className="grid grid-cols-2 gap-2 pb-1">
          <button
            type="button"
            disabled={autoScalePlan.changes.length === 0}
            className="flex min-h-11 items-center justify-center rounded-xl border-2 border-[#171717] bg-[#38bdf8] px-3 text-sm font-extrabold shadow-[3px_3px_0_#171717] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
            onClick={() => {
              commit(autoScalePlan.project);
              const target =
                autoScaleAfter === "current"
                  ? device
                  : devicePresetById(autoScaleAfter);
              if (autoScaleAfter !== "current") setDeviceId(autoScaleAfter);
              setNotice(
                `Auto Scale diterapkan ke ${autoScalePlan.changes.length} elemen. Preview tetap di ${target.label} ${target.width}×${target.height} (${deviceOrientation(target)}) — Ctrl+Z kalau mau balik.`,
              );
            }}
          >
            Terapkan
          </button>
          <button
            type="button"
            className="flex min-h-11 items-center justify-center rounded-xl border-2 border-[#171717] bg-white px-3 text-sm font-extrabold"
            onClick={() => openPanel("properties")}
          >
            Batal
          </button>
        </div>
      </div>
    </div>
  );

  const exportPanel = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b-2 border-[#171717]/10 px-3 py-2.5">
        <h2 className="flex items-center gap-2 text-sm font-black text-[#0369a1]">
          <Package className="h-4 w-4" /> Export & Simpan
        </h2>
        <p className="mt-0.5 text-xs leading-snug text-neutral-500">
          Export .rbxmx buat di-drag ke StarterGui di Roblox Studio.
          Semua jalan di browser lu, project tidak naik server.
        </p>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        <div className="rounded-xl border-2 border-[#171717]/12 bg-white/60 p-3">
          <p className="text-sm font-extrabold text-neutral-900 lg:text-xs">
            {project.root.name} · {elementCount} elemen
          </p>
          <p className="mt-1 font-mono text-[11px] break-all text-neutral-500">
            {exportFileBaseName(project.root.name)}.rbxmx
            {project.wrapInModel ? ` — isi: Model > ${project.root.name} > ${elementCount} elemen` : ` — isi: ${project.root.name} (ScreenGui) > ${elementCount} elemen`}
          </p>
          {elementCount === 0 && (
            <p className="mt-2 text-xs font-semibold text-amber-800">
              Canvas masih kosong — export tetap jalan, tapi isinya
              ScreenGui kosong. Tambah elemen atau muat template dulu ya.
            </p>
          )}
        </div>
        <ToggleField
          label="Bungkus Model"
          hint="Nyala: file berisi Model > ScreenGui biar rapi. Mati: ScreenGui langsung, drag ke StarterGui beres"
          checked={project.wrapInModel}
          onChange={(checked) => commit({ ...project, wrapInModel: checked })}
        />
        <button
          type="button"
          onClick={downloadRbxmx}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-[#38bdf8] px-3 text-sm font-extrabold shadow-[3px_3px_0_#171717]"
        >
          <Download className="h-4 w-4" />
          Download .rbxmx
        </button>
        <div className="rounded-xl border-2 border-dashed border-[#0284c7]/50 bg-[#38bdf8]/10 p-3 text-xs leading-relaxed text-neutral-700">
          <p className="font-extrabold text-neutral-900">Cara pakai di Studio:</p>
          <ol className="mt-1 list-decimal space-y-1 pl-4">
            <li>Download file .rbxmx di atas.</li>
            {project.wrapInModel ? (
              <li>
                Drag file-nya ke <strong>StarterGui</strong> di Explorer,
                buka Model-nya, lalu pindahkan <strong>{project.root.name}</strong>{" "}
                (ScreenGui) keluar ke StarterGui. Model kosongnya boleh dihapus.
              </li>
            ) : (
              <li>
                Drag file-nya langsung ke <strong>StarterGui</strong> di
                Explorer Studio.
              </li>
            )}
            <li>
              Tekan Play, lalu cek pakai device emulator Studio (HP
              landscape + portrait) — posisi, ukuran, warna, corner, dan
              teks harus sama kayak preview di sini.
            </li>
          </ol>
        </div>
        <div className="border-t-2 border-[#171717]/10 pt-3">
          <p className={LABEL_CLASS}>Project JSON (simpan / buka lagi)</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={downloadProjectJson}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-white px-3 text-sm font-extrabold hover:bg-[#38bdf8]/20"
            >
              <Save className="h-4 w-4" /> Simpan JSON
            </button>
            <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-white px-3 text-sm font-extrabold hover:bg-[#38bdf8]/20">
              <Upload className="h-4 w-4" /> Buka JSON
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                aria-label="Buka file project JSON"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void importProjectJson(file);
                }}
              />
            </label>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-neutral-500">
            Autosave lokal tetap jalan tiap lu edit. JSON buat cadangan /
            pindah perangkat. Save ke akun menyusul setelah audit
            backend/RLS beres.
          </p>
        </div>
      </div>
    </div>
  );

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  return (
    <div className="min-h-screen bg-[#faf6ee] text-neutral-900 selection:bg-[#38bdf8] selection:text-neutral-950">
      <main className="mx-auto max-w-[1600px] px-3 py-6 sm:px-5 lg:px-8">
        <Link
          href="/tools"
          className="group mb-5 inline-flex items-center gap-2 text-xs font-mono text-neutral-600 transition-colors hover:text-[#0369a1]"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          Balik ke katalog tools
        </Link>

        <div className="mb-5 flex flex-wrap items-start gap-4">
          <div className="rounded-2xl border-2 border-[#171717] bg-[#38bdf8] p-3.5 shadow-[4px_4px_0_#171717]">
            <Frame className="h-8 w-8 text-[#171717]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black tracking-tight text-[#0369a1] sm:text-3xl">
                GUI Builder
              </h1>
              <span className="rounded-md border border-amber-700/40 bg-amber-100 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                CREST-09 · EXPORT .RBXMX KE STUDIO
              </span>
              <span className="rounded-md border border-[#0284c7]/30 bg-[#38bdf8]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#0369a1]">
                100% CLIENT-SIDE
              </span>
            </div>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-neutral-600 sm:text-sm">
              Bangun GUI Roblox langsung di browser: geser elemen, atur
              UDim2 + AnchorPoint, susun parent-child di layers, cek
              preview HP/tablet/desktop, Auto Scale biar proporsional di
              semua device, lalu export .rbxmx dan drag ke StarterGui di
              Studio. Project lu autosave di browser ini, tidak naik
              server.
            </p>
          </div>
          <p className="font-mono text-[11px] text-neutral-500">
            {autosavedAt ? `Autosave ${autosavedAt}` : "Autosave lokal aktif"}
          </p>
        </div>

        {notice && (
          <p className="mb-4 flex items-start justify-between gap-3 rounded-xl border-2 border-[#0284c7]/40 bg-[#38bdf8]/10 p-3 text-xs leading-relaxed text-neutral-800">
            <span>{notice}</span>
            <button
              type="button"
              aria-label="Tutup pesan"
              className="shrink-0 text-neutral-500 hover:text-neutral-900"
              onClick={() => setNotice(null)}
            >
              <X className="h-4 w-4" />
            </button>
          </p>
        )}

        <section
          aria-label="Editor GUI Builder"
          className="relative flex overflow-hidden rounded-2xl border-2 border-[#171717] bg-[#fffdf8] shadow-[6px_6px_0_#171717]"
          style={{ height: "min(80dvh, 880px)", minHeight: 540 }}
        >
          {/* Sidebar: semua toolbar/menu edit/tools di sini. Di HP default
              ciut jadi rel ikon (teks hilang), dibuka jadi ikon + teks. */}
          <nav
            aria-label="Toolbar GUI Builder"
            className={`flex shrink-0 flex-col overflow-y-auto bg-[#171717] px-1.5 py-2 transition-[width] ${sidebarWidthClass}`}
          >
            {sidebarButton(
              "toggle-sidebar",
              sidebarMode === "closed" ? (
                <PanelLeftOpen className="h-4.5 w-4.5" />
              ) : (
                <PanelLeftClose className="h-4.5 w-4.5" />
              ),
              sidebarMode === "closed" ? "Buka sidebar" : "Ciutkan sidebar",
              toggleSidebar,
            )}
            {sidebarSection("Tambah elemen")}
            {GUI_CLASS_NAMES.map((className) => {
              const Icon = CLASS_ICONS[className];
              return sidebarButton(
                `add-${className}`,
                <Icon className="h-4.5 w-4.5" />,
                CLASS_LABELS[className],
                () => addNewElement(className),
              );
            })}
            {sidebarSection("Edit")}
            {sidebarButton("undo", <Undo2 className="h-4.5 w-4.5" />, "Undo (Ctrl+Z)", undo, {
              disabled: !canUndo,
            })}
            {sidebarButton("redo", <Redo2 className="h-4.5 w-4.5" />, "Redo (Ctrl+Y)", redo, {
              disabled: !canRedo,
            })}
            {sidebarButton(
              "duplicate",
              <Copy className="h-4.5 w-4.5" />,
              "Duplikat (Ctrl+D)",
              duplicateSelected,
              { disabled: selectedIds.length === 0 },
            )}
            {sidebarButton(
              "delete",
              <Trash className="h-4.5 w-4.5" />,
              "Hapus (Delete)",
              deleteSelected,
              { disabled: selectedIds.length === 0 },
            )}
            {sidebarSection("Panel")}
            {sidebarButton(
              "layers",
              <Layers className="h-4.5 w-4.5" />,
              "Layers",
              () => setMobilePanel("layers"),
              { className: "md:hidden" },
            )}
            {sidebarButton(
              "properties",
              <SlidersHorizontal className="h-4.5 w-4.5" />,
              "Properties",
              () => openPanel("properties"),
              { active: rightPanel === "properties" },
            )}
            {sidebarSection("Device & Scale")}
            {sidebarButton(
              "device",
              <MonitorSmartphone className="h-4.5 w-4.5" />,
              `Device: ${device.label}`,
              () => openPanel("device"),
              { active: rightPanel === "device" },
            )}
            {sidebarButton(
              "autoscale",
              <Scaling className="h-4.5 w-4.5" />,
              "Auto Scale",
              () => openPanel("autoscale"),
              { active: rightPanel === "autoscale" },
            )}
            {sidebarSection("Export")}
            {sidebarButton(
              "export",
              <Package className="h-4.5 w-4.5" />,
              "Export .rbxmx",
              () => openPanel("export"),
              { active: rightPanel === "export" },
            )}
            {sidebarButton(
              "snap",
              <Magnet className="h-4.5 w-4.5" />,
              snapEnabled ? "Snap: nyala" : "Snap: mati",
              () => setSnapEnabled((value) => !value),
              { active: snapEnabled },
            )}
            {sidebarSection("Mulai / Template")}
            {GUI_TEMPLATES.map((template) =>
              sidebarButton(
                `template-${template.kind}`,
                template.kind === "blank" ? (
                  <FilePlus className="h-4.5 w-4.5" />
                ) : (
                  <LayoutTemplate className="h-4.5 w-4.5" />
                ),
                template.label,
                () => loadTemplate(template.kind),
              ),
            )}
            {sidebarButton(
              "reset",
              <RotateCcw className="h-4.5 w-4.5" />,
              "Reset autosave",
              resetAutosave,
            )}
          </nav>

          {/* Layers desktop/tablet */}
          <aside className="hidden w-60 shrink-0 flex-col border-r-2 border-[#171717]/10 md:flex">
            {layersPanel}
          </aside>

          {/* Canvas */}
          <div className="flex min-w-0 flex-1 flex-col bg-[#faf6ee]">
            <div className="flex flex-wrap items-center gap-2 border-b-2 border-[#171717]/10 px-3 py-2">
              <button
                type="button"
                onClick={() => openPanel("device")}
                className="flex min-h-11 items-center gap-1.5 rounded-lg border-2 border-[#171717] bg-white px-2.5 font-mono text-[11px] font-bold hover:bg-[#38bdf8]/20 lg:min-h-9"
              >
                <MonitorSmartphone className="h-4 w-4" />
                {device.label} {device.width}×{device.height} ·{" "}
                {deviceOrientation(device)}
              </button>
              <button
                type="button"
                onClick={swapOrientation}
                aria-label="Tukar orientasi Portrait ke Landscape atau sebaliknya"
                title="Tukar orientasi Portrait ⇄ Landscape"
                className="flex min-h-11 items-center gap-1.5 rounded-lg border-2 border-[#171717] bg-[#38bdf8]/25 px-2.5 text-[11px] font-extrabold hover:bg-[#38bdf8]/45 lg:min-h-9"
              >
                <ArrowLeftRight className="h-4 w-4" />
                <span className="hidden sm:inline">Portrait ⇄ Landscape</span>
              </button>
              {deviceIssues.size > 0 && (
                <button
                  type="button"
                  onClick={() => openPanel("device")}
                  className="flex min-h-11 items-center gap-1.5 rounded-lg border-2 border-rose-700 bg-rose-50 px-2.5 text-[11px] font-extrabold text-rose-800 lg:min-h-9"
                >
                  <TriangleAlert className="h-4 w-4" />
                  {clippedCount > 0
                    ? `${clippedCount} kepotong di ${device.label}`
                    : `${deviceIssues.size} ketutup topbar/safe area`}
                </button>
              )}
              <span className="min-w-0 flex-1 truncate text-xs font-bold text-[#0369a1]">
                {primary
                  ? `${primary.name} (${primary.className})${selectedIds.length > 1 ? ` +${selectedIds.length - 1} lain` : ""}`
                  : "Tidak ada elemen dipilih"}
              </span>
              <button
                type="button"
                aria-label="Zoom keluar"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border-2 border-[#171717] bg-white hover:bg-[#38bdf8]/20 lg:min-h-9 lg:min-w-9"
                onClick={() => setZoom((value) => Math.max(0.4, round(value - 0.2, 2)))}
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="w-12 text-center font-mono text-[11px] font-bold">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom masuk"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border-2 border-[#171717] bg-white hover:bg-[#38bdf8]/20 lg:min-h-9 lg:min-w-9"
                onClick={() => setZoom((value) => Math.min(2.5, round(value + 0.2, 2)))}
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border-2 border-[#171717] bg-white px-3 text-xs font-extrabold hover:bg-[#38bdf8]/20 lg:min-h-9"
                onClick={() => setZoom(1)}
              >
                <Maximize className="h-3.5 w-3.5" /> Fit
              </button>
            </div>
            <div
              ref={canvasAreaRef}
              className="relative min-h-0 flex-1 overflow-auto"
              style={{
                backgroundImage:
                  "radial-gradient(rgba(23,23,23,0.14) 1px, transparent 1px)",
                backgroundSize: "18px 18px",
              }}
            >
              <div className="grid min-h-full place-items-center p-4">
                <div
                  data-gui-canvas
                  role="application"
                  aria-label={`Canvas GUI ${device.label} ${device.width} kali ${device.height}`}
                  className="relative shrink-0 touch-none overflow-hidden rounded-md border-2 border-[#171717] bg-[#171717] shadow-[4px_4px_0_rgba(23,23,23,0.35)]"
                  style={{
                    width: device.width * scale,
                    height: device.height * scale,
                    backgroundImage:
                      "linear-gradient(rgba(250,246,238,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(250,246,238,0.07) 1px, transparent 1px)",
                    backgroundSize: `${GRID * 4 * scale}px ${GRID * 4 * scale}px`,
                  }}
                  onPointerDown={(event) => {
                    if (event.target === event.currentTarget) setSelectedIds([]);
                  }}
                  onPointerMove={onCanvasPointerMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                >
                  {children.map(renderElement)}
                  {showOverlay && (
                    <>
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-x-0 top-0 border-b-2 border-dashed border-amber-400 bg-amber-400/25"
                        style={{ height: device.topbarInset * scale, zIndex: 9000 }}
                      >
                        <span className="absolute top-1 left-2 rounded bg-[#171717]/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                          Topbar Roblox ±{device.topbarInset}px (perkiraan)
                          {project.root.ignoreGuiInset
                            ? " — GUI tembus, area ini ketutup"
                            : " — GUI mulai di bawah sini"}
                        </span>
                      </div>
                      <div
                        aria-hidden
                        className="pointer-events-none absolute border-2 border-dashed border-[#38bdf8]/70"
                        style={{
                          left: safeAreaRect(device).x * scale,
                          top: safeAreaRect(device).y * scale,
                          width: safeAreaRect(device).width * scale,
                          height: safeAreaRect(device).height * scale,
                          zIndex: 9001,
                        }}
                      >
                        <span className="absolute right-1 bottom-1 rounded bg-[#171717]/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#7dd3fc]">
                          Safe area (perkiraan)
                        </span>
                      </div>
                    </>
                  )}
                  {[...deviceIssues.entries()].map(([id, issue]) => {
                    const rect = rects.get(id);
                    if (!rect) return null;
                    return (
                      <div
                        key={`issue-${id}`}
                        aria-hidden
                        title={issue.reasons.join(" · ")}
                        className="pointer-events-none absolute border-2 border-dashed border-rose-500"
                        style={{
                          left: rect.x * scale - 2,
                          top: rect.y * scale - 2,
                          width: Math.max(4, rect.width * scale + 4),
                          height: Math.max(4, rect.height * scale + 4),
                          zIndex: 9002,
                        }}
                      >
                        <span className="absolute -top-2.5 -right-2.5 flex h-5 w-5 items-center justify-center rounded-full border border-white bg-rose-600 text-[11px] font-black text-white">
                          !
                        </span>
                      </div>
                    );
                  })}
                  {guides.x !== null && (
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#f472b6]"
                      style={{ left: guides.x * scale, zIndex: 9998 }}
                    />
                  )}
                  {guides.y !== null && (
                    <div
                      className="pointer-events-none absolute right-0 left-0 h-px bg-[#f472b6]"
                      style={{ top: guides.y * scale, zIndex: 9998 }}
                    />
                  )}
                  {selectedIds.map((id) => {
                    const rect = rects.get(id);
                    if (!rect) return null;
                    return (
                      <div
                        key={`sel-${id}`}
                        className="pointer-events-none absolute border-2 border-[#38bdf8]"
                        style={{
                          left: rect.x * scale,
                          top: rect.y * scale,
                          width: rect.width * scale,
                          height: rect.height * scale,
                          zIndex: 9999,
                        }}
                      />
                    );
                  })}
                  {primary &&
                    selectedIds.length === 1 &&
                    !primary.editorLocked &&
                    rects.get(primary.id) &&
                    handles.map((handle) => {
                      const rect = rects.get(primary.id)!;
                      const position = handlePosition(handle, rect);
                      return (
                        <button
                          key={handle}
                          type="button"
                          aria-label={`Resize ${handle}`}
                          className={`absolute h-3 w-3 touch-none rounded-[3px] border-2 border-[#171717] bg-white ${handleCursor[handle]}`}
                          style={{ ...position, zIndex: 10000 }}
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            startDrag(event, "resize", handle, primary.id);
                          }}
                        />
                      );
                    })}
                  {children.length === 0 && (
                    <p className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center text-sm font-bold text-[#faf6ee]/70">
                      Canvas kosong — tambah elemen pertama lu dari sidebar.
                    </p>
                  )}
                </div>
              </div>
            </div>
            <p className="border-t-2 border-[#171717]/10 px-3 py-2 text-[11px] leading-relaxed text-neutral-500">
              Geser elemen buat pindah, tarik kotak putih buat resize,
              shift-klik buat pilih banyak. Snap nempel ke grid {GRID}px dan
              tepi/tengah parent + sibling. Preview sekarang {device.label}{" "}
              {device.width}×{device.height} ({deviceOrientation(device)}) — ganti device dari sidebar,
              garis merah putus-putus = elemen kepotong/ketutup di device
              ini.
            </p>
          </div>

          {/* Properties desktop */}
          <aside className="hidden w-80 shrink-0 flex-col border-l-2 border-[#171717]/10 lg:flex">
            {rightPanel === "device"
              ? devicePanel
              : rightPanel === "autoscale"
                ? autoScalePanel
                : rightPanel === "export"
                  ? exportPanel
                  : propertiesPanel}
          </aside>

          {/* Quick action elemen terpilih di HP: melayang di bawah canvas,
              target sentuh 44px, tidak menutup canvas berlebihan. */}
          {primary && mobilePanel === null && (
            <div className="absolute right-3 bottom-3 z-30 flex gap-2 lg:hidden">
              <button
                type="button"
                className="flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[#171717] bg-white px-3 text-sm font-extrabold shadow-[3px_3px_0_#171717]"
                onClick={() => {
                  setMobilePanel("properties");
                  window.setTimeout(() => {
                    const input = document.querySelector<HTMLInputElement>(
                      "[data-element-name-input]",
                    );
                    input?.focus();
                    input?.select();
                  }, 80);
                }}
              >
                <Pencil className="h-4 w-4" /> Nama
              </button>
              <button
                type="button"
                aria-label="Duplikat elemen terpilih"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border-2 border-[#171717] bg-white shadow-[3px_3px_0_#171717]"
                onClick={duplicateSelected}
              >
                <Copy className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Hapus elemen terpilih"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border-2 border-rose-700 bg-rose-50 text-rose-800 shadow-[3px_3px_0_#171717]"
                onClick={deleteSelected}
              >
                <Trash className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-[#171717] bg-[#38bdf8] px-3 text-sm font-extrabold shadow-[3px_3px_0_#171717]"
                onClick={() => openPanel("properties")}
              >
                <SlidersHorizontal className="h-4 w-4" /> Properties
              </button>
            </div>
          )}
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-3">
          <div className="crest-panel p-4">
            <h2 className="text-sm font-black text-[#0369a1]">Yang sudah jalan</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
              Drag/resize/snap, multi-select, undo/redo, layers parent-child,
              properties UDim2 + AnchorPoint, template HUD/menu/shop/
              dialog/loading, autosave lokal + simpan/buka JSON, preview
              device HP/tablet/desktop + overlay topbar/safe area, Auto
              Scale dengan preview perubahan, peringatan kepotong, dan
              export .rbxmx (bisa dibungkus Model). Di
              HP semua toolbar masuk sidebar — ciutkan, teksnya hilang,
              tinggal ikon.
            </p>
          </div>
          <div className="crest-panel p-4">
            <h2 className="text-sm font-black text-[#0369a1]">Yang belum</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
              Save project ke akun dan export script Luau command-bar.
              Save akun nunggu audit backend/RLS beres dulu; Luau jadi
              alternatif belakangan, export utama tetap .rbxmx.
            </p>
          </div>
          <div className="crest-panel p-4">
            <h2 className="text-sm font-black text-[#0369a1]">Tips pemula</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
              Elemen nempel pojok? Pakai Position scale 1 + AnchorPoint 1,
              offset negatif buat jarak dari tepi — contohnya tombol LOMPAT
              di template HUD. Habis desain di referensi, jalanin Auto Scale,
              cek preview device aktif (yang kepotong ditandai merah), baru
              export .rbxmx dari sidebar dan drag ke StarterGui.
            </p>
          </div>
        </section>
      </main>

      {/* Layers di HP: drawer kiri. Properties di HP: bottom sheet maks
          72dvh biar canvas tetap kelihatan di atasnya. */}
      {mobilePanel && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Tutup panel"
            className="absolute inset-0 bg-[#171717]/50"
            onClick={() => setMobilePanel(null)}
          />
          <div
            className={
              mobilePanel === "layers"
                ? "absolute inset-y-0 left-0 flex w-[min(88vw,360px)] flex-col bg-[#fffdf8] shadow-[6px_0_0_rgba(23,23,23,0.35)] md:hidden"
                : "absolute inset-x-0 bottom-0 flex max-h-[72dvh] flex-col rounded-t-3xl border-t-2 border-[#171717] bg-[#fffdf8] pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_0_rgba(23,23,23,0.35)]"
            }
          >
            {mobilePanel !== "layers" && (
              <div aria-hidden className="flex justify-center pt-2">
                <span className="h-1.5 w-12 rounded-full bg-[#171717]/30" />
              </div>
            )}
            <div className="flex items-center justify-between border-b-2 border-[#171717]/10 px-3 py-2">
              <span className="text-sm font-black tracking-wide text-[#0369a1] uppercase">
                {mobilePanel === "layers"
                  ? "Layers"
                  : mobilePanel === "device"
                    ? "Preview Device"
                    : mobilePanel === "autoscale"
                      ? "Auto Scale"
                      : mobilePanel === "export"
                        ? "Export & Simpan"
                        : "Properties"}
              </span>
              <button
                type="button"
                aria-label="Tutup panel"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border-2 border-[#171717] bg-white"
                onClick={() => setMobilePanel(null)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {mobilePanel === "layers"
              ? layersPanel
              : mobilePanel === "device"
                ? devicePanel
                : mobilePanel === "autoscale"
                  ? autoScalePanel
                  : mobilePanel === "export"
                    ? exportPanel
                    : propertiesPanel}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Komponen field properties — dirancang buat jari + keyboard HP:
// target sentuh min 44px, font 16px di mobile (anti zoom paksa iOS),
// stepper −/+ buat angka, slider pendamping, switch besar.
// ---------------------------------------------------------------------------

const INPUT_CLASS =
  "min-h-11 w-full rounded-xl border-2 border-[#171717] bg-white px-3 py-2.5 text-base font-bold outline-none focus:border-[#0369a1] lg:min-h-10 lg:px-2.5 lg:py-2 lg:text-sm";
const LABEL_CLASS = "mb-1.5 block text-sm font-extrabold text-neutral-700 lg:text-xs";
const CHIP_CLASS =
  "flex min-h-11 items-center justify-center rounded-xl border-2 border-[#171717] bg-white px-3 text-sm font-extrabold hover:bg-[#38bdf8]/20 lg:min-h-9 lg:px-2.5 lg:text-xs";

/** Keyboard HP jangan menutup input yang lagi diedit di bottom sheet. */
function keepInputVisible(event: React.FocusEvent<HTMLElement>) {
  const target = event.currentTarget;
  window.setTimeout(() => {
    target.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, 60);
}

function Section({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <fieldset className="rounded-2xl border-2 border-[#171717]/12 bg-white/60">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left"
      >
        <legend className="float-left font-mono text-[11px] font-bold tracking-widest text-[#0369a1] uppercase">
          {title}
        </legend>
        {open ? (
          <ChevronDown className="h-5 w-5 shrink-0 text-[#0369a1]" />
        ) : (
          <ChevronRight className="h-5 w-5 shrink-0 text-[#0369a1]" />
        )}
      </button>
      {open && <div className="space-y-3 px-3 pb-3">{children}</div>}
    </fieldset>
  );
}

function NumberField({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  const [text, setText] = useState(String(round(value)));
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!focusedRef.current) setText(String(round(value)));
  }, [value]);
  const clampValue = (next: number) => {
    let result = next;
    if (min !== undefined) result = Math.max(min, result);
    if (max !== undefined) result = Math.min(max, result);
    return round(result);
  };
  const bump = (direction: -1 | 1) => onChange(clampValue(value + direction * step));
  return (
    <div>
      <span className={LABEL_CLASS}>{label}</span>
      <span className="flex items-stretch gap-1.5">
        <button
          type="button"
          aria-label={`Kurangi ${label}`}
          className="flex min-h-11 min-w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#171717] bg-white hover:bg-[#38bdf8]/20 lg:min-h-10"
          onClick={() => bump(-1)}
        >
          <Minus className="h-4 w-4" />
        </button>
        <input
          type="number"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          step={step}
          min={min}
          max={max}
          value={text}
          aria-label={label}
          onFocus={(event) => {
            focusedRef.current = true;
            event.currentTarget.select();
            keepInputVisible(event);
          }}
          onBlur={() => {
            focusedRef.current = false;
            setText(String(round(value)));
          }}
          onChange={(event) => {
            setText(event.target.value);
            const parsed = Number(event.target.value);
            if (event.target.value.trim() !== "" && Number.isFinite(parsed)) {
              onChange(clampValue(parsed));
            }
          }}
          className={`${INPUT_CLASS} min-w-0 flex-1 text-center font-mono`}
        />
        <button
          type="button"
          aria-label={`Tambah ${label}`}
          className="flex min-h-11 min-w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#171717] bg-white hover:bg-[#38bdf8]/20 lg:min-h-10"
          onClick={() => bump(1)}
        >
          <Plus className="h-4 w-4" />
        </button>
      </span>
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-sm font-extrabold text-neutral-700 lg:text-xs">{label}</span>
        <span className="font-mono text-sm font-bold text-[#0369a1] lg:text-xs">
          {format ? format(value) : round(value, 2)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-11 w-full accent-[#0369a1] lg:h-8"
      />
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  technical = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  technical?: boolean;
}) {
  return (
    <label className="block">
      <span className={LABEL_CLASS}>{label}</span>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        enterKeyHint="done"
        autoComplete="off"
        autoCorrect={technical ? "off" : undefined}
        autoCapitalize={technical ? "off" : undefined}
        spellCheck={technical ? false : undefined}
        onFocus={keepInputVisible}
        onChange={(event) => onChange(event.target.value)}
        className={INPUT_CLASS}
      />
    </label>
  );
}

const COLOR_SWATCHES = [
  "#faf6ee",
  "#fffdf8",
  "#171717",
  "#38bdf8",
  "#0369a1",
  "#4ade80",
  "#facc15",
  "#fb7185",
  "#a78bfa",
  "#ffffff",
  "#000000",
];

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const safe = /^#[0-9a-f]{6}$/i.test(value) ? value : "#171717";
  return (
    <div>
      <span className={LABEL_CLASS}>{label}</span>
      <span className="flex items-center gap-2">
        <input
          type="color"
          value={safe}
          aria-label={`${label} picker`}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border-2 border-[#171717] bg-white p-1 lg:h-10"
        />
        <input
          type="text"
          value={value}
          aria-label={`${label} hex`}
          enterKeyHint="done"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          onFocus={(event) => {
            event.currentTarget.select();
            keepInputVisible(event);
          }}
          onChange={(event) => onChange(event.target.value)}
          className={`${INPUT_CLASS} min-w-0 flex-1 font-mono`}
        />
      </span>
      <span className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Swatch ${label}`}>
        {COLOR_SWATCHES.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={`Pakai warna ${color}`}
            title={color}
            onClick={() => onChange(color)}
            className={`h-10 w-10 rounded-lg border-2 lg:h-8 lg:w-8 ${
              value.toLowerCase() === color
                ? "border-[#0369a1] ring-2 ring-[#38bdf8]"
                : "border-[#171717]/40"
            }`}
            style={{ backgroundColor: color }}
          />
        ))}
      </span>
    </div>
  );
}

function ToggleField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center gap-3 rounded-xl border-2 border-[#171717]/15 bg-white px-3 py-2.5 text-left"
    >
      <span
        aria-hidden
        className={`relative h-7 w-12 shrink-0 rounded-full border-2 border-[#171717] transition-colors ${
          checked ? "bg-[#38bdf8]" : "bg-neutral-200"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-extrabold text-neutral-900 lg:text-xs">
          {label}
        </span>
        {hint && (
          <span className="block text-xs leading-snug text-neutral-500 lg:text-[11px]">
            {hint}
          </span>
        )}
      </span>
    </button>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className={LABEL_CLASS}>{label}</span>
      <select
        value={value}
        onFocus={keepInputVisible}
        onChange={(event) => onChange(event.target.value)}
        className={INPUT_CLASS}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function TransparencyField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1">
      <SliderField
        label={label}
        value={value}
        min={0}
        max={1}
        step={0.01}
        format={(next) => String(round(next, 2))}
        onChange={onChange}
      />
      <NumberField
        label={`${label} (angka 0–1)`}
        value={round(value, 2)}
        min={0}
        max={1}
        step={0.05}
        onChange={(next) => onChange(Math.max(0, Math.min(1, next)))}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Properties satu elemen: identitas menonjol di atas, pengaturan khusus
// per class berikutnya, baru posisi/anchor/tampilan/modifier.
// ---------------------------------------------------------------------------

function ElementProperties({
  element,
  parentId,
  parentOptions,
  duplicateNameCount,
  onPatch,
  onReparent,
  onDuplicate,
  onDelete,
  onNotice,
}: {
  element: GuiElement;
  parentId: string | null;
  parentOptions: { id: string; label: string }[];
  duplicateNameCount: number;
  onPatch: (patch: Partial<GuiElement>, record?: boolean) => void;
  onReparent: (parentId: string | null) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onNotice: (message: string) => void;
}) {
  const isText = element.className === "TextLabel" || element.className === "TextButton";
  const isImage = element.className === "ImageLabel" || element.className === "ImageButton";
  const isButton = element.className === "TextButton" || element.className === "ImageButton";
  const modifiers = element.modifiers;
  const ClassIcon = CLASS_ICONS[element.className];

  const patchUDim2 = (
    field: "position" | "size" | "canvasSize",
    axis: "x" | "y",
    part: "scale" | "offset",
    value: number,
  ) => {
    const current = element[field];
    onPatch({
      [field]: { ...current, [axis]: { ...current[axis], [part]: value } },
    } as Partial<GuiElement>);
  };

  const udim2Fields = (field: "position" | "size" | "canvasSize", title: string) => (
    <div>
      <p className="mb-1.5 font-mono text-[11px] font-bold tracking-widest text-neutral-500 uppercase">
        {title}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="X Scale"
          step={0.01}
          value={element[field].x.scale}
          onChange={(value) => patchUDim2(field, "x", "scale", value)}
        />
        <NumberField
          label="X Offset"
          value={element[field].x.offset}
          onChange={(value) => patchUDim2(field, "x", "offset", value)}
        />
        <NumberField
          label="Y Scale"
          step={0.01}
          value={element[field].y.scale}
          onChange={(value) => patchUDim2(field, "y", "scale", value)}
        />
        <NumberField
          label="Y Offset"
          value={element[field].y.offset}
          onChange={(value) => patchUDim2(field, "y", "offset", value)}
        />
      </div>
    </div>
  );

  const alignPreset = (axis: "x" | "y", value: 0 | 0.5 | 1) => {
    onPatch(
      {
        anchorPoint: { ...element.anchorPoint, [axis]: value },
        position: {
          ...element.position,
          [axis]: { scale: value, offset: 0 },
        },
      },
      true,
    );
  };

  const sizePresets: { label: string; size: GuiElement["size"] }[] = [
    { label: "96×96", size: { x: { scale: 0, offset: 96 }, y: { scale: 0, offset: 96 } } },
    { label: "160×56", size: { x: { scale: 0, offset: 160 }, y: { scale: 0, offset: 56 } } },
    { label: "240×160", size: { x: { scale: 0, offset: 240 }, y: { scale: 0, offset: 160 } } },
    { label: "320×44", size: { x: { scale: 0, offset: 320 }, y: { scale: 0, offset: 44 } } },
    {
      label: "Full lebar",
      size: { x: { scale: 1, offset: 0 }, y: { ...element.size.y } },
    },
    {
      label: "Full parent",
      size: { x: { scale: 1, offset: 0 }, y: { scale: 1, offset: 0 } },
    },
  ];

  const modifierSummary = [
    modifiers.cornerRadius ? "UICorner" : null,
    modifiers.stroke ? "UIStroke" : null,
    modifiers.padding ? "UIPadding" : null,
    modifiers.aspectRatio !== null ? "UIAspectRatioConstraint" : null,
    modifiers.textSizeConstraint ? "UITextSizeConstraint" : null,
    modifiers.uiScale !== null ? "UIScale" : null,
  ].filter(Boolean) as string[];

  const buttonToggles = isButton && (
    <>
      <ToggleField
        label="AutoButtonColor"
        hint="Warna tombol berubah saat hover/ditekan di game"
        checked={element.autoButtonColor}
        onChange={(checked) => onPatch({ autoButtonColor: checked }, true)}
      />
      <ToggleField
        label="Active"
        hint="Mati = tombol tidak menerima klik di game (editor tetap bisa milih)"
        checked={element.active}
        onChange={(checked) => onPatch({ active: checked }, true)}
      />
    </>
  );

  return (
    <div className="space-y-3">
      {/* Identitas: selalu kelihatan, sticky di atas panel/bottom sheet */}
      <div className="sticky -top-3 z-10 -mx-3 border-b-2 border-[#171717]/10 bg-[#fffdf8] px-3 pt-1 pb-3">
        <div className="mb-2 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#171717] bg-[#38bdf8] px-2.5 py-1 font-mono text-[11px] font-black">
            <ClassIcon className="h-3.5 w-3.5" /> {element.className}
          </span>
          <span className="truncate text-xs font-bold text-neutral-500">
            {parentId ? "anak elemen lain" : "anak ScreenGui"}
          </span>
        </div>
        <label className="block">
          <span className={LABEL_CLASS}>Name — nama elemen ini</span>
          <input
            data-element-name-input
            type="text"
            value={element.name}
            placeholder={element.className}
            enterKeyHint="done"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            onFocus={(event) => {
              event.currentTarget.select();
              keepInputVisible(event);
            }}
            onChange={(event) => onPatch({ name: event.target.value })}
            onBlur={() => {
              if (element.name.trim() === "") onPatch({ name: element.className });
            }}
            className={`${INPUT_CLASS} text-lg lg:text-base`}
          />
        </label>
        {duplicateNameCount > 0 && (
          <p className="mt-1.5 rounded-lg border border-amber-600/40 bg-amber-50 px-2.5 py-1.5 text-xs leading-snug text-amber-900">
            Nama ini dipakai {duplicateNameCount} elemen lain juga. Roblox
            membolehkan, tapi script nanti susah bedainnya — pertimbangin
            nama unik ya.
          </p>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" className={CHIP_CLASS} onClick={onDuplicate}>
            <Copy className="mr-1.5 h-4 w-4" /> Duplikat
          </button>
          <button
            type="button"
            className="flex min-h-11 items-center justify-center rounded-xl border-2 border-rose-700 bg-rose-50 px-3 text-sm font-extrabold text-rose-800 hover:bg-rose-100 lg:min-h-9 lg:text-xs"
            onClick={onDelete}
          >
            <Trash className="mr-1.5 h-4 w-4" /> Hapus
          </button>
        </div>
      </div>

      <SelectField
        label="Parent"
        value={parentId ?? ""}
        options={[
          { value: "", label: "ScreenGui (root)" },
          ...parentOptions.map((option) => ({ value: option.id, label: option.label })),
        ]}
        onChange={(value) => onReparent(value === "" ? null : value)}
      />

      {/* Pengaturan khusus per class, paling relevan di atas */}
      <Section title={`Pengaturan ${element.className}`} defaultOpen>
        {isText && (
          <>
            <label className="block">
              <span className={LABEL_CLASS}>Text</span>
              <textarea
                value={element.text}
                rows={2}
                enterKeyHint="done"
                onFocus={keepInputVisible}
                onChange={(event) => onPatch({ text: event.target.value })}
                className={`${INPUT_CLASS} resize-y`}
              />
            </label>
            <SelectField
              label="Font"
              value={element.font}
              options={ROBLOX_FONTS.map((font) => ({ value: font, label: font }))}
              onChange={(value) => onPatch({ font: value }, true)}
            />
            <NumberField
              label="TextSize"
              min={1}
              value={element.textSize}
              onChange={(value) => onPatch({ textSize: Math.max(1, value) })}
            />
            <SliderField
              label="Geser TextSize"
              value={Math.min(72, Math.max(8, element.textSize))}
              min={8}
              max={72}
              step={1}
              format={(value) => `${Math.round(value)}`}
              onChange={(value) => onPatch({ textSize: Math.round(value) })}
            />
            <ColorField
              label="TextColor3"
              value={element.textColor}
              onChange={(value) => onPatch({ textColor: value })}
            />
            <TransparencyField
              label="TextTransparency"
              value={element.textTransparency}
              onChange={(value) => onPatch({ textTransparency: value })}
            />
            <ColorField
              label="TextStrokeColor3"
              value={element.textStrokeColor}
              onChange={(value) => onPatch({ textStrokeColor: value })}
            />
            <TransparencyField
              label="TextStrokeTransparency (1 = mati)"
              value={element.textStrokeTransparency}
              onChange={(value) => onPatch({ textStrokeTransparency: value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <SelectField
                label="TextXAlignment"
                value={element.textXAlignment}
                options={["Left", "Center", "Right"].map((value) => ({ value, label: value }))}
                onChange={(value) =>
                  onPatch({ textXAlignment: value as GuiElement["textXAlignment"] }, true)
                }
              />
              <SelectField
                label="TextYAlignment"
                value={element.textYAlignment}
                options={["Top", "Center", "Bottom"].map((value) => ({ value, label: value }))}
                onChange={(value) =>
                  onPatch({ textYAlignment: value as GuiElement["textYAlignment"] }, true)
                }
              />
            </div>
            <ToggleField
              label="TextScaled"
              hint="Ukuran teks ngikutin kotak elemen"
              checked={element.textScaled}
              onChange={(checked) => onPatch({ textScaled: checked }, true)}
            />
            <ToggleField
              label="TextWrapped"
              checked={element.textWrapped}
              onChange={(checked) => onPatch({ textWrapped: checked }, true)}
            />
            <ToggleField
              label="RichText"
              hint="Preview fondasi belum render tag rich text"
              checked={element.richText}
              onChange={(checked) => onPatch({ richText: checked }, true)}
            />
            {buttonToggles}
          </>
        )}

        {isImage && (
          <>
            <TextField
              label="Image (rbxassetid://…)"
              value={element.image}
              placeholder="Tempel link Creator Store / ID"
              technical
              onChange={(value) => onPatch({ image: value })}
            />
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-[#171717] bg-[#38bdf8]/20 px-3 text-sm font-extrabold hover:bg-[#38bdf8]/35 lg:min-h-10 lg:text-xs"
              onClick={() => {
                const parsed = parseAssetInput(element.image, 1);
                if (parsed.items.length > 0) {
                  onPatch({ image: `rbxassetid://${parsed.items[0].id}` }, true);
                  onNotice("Image ID dibersihkan jadi rbxassetid. Ingat: decal ≠ image, konversi di Asset ID Extractor kalau gambarnya blank di Studio.");
                } else {
                  onNotice("ID tidak ketemu dari teks itu. Tempel link Creator Store atau angka ID-nya langsung.");
                }
              }}
            >
              Bersihkan jadi rbxassetid
            </button>
            <SelectField
              label="ScaleType"
              value={element.scaleType}
              options={["Stretch", "Slice", "Tile", "Fit", "Crop"].map((value) => ({
                value,
                label: value,
              }))}
              onChange={(value) =>
                onPatch({ scaleType: value as GuiElement["scaleType"] }, true)
              }
            />
            <ColorField
              label="ImageColor3"
              value={element.imageColor}
              onChange={(value) => onPatch({ imageColor: value })}
            />
            <TransparencyField
              label="ImageTransparency"
              value={element.imageTransparency}
              onChange={(value) => onPatch({ imageTransparency: value })}
            />
            {buttonToggles}
            <p className="text-xs leading-relaxed text-neutral-500">
              Preview gambar asli belum dimuat di fondasi — kotak checker itu
              penanda posisi/ukurannya.
            </p>
          </>
        )}

        {element.className === "ScrollingFrame" && (
          <>
            {udim2Fields("canvasSize", "CanvasSize (UDim2)")}
            <NumberField
              label="ScrollBarThickness"
              min={0}
              value={element.scrollBarThickness}
              onChange={(value) => onPatch({ scrollBarThickness: Math.max(0, value) })}
            />
            <SelectField
              label="ScrollingDirection"
              value={element.scrollingDirection}
              options={[
                { value: "Y", label: "Y — vertikal" },
                { value: "X", label: "X — horizontal" },
                { value: "XY", label: "XY — dua arah" },
              ]}
              onChange={(value) =>
                onPatch(
                  { scrollingDirection: value as GuiElement["scrollingDirection"] },
                  true,
                )
              }
            />
          </>
        )}

        {element.className === "Frame" && (
          <p className="rounded-xl border-2 border-dashed border-[#0284c7]/50 bg-[#38bdf8]/10 p-3 text-xs leading-relaxed text-neutral-700">
            Transparansi, UICorner, UIStroke, UIPadding ada di section{" "}
            <strong>Tampilan &amp; Modifier</strong> di bawah — langsung
            terbuka, tidak usah berburu. Modifier aktif:{" "}
            <strong>{modifierSummary.length ? modifierSummary.join(", ") : "belum ada"}</strong>.
          </p>
        )}
      </Section>

      <Section title="Posisi & Ukuran" defaultOpen>
        <div>
          <p className="mb-1.5 text-sm font-extrabold text-neutral-700 lg:text-xs">
            Rata cepat (Position scale + AnchorPoint sekalian)
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" className={CHIP_CLASS} onClick={() => alignPreset("x", 0)}>
              Kiri
            </button>
            <button type="button" className={CHIP_CLASS} onClick={() => alignPreset("x", 0.5)}>
              Tengah
            </button>
            <button type="button" className={CHIP_CLASS} onClick={() => alignPreset("x", 1)}>
              Kanan
            </button>
            <button type="button" className={CHIP_CLASS} onClick={() => alignPreset("y", 0)}>
              Atas
            </button>
            <button type="button" className={CHIP_CLASS} onClick={() => alignPreset("y", 0.5)}>
              Tengah
            </button>
            <button type="button" className={CHIP_CLASS} onClick={() => alignPreset("y", 1)}>
              Bawah
            </button>
          </div>
        </div>
        {udim2Fields("position", "Position (UDim2)")}
        <div>
          <p className="mb-1.5 text-sm font-extrabold text-neutral-700 lg:text-xs">
            Ukuran umum
          </p>
          <div className="flex flex-wrap gap-2">
            {sizePresets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={CHIP_CLASS}
                onClick={() => onPatch({ size: preset.size }, true)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        {udim2Fields("size", "Size (UDim2)")}
      </Section>

      <Section title="AnchorPoint" defaultOpen={false}>
        <div className="flex flex-wrap items-start gap-3">
          <div
            className="grid shrink-0 grid-cols-3 gap-1.5"
            role="group"
            aria-label="Preset AnchorPoint"
          >
            {[0, 0.5, 1].map((y) =>
              [0, 0.5, 1].map((x) => {
                const active = element.anchorPoint.x === x && element.anchorPoint.y === y;
                return (
                  <button
                    key={`${x}-${y}`}
                    type="button"
                    aria-label={`AnchorPoint ${x}, ${y}`}
                    className={`flex min-h-11 min-w-11 items-center justify-center rounded-xl border-2 text-sm font-black lg:min-h-10 lg:min-w-10 ${
                      active
                        ? "border-[#171717] bg-[#38bdf8] text-[#171717]"
                        : "border-[#171717]/25 bg-white text-neutral-400 hover:border-[#0369a1]"
                    }`}
                    onClick={() => onPatch({ anchorPoint: { x, y } }, true)}
                  >
                    ●
                  </button>
                );
              }),
            )}
          </div>
          <div className="grid min-w-40 flex-1 grid-cols-2 gap-2">
            <NumberField
              label="Anchor X"
              step={0.1}
              value={element.anchorPoint.x}
              onChange={(value) =>
                onPatch({ anchorPoint: { ...element.anchorPoint, x: value } })
              }
            />
            <NumberField
              label="Anchor Y"
              step={0.1}
              value={element.anchorPoint.y}
              onChange={(value) =>
                onPatch({ anchorPoint: { ...element.anchorPoint, y: value } })
              }
            />
          </div>
        </div>
        <p className="text-xs leading-relaxed text-neutral-500">
          Titik tumpu elemen. Anchor 1,1 + Position scale 1 = nempel pojok
          kanan bawah parent.
        </p>
      </Section>

      <Section title="Tampilan & Modifier" defaultOpen>
        <div className="flex flex-wrap gap-1.5" aria-label="Ringkasan modifier aktif">
          {["UICorner", "UIStroke", "UIPadding", "UIAspectRatioConstraint", "UITextSizeConstraint", "UIScale"].map(
            (name) => {
              const active = modifierSummary.includes(name);
              return (
                <span
                  key={name}
                  className={`rounded-full border-2 px-2.5 py-1 text-[11px] font-extrabold ${
                    active
                      ? "border-[#171717] bg-[#38bdf8] text-[#171717]"
                      : "border-[#171717]/20 bg-white text-neutral-400"
                  }`}
                >
                  {active ? "✓ " : "+ "}
                  {name}
                </span>
              );
            },
          )}
        </div>
        <p className="-mt-1 text-xs leading-relaxed text-neutral-500">
          Chip biru = modifier aktif. Nyalakan/matikan lewat switch di
          bawah ini — semua langsung kelihatan di canvas.
        </p>
        <ColorField
          label="BackgroundColor3"
          value={element.backgroundColor}
          onChange={(value) => onPatch({ backgroundColor: value })}
        />
        <TransparencyField
          label="BackgroundTransparency"
          value={element.backgroundTransparency}
          onChange={(value) => onPatch({ backgroundTransparency: value })}
        />
        <NumberField
          label="Rotation"
          value={element.rotation}
          onChange={(value) => onPatch({ rotation: value })}
        />
        <SliderField
          label="Geser Rotation"
          value={Math.min(180, Math.max(-180, element.rotation))}
          min={-180}
          max={180}
          step={1}
          format={(value) => `${Math.round(value)}°`}
          onChange={(value) => onPatch({ rotation: Math.round(value) })}
        />
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="ZIndex"
            step={1}
            value={element.zIndex}
            onChange={(value) => onPatch({ zIndex: Math.round(value) })}
          />
          <NumberField
            label="Border px"
            step={1}
            min={0}
            value={element.borderSizePixel}
            onChange={(value) =>
              onPatch({ borderSizePixel: Math.max(0, Math.round(value)) })
            }
          />
        </div>
        <ColorField
          label="BorderColor3 (kalau Border px > 0)"
          value={element.borderColor}
          onChange={(value) => onPatch({ borderColor: value })}
        />
        <ToggleField
          label="ClipsDescendants"
          hint="Anak yang keluar kotak elemen ini dipotong, seperti di Studio"
          checked={element.clipsDescendants}
          onChange={(checked) => onPatch({ clipsDescendants: checked }, true)}
        />
        <ToggleField
          label="Visible"
          hint="Mati = disembunyikan di game; di editor tampil sebagai bayangan putus-putus"
          checked={element.visible}
          onChange={(checked) => onPatch({ visible: checked }, true)}
        />
        <ToggleField
          label="UICorner"
          hint="Sudut membulat"
          checked={modifiers.cornerRadius !== null}
          onChange={(checked) =>
            onPatch(
              {
                modifiers: {
                  ...modifiers,
                  cornerRadius: checked ? { scale: 0, offset: 10 } : null,
                },
              },
              true,
            )
          }
        />
        {modifiers.cornerRadius && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <NumberField
                label="Corner Scale"
                step={0.05}
                value={modifiers.cornerRadius.scale}
                onChange={(value) =>
                  onPatch({
                    modifiers: {
                      ...modifiers,
                      cornerRadius: { ...modifiers.cornerRadius!, scale: value },
                    },
                  })
                }
              />
              <NumberField
                label="Corner Offset"
                value={modifiers.cornerRadius.offset}
                onChange={(value) =>
                  onPatch({
                    modifiers: {
                      ...modifiers,
                      cornerRadius: { ...modifiers.cornerRadius!, offset: value },
                    },
                  })
                }
              />
            </div>
            <SliderField
              label="Geser Corner Offset"
              value={Math.min(64, Math.max(0, modifiers.cornerRadius.offset))}
              min={0}
              max={64}
              step={1}
              format={(value) => `${Math.round(value)}px`}
              onChange={(value) =>
                onPatch({
                  modifiers: {
                    ...modifiers,
                    cornerRadius: {
                      ...modifiers.cornerRadius!,
                      offset: Math.round(value),
                    },
                  },
                })
              }
            />
          </>
        )}
        <ToggleField
          label="UIStroke"
          hint="Garis tepi"
          checked={modifiers.stroke !== null}
          onChange={(checked) =>
            onPatch(
              {
                modifiers: {
                  ...modifiers,
                  stroke: checked
                    ? {
                        color: "#171717",
                        thickness: 2,
                        transparency: 0,
                        applyStrokeMode: "Border" as const,
                      }
                    : null,
                },
              },
              true,
            )
          }
        />
        {modifiers.stroke && (
          <>
            <ColorField
              label="Stroke Color"
              value={modifiers.stroke.color}
              onChange={(value) =>
                onPatch({
                  modifiers: {
                    ...modifiers,
                    stroke: { ...modifiers.stroke!, color: value },
                  },
                })
              }
            />
            <NumberField
              label="Stroke Thickness"
              min={0}
              step={0.5}
              value={modifiers.stroke.thickness}
              onChange={(value) =>
                onPatch({
                  modifiers: {
                    ...modifiers,
                    stroke: { ...modifiers.stroke!, thickness: Math.max(0, value) },
                  },
                })
              }
            />
            <SelectField
              label="ApplyStrokeMode"
              value={modifiers.stroke.applyStrokeMode}
              options={[
                { value: "Border", label: "Border — garis tepi kotak" },
                { value: "Contextual", label: "Contextual — ikut teks/gambar" },
              ]}
              onChange={(value) =>
                onPatch(
                  {
                    modifiers: {
                      ...modifiers,
                      stroke: {
                        ...modifiers.stroke!,
                        applyStrokeMode: value as "Border" | "Contextual",
                      },
                    },
                  },
                  true,
                )
              }
            />
            <TransparencyField
              label="Stroke Transparency"
              value={modifiers.stroke.transparency}
              onChange={(value) =>
                onPatch({
                  modifiers: {
                    ...modifiers,
                    stroke: { ...modifiers.stroke!, transparency: value },
                  },
                })
              }
            />
          </>
        )}
        <ToggleField
          label="UIPadding"
          hint="Jarak isi dari tepi"
          checked={modifiers.padding !== null}
          onChange={(checked) =>
            onPatch(
              {
                modifiers: {
                  ...modifiers,
                  padding: checked
                    ? { top: 8, bottom: 8, left: 8, right: 8 }
                    : null,
                },
              },
              true,
            )
          }
        />
        {modifiers.padding && (
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["top", "Padding atas"],
                ["bottom", "Padding bawah"],
                ["left", "Padding kiri"],
                ["right", "Padding kanan"],
              ] as const
            ).map(([side, label]) => (
              <NumberField
                key={side}
                label={label}
                value={modifiers.padding![side]}
                onChange={(value) =>
                  onPatch({
                    modifiers: {
                      ...modifiers,
                      padding: { ...modifiers.padding!, [side]: value },
                    },
                  })
                }
              />
            ))}
          </div>
        )}
        <ToggleField
          label="UIAspectRatioConstraint"
          hint="Bentuk lebar:tinggi dipertahankan saat ukuran berubah"
          checked={modifiers.aspectRatio !== null}
          onChange={(checked) =>
            onPatch(
              {
                modifiers: {
                  ...modifiers,
                  aspectRatio: checked ? 1 : null,
                },
              },
              true,
            )
          }
        />
        {modifiers.aspectRatio !== null && (
          <NumberField
            label="Aspect Ratio (lebar ÷ tinggi)"
            min={0.01}
            step={0.05}
            value={modifiers.aspectRatio}
            onChange={(value) =>
              onPatch({
                modifiers: {
                  ...modifiers,
                  aspectRatio: Math.max(0.01, value),
                },
              })
            }
          />
        )}
        {isText && (
          <>
            <ToggleField
              label="UITextSizeConstraint"
              hint="Batas ukuran teks saat TextScaled di device kecil/besar"
              checked={modifiers.textSizeConstraint !== null}
              onChange={(checked) =>
                onPatch(
                  {
                    modifiers: {
                      ...modifiers,
                      textSizeConstraint: checked
                        ? {
                            min: Math.max(8, Math.round(element.textSize * 0.5)),
                            max: Math.max(8, Math.round(element.textSize * 1.5)),
                          }
                        : null,
                    },
                  },
                  true,
                )
              }
            />
            {modifiers.textSizeConstraint && (
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="Min TextSize"
                  min={1}
                  step={1}
                  value={modifiers.textSizeConstraint.min}
                  onChange={(value) =>
                    onPatch({
                      modifiers: {
                        ...modifiers,
                        textSizeConstraint: {
                          ...modifiers.textSizeConstraint!,
                          min: Math.max(1, Math.round(value)),
                        },
                      },
                    })
                  }
                />
                <NumberField
                  label="Max TextSize"
                  min={1}
                  step={1}
                  value={modifiers.textSizeConstraint.max}
                  onChange={(value) =>
                    onPatch({
                      modifiers: {
                        ...modifiers,
                        textSizeConstraint: {
                          ...modifiers.textSizeConstraint!,
                          max: Math.max(1, Math.round(value)),
                        },
                      },
                    })
                  }
                />
              </div>
            )}
          </>
        )}
        <ToggleField
          label="UIScale"
          hint="Skala elemen + anaknya. Auto Scale nambah nilai 1 di root-level"
          checked={modifiers.uiScale !== null}
          onChange={(checked) =>
            onPatch(
              {
                modifiers: {
                  ...modifiers,
                  uiScale: checked ? 1 : null,
                },
              },
              true,
            )
          }
        />
        {modifiers.uiScale !== null && (
          <>
            <NumberField
              label="UIScale Scale"
              min={0.01}
              step={0.05}
              value={modifiers.uiScale}
              onChange={(value) =>
                onPatch({
                  modifiers: {
                    ...modifiers,
                    uiScale: Math.max(0.01, value),
                  },
                })
              }
            />
            <SliderField
              label="Geser UIScale"
              value={Math.min(2, Math.max(0.25, modifiers.uiScale))}
              min={0.25}
              max={2}
              step={0.05}
              format={(value) => `${round(value, 2)}×`}
              onChange={(value) =>
                onPatch({
                  modifiers: { ...modifiers, uiScale: round(value, 2) },
                })
              }
            />
          </>
        )}
      </Section>
    </div>
  );
}
