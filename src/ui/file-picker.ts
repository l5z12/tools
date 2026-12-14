// SPDX-License-Identifier: AGPL-3.0-only
import { formatNumber, t } from "../i18n";

interface FilePickerInstance {
  input: HTMLInputElement;
  root: HTMLDivElement;
  trigger: HTMLButtonElement;
  textSpan: HTMLSpanElement;
  clearBtn: HTMLButtonElement;
  observer: MutationObserver;
  sync: () => void;
  cleanup: () => void;
}

const instances = new WeakMap<HTMLInputElement, FilePickerInstance>();
const allInstances = new Set<FilePickerInstance>();
let isSyncing = false;

function uploadSvg(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", "15");
  svg.setAttribute("height", "15");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("file-picker-icon");
  const path = document.createElementNS(ns, "path");
  path.setAttribute(
    "d",
    "M8 10.5V3M8 3L5.25 5.75M8 3L10.75 5.75M2.5 11.25V12.5C2.5 13.05 2.95 13.5 3.5 13.5H12.5C13.05 13.5 13.5 13.05 13.5 12.5V11.25",
  );
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.4");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${formatNumber(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function enhanceFileInput(input: HTMLInputElement): void {
  if (
    instances.has(input) ||
    input.type !== "file" ||
    input.hasAttribute("webkitdirectory")
  )
    return;
  // Skip permanently hidden helper inputs (like archive folder picker)
  if (input.hidden && !input.id) return;

  input.classList.add("native-file-hidden");
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");

  const root = document.createElement("div");
  root.className = "file-picker";
  root.dataset.for = input.id || "";

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "file-picker-trigger";

  const textSpan = document.createElement("span");
  textSpan.className = "file-picker-text";
  trigger.append(uploadSvg(), textSpan);

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "file-picker-clear";
  clearBtn.textContent = "×";
  clearBtn.hidden = true;

  root.append(trigger, clearBtn);
  input.after(root);

  const instance: FilePickerInstance = {
    input,
    root,
    trigger,
    textSpan,
    clearBtn,
    observer: null as unknown as MutationObserver,
    sync,
    cleanup,
  };

  function sync(): void {
    if (!input.isConnected) {
      cleanup();
      return;
    }
    if (input.nextElementSibling !== root) {
      input.after(root);
    }
    if (root.hidden !== input.hidden) {
      root.hidden = input.hidden;
    }
    if (trigger.disabled !== input.disabled) {
      trigger.disabled = input.disabled;
    }

    const files = Array.from(input.files ?? []);
    const hasFiles = files.length > 0;
    const nextState = hasFiles ? "selected" : "empty";
    if (root.dataset.state !== nextState) {
      root.dataset.state = nextState;
    }
    if (clearBtn.hidden !== !hasFiles) {
      clearBtn.hidden = !hasFiles;
    }
    const clearLabel = t("clearFile");
    if (clearBtn.getAttribute("aria-label") !== clearLabel) {
      clearBtn.setAttribute("aria-label", clearLabel);
      clearBtn.title = clearLabel;
    }

    let nextText: string;
    if (!hasFiles) {
      nextText = input.multiple ? t("dropFilesPrompt") : t("dropFilePrompt");
    } else if (files.length === 1) {
      nextText = `${files[0]!.name} · ${formatBytes(files[0]!.size)}`;
    } else {
      const total = files.reduce((sum, f) => sum + f.size, 0);
      nextText = t("selectedFilesSummary", {
        n: formatNumber(files.length),
        size: formatBytes(total),
      });
    }
    if (textSpan.textContent !== nextText) {
      textSpan.textContent = nextText;
    }

    // Hide the sibling legacy clear button when enhanced by the dropzone
    const legacyClear =
      input.parentElement?.querySelector<HTMLElement>("[data-clear-file]");
    if (legacyClear && !legacyClear.hidden) {
      legacyClear.hidden = true;
    }
  }

  trigger.addEventListener("click", () => {
    if (!input.disabled) input.click();
  });

  clearBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    input.value = "";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    sync();
    trigger.focus();
  });

  let dragDepth = 0;
  root.addEventListener("dragenter", (event) => {
    if (input.disabled) return;
    event.preventDefault();
    dragDepth++;
    root.dataset.dragging = "true";
  });
  root.addEventListener("dragover", (event) => {
    if (input.disabled) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  });
  root.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) delete root.dataset.dragging;
  });
  root.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    delete root.dataset.dragging;
    if (input.disabled) return;
    const dropped = event.dataTransfer?.files;
    if (!dropped || !dropped.length) return;
    try {
      const dt = new DataTransfer();
      if (input.multiple) {
        for (const f of dropped) dt.items.add(f);
      } else {
        dt.items.add(dropped[0]!);
      }
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      sync();
    } catch {}
  });

  const onChange = () => sync();
  input.addEventListener("change", onChange);

  const onLabelClick = (event: MouseEvent) => {
    if (!input.id) return;
    const label = (event.target as Element | null)?.closest<HTMLLabelElement>(
      `label[for="${CSS.escape(input.id)}"]`,
    );
    if (!label) return;
    event.preventDefault();
    if (!input.disabled) input.click();
  };
  document.addEventListener("click", onLabelClick);

  const observer = new MutationObserver(() => sync());
  observer.observe(input, {
    attributes: true,
    attributeFilter: ["hidden", "disabled", "multiple"],
  });
  instance.observer = observer;

  function cleanup(): void {
    observer.disconnect();
    input.removeEventListener("change", onChange);
    document.removeEventListener("click", onLabelClick);
    root.remove();
    instances.delete(input);
    allInstances.delete(instance);
  }

  instances.set(input, instance);
  allInstances.add(instance);
  sync();
}

export function syncFilePickers(): void {
  if (isSyncing) return;
  isSyncing = true;
  try {
    for (const input of document.querySelectorAll<HTMLInputElement>(
      'input[type="file"]',
    )) {
      enhanceFileInput(input);
    }
    for (const instance of [...allInstances]) {
      instance.sync();
    }
  } finally {
    isSyncing = false;
  }
}

function nodesTouchFileInput(nodes: NodeList): boolean {
  for (const node of nodes) {
    if (node instanceof HTMLInputElement && node.type === "file") return true;
    if (
      node instanceof Element &&
      !node.classList.contains("file-picker") &&
      node.querySelector('input[type="file"]')
    ) {
      return true;
    }
  }
  return false;
}

let installed = false;

export function installFilePickers(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;

  syncFilePickers();

  let scheduled = false;
  const scheduleSync = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      syncFilePickers();
    });
  };

  const domObserver = new MutationObserver((records) => {
    if (isSyncing) return;
    for (const record of records) {
      if (record.type !== "childList") continue;
      if (
        record.target instanceof Element &&
        record.target.closest(".file-picker")
      )
        continue;
      if (
        nodesTouchFileInput(record.addedNodes) ||
        nodesTouchFileInput(record.removedNodes)
      ) {
        scheduleSync();
        break;
      }
    }
  });
  domObserver.observe(document.body, { childList: true, subtree: true });
}
