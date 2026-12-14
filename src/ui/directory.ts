// SPDX-License-Identifier: AGPL-3.0-only
import type { Tool } from "../lib/tool-types";
import { matchesTool } from "../lib/search";
import { element } from "./dom";
import { toolPath } from "../lib/site";
import { formatNumber, localizedTool, t, toolCountLabel } from "../i18n";

export const commonTags = new Set([
  "developer",
  "converters",
  "text",
  "data",
  "images",
  "files",
  "encoding",
  "security",
  "audio",
  "video",
  "time",
  "sql",
]);

const starterIds = [
  "json-format",
  "hash-workbench",
  "archive-workbench",
  "image-resize",
  "sql-runner",
  "python-runner",
];

const MOBILE_QUERY = "(max-width: 1080px)";
const MAX_PALETTE_RESULTS = 36;
const SIDEBAR_STORAGE_KEY = "l5z12-sidebar-w";
const DEFAULT_SIDEBAR_W = 264;
const MIN_SIDEBAR_W = 200;
const MAX_SIDEBAR_W = 480;

export function configureDirectory(
  tools: Tool[],
  navigate: (id: string) => void,
) {
  const shell = document.getElementById("app-shell");
  const sidebarToggle = document.getElementById(
    "sidebar-toggle",
  ) as HTMLButtonElement | null;
  const sidebarClose = document.getElementById(
    "sidebar-close",
  ) as HTMLButtonElement | null;
  const sidebarResizer = document.getElementById("sidebar-resizer");
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  const search = document.querySelector<HTMLInputElement>("#search")!;
  const index = document.querySelector<HTMLDetailsElement>("#index")!;
  const count = document.getElementById("match-count")!;
  const clear = document.querySelector<HTMLButtonElement>("#clear-search")!;
  const more = document.querySelector<HTMLButtonElement>("#more-tags")!;
  const all = document.querySelector<HTMLButtonElement>("#all-tags")!;
  const tagPanel = document.getElementById("tag-filter-panel");
  const noResults = document.getElementById("no-results")!;
  const navGroups = [
    ...document.querySelectorAll<HTMLDetailsElement>("[data-nav-group]"),
  ];
  const rows = [...document.querySelectorAll<HTMLElement>("[data-tool-row]")];
  const tagButtons = [
    ...document.querySelectorAll<HTMLButtonElement>("[data-filter-tag]"),
  ];

  // Command palette elements
  const palette = document.getElementById("command-palette");
  const paletteTrigger = document.getElementById(
    "palette-trigger",
  ) as HTMLButtonElement | null;
  const paletteInput = document.getElementById(
    "palette-input",
  ) as HTMLInputElement | null;
  const paletteList = document.getElementById("palette-list");
  const paletteEmpty = document.getElementById("palette-empty");
  const paletteCount = document.getElementById("palette-count");

  const byId = new Map(tools.map((tool) => [tool.id, tool]));
  const selectedTags = new Set<string>();
  const recent: string[] = [];
  let expanded = false;
  let desktopCollapsed = false;
  let drawerOpen = false;
  let paletteItems: Tool[] = [];
  let paletteActiveIndex = -1;
  let previouslyFocused: HTMLElement | null = null;

  function isMobileViewport(): boolean {
    try {
      return typeof window !== "undefined" &&
        typeof window.matchMedia === "function"
        ? window.matchMedia(MOBILE_QUERY).matches
        : false;
    } catch {
      return false;
    }
  }

  function syncSidebarState(): void {
    if (!shell) return;
    shell.dataset.sidebarCollapsed = desktopCollapsed ? "true" : "false";
    shell.dataset.drawerOpen = drawerOpen ? "true" : "false";
    if (sidebarBackdrop) sidebarBackdrop.hidden = !drawerOpen;
    if (sidebarToggle) {
      const expandedNow = isMobileViewport() ? drawerOpen : !desktopCollapsed;
      sidebarToggle.setAttribute("aria-expanded", String(expandedNow));
    }
  }

  function closeDrawer(): void {
    if (!drawerOpen) return;
    drawerOpen = false;
    syncSidebarState();
  }

  function openSidebarForBrowsing(): void {
    if (isMobileViewport()) {
      drawerOpen = true;
    } else if (desktopCollapsed) {
      desktopCollapsed = false;
    }
    syncSidebarState();
  }

  function toggleSidebar(): void {
    if (isMobileViewport()) {
      drawerOpen = !drawerOpen;
      syncSidebarState();
      if (drawerOpen) search.focus();
    } else {
      desktopCollapsed = !desktopCollapsed;
      syncSidebarState();
    }
  }

  function focusSearch(): void {
    openSidebarForBrowsing();
    search.focus();
    search.select();
    search.scrollIntoView?.({ block: "nearest", behavior: "instant" });
  }

  function syncActiveRow(currentId?: string): void {
    let activeRow: HTMLElement | undefined;
    for (const row of rows) {
      if (currentId && row.dataset.toolRow === currentId) {
        row.dataset.active = "true";
        activeRow = row;
      } else {
        delete row.dataset.active;
      }
    }
    if (activeRow) {
      const parentGroup = activeRow.closest<HTMLDetailsElement>(
        "details[data-nav-group]",
      );
      if (parentGroup) parentGroup.open = true;
      if (!activeRow.hidden) {
        activeRow.scrollIntoView?.({ block: "nearest" });
      }
    }
  }

  function openTool(id: string): void {
    closePalette(false);
    closeDrawer();
    navigate(id);
    syncActiveRow(id);
    document.getElementById("tool-title")!.focus({ preventScroll: true });
    if (typeof window !== "undefined" && typeof window.scrollTo === "function")
      window.scrollTo({ top: 0, behavior: "instant" });
  }

  function filter(open = true): void {
    const filtering = Boolean(search.value.trim() || selectedTags.size > 0);
    let matches = 0;
    for (const row of rows) {
      row.hidden = !matchesTool(
        byId.get(row.dataset.toolRow!)!,
        search.value,
        selectedTags,
      );
      if (!row.hidden) matches++;
    }
    for (const group of navGroups) {
      const groupRows = group.querySelectorAll<HTMLElement>("[data-tool-row]");
      let groupMatches = 0;
      let hasActive = false;
      for (const row of groupRows) {
        if (!row.hidden) groupMatches++;
        if (row.dataset.active === "true") hasActive = true;
      }
      group.hidden = groupMatches === 0;
      const badge = group.querySelector<HTMLElement>(".nav-group-count");
      if (badge) badge.textContent = formatNumber(groupMatches);
      if (filtering) {
        group.open = groupMatches > 0;
      } else if (open) {
        group.open = hasActive;
      }
    }
    for (const button of tagButtons) {
      const tag = button.dataset.filterTag!;
      const selected = selectedTags.has(tag);
      button.setAttribute("aria-pressed", String(selected));
      button.hidden = !expanded && !selected && !commonTags.has(tag);
    }
    all.setAttribute("aria-pressed", String(selectedTags.size === 0));
    more.setAttribute("aria-expanded", String(expanded));
    if (tagPanel) tagPanel.dataset.expanded = expanded ? "true" : "false";
    more.textContent = expanded
      ? t("fewerHashtags")
      : t("allHashtags", { n: formatNumber(tagButtons.length) });
    clear.hidden = !search.value && selectedTags.size === 0;
    count.textContent = toolCountLabel(matches);
    noResults.hidden = matches > 0;
    if (open) index.open = true;
  }

  function toggleTag(tag: string): void {
    if (selectedTags.has(tag)) selectedTags.delete(tag);
    else selectedTags.add(tag);
    filter();
  }

  function setActivePaletteIndex(next: number): void {
    if (!paletteList || !paletteInput) return;
    const options =
      paletteList.querySelectorAll<HTMLElement>('[role="option"]');
    if (options.length === 0) {
      paletteActiveIndex = -1;
      paletteInput.removeAttribute("aria-activedescendant");
      return;
    }
    paletteActiveIndex =
      ((next % options.length) + options.length) % options.length;
    options.forEach((opt, i) => {
      const active = i === paletteActiveIndex;
      opt.setAttribute("aria-selected", String(active));
      opt.dataset.active = active ? "true" : "false";
      if (active) {
        paletteInput.setAttribute("aria-activedescendant", opt.id);
        opt.scrollIntoView?.({ block: "nearest" });
      }
    });
  }

  function renderPalette(): void {
    if (!paletteList || !paletteInput || !paletteEmpty || !paletteCount) return;
    const query = paletteInput.value.trim();
    paletteList.replaceChildren();
    paletteItems = [];

    const appendGroupHeader = (label: string) => {
      const heading = element("div", label);
      heading.className = "palette-group mono muted";
      heading.setAttribute("role", "presentation");
      paletteList.append(heading);
    };

    const appendOption = (tool: Tool, queryToken = "") => {
      const idx = paletteItems.length;
      paletteItems.push(tool);
      const localized = localizedTool(tool);
      const option = element("button");
      option.type = "button";
      option.id = `palette-opt-${idx}`;
      option.className = "palette-item";
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      option.dataset.paletteTool = tool.id;

      const main = element("div");
      main.className = "palette-item-main";
      const title = element("span", localized.name);
      title.className = "palette-item-name";
      const desc = element("span", localized.description);
      desc.className = "palette-item-desc muted";
      main.append(title, desc);

      const orderedTags = [...(tool.tags ?? [])];
      if (queryToken) {
        orderedTags.sort((a, b) => {
          const aMatch = a.includes(queryToken) ? 0 : 1;
          const bMatch = b.includes(queryToken) ? 0 : 1;
          return aMatch - bMatch;
        });
      }
      const tags = element(
        "span",
        orderedTags
          .slice(0, 3)
          .map((tag) => `#${tag}`)
          .join(" "),
      );
      tags.className = "palette-item-tags mono muted";

      option.append(main, tags);
      option.addEventListener("mouseenter", () => setActivePaletteIndex(idx));
      option.addEventListener("click", () => openTool(tool.id));
      paletteList.append(option);
    };

    if (!query) {
      const recentTools = recent
        .map((id) => byId.get(id))
        .filter((item): item is Tool => Boolean(item));
      if (recentTools.length > 0) {
        appendGroupHeader(t("paletteRecent"));
        for (const item of recentTools) appendOption(item);
      }
      const seen = new Set(recentTools.map((item) => item.id));
      const suggested = starterIds
        .map((id) => byId.get(id))
        .filter((item): item is Tool => Boolean(item))
        .filter((item) => !seen.has(item.id));
      if (suggested.length > 0) {
        appendGroupHeader(t("paletteSuggested"));
        for (const item of suggested) appendOption(item);
      }
      paletteEmpty.hidden = paletteItems.length > 0;
      paletteCount.textContent = toolCountLabel(tools.length);
      setActivePaletteIndex(0);
      return;
    }

    const emptySet = new Set<string>();
    const starterSet = new Set(starterIds);
    const q = query.toLowerCase().replace(/^#/, "");
    const scoreTool = (tool: Tool): number => {
      const localized = localizedTool(tool);
      const id = tool.id.toLowerCase();
      const name = tool.name.toLowerCase();
      const locName = localized.name.toLowerCase();
      const boost = recent.includes(tool.id)
        ? 0
        : starterSet.has(tool.id)
          ? 1
          : 2;
      if (id === q || name === q || locName === q) return boost;
      if (id.startsWith(q)) return 10 + boost;
      if (name.startsWith(q) || locName.startsWith(q)) return 20 + boost;
      if (name.includes(q) || locName.includes(q) || id.includes(q))
        return 30 + boost;
      if ((tool.tags ?? []).some((tag) => tag === q)) return 40 + boost;
      return 50 + boost;
    };
    const matched = tools
      .filter((tool) => matchesTool(tool, query, emptySet))
      .sort((a, b) => scoreTool(a) - scoreTool(b));
    for (const item of matched.slice(0, MAX_PALETTE_RESULTS)) {
      appendOption(item, q);
    }
    paletteEmpty.hidden = matched.length > 0;
    paletteCount.textContent = toolCountLabel(matched.length);
    setActivePaletteIndex(0);
  }

  function isPaletteOpen(): boolean {
    return Boolean(palette && !palette.hidden);
  }

  function openPalette(initialQuery?: string): void {
    if (!palette || !paletteInput) {
      focusSearch();
      return;
    }
    if (!isPaletteOpen()) {
      previouslyFocused = document.activeElement as HTMLElement | null;
    }
    palette.hidden = false;
    if (initialQuery !== undefined) paletteInput.value = initialQuery;
    renderPalette();
    paletteInput.focus();
    paletteInput.select();
  }

  function closePalette(restoreFocus = true): void {
    if (!palette || palette.hidden) return;
    palette.hidden = true;
    if (restoreFocus && previouslyFocused) {
      previouslyFocused.focus?.();
    }
    previouslyFocused = null;
  }

  if (palette && paletteInput) {
    palette.addEventListener("click", (event) => {
      if (event.target === palette) closePalette();
    });
    paletteInput.addEventListener("input", () => renderPalette());
    paletteInput.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActivePaletteIndex(paletteActiveIndex + 1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActivePaletteIndex(paletteActiveIndex - 1);
      } else if (event.key === "Enter") {
        event.preventDefault();
        const active = paletteItems[paletteActiveIndex] ?? paletteItems[0];
        if (active) openTool(active.id);
      } else if (event.key === "Escape") {
        event.preventDefault();
        closePalette();
      }
    });
  }

  if (paletteTrigger) paletteTrigger.onclick = () => openPalette();
  if (sidebarToggle) sidebarToggle.onclick = toggleSidebar;
  if (sidebarClose) {
    sidebarClose.onclick = () => {
      if (isMobileViewport()) {
        closeDrawer();
      } else {
        desktopCollapsed = true;
        syncSidebarState();
      }
    };
  }
  if (sidebarBackdrop) sidebarBackdrop.onclick = closeDrawer;

  // Desktop sidebar resizing (pointer drag, keyboard, double-click reset)
  function maxSidebarWidth(): number {
    const viewportLimit =
      typeof window !== "undefined" && window.innerWidth > 0
        ? Math.floor(window.innerWidth * 0.45)
        : MAX_SIDEBAR_W;
    return Math.max(MIN_SIDEBAR_W, Math.min(MAX_SIDEBAR_W, viewportLimit));
  }

  function clampSidebarWidth(width: number): number {
    return Math.round(
      Math.max(MIN_SIDEBAR_W, Math.min(maxSidebarWidth(), width)),
    );
  }

  let sidebarWidth = DEFAULT_SIDEBAR_W;
  try {
    const saved = Number(localStorage.getItem(SIDEBAR_STORAGE_KEY));
    if (Number.isFinite(saved) && saved >= MIN_SIDEBAR_W) {
      sidebarWidth = clampSidebarWidth(saved);
    }
  } catch {}

  function applySidebarWidth(width: number, persist = false): void {
    sidebarWidth = clampSidebarWidth(width);
    if (shell) shell.style.setProperty("--sidebar-w", `${sidebarWidth}px`);
    document.documentElement.style.setProperty(
      "--sidebar-w",
      `${sidebarWidth}px`,
    );
    if (sidebarResizer) {
      sidebarResizer.setAttribute("aria-valuenow", String(sidebarWidth));
      sidebarResizer.setAttribute("aria-valuemax", String(maxSidebarWidth()));
    }
    if (persist) {
      try {
        if (sidebarWidth === DEFAULT_SIDEBAR_W) {
          localStorage.removeItem(SIDEBAR_STORAGE_KEY);
        } else {
          localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarWidth));
        }
      } catch {}
    }
  }

  if (sidebarWidth !== DEFAULT_SIDEBAR_W) {
    applySidebarWidth(sidebarWidth, false);
  } else if (sidebarResizer) {
    sidebarResizer.setAttribute("aria-valuenow", String(DEFAULT_SIDEBAR_W));
  }

  if (sidebarResizer && shell) {
    let activePointerId: number | null = null;
    let dragStartX = 0;
    let dragStartWidth = DEFAULT_SIDEBAR_W;

    const finishDrag = () => {
      if (activePointerId === null) return;
      try {
        sidebarResizer.releasePointerCapture?.(activePointerId);
      } catch {}
      activePointerId = null;
      delete shell.dataset.resizing;
      applySidebarWidth(sidebarWidth, true);
    };

    sidebarResizer.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || isMobileViewport() || desktopCollapsed) return;
      event.preventDefault();
      activePointerId = event.pointerId;
      dragStartX = event.clientX;
      dragStartWidth = sidebarWidth;
      shell.dataset.resizing = "true";
      try {
        sidebarResizer.setPointerCapture?.(event.pointerId);
      } catch {}
    });

    sidebarResizer.addEventListener("pointermove", (event) => {
      if (activePointerId === null || event.pointerId !== activePointerId)
        return;
      applySidebarWidth(dragStartWidth + (event.clientX - dragStartX), false);
    });

    sidebarResizer.addEventListener("pointerup", (event) => {
      if (event.pointerId === activePointerId) finishDrag();
    });

    sidebarResizer.addEventListener("pointercancel", (event) => {
      if (event.pointerId === activePointerId) finishDrag();
    });

    sidebarResizer.addEventListener("dblclick", () => {
      if (isMobileViewport()) return;
      applySidebarWidth(DEFAULT_SIDEBAR_W, true);
    });

    sidebarResizer.addEventListener("keydown", (event) => {
      if (isMobileViewport() || desktopCollapsed) return;
      const step = event.shiftKey ? 40 : 16;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        applySidebarWidth(sidebarWidth + step, true);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        applySidebarWidth(sidebarWidth - step, true);
      } else if (event.key === "Home") {
        event.preventDefault();
        applySidebarWidth(MIN_SIDEBAR_W, true);
      } else if (event.key === "End") {
        event.preventDefault();
        applySidebarWidth(maxSidebarWidth(), true);
      } else if (event.key === "Enter" || event.key === "0") {
        event.preventDefault();
        applySidebarWidth(DEFAULT_SIDEBAR_W, true);
      }
    });

    if (typeof window !== "undefined") {
      window.addEventListener("resize", () => {
        if (!isMobileViewport() && sidebarWidth > maxSidebarWidth()) {
          applySidebarWidth(sidebarWidth, false);
        }
      });
    }
  }

  search.addEventListener("input", () => filter());
  search.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      const first = rows.find((row) => !row.hidden);
      if (first) openTool(first.dataset.toolRow!);
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      index.open = true;
      rows
        .find((row) => !row.hidden)
        ?.querySelector<HTMLAnchorElement>("[data-tool]")
        ?.focus();
    }
    if (event.key === "Escape") {
      if (drawerOpen) {
        closeDrawer();
      }
      const home = !document.getElementById("start-page")!.hidden;
      document.getElementById(home ? "start-title" : "tool-title")!.focus();
    }
  });
  clear.onclick = () => {
    search.value = "";
    selectedTags.clear();
    filter();
    search.focus();
  };
  all.onclick = () => {
    selectedTags.clear();
    filter();
  };
  more.onclick = () => {
    expanded = !expanded;
    filter(false);
  };
  for (const button of tagButtons)
    button.onclick = () => toggleTag(button.dataset.filterTag!);

  document.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    if (!target) return;

    const tagBtn = target.closest<HTMLButtonElement>("button[data-tag]");
    if (tagBtn) {
      openSidebarForBrowsing();
      toggleTag(tagBtn.dataset.tag!);
      return;
    }

    const link = target.closest<HTMLAnchorElement>("a[data-tool]");
    if (
      !link ||
      event.defaultPrevented ||
      (event as MouseEvent).ctrlKey ||
      (event as MouseEvent).metaKey ||
      (event as MouseEvent).shiftKey ||
      (event as MouseEvent).altKey
    )
      return;
    event.preventDefault();
    openTool(link.dataset.tool!);
  });

  const findTool = document.getElementById("find-tool");
  if (findTool) findTool.onclick = () => openPalette();

  document.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement | null;
    const editing = Boolean(
      target &&
      typeof target.matches === "function" &&
      (target.matches("input, textarea, select") || target.isContentEditable),
    );
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (isPaletteOpen()) closePalette();
      else openPalette();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
      if (!editing) {
        event.preventDefault();
        toggleSidebar();
      }
      return;
    }
    if (
      event.key === "/" &&
      !editing &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      openPalette();
      return;
    }
    if (event.key === "Escape") {
      if (isPaletteOpen()) {
        event.preventDefault();
        closePalette();
      } else if (drawerOpen) {
        event.preventDefault();
        closeDrawer();
      }
    }
  });

  syncSidebarState();
  filter(false);

  function renderRecent(currentId?: string): void {
    const root = document.getElementById("recent-tools")!;
    const visible = recent.filter((id) => id !== currentId);
    root.replaceChildren();
    root.hidden = visible.length === 0;
    if (root.hidden) return;
    root.append(element("span", t("recent")));
    for (const toolId of visible) {
      const link = element("a", localizedTool(byId.get(toolId)!).name);
      link.href = toolPath(toolId);
      link.dataset.tool = toolId;
      root.append(link);
    }
  }

  return {
    home(): void {
      syncActiveRow(undefined);
      renderRecent();
    },
    visit(id: string): void {
      const existing = recent.indexOf(id);
      if (existing >= 0) recent.splice(existing, 1);
      recent.unshift(id);
      recent.splice(6);
      syncActiveRow(id);
      renderRecent(id);
    },
    refresh(): void {
      filter(false);
      if (isPaletteOpen()) renderPalette();
      renderRecent(
        document.getElementById("start-page")!.hidden
          ? document.querySelector<HTMLElement>(
              "[data-tool][aria-current='true']",
            )?.dataset.tool
          : undefined,
      );
    },
  };
}
