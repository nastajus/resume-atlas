const supportedFormats = ["docx", "pdf", "md"];
const storedFormatFilters = localStorage.getItem("resumeAtlas.formatFilters");
const initialFormatFilters = storedFormatFilters === null
  ? supportedFormats
  : storedFormatFilters.split(",").filter((format) => supportedFormats.includes(format));
const storedTableGuides = localStorage.getItem("resumeAtlas.tableGuides");
const fileMarkerOptions = [
  { key: "star", label: "⭐", title: "Starred", emoji: true },
  { key: "friends", label: "🧑‍🤝‍👩", title: "Friends", emoji: true },
  { key: "pin", label: "📍", title: "Location marker", emoji: true },
  { key: "happy", label: "😀", title: "Very positive", emoji: true },
  { key: "positive", label: "🙂", title: "Positive", emoji: true },
  { key: "neutral", label: "😐", title: "Neutral", emoji: true },
  { key: "unsure", label: "😕", title: "Unsure", emoji: true },
  { key: "negative", label: "🙁", title: "Negative", emoji: true },
  { key: "a", label: "[A]", title: "Placeholder A" },
  { key: "b", label: "[B]", title: "Placeholder B" },
  { key: "c", label: "[C]", title: "Placeholder C" },
  { key: "diamond", label: "◇", title: "Diamond marker" },
  { key: "triangle", label: "△", title: "Triangle marker" },
  { key: "hexagon", label: "⬡", title: "Hexagon marker" },
];

function storedFileMarkers() {
  try {
    const value = JSON.parse(localStorage.getItem("resumeAtlas.fileMarkers") || "{}");
    return new Map(Object.entries(value).map(([fileId, markers]) => [
      fileId,
      new Set(Array.isArray(markers) ? markers.filter((key) => fileMarkerOptions.some((option) => option.key === key)) : []),
    ]));
  } catch {
    return new Map();
  }
}

const state = {
  files: [],
  researchFiles: [],
  researchError: null,
  filtered: [],
  currentId: null,
  currentKind: "archive",
  currentFormat: null,
  lastResumeId: localStorage.getItem("resumeAtlas.lastResumeId"),
  scope: "resumes",
  query: "",
  category: null,
  collapsed: new Set(),
  requestToken: 0,
  sidebarWidth: Number(localStorage.getItem("resumeAtlas.sidebarWidth")) || 330,
  interfaceFontZoom: Number(localStorage.getItem("resumeAtlas.interfaceFontZoom")) || 100,
  focusMode: false,
  reflowReading: localStorage.getItem("resumeAtlas.reflowReading") === "true",
  relatedCollapsed: localStorage.getItem("resumeAtlas.relatedCollapsed") === "true",
  researchCollapsed: localStorage.getItem("resumeAtlas.researchCollapsed") === "true",
  sidebarVisible: localStorage.getItem("resumeAtlas.sidebarVisible") !== "false",
  sidebarHeadVisible: localStorage.getItem("resumeAtlas.sidebarHeadVisible") !== "false",
  flatTree: localStorage.getItem("resumeAtlas.flatTree") === "true",
  multilineTitles: localStorage.getItem("resumeAtlas.multilineTitles") === "true",
  markerPopout: localStorage.getItem("resumeAtlas.markerPopout") === "true",
  formatFilters: new Set(initialFormatFilters),
  markdownVscodeStyle: localStorage.getItem("resumeAtlas.markdownVscodeStyle") === "true",
  formatTints: localStorage.getItem("resumeAtlas.formatTints") !== "false",
  hideShadowFiles: localStorage.getItem("resumeAtlas.hideShadowFiles") !== "false",
  fitPageWidth: localStorage.getItem("resumeAtlas.fitPageWidth") === "true",
  tableGuides: ["none", "hover", "full"].includes(storedTableGuides) ? storedTableGuides : "full",
  fileMarkers: storedFileMarkers(),
  collapsedResearchFolders: new Set(),
};
const previewCache = new Map();
localStorage.removeItem("resumeAtlas.readerZoom");

const $ = (selector) => document.querySelector(selector);
const elements = {
  shell: $(".app-shell"), sidebar: $(".sidebar"), sidebarScroll: $("#sidebarScroll"), resizer: $("#sidebarResizer"), toggleSidebar: $("#toggleSidebar"), restoreSidebar: $("#restoreSidebar"),
  tree: $("#fileTree"), resultCount: $("#resultCount"), search: $("#searchInput"), scopeSwitch: $("#scopeSwitch"),
  toggleShadowFiles: $("#toggleShadowFiles"), shadowFileCount: $("#shadowFileCount"),
  researchPanel: $("#researchPanel"), researchToggle: $("#researchToggle"), researchTree: $("#researchTree"), researchCount: $("#researchCount"),
  chips: $("#categoryChips"), scan: $("#scanState"), empty: $("#emptyState"),
  documentView: $("#documentView"), title: $("#documentTitle"), meta: $("#documentMeta"),
  breadcrumbs: $("#breadcrumbs"), stage: $("#documentStage"), loading: $("#loadingCard"),
  html: $("#htmlPreview"), pdf: $("#pdfPreview"), error: $("#previewError"),
  errorMessage: $("#errorMessage"), original: $("#openOriginal"), errorOriginal: $("#errorOpenOriginal"),
  bottomBar: $("#bottomBar"), related: $("#relatedList"), previous: $("#previousButton"), next: $("#nextButton"),
  bottomBarEyebrow: $("#bottomBarEyebrow"), bottomBarTitle: $("#bottomBarTitle"), bottomBarCaption: $("#bottomBarCaption"),
  zoom: $("#zoomControl"), zoomOutput: $("#fontZoom"), zoomOut: $("#fontDecrease"), zoomIn: $("#fontIncrease"),
  toggleFocus: $("#toggleFocus"), toggleRelated: $("#toggleRelated"), toggleReflow: $("#toggleReflow"), toggleFitWidth: $("#toggleFitWidth"), actions: $(".document-actions"),
  contextMenu: $("#documentContextMenu"), sidebarContextOptions: $("#sidebarContextOptions"), documentContextOptions: $("#documentContextOptions"),
  toggleSidebarHead: $("#toggleSidebarHead"), toggleFlatTree: $("#toggleFlatTree"), toggleMultilineTitles: $("#toggleMultilineTitles"), toggleMarkerPopout: $("#toggleMarkerPopout"),
  toggleFormatTints: $("#toggleFormatTints"), toggleFitPageWidth: $("#toggleFitPageWidth"), cycleTableGuides: $("#cycleTableGuides"), toggleMarkdownStyle: $("#toggleMarkdownStyle"), contextMenuOk: $("#contextMenuOk"),
  contextZoom: $("#contextZoomRow"), sidebarZoomOut: $("#sidebarFontDecrease"), sidebarZoomReset: $("#sidebarFontReset"), sidebarZoomIn: $("#sidebarFontIncrease"),
  formatFilterButtons: [...document.querySelectorAll("[data-format-filter]")],
  reliability: $("#previewReliability"), reliabilityScore: $("#reliabilityScore"), reliabilityLabel: $("#reliabilityLabel"), reliabilityDetail: $("#reliabilityDetail"),
};

function escapeHtml(value) {
  return value.replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "short", day: "numeric" }).format(new Date(value));
}

function iconFor(format) {
  return format === "docx" ? "W" : format === "pdf" ? "P" : "M";
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function applyInterfacePreferences() {
  const maximumSidebar = Math.max(240, Math.min(540, window.innerWidth - 380));
  state.sidebarWidth = clamp(state.sidebarWidth, 240, maximumSidebar);
  document.documentElement.style.setProperty("--sidebar", `${state.sidebarWidth}px`);
  elements.resizer.setAttribute("aria-valuenow", String(Math.round(state.sidebarWidth)));
  state.interfaceFontZoom = clamp(state.interfaceFontZoom, 80, 140);
  document.documentElement.style.setProperty("--ui-root-font-size", `${16 * state.interfaceFontZoom / 100}px`);
  elements.zoomOutput.value = `${state.interfaceFontZoom}%`;
  elements.zoomOutput.textContent = `${state.interfaceFontZoom}%`;
  elements.sidebarZoomReset.textContent = `${state.interfaceFontZoom}%`;
  elements.shell.classList.toggle("sidebar-collapsed", !state.sidebarVisible);
  elements.toggleSidebar.setAttribute("aria-expanded", String(state.sidebarVisible));
  elements.toggleSidebar.title = "Hide sidebar";
  elements.restoreSidebar.setAttribute("aria-expanded", String(state.sidebarVisible));
  elements.restoreSidebar.title = "Show sidebar";
  elements.shell.classList.toggle("focus-reading", state.focusMode);
  elements.documentView.classList.toggle("related-collapsed", state.relatedCollapsed);
  elements.documentView.classList.toggle("reflow-reading", state.reflowReading);
  elements.documentView.classList.toggle("vscode-markdown-preview", state.currentFormat === "md" && state.markdownVscodeStyle);
  elements.documentView.classList.toggle("format-tints", state.formatTints);
  elements.documentView.classList.toggle("fit-page-width", state.fitPageWidth);
  elements.documentView.dataset.tableGuides = state.tableGuides;
  if (state.currentFormat) elements.documentView.dataset.format = state.currentFormat;
  else delete elements.documentView.dataset.format;
  elements.toggleFocus.setAttribute("aria-pressed", String(state.focusMode));
  elements.toggleRelated.setAttribute("aria-pressed", String(!state.relatedCollapsed));
  elements.toggleReflow.setAttribute("aria-pressed", String(state.reflowReading));
  elements.toggleFitWidth.setAttribute("aria-pressed", String(state.fitPageWidth));
  elements.toggleFocus.title = `${state.focusMode ? "Restore top bar and document title (F)" : "Hide top bar and document title; keep sidebar (F)"} · Scroll up on, down off`;
  elements.toggleRelated.title = `${state.relatedCollapsed ? "Show bottom bar" : "Hide bottom bar"} · Scroll up on, down off`;
  elements.toggleRelated.setAttribute("aria-label", elements.toggleRelated.title);
  const reflowDescription = state.currentFormat === "pdf"
    ? state.reflowReading ? "PDF fitted to the reader; switch to fixed 816px page width (W)" : "PDF fixed at 816px page width; fit it to the reader (W)"
    : state.reflowReading ? "Readable wrap is on; switch to fixed page width (W)" : "Fixed page width; reflow to fit the reader (W)";
  elements.toggleReflow.title = `${reflowDescription} · Scroll up on, down off`;
  elements.toggleReflow.setAttribute("aria-label", elements.toggleReflow.title);
  elements.researchPanel.classList.toggle("collapsed", state.researchCollapsed);
  elements.researchToggle.setAttribute("aria-expanded", String(!state.researchCollapsed));
  elements.sidebar.classList.toggle("sidebar-head-hidden", !state.sidebarHeadVisible);
  elements.sidebar.classList.toggle("flat-files", state.flatTree);
  elements.sidebar.classList.toggle("multiline-titles", state.multilineTitles);
  elements.sidebar.classList.toggle("marker-popout", state.markerPopout);
  elements.toggleSidebarHead.setAttribute("aria-checked", String(state.sidebarHeadVisible));
  elements.toggleSidebarHead.querySelector("b").textContent = state.sidebarHeadVisible ? "Show" : "Hide";
  elements.toggleSidebarHead.title = state.sidebarHeadVisible ? "The sidebar header is shown; click to hide it" : "The sidebar header is hidden; click to show it";
  elements.toggleFlatTree.setAttribute("aria-checked", String(state.flatTree));
  elements.toggleFlatTree.querySelector("b").textContent = state.flatTree ? "On" : "Off";
  elements.toggleMultilineTitles.setAttribute("aria-checked", String(state.multilineTitles));
  elements.toggleMultilineTitles.querySelector("b").textContent = state.multilineTitles ? "On" : "Off";
  elements.toggleMarkerPopout.setAttribute("aria-checked", String(state.markerPopout));
  elements.toggleMarkerPopout.querySelector("b").textContent = state.markerPopout ? "On" : "Off";
  elements.toggleMarkerPopout.title = state.markerPopout ? "Marker palettes spill into the document area on hover" : "Marker palettes stay inside the scrollable sidebar";
  elements.toggleFormatTints.setAttribute("aria-checked", String(state.formatTints));
  elements.toggleFormatTints.querySelector("b").textContent = state.formatTints ? "On" : "Off";
  elements.toggleFitPageWidth.setAttribute("aria-checked", String(state.fitPageWidth));
  elements.toggleFitPageWidth.querySelector("b").textContent = state.fitPageWidth ? "On" : "Off";
  elements.toggleFitPageWidth.title = "Scales the fixed page to the available width without changing its line wrapping";
  const hasHtmlPage = Boolean(state.currentFormat && state.currentFormat !== "pdf");
  elements.toggleFitWidth.disabled = !hasHtmlPage;
  elements.toggleFitWidth.title = hasHtmlPage ? "Fit fixed page to PDF-like width · Scroll up on, down off" : "Use Wrap to fit or expand the locked PDF page";
  elements.toggleFitPageWidth.classList.toggle("hidden", !hasHtmlPage);
  elements.cycleTableGuides.classList.toggle("hidden", !hasHtmlPage);
  elements.cycleTableGuides.querySelector("b").textContent = ({ none: "None", hover: "Hover", full: "Full" })[state.tableGuides];
  elements.cycleTableGuides.dataset.guideState = state.tableGuides;
  elements.cycleTableGuides.title = "Controls browser-added table borders; table content always remains visible";
  elements.formatFilterButtons.forEach((button) => {
    const enabled = state.formatFilters.has(button.dataset.formatFilter);
    button.setAttribute("aria-checked", String(enabled));
    button.querySelector("b").textContent = enabled ? "On" : "Off";
  });
  elements.toggleMarkdownStyle.classList.toggle("hidden", state.currentFormat !== "md");
  elements.toggleMarkdownStyle.setAttribute("aria-checked", String(state.markdownVscodeStyle));
  elements.toggleMarkdownStyle.querySelector("b").textContent = state.markdownVscodeStyle ? "VS Code" : "Atlas";
  elements.toggleMarkdownStyle.title = state.markdownVscodeStyle ? "Switch to Atlas Markdown styling" : "Switch to the installed VS Code Markdown preview style";
  elements.toggleShadowFiles.setAttribute("aria-checked", String(state.hideShadowFiles));
  elements.toggleShadowFiles.querySelector("b").textContent = state.hideShadowFiles ? "Hide" : "Show";
  elements.toggleShadowFiles.title = state.hideShadowFiles ? "Shadow extracts are hidden; click to show them" : "Shadow extracts are shown; click to hide them";
  requestAnimationFrame(updateFitScale);
}

function updateFitScale() {
  let scale = 1;
  if (state.fitPageWidth && !state.reflowReading && state.currentFormat && state.currentFormat !== "pdf" && !elements.documentView.classList.contains("hidden")) {
    const stageStyle = getComputedStyle(elements.stage);
    const availableWidth = elements.stage.clientWidth - parseFloat(stageStyle.paddingLeft) - parseFloat(stageStyle.paddingRight);
    const naturalWidth = state.currentFormat === "md" && state.markdownVscodeStyle ? 980 : 816;
    scale = clamp(Math.min(availableWidth, 1000) / naturalWidth, 0.35, 1000 / naturalWidth);
  }
  elements.documentView.style.setProperty("--page-fit-scale", scale.toFixed(3));
}

function setInterfaceFontZoom(value) {
  state.interfaceFontZoom = clamp(value, 80, 140);
  localStorage.setItem("resumeAtlas.interfaceFontZoom", String(state.interfaceFontZoom));
  applyInterfacePreferences();
}

function setSidebarVisibility(visible) {
  state.sidebarVisible = visible;
  localStorage.setItem("resumeAtlas.sidebarVisible", String(state.sidebarVisible));
  applyInterfacePreferences();
}

function toggleFocusMode() {
  state.focusMode = !state.focusMode;
  localStorage.removeItem("resumeAtlas.focusMode");
  applyInterfacePreferences();
}

function toggleRelatedStrip() {
  state.relatedCollapsed = !state.relatedCollapsed;
  localStorage.setItem("resumeAtlas.relatedCollapsed", String(state.relatedCollapsed));
  applyInterfacePreferences();
}

function toggleReflowReading() {
  state.reflowReading = !state.reflowReading;
  if (state.reflowReading && state.fitPageWidth) {
    state.fitPageWidth = false;
    localStorage.setItem("resumeAtlas.fitPageWidth", "false");
  }
  localStorage.setItem("resumeAtlas.reflowReading", String(state.reflowReading));
  applyInterfacePreferences();
}

function setFitPageWidth(enabled = !state.fitPageWidth) {
  state.fitPageWidth = enabled;
  if (state.fitPageWidth && state.reflowReading) {
    state.reflowReading = false;
    localStorage.setItem("resumeAtlas.reflowReading", "false");
  }
  localStorage.setItem("resumeAtlas.fitPageWidth", String(state.fitPageWidth));
  applyInterfacePreferences();
}

function toggleMarkdownStyle() {
  state.markdownVscodeStyle = !state.markdownVscodeStyle;
  localStorage.setItem("resumeAtlas.markdownVscodeStyle", String(state.markdownVscodeStyle));
  applyInterfacePreferences();
}

function scrollHorizontally(element, event, requiresShift = false, speed = 1) {
  if (requiresShift && !event.shiftKey) return;
  if (element.scrollWidth <= element.clientWidth) return;
  const rawMovement = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE
    ? 32
    : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? Math.max(320, element.clientWidth * 0.85) : 1;
  const movement = rawMovement * unit;
  if (!movement) return;
  event.preventDefault();
  element.scrollLeft += movement * speed;
}

function hideDocumentContextMenu() {
  elements.contextMenu.classList.add("hidden");
}

function showDocumentContextMenu(event, rawUrl = null, { sidebarOptions = false, documentOptions = false } = {}) {
  event.preventDefault();
  elements.original.classList.toggle("hidden", !rawUrl);
  if (rawUrl) elements.original.href = rawUrl;
  elements.sidebarContextOptions.classList.toggle("hidden", !sidebarOptions);
  elements.documentContextOptions.classList.toggle("hidden", !documentOptions);
  elements.contextMenu.classList.remove("hidden");
  elements.contextMenu.style.left = "0px";
  elements.contextMenu.style.top = "0px";
  requestAnimationFrame(() => {
    const bounds = elements.contextMenu.getBoundingClientRect();
    const left = clamp(event.clientX, 8, window.innerWidth - bounds.width - 8);
    const top = clamp(event.clientY, 8, window.innerHeight - bounds.height - 8);
    elements.contextMenu.style.left = `${left}px`;
    elements.contextMenu.style.top = `${top}px`;
  });
}

async function readJsonResponse(response, context) {
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("application/json")) {
    throw new Error(`${context} returned an unexpected response. Restart Resume Atlas and try again.`);
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`${context} returned malformed data. Restart Resume Atlas and try again.`);
  }
  if (!response.ok) throw new Error(data.error || `${context} could not be loaded.`);
  return data;
}

async function loadFiles({ preserveSelection = true } = {}) {
  elements.scan.classList.add("busy");
  elements.scan.innerHTML = "<i></i> Scanning…";
  try {
    const [response, researchResponse] = await Promise.all([
      fetch("/api/files", { cache: "no-store" }),
      fetch("/api/research", { cache: "no-store" }),
    ]);
    const data = await readJsonResponse(response, "The archive index");
    if (!Array.isArray(data.files)) throw new Error("The archive index returned malformed data.");
    let researchData = { files: [] };
    state.researchError = null;
    try {
      researchData = await readJsonResponse(researchResponse, "The Research index");
      if (!Array.isArray(researchData.files)) throw new Error("The Research index returned malformed data.");
    } catch (error) {
      state.researchError = error.message;
    }
    previewCache.clear();
    state.files = data.files;
    state.researchFiles = researchData.files;
    renderCategories();
    applyFilters();
    renderResearch();
    elements.scan.classList.remove("busy");
    updateArchiveSummary();
    if (!preserveSelection) return;
    const currentUrl = new URL(location.href);
    const researchId = currentUrl.searchParams.get("research");
    const urlId = currentUrl.searchParams.get("file");
    const researchTarget = state.researchFiles.find((file) => file.id === researchId);
    const target = state.files.find((file) => file.id === (state.currentKind === "archive" ? state.currentId : null) || file.id === urlId);
    if (researchTarget) selectResearch(researchTarget.id, { updateHistory: false });
    else if (target) selectFile(target.id, { updateHistory: false });
  } catch (error) {
    elements.scan.textContent = "Index unavailable";
    elements.tree.innerHTML = `<p class="tree-message">${escapeHtml(error.message)}</p>`;
  }
}

function renderCategories() {
  const counts = new Map();
  state.files.filter((file) => state.formatFilters.has(file.format) && (!state.hideShadowFiles || !isShadowFile(file)) && (state.scope === "all" || file.resumeLike)).forEach((file) => {
    file.categories.forEach((category) => counts.set(category, (counts.get(category) || 0) + 1));
  });
  elements.chips.innerHTML = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => `<button class="${state.category === category ? "active" : ""}" data-category="${escapeHtml(category)}">${escapeHtml(category)} <span>${count}</span></button>`)
    .join("");
}

function isShadowFile(file) {
  return file.folders.some((folder) => folder.toLowerCase() === "shadow");
}

function updateArchiveSummary() {
  const shadowCount = state.files.filter(isShadowFile).length;
  const countedFiles = state.hideShadowFiles ? state.files.filter((file) => !isShadowFile(file)) : state.files;
  const resumeCount = countedFiles.filter((file) => file.resumeLike).length;
  elements.scan.innerHTML = `<i></i> ${resumeCount} resumes · ${countedFiles.length} docs`;
  elements.scan.title = state.hideShadowFiles && shadowCount ? `${shadowCount} shadow extracts hidden` : "Complete scanned archive";
}

function applyFilters() {
  const terms = state.query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const shadowCount = state.files.filter(isShadowFile).length;
  elements.shadowFileCount.textContent = String(shadowCount);
  state.filtered = state.files.filter((file) => {
    if (!state.formatFilters.has(file.format)) return false;
    if (state.hideShadowFiles && isShadowFile(file)) return false;
    if (state.scope === "resumes" && !file.resumeLike) return false;
    if (state.category && !file.categories.includes(state.category)) return false;
    const haystack = `${file.title} ${file.path} ${file.categories.join(" ")}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
  elements.resultCount.textContent = `${state.filtered.length} ${state.filtered.length === 1 ? "file" : "files"}`;
  renderTree();
}

function treeFromFiles(files) {
  const root = { folders: new Map(), files: [] };
  files.forEach((file) => {
    let cursor = root;
    file.folders.forEach((folder) => {
      if (!cursor.folders.has(folder)) cursor.folders.set(folder, { folders: new Map(), files: [], path: [...(cursor.path || []), folder] });
      cursor = cursor.folders.get(folder);
    });
    cursor.files.push(file);
  });
  return root;
}

function renderFileMarkers(file) {
  const selected = state.fileMarkers.get(file.id) || new Set();
  return `<span class="file-markers" role="group" aria-label="Markers for ${escapeHtml(file.title)}">${fileMarkerOptions.map((option) => {
    const isSelected = selected.has(option.key);
    return `<button class="file-marker ${option.emoji ? "emoji-marker" : ""} ${isSelected ? "selected" : ""}" type="button" data-file-marker="${option.key}" data-marker-file="${escapeHtml(file.id)}" aria-pressed="${isSelected}" title="${option.title}" aria-label="${option.title}">${option.label}</button>`;
  }).join("")}</span>`;
}

function renderFileRow(file, depth) {
  return `<div class="file-row ${state.currentKind === "archive" && file.id === state.currentId ? "active" : ""}" data-file-row="${escapeHtml(file.id)}" style="--depth:${depth}" role="treeitem">
    <button class="file-open" type="button" data-file="${escapeHtml(file.id)}">
      <span class="file-icon ${file.format}">${iconFor(file.format)}</span>
      <span class="file-label"><strong>${escapeHtml(file.title)}</strong><small>${file.format.toUpperCase()} · ${formatDate(file.modified)}</small></span>
    </button>
    ${renderFileMarkers(file)}
  </div>`;
}

function toggleFileMarker(fileId, markerKey, markerButton) {
  const selected = new Set(state.fileMarkers.get(fileId) || []);
  selected.has(markerKey) ? selected.delete(markerKey) : selected.add(markerKey);
  if (selected.size) state.fileMarkers.set(fileId, selected);
  else state.fileMarkers.delete(fileId);
  localStorage.setItem("resumeAtlas.fileMarkers", JSON.stringify(Object.fromEntries(
    [...state.fileMarkers].map(([id, markers]) => [id, [...markers]])
  )));
  markerButton.classList.toggle("selected", selected.has(markerKey));
  markerButton.setAttribute("aria-pressed", String(selected.has(markerKey)));
}

function renderTree() {
  if (!state.filtered.length) {
    elements.tree.innerHTML = "<div class=\"tree-message\"><strong>No matches</strong><span>Try another role, year, or scope.</span></div>";
    return;
  }
  if (state.flatTree) {
    elements.tree.innerHTML = [...state.filtered]
      .sort((a, b) => b.modified.localeCompare(a.modified) || a.title.localeCompare(b.title))
      .map((file) => renderFileRow(file, 0)).join("");
    requestAnimationFrame(() => elements.tree.querySelector(".file-row.active")?.scrollIntoView({ block: "nearest" }));
    return;
  }
  const tree = treeFromFiles(state.filtered);
  const renderNode = (node, depth = 0) => {
    const folders = [...node.folders.entries()].sort(([a], [b]) => b.localeCompare(a));
    const folderHtml = folders.map(([name, child]) => {
      const key = child.path.join("/");
      const collapsed = state.collapsed.has(key);
      const total = countNode(child);
      return `<div class="tree-folder" role="treeitem" aria-expanded="${!collapsed}">
        <button class="folder-row" data-folder="${escapeHtml(key)}" style="--depth:${depth}">
          <span class="chevron">${collapsed ? "›" : "⌄"}</span><span class="folder-icon"></span><span class="folder-name">${escapeHtml(name)}</span><span class="folder-count">${total}</span>
        </button>
        <div class="folder-children ${collapsed ? "collapsed" : ""}">${collapsed ? "" : renderNode(child, depth + 1)}</div>
      </div>`;
    }).join("");
    const fileHtml = node.files.sort((a, b) => b.modified.localeCompare(a.modified)).map((file) => renderFileRow(file, depth)).join("");
    return folderHtml + fileHtml;
  };
  elements.tree.innerHTML = renderNode(tree);
  requestAnimationFrame(() => elements.tree.querySelector(".file-row.active")?.scrollIntoView({ block: "nearest" }));
}

function renderResearch() {
  elements.researchCount.textContent = String(state.researchFiles.length);
  if (state.researchError) {
    elements.researchTree.innerHTML = `<p class="research-empty" title="${escapeHtml(state.researchError)}"><strong>Research unavailable</strong><span>Restart Resume Atlas to load reports.</span></p>`;
    return;
  }
  if (!state.researchFiles.length) {
    elements.researchTree.innerHTML = "<p class=\"research-empty\">No artifacts yet</p>";
    return;
  }
  const tree = treeFromFiles(state.researchFiles);
  const renderNode = (node, depth = 0) => {
    const folders = [...node.folders.entries()].sort(([a], [b]) => a.localeCompare(b));
    const folderHtml = folders.map(([name, child]) => {
      const key = child.path.join("/");
      const collapsed = state.collapsedResearchFolders.has(key);
      return `<div class="research-folder">
        <button class="research-folder-row" data-research-folder="${escapeHtml(key)}" style="--depth:${depth}" aria-expanded="${!collapsed}">
          <span>${collapsed ? "›" : "⌄"}</span><strong>${escapeHtml(name)}</strong><small>${countNode(child)}</small>
        </button>
        <div class="research-children ${collapsed ? "collapsed" : ""}">${collapsed ? "" : renderNode(child, depth + 1)}</div>
      </div>`;
    }).join("");
    const fileHtml = node.files.map((file) => `<button class="research-file-row ${state.currentKind === "research" && file.id === state.currentId ? "active" : ""}" data-research-file="${file.id}" style="--depth:${depth}">
      <span>R</span><strong>${escapeHtml(file.title)}</strong>
    </button>`).join("");
    return folderHtml + fileHtml;
  };
  elements.researchTree.innerHTML = renderNode(tree);
  requestAnimationFrame(() => elements.researchTree.querySelector(".research-file-row.active")?.scrollIntoView({ block: "nearest" }));
}

function countNode(node) {
  return node.files.length + [...node.folders.values()].reduce((sum, child) => sum + countNode(child), 0);
}

function revealPath(file) {
  file.folders.forEach((_folder, index) => state.collapsed.delete(file.folders.slice(0, index + 1).join("/")));
}

async function selectFile(id, { updateHistory = true } = {}) {
  const file = state.files.find((item) => item.id === id);
  if (!file) return;
  if (file.resumeLike) {
    state.lastResumeId = file.id;
    localStorage.setItem("resumeAtlas.lastResumeId", file.id);
  }
  state.currentKind = "archive";
  state.currentId = id;
  state.currentFormat = file.format;
  revealPath(file);
  renderTree();
  renderResearch();
  elements.empty.classList.add("hidden");
  elements.documentView.classList.remove("hidden");
  elements.documentView.classList.remove("research-document");
  elements.title.textContent = file.title;
  elements.title.title = file.title;
  elements.breadcrumbs.innerHTML = file.folders.map((folder) => `<span>${escapeHtml(folder)}</span>`).join("<b>/</b>");
  elements.meta.innerHTML = `<span class="format-pill ${file.format}">${file.format.toUpperCase()}</span><span>${formatBytes(file.size)}</span><span>Updated ${formatDate(file.modified)}</span>${file.categories.map((category) => `<span class="role-tag">${escapeHtml(category)}</span>`).join("")}`;
  applyInterfacePreferences();
  const rawUrl = `/api/raw/${file.id}`;
  elements.original.href = rawUrl;
  elements.errorOriginal.href = rawUrl;
  updateNavigation();
  renderRelated(file);
  elements.reliability.classList.add("hidden");
  if (updateHistory) history.pushState({ file: id }, "", `?file=${encodeURIComponent(id)}`);
  document.title = `${file.title} · Resume Atlas`;
  await renderPreview(file);
}

async function selectResearch(id, { updateHistory = true } = {}) {
  const file = state.researchFiles.find((item) => item.id === id);
  if (!file) return;
  state.currentKind = "research";
  state.currentId = id;
  state.currentFormat = "md";
  renderTree();
  renderResearch();
  elements.empty.classList.add("hidden");
  elements.documentView.classList.remove("hidden");
  elements.documentView.classList.add("research-document");
  elements.title.textContent = file.title;
  elements.title.title = file.title;
  elements.breadcrumbs.innerHTML = ["Research", ...file.folders].map((folder) => `<span>${escapeHtml(folder)}</span>`).join("<b>/</b>");
  elements.meta.innerHTML = `<span class="format-pill md">REPORT</span><span>${formatBytes(file.size)}</span><span>Updated ${formatDate(file.modified)}</span>`;
  applyInterfacePreferences();
  const rawUrl = `/api/research/raw/${file.id}`;
  elements.original.href = rawUrl;
  elements.errorOriginal.href = rawUrl;
  elements.reliability.classList.add("hidden");
  renderResearchBar(file);
  updateNavigation();
  if (updateHistory) history.pushState({ research: id }, "", `?research=${encodeURIComponent(id)}`);
  document.title = `${file.title} · Resume Atlas Research`;
  await renderResearchPreview(file);
}

async function renderPreview(file) {
  const token = ++state.requestToken;
  elements.loading.classList.remove("hidden");
  elements.html.classList.add("hidden");
  elements.pdf.classList.add("hidden");
  elements.error.classList.add("hidden");
  elements.pdf.removeAttribute("src");
  elements.stage.scrollTo({ top: 0, behavior: "smooth" });
  try {
    const data = await fetchDocument(file);
    if (token !== state.requestToken) return;
    elements.loading.classList.add("hidden");
    if (data.kind === "pdf") {
      elements.pdf.src = `${data.url}#view=FitH&toolbar=1`;
      elements.pdf.classList.remove("hidden");
    } else {
      elements.html.innerHTML = data.html;
      elements.html.dataset.source = data.source;
      elements.html.classList.remove("hidden");
    }
    updatePreviewReliability(file, data);
    prefetchNeighbors(file);
  } catch (error) {
    if (token !== state.requestToken) return;
    elements.loading.classList.add("hidden");
    elements.errorMessage.textContent = error.message;
    elements.error.classList.remove("hidden");
  }
}

async function renderResearchPreview(file) {
  const token = ++state.requestToken;
  elements.loading.classList.remove("hidden");
  elements.html.classList.add("hidden");
  elements.pdf.classList.add("hidden");
  elements.error.classList.add("hidden");
  elements.pdf.removeAttribute("src");
  elements.stage.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  try {
    const response = await fetch(`/api/research/document/${file.id}`);
    const data = await readJsonResponse(response, "The report");
    if (token !== state.requestToken) return;
    elements.loading.classList.add("hidden");
    elements.html.innerHTML = data.html;
    elements.html.dataset.source = "markdown";
    elements.html.classList.remove("hidden");
  } catch (error) {
    if (token !== state.requestToken) return;
    elements.loading.classList.add("hidden");
    elements.errorMessage.textContent = error.message;
    elements.error.classList.remove("hidden");
  }
}

function fetchDocument(file) {
  if (!previewCache.has(file.id)) {
    previewCache.set(file.id, fetch(`/api/document/${file.id}`).then((response) => readJsonResponse(response, "The document preview")).catch((error) => {
      previewCache.delete(file.id);
      throw error;
    }));
  }
  return previewCache.get(file.id);
}

function prefetchNeighbors(file) {
  const files = navigableFiles();
  const index = files.findIndex((item) => item.id === file.id);
  [files[index - 1], files[index + 1]].filter(Boolean).forEach((neighbor) => fetchDocument(neighbor).catch(() => {}));
}

function navigableFiles() {
  if (state.currentKind === "research") return state.researchFiles;
  return state.filtered;
}

function updateNavigation() {
  const files = navigableFiles();
  const index = files.findIndex((file) => file.id === state.currentId);
  elements.previous.disabled = index <= 0;
  elements.next.disabled = index < 0 || index >= files.length - 1;
}

function stepDocument(direction) {
  const files = navigableFiles();
  const index = files.findIndex((file) => file.id === state.currentId);
  const next = files[index + direction];
  if (next) state.currentKind === "research" ? selectResearch(next.id) : selectFile(next.id);
}

function similarity(a, b) {
  const stop = new Set(["ian", "nastajus", "resume", "copy", "google", "drive", "the", "for", "and", "with", "from", "docx", "pdf"]);
  const tokens = (file) => new Set(`${file.title} ${file.folders.join(" ")} ${file.categories.join(" ")}`.toLowerCase().match(/[a-z0-9]+/g)?.filter((token) => token.length > 2 && !stop.has(token)) || []);
  const left = tokens(a); const right = tokens(b);
  const intersection = [...left].filter((token) => right.has(token)).length;
  const union = new Set([...left, ...right]).size || 1;
  const categoryBoost = a.categories.some((category) => b.categories.includes(category)) ? 0.2 : 0;
  return Math.min(0.98, intersection / union + categoryBoost);
}

function updatePreviewReliability(file, data) {
  if (file.format !== "docx") {
    elements.reliability.classList.add("hidden");
    elements.related.querySelector("#docxScoreCard")?.remove();
    return;
  }
  const notices = data.notices || [];
  const metrics = data.metrics || {};
  let score = 100;
  notices.forEach((notice) => {
    if (/unrecognised element was ignored/i.test(notice)) score -= 8;
    else if (/unrecognised paragraph style/i.test(notice)) score -= 4;
    else if (/unrecognised run style/i.test(notice)) score -= 2;
    else score -= 5;
  });
  score -= (metrics.imagesWithoutDimensions || 0) * 8;
  score -= Math.min(12, (metrics.tables || 0) * 4);
  score = clamp(score, 40, 100);
  const level = score >= 90 ? "high" : score >= 72 ? "medium" : "low";
  const details = [];
  if (metrics.sizedImages) details.push(`${metrics.sizedImages} image ${metrics.sizedImages === 1 ? "size" : "sizes"} read from Word`);
  if (metrics.imagesWithoutDimensions) details.push(`${metrics.imagesWithoutDimensions} image ${metrics.imagesWithoutDimensions === 1 ? "size is" : "sizes are"} unavailable`);
  if (metrics.tables) details.push(`${metrics.tables} ${metrics.tables === 1 ? "table may" : "tables may"} differ in borders, widths, or column layout`);
  details.push(...notices);
  if (!details.length) details.push("No converter warnings. Exact Word pagination, fonts, and floating layout can still differ.");
  elements.reliability.className = `preview-reliability ${level}`;
  elements.reliabilityScore.textContent = `${score}%`;
  elements.reliabilityLabel.textContent = "DOCX fidelity";
  elements.reliabilityDetail.innerHTML = `<strong>${notices.length ? `${notices.length} converter ${notices.length === 1 ? "warning" : "warnings"}` : "Clean conversion"}</strong>${details.map((detail) => `<span>${escapeHtml(detail)}</span>`).join("")}`;
  elements.related.querySelector("#docxScoreCard")?.remove();
  elements.related.insertAdjacentHTML("afterbegin", `<article class="docx-score-card ${level}" id="docxScoreCard" title="${escapeHtml(details.join(" · "))}">
    <span class="docx-score-value">${score}<small>%</small></span>
    <span><strong>DOCX rendering</strong><small>${notices.length ? `${notices.length} converter ${notices.length === 1 ? "warning" : "warnings"}` : "No converter warnings"}</small></span>
  </article>`);
}

function renderRelated(file) {
  elements.bottomBarEyebrow.textContent = "Nearby";
  elements.bottomBarTitle.textContent = "Similar resumes";
  elements.bottomBarCaption.textContent = "Scroll while hovering · lightweight signal";
  elements.related.innerHTML = similarityCards(file);
}

function similarityCards(file) {
  const related = state.files.filter((item) => item.resumeLike && item.id !== file.id && (!state.hideShadowFiles || !isShadowFile(item)))
    .map((item) => ({ item, score: similarity(file, item) }))
    .sort((a, b) => b.score - a.score).slice(0, 8);
  const bandSize = Math.max(1, Math.ceil(related.length / 3));
  return related.map(({ item, score }, index) => {
    const band = index < bandSize ? "closest" : index < bandSize * 2 ? "related" : "loose";
    const bandLabel = band === "closest" ? "Closest neighbour" : band === "related" ? "Related neighbour" : "Loose neighbour";
    return `<button data-related="${item.id}" title="${bandLabel}: ${Math.round(score * 100)}%">
    <span class="match-ring ${band}" style="--value:${Math.round(score * 360)}deg">${Math.round(score * 100)}<small>%</small></span>
    <span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.categories[0])} · ${item.format.toUpperCase()}</small></span>
  </button>`;
  }).join("");
}

function setScope(scope) {
  if (!["resumes", "all"].includes(scope) || state.scope === scope) return;
  state.scope = scope;
  document.querySelectorAll("[data-scope]").forEach((item) => item.classList.toggle("active", item.dataset.scope === scope));
  if (state.scope === "resumes" && state.category && !state.files.some((file) => file.resumeLike && file.categories.includes(state.category))) state.category = null;
  renderCategories();
  applyFilters();
  updateNavigation();
}

function renderResearchBar(file) {
  const remembered = state.files.find((item) => item.id === state.lastResumeId && item.resumeLike);
  const anchor = remembered?.format === "docx"
    ? remembered
    : state.files.find((item) => item.resumeLike && item.format === "docx") || remembered;
  elements.bottomBarEyebrow.textContent = "Resume signals";
  elements.bottomBarTitle.textContent = anchor ? "Similar resumes" : "Reference artifact";
  elements.bottomBarCaption.textContent = anchor ? `Based on ${anchor.title}` : "Reports and working guidance";
  const otherReports = state.researchFiles.filter((item) => item.id !== file.id);
  const currentSummary = `<article class="research-bar-summary">
    <span class="file-icon md">R</span>
    <span><strong>${escapeHtml(file.title)}</strong><small>${formatBytes(file.size)} · Updated ${formatDate(file.modified)}</small></span>
  </article>`;
  const reportButtons = otherReports.map((item) => `<button data-research-related="${item.id}">
    <span class="file-icon md">R</span>
    <span><strong>${escapeHtml(item.title)}</strong><small>Research report · ${formatDate(item.modified)}</small></span>
  </button>`).join("");
  elements.related.innerHTML = (anchor ? similarityCards(anchor) : "") + currentSummary + reportButtons;
  if (!anchor) return;
  const researchId = file.id;
  fetchDocument(anchor).then((data) => {
    if (state.currentKind === "research" && state.currentId === researchId) updatePreviewReliability(anchor, data);
  }).catch(() => {});
}

function refreshCurrentSignals() {
  if (state.currentKind === "research") {
    const report = state.researchFiles.find((item) => item.id === state.currentId);
    if (report) renderResearchBar(report);
    return;
  }
  const file = state.files.find((item) => item.id === state.currentId);
  if (!file) return;
  renderRelated(file);
  if (file.format === "docx") fetchDocument(file).then((data) => {
    if (state.currentKind === "archive" && state.currentId === file.id) updatePreviewReliability(file, data);
  }).catch(() => {});
}

elements.tree.addEventListener("click", (event) => {
  const marker = event.target.closest("[data-file-marker]");
  if (marker) {
    toggleFileMarker(marker.dataset.markerFile, marker.dataset.fileMarker, marker);
    if (event.detail) marker.blur();
    return;
  }
  const file = event.target.closest("[data-file]");
  if (file) return selectFile(file.dataset.file);
  const folder = event.target.closest("[data-folder]");
  if (folder) {
    const key = folder.dataset.folder;
    state.collapsed.has(key) ? state.collapsed.delete(key) : state.collapsed.add(key);
    renderTree();
  }
});

function positionMarkerPopout(row) {
  if (!state.markerPopout || !row) return;
  const markers = row.querySelector(".file-markers");
  if (!markers) return;
  const rowBounds = row.getBoundingClientRect();
  markers.style.setProperty("--marker-popout-top", `${clamp(rowBounds.top, 8, window.innerHeight - 40)}px`);
  requestAnimationFrame(() => {
    const markerBounds = markers.getBoundingClientRect();
    if (markerBounds.bottom > window.innerHeight - 8) {
      markers.style.setProperty("--marker-popout-top", `${Math.max(8, window.innerHeight - markerBounds.height - 8)}px`);
    }
  });
}

elements.tree.addEventListener("pointerover", (event) => positionMarkerPopout(event.target.closest(".file-row")));
elements.sidebarScroll.addEventListener("scroll", () => positionMarkerPopout(elements.tree.querySelector(".file-row:hover")), { passive: true });

elements.researchToggle.addEventListener("click", () => {
  state.researchCollapsed = !state.researchCollapsed;
  localStorage.setItem("resumeAtlas.researchCollapsed", String(state.researchCollapsed));
  applyInterfacePreferences();
});
elements.researchTree.addEventListener("click", (event) => {
  const file = event.target.closest("[data-research-file]");
  if (file) return selectResearch(file.dataset.researchFile);
  const folder = event.target.closest("[data-research-folder]");
  if (!folder) return;
  const key = folder.dataset.researchFolder;
  state.collapsedResearchFolders.has(key) ? state.collapsedResearchFolders.delete(key) : state.collapsedResearchFolders.add(key);
  renderResearch();
});

elements.search.addEventListener("input", (event) => { state.query = event.target.value; applyFilters(); updateNavigation(); });
elements.toggleSidebar.addEventListener("click", () => setSidebarVisibility(false));
elements.restoreSidebar.addEventListener("click", () => setSidebarVisibility(true));
elements.chips.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]"); if (!button) return;
  state.category = state.category === button.dataset.category ? null : button.dataset.category;
  renderCategories(); applyFilters(); updateNavigation();
});
document.querySelectorAll("[data-scope]").forEach((button) => button.addEventListener("click", () => setScope(button.dataset.scope)));
elements.scopeSwitch.addEventListener("wheel", (event) => {
  const movement = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  if (!movement) return;
  event.preventDefault();
  setScope(movement < 0 ? "resumes" : "all");
}, { passive: false });
$("#clearFilters").addEventListener("click", () => { state.category = null; state.query = ""; elements.search.value = ""; renderCategories(); applyFilters(); });
elements.toggleShadowFiles.addEventListener("click", () => {
  state.hideShadowFiles = !state.hideShadowFiles;
  localStorage.setItem("resumeAtlas.hideShadowFiles", String(state.hideShadowFiles));
  applyInterfacePreferences();
  renderCategories();
  applyFilters();
  updateNavigation();
  updateArchiveSummary();
  refreshCurrentSignals();
});
$("#collapseAll").addEventListener("click", () => { state.filtered.forEach((file) => file.folders.forEach((_f, i) => state.collapsed.add(file.folders.slice(0, i + 1).join("/")))); renderTree(); });
$("#expandAll").addEventListener("click", () => { state.collapsed.clear(); renderTree(); });
$("#refreshButton").addEventListener("click", () => loadFiles());
$("#openFirst").addEventListener("click", () => state.filtered[0] && selectFile(state.filtered[0].id));
elements.previous.addEventListener("click", () => stepDocument(-1));
elements.next.addEventListener("click", () => stepDocument(1));
elements.related.addEventListener("click", (event) => {
  const report = event.target.closest("[data-research-related]");
  if (report) return selectResearch(report.dataset.researchRelated);
  const item = event.target.closest("[data-related]");
  if (item) selectFile(item.dataset.related);
});
elements.sidebarScroll.addEventListener("wheel", (event) => scrollHorizontally(elements.sidebarScroll, event, true, 0.32), { passive: false });
elements.chips.addEventListener("wheel", (event) => scrollHorizontally(elements.chips, event), { passive: false });
elements.bottomBar.addEventListener("wheel", (event) => scrollHorizontally(elements.related, event), { passive: false });
elements.stage.addEventListener("wheel", (event) => scrollHorizontally(elements.stage, event, true), { passive: false });

let stagePan = null;
elements.stage.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || event.target.closest("a, button, iframe") || elements.stage.scrollWidth <= elements.stage.clientWidth) return;
  stagePan = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: elements.stage.scrollLeft, top: elements.stage.scrollTop };
  elements.stage.setPointerCapture(event.pointerId);
  elements.stage.classList.add("panning");
});
elements.stage.addEventListener("pointermove", (event) => {
  if (!stagePan || stagePan.pointerId !== event.pointerId) return;
  event.preventDefault();
  elements.stage.scrollLeft = stagePan.left - (event.clientX - stagePan.x);
  elements.stage.scrollTop = stagePan.top - (event.clientY - stagePan.y);
});
const stopStagePan = (event) => {
  if (!stagePan || stagePan.pointerId !== event.pointerId) return;
  if (elements.stage.hasPointerCapture(event.pointerId)) elements.stage.releasePointerCapture(event.pointerId);
  stagePan = null;
  elements.stage.classList.remove("panning");
};
elements.stage.addEventListener("pointerup", stopStagePan);
elements.stage.addEventListener("pointercancel", stopStagePan);

elements.zoomOut.addEventListener("click", () => setInterfaceFontZoom(state.interfaceFontZoom - 10));
elements.zoomIn.addEventListener("click", () => setInterfaceFontZoom(state.interfaceFontZoom + 10));
elements.zoomOutput.addEventListener("click", () => setInterfaceFontZoom(100));
elements.zoomOutput.addEventListener("keydown", (event) => {
  if (!["Enter", " "].includes(event.key)) return;
  event.preventDefault();
  setInterfaceFontZoom(100);
});
elements.zoom.addEventListener("wheel", (event) => {
  const movement = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  if (!movement) return;
  event.preventDefault();
  setInterfaceFontZoom(state.interfaceFontZoom + (movement < 0 ? 10 : -10));
}, { passive: false });
elements.toggleFocus.addEventListener("click", toggleFocusMode);
elements.toggleRelated.addEventListener("click", toggleRelatedStrip);
elements.toggleReflow.addEventListener("click", toggleReflowReading);
elements.toggleFitWidth.addEventListener("click", () => setFitPageWidth());
elements.sidebarZoomOut.addEventListener("click", () => setInterfaceFontZoom(state.interfaceFontZoom - 10));
elements.sidebarZoomReset.addEventListener("click", () => setInterfaceFontZoom(100));
elements.sidebarZoomIn.addEventListener("click", () => setInterfaceFontZoom(state.interfaceFontZoom + 10));
elements.contextZoom.addEventListener("wheel", (event) => {
  const movement = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  if (!movement) return;
  event.preventDefault();
  event.stopPropagation();
  setInterfaceFontZoom(state.interfaceFontZoom + (movement < 0 ? 10 : -10));
}, { passive: false });

let lastHoverNavigation = 0;
elements.actions.addEventListener("wheel", (event) => {
  const movement = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  if (!movement || event.target.closest("#zoomControl")) return;
  const target = event.target.closest("button");
  if (!target) return;
  event.preventDefault();
  const enable = movement < 0;
  if (target === elements.toggleFocus) {
    if (state.focusMode !== enable) toggleFocusMode();
    return;
  }
  if (target === elements.toggleRelated) {
    if ((!state.relatedCollapsed) !== enable) toggleRelatedStrip();
    return;
  }
  if (target === elements.toggleReflow) {
    if (state.reflowReading !== enable) toggleReflowReading();
    return;
  }
  if (target === elements.toggleFitWidth) {
    if (!target.disabled && state.fitPageWidth !== enable) setFitPageWidth(enable);
    return;
  }
  if (![elements.previous, elements.next].includes(target)) return;
  const now = Date.now();
  if (now - lastHoverNavigation < 80) return;
  lastHoverNavigation = now;
  stepDocument(enable ? -1 : 1);
}, { passive: false });

elements.stage.addEventListener("contextmenu", (event) => {
  const collection = state.currentKind === "research" ? state.researchFiles : state.files;
  const file = collection.find((item) => item.id === state.currentId);
  if (!file) return;
  const prefix = state.currentKind === "research" ? "/api/research/raw/" : "/api/raw/";
  showDocumentContextMenu(event, `${prefix}${file.id}`, { documentOptions: true });
});
elements.sidebar.addEventListener("contextmenu", (event) => {
  if (event.target.closest("input")) return;
  const fileRow = event.target.closest("[data-file], [data-file-row]");
  const researchRow = event.target.closest("[data-research-file]");
  const rawUrl = fileRow
    ? `/api/raw/${fileRow.dataset.file || fileRow.dataset.fileRow}`
    : researchRow ? `/api/research/raw/${researchRow.dataset.researchFile}` : null;
  showDocumentContextMenu(event, rawUrl, { sidebarOptions: true });
});
elements.toggleFlatTree.addEventListener("click", () => {
  state.flatTree = !state.flatTree;
  localStorage.setItem("resumeAtlas.flatTree", String(state.flatTree));
  applyInterfacePreferences();
  renderTree();
});
elements.toggleSidebarHead.addEventListener("click", () => {
  state.sidebarHeadVisible = !state.sidebarHeadVisible;
  localStorage.setItem("resumeAtlas.sidebarHeadVisible", String(state.sidebarHeadVisible));
  applyInterfacePreferences();
});
elements.toggleMarkerPopout.addEventListener("click", () => {
  state.markerPopout = !state.markerPopout;
  localStorage.setItem("resumeAtlas.markerPopout", String(state.markerPopout));
  applyInterfacePreferences();
});
elements.toggleMultilineTitles.addEventListener("click", () => {
  state.multilineTitles = !state.multilineTitles;
  localStorage.setItem("resumeAtlas.multilineTitles", String(state.multilineTitles));
  applyInterfacePreferences();
});
elements.formatFilterButtons.forEach((button) => button.addEventListener("click", () => {
  const format = button.dataset.formatFilter;
  state.formatFilters.has(format) ? state.formatFilters.delete(format) : state.formatFilters.add(format);
  localStorage.setItem("resumeAtlas.formatFilters", supportedFormats.filter((item) => state.formatFilters.has(item)).join(","));
  applyInterfacePreferences();
  renderCategories();
  applyFilters();
  updateNavigation();
}));
elements.toggleFormatTints.addEventListener("click", () => {
  state.formatTints = !state.formatTints;
  localStorage.setItem("resumeAtlas.formatTints", String(state.formatTints));
  applyInterfacePreferences();
});
elements.toggleFitPageWidth.addEventListener("click", () => setFitPageWidth());
elements.cycleTableGuides.addEventListener("click", () => {
  const modes = ["full", "hover", "none"];
  state.tableGuides = modes[(modes.indexOf(state.tableGuides) + 1) % modes.length];
  localStorage.setItem("resumeAtlas.tableGuides", state.tableGuides);
  applyInterfacePreferences();
});
elements.toggleMarkdownStyle.addEventListener("click", toggleMarkdownStyle);
elements.contextMenuOk.addEventListener("click", hideDocumentContextMenu);
elements.original.addEventListener("click", hideDocumentContextMenu);
document.addEventListener("pointerdown", (event) => {
  if (!event.target.closest("#documentContextMenu")) hideDocumentContextMenu();
});
window.addEventListener("blur", hideDocumentContextMenu);

let resizeStartX = 0;
let resizeStartWidth = 0;
elements.resizer.addEventListener("pointerdown", (event) => {
  resizeStartX = event.clientX;
  resizeStartWidth = state.sidebarWidth;
  elements.resizer.setPointerCapture(event.pointerId);
  document.body.classList.add("resizing-sidebar");
});
elements.resizer.addEventListener("pointermove", (event) => {
  if (!elements.resizer.hasPointerCapture(event.pointerId)) return;
  state.sidebarWidth = resizeStartWidth + event.clientX - resizeStartX;
  applyInterfacePreferences();
});
elements.resizer.addEventListener("pointerup", (event) => {
  if (elements.resizer.hasPointerCapture(event.pointerId)) elements.resizer.releasePointerCapture(event.pointerId);
  document.body.classList.remove("resizing-sidebar");
  localStorage.setItem("resumeAtlas.sidebarWidth", String(Math.round(state.sidebarWidth)));
});
elements.resizer.addEventListener("pointercancel", () => {
  document.body.classList.remove("resizing-sidebar");
  localStorage.setItem("resumeAtlas.sidebarWidth", String(Math.round(state.sidebarWidth)));
});
elements.resizer.addEventListener("dblclick", () => {
  state.sidebarWidth = 330;
  localStorage.setItem("resumeAtlas.sidebarWidth", "330");
  applyInterfacePreferences();
});
elements.resizer.addEventListener("keydown", (event) => {
  if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  state.sidebarWidth += event.key === "ArrowLeft" ? -16 : 16;
  localStorage.setItem("resumeAtlas.sidebarWidth", String(Math.round(state.sidebarWidth)));
  applyInterfacePreferences();
});

document.querySelectorAll("[data-section]").forEach((button) => button.addEventListener("click", () => {
  const section = button.dataset.section;
  $("#librarySection").classList.toggle("hidden", section !== "library");
  $("#guidanceSection").classList.toggle("hidden", section !== "guidance");
  document.querySelectorAll(".section-tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.section === section));
}));

document.addEventListener("keydown", (event) => {
  const typing = /input|textarea/i.test(document.activeElement.tagName);
  if (event.key === "/" && !typing) { event.preventDefault(); elements.search.focus(); }
  if (!typing && ["j", "ArrowDown"].includes(event.key)) { event.preventDefault(); stepDocument(1); }
  if (!typing && ["k", "ArrowUp"].includes(event.key)) { event.preventDefault(); stepDocument(-1); }
  if (!typing && event.key.toLowerCase() === "f" && !elements.documentView.classList.contains("hidden")) { event.preventDefault(); toggleFocusMode(); }
  if (!typing && event.key.toLowerCase() === "w" && !elements.documentView.classList.contains("hidden")) { event.preventDefault(); toggleReflowReading(); }
  if (event.key === "Escape") hideDocumentContextMenu();
  if (!typing && event.key === "[") { event.preventDefault(); setInterfaceFontZoom(state.interfaceFontZoom - 10); }
  if (!typing && event.key === "]") { event.preventDefault(); setInterfaceFontZoom(state.interfaceFontZoom + 10); }
});
window.addEventListener("popstate", () => {
  const currentUrl = new URL(location.href);
  const researchId = currentUrl.searchParams.get("research");
  const fileId = currentUrl.searchParams.get("file");
  if (researchId) selectResearch(researchId, { updateHistory: false });
  else if (fileId) selectFile(fileId, { updateHistory: false });
});
window.addEventListener("resize", applyInterfacePreferences);

applyInterfacePreferences();
loadFiles();
