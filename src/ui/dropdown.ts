// SPDX-License-Identifier: AGPL-3.0-only

interface DropdownInstance {
  select: HTMLSelectElement;
  root: HTMLDivElement;
  trigger: HTMLButtonElement;
  labelSpan: HTMLSpanElement;
  menu: HTMLDivElement;
  observer: MutationObserver;
  open: boolean;
  activeIndex: number;
  cleanup: () => void;
  sync: () => void;
  close: (restoreFocus?: boolean) => void;
}

const instances = new WeakMap<HTMLSelectElement, DropdownInstance>();
const allInstances = new Set<DropdownInstance>();
let activeDropdown: DropdownInstance | null = null;
let idCounter = 0;

function chevronSvg(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", "12");
  svg.setAttribute("height", "12");
  svg.setAttribute("viewBox", "0 0 12 12");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("dropdown-chevron");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M2.75 4.5L6 7.75L9.25 4.5");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.4");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
}

function checkSvg(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", "12");
  svg.setAttribute("height", "12");
  svg.setAttribute("viewBox", "0 0 12 12");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("dropdown-check");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M2.25 6.25L4.75 8.75L9.75 3.5");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.5");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
}

function enhanceSelect(select: HTMLSelectElement): void {
  if (instances.has(select) || select.multiple || select.size > 1) return;

  const menuId = `dropdown-menu-${++idCounter}`;
  select.classList.add("native-select-hidden");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");

  const root = document.createElement("div");
  root.className = "dropdown";
  root.dataset.for = select.id || "";

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "dropdown-trigger";
  trigger.setAttribute("role", "combobox");
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", menuId);

  const labelSpan = document.createElement("span");
  labelSpan.className = "dropdown-value";
  trigger.append(labelSpan, chevronSvg());

  const menu = document.createElement("div");
  menu.id = menuId;
  menu.className = "dropdown-menu";
  menu.setAttribute("role", "listbox");
  menu.hidden = true;

  root.append(trigger, menu);
  select.after(root);

  let typeahead = "";
  let typeaheadTimer: ReturnType<typeof setTimeout> | undefined;

  const instance: DropdownInstance = {
    select,
    root,
    trigger,
    labelSpan,
    menu,
    observer: null as unknown as MutationObserver,
    open: false,
    activeIndex: -1,
    cleanup,
    sync,
    close,
  };

  function getEnabledOptionButtons(): HTMLButtonElement[] {
    return Array.from(
      menu.querySelectorAll<HTMLButtonElement>(
        ".dropdown-option:not(:disabled)",
      ),
    );
  }

  function setActive(index: number): void {
    const items = Array.from(
      menu.querySelectorAll<HTMLButtonElement>(".dropdown-option"),
    );
    if (!items.length) {
      instance.activeIndex = -1;
      trigger.removeAttribute("aria-activedescendant");
      return;
    }
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    instance.activeIndex = clamped;
    items.forEach((btn, i) => {
      const active = i === clamped;
      btn.dataset.active = active ? "true" : "false";
      if (active) {
        trigger.setAttribute("aria-activedescendant", btn.id);
        btn.scrollIntoView?.({ block: "nearest" });
      }
    });
  }

  function positionMenu(): void {
    const rect = trigger.getBoundingClientRect();
    const gap = 4;
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const spaceBelow = viewportH - rect.bottom - gap - 8;
    const spaceAbove = rect.top - gap - 8;
    const maxHeight = Math.min(
      260,
      Math.max(120, Math.max(spaceBelow, spaceAbove)),
    );
    const placeTop = spaceBelow < 160 && spaceAbove > spaceBelow;

    menu.style.width = `${Math.min(rect.width, viewportW - 16)}px`;
    menu.style.left = `${Math.max(8, Math.min(rect.left, viewportW - rect.width - 8))}px`;
    menu.style.maxHeight = `${maxHeight}px`;

    if (placeTop) {
      menu.style.top = "auto";
      menu.style.bottom = `${viewportH - rect.top + gap}px`;
      menu.dataset.placement = "top";
    } else {
      menu.style.bottom = "auto";
      menu.style.top = `${rect.bottom + gap}px`;
      menu.dataset.placement = "bottom";
    }
  }

  function renderOptions(): void {
    menu.replaceChildren();
    const options = Array.from(select.options);
    options.forEach((opt, index) => {
      const item = document.createElement("button");
      item.type = "button";
      item.id = `${menuId}-opt-${index}`;
      item.className = "dropdown-option";
      item.setAttribute("role", "option");
      const selected = index === select.selectedIndex;
      item.setAttribute("aria-selected", String(selected));
      item.disabled = opt.disabled;
      item.dataset.value = opt.value;

      const text = document.createElement("span");
      text.className = "dropdown-option-label";
      text.textContent = opt.textContent ?? opt.value;

      item.append(text, checkSvg());
      item.addEventListener("mouseenter", () => {
        if (!item.disabled) setActive(index);
      });
      item.addEventListener("mousedown", (event) => {
        // Prevent trigger blur before click registers
        event.preventDefault();
      });
      item.addEventListener("click", () => {
        if (item.disabled) return;
        commitIndex(index);
      });
      menu.append(item);
    });
  }

  function sync(): void {
    if (!select.isConnected) {
      cleanup();
      return;
    }
    if (select.nextElementSibling !== root) {
      select.after(root);
    }
    if (root.hidden !== select.hidden) {
      root.hidden = select.hidden;
    }
    if (trigger.disabled !== select.disabled) {
      trigger.disabled = select.disabled;
    }

    const ariaLabel = select.getAttribute("aria-label");
    if (ariaLabel) {
      if (trigger.getAttribute("aria-label") !== ariaLabel) {
        trigger.setAttribute("aria-label", ariaLabel);
      }
    } else if (trigger.hasAttribute("aria-label")) {
      trigger.removeAttribute("aria-label");
    }

    if (select.id) {
      const associatedLabel = document.querySelector<HTMLLabelElement>(
        `label[for="${CSS.escape(select.id)}"]`,
      );
      if (associatedLabel) {
        if (!associatedLabel.id) associatedLabel.id = `${select.id}-label`;
        if (trigger.getAttribute("aria-labelledby") !== associatedLabel.id) {
          trigger.setAttribute("aria-labelledby", associatedLabel.id);
        }
      }
    }

    const selected = select.options[select.selectedIndex];
    const nextLabel = selected ? (selected.textContent ?? selected.value) : "";
    if (labelSpan.textContent !== nextLabel) {
      labelSpan.textContent = nextLabel;
    }

    if (instance.open) {
      renderOptions();
      positionMenu();
      setActive(Math.max(0, select.selectedIndex));
    }
  }

  function commitIndex(index: number): void {
    const changed = select.selectedIndex !== index;
    select.selectedIndex = index;
    sync();
    close(true);
    if (changed) {
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function openMenu(): void {
    if (instance.open || select.disabled || select.hidden) return;
    if (activeDropdown && activeDropdown !== instance) {
      activeDropdown.close(false);
    }
    instance.open = true;
    activeDropdown = instance;
    root.dataset.open = "true";
    trigger.setAttribute("aria-expanded", "true");
    renderOptions();
    menu.hidden = false;
    positionMenu();
    setActive(Math.max(0, select.selectedIndex));
  }

  function close(restoreFocus = false): void {
    if (!instance.open) return;
    instance.open = false;
    if (activeDropdown === instance) activeDropdown = null;
    delete root.dataset.open;
    trigger.setAttribute("aria-expanded", "false");
    trigger.removeAttribute("aria-activedescendant");
    menu.hidden = true;
    if (restoreFocus) trigger.focus();
  }

  function moveActive(delta: number): void {
    const items = Array.from(
      menu.querySelectorAll<HTMLButtonElement>(".dropdown-option"),
    );
    if (!items.length) return;
    let next = instance.activeIndex;
    for (let step = 0; step < items.length; step++) {
      next = (next + delta + items.length) % items.length;
      if (!items[next]!.disabled) {
        setActive(next);
        return;
      }
    }
  }

  trigger.addEventListener("click", () => {
    if (instance.open) close(false);
    else openMenu();
  });

  trigger.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!instance.open) openMenu();
      else moveActive(1);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!instance.open) openMenu();
      else moveActive(-1);
      return;
    }
    if (event.key === "Home" && instance.open) {
      event.preventDefault();
      const first = getEnabledOptionButtons()[0];
      if (first) {
        const idx = Array.from(menu.children).indexOf(first);
        if (idx >= 0) setActive(idx);
      }
      return;
    }
    if (event.key === "End" && instance.open) {
      event.preventDefault();
      const enabled = getEnabledOptionButtons();
      const last = enabled[enabled.length - 1];
      if (last) {
        const idx = Array.from(menu.children).indexOf(last);
        if (idx >= 0) setActive(idx);
      }
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      if (!instance.open) {
        openMenu();
      } else if (instance.activeIndex >= 0) {
        commitIndex(instance.activeIndex);
      }
      return;
    }
    if (event.key === "Escape" && instance.open) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key === "Tab" && instance.open) {
      close(false);
      return;
    }
    if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      typeahead += event.key.toLowerCase();
      clearTimeout(typeaheadTimer);
      typeaheadTimer = setTimeout(() => {
        typeahead = "";
      }, 600);
      const options = Array.from(select.options);
      const match = options.findIndex(
        (opt) =>
          !opt.disabled &&
          (opt.textContent ?? opt.value)
            .trim()
            .toLowerCase()
            .startsWith(typeahead),
      );
      if (match >= 0) {
        if (instance.open) setActive(match);
        else commitIndex(match);
      }
    }
  });

  trigger.addEventListener("keyup", (event) => {
    if (event.key === " ") event.preventDefault();
  });

  const onSelectChange = () => sync();
  select.addEventListener("change", onSelectChange);
  select.addEventListener("input", onSelectChange);

  const onLabelClick = (event: MouseEvent) => {
    if (!select.id) return;
    const label = (event.target as Element | null)?.closest<HTMLLabelElement>(
      `label[for="${CSS.escape(select.id)}"]`,
    );
    if (!label) return;
    event.preventDefault();
    trigger.focus();
    openMenu();
  };
  document.addEventListener("click", onLabelClick);

  const observer = new MutationObserver(() => sync());
  observer.observe(select, {
    attributes: true,
    attributeFilter: ["hidden", "disabled", "aria-label"],
    childList: true,
    subtree: true,
    characterData: true,
  });
  instance.observer = observer;

  function cleanup(): void {
    close(false);
    observer.disconnect();
    select.removeEventListener("change", onSelectChange);
    select.removeEventListener("input", onSelectChange);
    document.removeEventListener("click", onLabelClick);
    root.remove();
    instances.delete(select);
    allInstances.delete(instance);
  }

  instances.set(select, instance);
  allInstances.add(instance);
  sync();
}

let isSyncing = false;

export function syncDropdowns(): void {
  if (isSyncing) return;
  isSyncing = true;
  try {
    for (const select of document.querySelectorAll<HTMLSelectElement>(
      "select",
    )) {
      enhanceSelect(select);
    }
    for (const instance of [...allInstances]) {
      instance.sync();
    }
  } finally {
    isSyncing = false;
  }
}

function nodesTouchSelect(nodes: NodeList): boolean {
  for (const node of nodes) {
    if (node instanceof HTMLSelectElement) return true;
    if (
      node instanceof Element &&
      !node.classList.contains("dropdown") &&
      node.querySelector("select")
    ) {
      return true;
    }
  }
  return false;
}

let installed = false;

export function installCustomDropdowns(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;

  syncDropdowns();

  let scheduled = false;
  const scheduleSync = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      syncDropdowns();
    });
  };

  const domObserver = new MutationObserver((records) => {
    if (isSyncing) return;
    for (const record of records) {
      if (record.type !== "childList") continue;
      if (
        record.target instanceof Element &&
        record.target.closest(".dropdown")
      )
        continue;
      if (
        nodesTouchSelect(record.addedNodes) ||
        nodesTouchSelect(record.removedNodes)
      ) {
        scheduleSync();
        break;
      }
    }
  });
  domObserver.observe(document.body, { childList: true, subtree: true });

  document.addEventListener("pointerdown", (event) => {
    if (!activeDropdown) return;
    const target = event.target as Node | null;
    if (target && activeDropdown.root.contains(target)) return;
    activeDropdown.close(false);
  });

  window.addEventListener(
    "scroll",
    (event) => {
      if (!activeDropdown) return;
      if (
        event.target instanceof Node &&
        activeDropdown.menu.contains(event.target)
      )
        return;
      activeDropdown.close(false);
    },
    true,
  );

  window.addEventListener("resize", () => {
    if (activeDropdown) activeDropdown.close(false);
  });
}
