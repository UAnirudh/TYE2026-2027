/* Shared UI helpers for the CivicLayer static showcase. */
(function () {
  "use strict";

  const ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h6"/>',
    sparkles: '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/><path d="M5 2l.6 1.4L7 4l-1.4.6L5 6l-.6-1.4L3 4l1.4-.6z"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    workflow: '<rect x="3" y="3" width="7" height="6" rx="1"/><rect x="14" y="15" width="7" height="6" rx="1"/><rect x="3" y="15" width="7" height="6" rx="1"/><path d="M10 6h4a3 3 0 0 1 3 3v6"/><path d="M6.5 9v6"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/>',
    clipboard: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z"/>',
    chevronRight: '<path d="M9 18l6-6-6-6"/>',
    chevronLeft: '<path d="M15 18l-6-6 6-6"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    zoomIn: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M8 11h6M11 8v6"/>',
    zoomOut: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M8 11h6"/>',
    maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    layers: '<path d="M12 2l10 5-10 5L2 7z"/><path d="M2 12l10 5 10-5"/><path d="M2 17l10 5 10-5"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.3 2.3 4.7-5"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 21v-4h6v4M8 7h2M14 7h2M8 11h2M14 11h2M8 15h2M14 15h2"/>',
    mapPin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    alert: '<path d="M10.3 3.7L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6M10 14L21 3"/>',
    play: '<path d="M6 3l14 9-14 9z"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    eye: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    scale: '<path d="M12 3v18M7 21h10"/><path d="M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 7l-10 7L2 7"/>',
    link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
    home: '<path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.1 2.1-2.8-2.8z"/>',
    flag: '<path d="M4 21V4h11l-1 4h6l-2 5 2 5h-7l-1-4H4"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  };

  function icon(name, className) {
    const path = ICONS[name] || ICONS.info;
    return `<svg class="${className || ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  }

  const STATUS = {
    SUBMITTED: { label: "Submitted", cls: "status-blue" },
    INTAKE_REVIEW: { label: "Intake review", cls: "status-blue" },
    DEPARTMENT_REVIEW: { label: "Department review", cls: "status-amber" },
    CORRECTIONS_REQUIRED: { label: "Corrections required", cls: "status-red" },
    RESUBMITTED: { label: "Resubmitted", cls: "status-purple" },
    FINAL_REVIEW: { label: "Final review", cls: "status-purple" },
    APPROVED: { label: "Approved", cls: "status-green" },
    ISSUED: { label: "Issued", cls: "status-green" },
    INSPECTION_PENDING: { label: "Inspection pending", cls: "status-amber" },
    INSPECTIONS_IN_PROGRESS: { label: "Inspections in progress", cls: "status-amber" },
    COMPLETED: { label: "Completed", cls: "status-green" },
    DENIED: { label: "Denied", cls: "status-red" },
    WITHDRAWN: { label: "Withdrawn", cls: "status" },
    EXPIRED: { label: "Expired", cls: "status" },
  };

  function statusInfo(status) {
    return STATUS[status] || { label: status || "Unknown", cls: "" };
  }

  function statusBadge(status) {
    const info = statusInfo(status);
    return `<span class="status ${info.cls}">${escapeHtml(info.label)}</span>`;
  }

  const ROLE_INFO = {
    reviewer: {
      label: "Municipal reviewer",
      short: "Reviewer",
      name: "Dana Whitfield",
      email: "dana.whitfield@cedarbrook.example",
      initials: "DW",
      avatar: "",
      description: "Review applications, inspect drawings, disposition simulated AI findings, and prepare correction notices.",
    },
    applicant: {
      label: "Resident / contractor",
      short: "Applicant",
      name: "Morgan Ellis",
      email: "morgan.ellis@example.com",
      initials: "ME",
      avatar: "teal",
      description: "Submit a synthetic application, review requirements, and respond to a correction notice.",
    },
    admin: {
      label: "Municipal administrator",
      short: "Administrator",
      name: "Marcus Lee",
      email: "marcus.lee@cedarbrook.example",
      initials: "ML",
      avatar: "amber",
      description: "Inspect workflows, analytics, and regulation configuration across the synthetic municipality.",
    },
    inspector: {
      label: "Field inspector",
      short: "Inspector",
      name: "Elena Ortiz",
      email: "elena.ortiz@cedarbrook.example",
      initials: "EO",
      avatar: "",
      description: "Explore inspection scheduling, field checklists, and evidence documentation.",
    },
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(value, style) {
    if (!value) return "—";
    const parts = String(value).slice(0, 10).split("-");
    if (parts.length !== 3) return escapeHtml(value);
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (Number.isNaN(date.getTime())) return escapeHtml(value);
    if (style === "short") {
      return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    }
    if (style === "long") {
      return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
    }
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function daysBetween(start, end) {
    if (!start || !end) return 0;
    return Math.max(0, Math.round((new Date(`${end}T00:00:00`) - new Date(`${start}T00:00:00`)) / 86400000));
  }

  function money(value) {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(value) || 0);
  }

  function percent(value) {
    return `${Math.round((Number(value) || 0) * 100)}%`;
  }

  function toast(message, type) {
    let node = document.getElementById("demo-toast");
    if (!node) {
      node = document.createElement("div");
      node.id = "demo-toast";
      node.className = "toast";
      node.setAttribute("role", "status");
      node.setAttribute("aria-live", "polite");
      document.body.appendChild(node);
    }
    node.className = `toast ${type === "error" ? "error" : ""}`;
    node.innerHTML = `<span class="toast-icon" aria-hidden="true">${type === "error" ? "!" : "✓"}</span><span>${escapeHtml(message)}</span>`;
    node.hidden = false;
    clearTimeout(node._timer);
    node._timer = window.setTimeout(() => {
      node.hidden = true;
    }, 4600);
  }

  function modal(options) {
    const container = document.getElementById("demo-modal");
    if (!container) return null;
    container.hidden = false;
    container.innerHTML = `
      <div class="modal ${options.wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-head">
          <div>
            <h2 id="modal-title">${escapeHtml(options.title || "")}</h2>
            ${options.subtitle ? `<p>${escapeHtml(options.subtitle)}</p>` : ""}
          </div>
          <button type="button" class="icon-button" data-modal-close aria-label="Close dialog">${icon("x")}</button>
        </div>
        <div class="modal-body">${options.body || ""}</div>
        <div class="modal-foot">
          ${options.footer || `<button type="button" class="button button-secondary" data-modal-close>Close</button>`}
        </div>
      </div>`;
    const close = () => closeModal();
    container.querySelectorAll("[data-modal-close]").forEach((button) => button.addEventListener("click", close));
    container.addEventListener("click", (event) => {
      if (event.target === container) close();
    });
    const focusable = container.querySelector("input, select, textarea, button:not([data-modal-close])");
    if (focusable) window.setTimeout(() => focusable.focus(), 0);
    return container;
  }

  function closeModal() {
    const container = document.getElementById("demo-modal");
    if (container) {
      container.hidden = true;
      container.innerHTML = "";
    }
  }

  function sheetHeader(title, sheet, address) {
    return `<g>
      <rect x="18" y="18" width="764" height="524" fill="none" stroke="#243447" stroke-width="1.2"/>
      <line x1="18" y1="58" x2="782" y2="58" stroke="#243447" stroke-width="0.8"/>
      <text x="34" y="42" font-size="13" font-weight="700" fill="#17263b" letter-spacing=".04em">${escapeHtml(title)}</text>
      <text x="766" y="42" text-anchor="end" font-size="8" fill="#758397">SYNTHETIC DEMONSTRATION · NOT FOR CONSTRUCTION</text>
      <text x="34" y="76" font-size="8" fill="#56677c">${escapeHtml(address)}</text>
      <text x="766" y="76" text-anchor="end" font-size="8" fill="#56677c">${escapeHtml(sheet)}</text>
    </g>`;
  }

  function titleBlock(sheet, pageNumber, scale) {
    return `<g transform="translate(560 454)">
      <rect x="0" y="0" width="204" height="88" fill="#fff" stroke="#243447" stroke-width="1"/>
      <line x1="0" y1="26" x2="204" y2="26" stroke="#243447" stroke-width="0.7"/>
      <line x1="0" y1="52" x2="204" y2="52" stroke="#243447" stroke-width="0.7"/>
      <line x1="120" y1="26" x2="120" y2="88" stroke="#243447" stroke-width="0.7"/>
      <text x="8" y="12" font-size="8" font-weight="700" fill="#17263b">CEDARBROOK · SYNTHETIC</text>
      <text x="8" y="21" font-size="6.5" fill="#758397">Demonstration review set</text>
      <text x="8" y="39" font-size="9" font-weight="700" fill="#17263b">${escapeHtml(sheet)}</text>
      <text x="8" y="48" font-size="6.5" fill="#758397">Scale ${escapeHtml(scale)}</text>
      <text x="126" y="39" font-size="7" fill="#56677c">Sheet</text>
      <text x="126" y="49" font-size="9" font-weight="700" fill="#17263b">${escapeHtml(pageNumber)}</text>
      <text x="8" y="64" font-size="6.5" fill="#758397">Issued for demonstration</text>
      <text x="8" y="74" font-size="6.5" fill="#758397">No real property or person</text>
      <text x="126" y="64" font-size="6.5" fill="#758397">Rev</text>
      <text x="126" y="74" font-size="9" font-weight="700" fill="#17263b">A</text>
    </g>`;
  }

  function evidenceRect(evidence) {
    if (!evidence) return "";
    return `<rect class="evidence-highlight" x="${evidence.x}" y="${evidence.y}" width="${evidence.w}" height="${evidence.h}" rx="2"><title>${escapeHtml(evidence.label)}</title></rect>
      <g transform="translate(${evidence.x + 4} ${Math.max(68, evidence.y - 14)})">
        <rect x="0" y="0" width="${Math.min(190, Math.max(100, evidence.label.length * 5.2))}" height="14" rx="2" fill="#b42318" opacity=".92"/>
        <text x="5" y="10" font-size="6.5" fill="#fff" font-weight="700">${escapeHtml(evidence.label)}</text>
      </g>`;
  }

  function drawing(page, options) {
    const opts = options || {};
    const evidence = opts.evidence;
    const pages = ["A0.0", "A1.0", "A2.0", "A3.0"];
    const sheetName = page.title || "Drawing sheet";
    const pageNo = pages[page.page - 1] || "A1.0";
    const address = page.address || "1842 Alder Way · Cedarbrook, WA";
    let content = "";

    if (page.kind === "cover") {
      content = `<g>
        <rect x="70" y="110" width="660" height="210" fill="#f8fafc" stroke="#dbe2ea"/>
        <text x="96" y="166" font-size="11" fill="#164e8c" font-weight="700" letter-spacing=".12em">SYNTHETIC PROJECT SET</text>
        <text x="96" y="208" font-size="32" font-weight="700" fill="#0e1b2c">Residential addition</text>
        <text x="96" y="236" font-size="15" fill="#56677c">1842 Alder Way · Cedarbrook, WA</text>
        <text x="96" y="270" font-size="10" fill="#758397">Prepared for the CivicLayer public demonstration. Every dimension,</text>
        <text x="96" y="285" font-size="10" fill="#758397">property line, citation, and review finding on these sheets is fictional.</text>
        <g transform="translate(96 320)">
          <rect x="0" y="0" width="230" height="1" fill="#dbe2ea"/>
          <text x="0" y="18" font-size="8" fill="#758397" letter-spacing=".08em">SHEET INDEX</text>
          <text x="0" y="36" font-size="10" fill="#17263b">A1.0 · Site plan</text>
          <text x="0" y="52" font-size="10" fill="#17263b">A2.0 · Floor plan</text>
          <text x="0" y="68" font-size="10" fill="#17263b">A3.0 · Elevations</text>
        </g>
        <g transform="translate(470 300)">
          <rect x="0" y="0" width="200" height="120" fill="#fff" stroke="#cfd8e2"/>
          <text x="12" y="20" font-size="8" fill="#758397">APPLICANT</text>
          <text x="12" y="36" font-size="11" fill="#17263b">Morgan Ellis</text>
          <text x="12" y="56" font-size="8" fill="#758397">PROJECT</text>
          <text x="12" y="72" font-size="11" fill="#17263b">Two-storey addition</text>
          <text x="12" y="92" font-size="8" fill="#758397">STATUS</text>
          <text x="12" y="108" font-size="11" fill="#17263b">Demonstration only</text>
        </g>
      </g>`;
    } else if (page.kind === "site") {
      content = `<g>
        <rect x="100" y="108" width="600" height="340" fill="#fbfcfd" stroke="#758397" stroke-width="1" stroke-dasharray="7 4"/>
        <text x="106" y="102" font-size="6.5" fill="#758397">NORTH PROPERTY LINE</text>
        <text x="106" y="462" font-size="6.5" fill="#758397">SOUTH PROPERTY LINE</text>
        <text x="694" y="118" font-size="6.5" fill="#758397" transform="rotate(90 694 118)">EAST PROPERTY LINE</text>
        <rect x="245" y="185" width="230" height="205" fill="#eef2f6" stroke="#243447" stroke-width="1.2"/>
        <text x="256" y="205" font-size="9" font-weight="700" fill="#17263b">EXISTING HOUSE</text>
        <text x="256" y="219" font-size="7" fill="#56677c">1,840 sq ft · two storey</text>
        <rect x="475" y="185" width="105" height="150" fill="#eaf2fb" stroke="#164e8c" stroke-width="1.4"/>
        <text x="483" y="204" font-size="9" font-weight="700" fill="#164e8c">ADDITION</text>
        <text x="483" y="218" font-size="7" fill="#56677c">640 sq ft</text>
        <rect x="475" y="335" width="105" height="55" fill="#f4f6f9" stroke="#758397" stroke-dasharray="4 3"/>
        <text x="490" y="366" font-size="7" fill="#56677c">DECK</text>
        <rect x="536" y="280" width="74" height="130" fill="#f8fafc" stroke="#758397" stroke-width="0.8"/>
        <text x="543" y="296" font-size="6.5" fill="#56677c">DRIVEWAY</text>
        <text x="548" y="308" font-size="6.5" fill="#56677c">10'-0" WIDE</text>
        <!-- north setback dimension -->
        <line x1="300" y1="108" x2="300" y2="185" stroke="#b42318" stroke-width="0.9"/>
        <line x1="292" y1="108" x2="308" y2="108" stroke="#b42318" stroke-width="0.9"/>
        <line x1="292" y1="185" x2="308" y2="185" stroke="#b42318" stroke-width="0.9"/>
        <text x="306" y="145" font-size="8" fill="#b42318" font-weight="700">6'-0"</text>
        <text x="306" y="156" font-size="6" fill="#b42318">PROPOSED SETBACK</text>
        <text x="306" y="168" font-size="6" fill="#758397">10'-0" required by CDC 14.20.030</text>
        <!-- driveway dimension -->
        <line x1="536" y1="414" x2="610" y2="414" stroke="#9a5b06" stroke-width="0.9"/>
        <line x1="536" y1="408" x2="536" y2="420" stroke="#9a5b06" stroke-width="0.9"/>
        <line x1="610" y1="408" x2="610" y2="420" stroke="#9a5b06" stroke-width="0.9"/>
        <text x="554" y="428" font-size="7.5" fill="#9a5b06" font-weight="700">10'-0"</text>
        <!-- grading note -->
        <rect x="112" y="378" width="250" height="58" fill="#fff" stroke="#758397" stroke-width="0.8"/>
        <text x="120" y="392" font-size="7" font-weight="700" fill="#17263b">GRADING &amp; DRAINAGE NOTES</text>
        <line x1="120" y1="401" x2="350" y2="401" stroke="#dbe2ea" stroke-width="0.5"/>
        <text x="120" y="412" font-size="6.2" fill="#758397">1. Contractor to verify grades before excavation.</text>
        <text x="120" y="422" font-size="6.2" fill="#758397">2. [DRAINAGE DIRECTION NOTE REQUIRED]</text>
        <text x="120" y="432" font-size="6.2" fill="#758397">3. Protect downstream properties from erosion.</text>
        <!-- north arrow -->
        <g transform="translate(670 120)">
          <circle cx="0" cy="0" r="16" fill="#fff" stroke="#758397" stroke-width="0.7"/>
          <path d="M0 -11 L5 5 L0 1 L-5 5 Z" fill="#17263b"/>
          <text x="0" y="24" text-anchor="middle" font-size="7" fill="#56677c">N</text>
        </g>
        <text x="112" y="472" font-size="6.5" fill="#758397">Lot 14 · Block 3 · Synthetic plat of Alder Way · dimensions in feet</text>
        ${evidenceRect(evidence)}
      </g>`;
    } else if (page.kind === "floor") {
      content = `<g>
        <rect x="180" y="110" width="430" height="315" fill="#fbfcfd" stroke="#243447" stroke-width="1.4"/>
        <line x1="370" y1="110" x2="370" y2="290" stroke="#758397" stroke-width="0.9"/>
        <line x1="370" y1="290" x2="610" y2="290" stroke="#758397" stroke-width="0.9"/>
        <line x1="180" y1="290" x2="315" y2="290" stroke="#758397" stroke-width="0.9"/>
        <text x="196" y="132" font-size="8" font-weight="700" fill="#17263b">LIVING / DINING</text>
        <text x="196" y="145" font-size="6.5" fill="#758397">22'-0" × 18'-0"</text>
        <text x="386" y="132" font-size="8" font-weight="700" fill="#17263b">KITCHEN</text>
        <text x="386" y="145" font-size="6.5" fill="#758397">14'-0" × 12'-0"</text>
        <text x="386" y="312" font-size="8" font-weight="700" fill="#17263b">PRIMARY BEDROOM</text>
        <text x="386" y="325" font-size="6.5" fill="#758397">13'-6" × 12'-0"</text>
        <rect x="450" y="278" width="58" height="8" fill="#fff" stroke="#b42318" stroke-width="1.2"/>
        <text x="516" y="284" font-size="6" fill="#b42318">WINDOW</text>
        <text x="516" y="294" font-size="5.5" fill="#758397">clear opening not labeled</text>
        <text x="196" y="312" font-size="8" font-weight="700" fill="#17263b">BATH</text>
        <rect x="196" y="330" width="42" height="54" fill="#eef2f6" stroke="#a7b4c4"/>
        <text x="246" y="358" font-size="6.5" fill="#758397">TILE</text>
        <rect x="300" y="330" width="52" height="80" fill="#eef2f6" stroke="#a7b4c4"/>
        <text x="306" y="348" font-size="6.5" fill="#758397">CLOSET</text>
        <!-- deck -->
        <rect x="620" y="205" width="105" height="110" fill="#f8fafc" stroke="#758397" stroke-width="1"/>
        <text x="644" y="222" font-size="7" font-weight="700" fill="#17263b">DECK</text>
        <line x1="620" y1="205" x2="725" y2="205" stroke="#b42318" stroke-width="3"/>
        <text x="630" y="198" font-size="6" fill="#b42318">GUARD · HEIGHT NOT DIMENSIONED</text>
        <text x="630" y="332" font-size="6.5" fill="#758397">10'-0" × 11'-0"</text>
        <!-- door swings -->
        <path d="M370 250 A30 30 0 0 1 400 280" fill="none" stroke="#758397" stroke-width="0.7"/>
        <path d="M315 290 A26 26 0 0 0 341 316" fill="none" stroke="#758397" stroke-width="0.7"/>
        <text x="186" y="446" font-size="6.5" fill="#758397">Proposed first floor · not to scale · synthetic drawing</text>
        ${evidenceRect(evidence)}
      </g>`;
    } else {
      content = `<g>
        <text x="88" y="106" font-size="8" font-weight="700" fill="#17263b">NORTH ELEVATION</text>
        <line x1="70" y1="330" x2="430" y2="330" stroke="#758397" stroke-width="1"/>
        <rect x="88" y="190" width="270" height="140" fill="#f8fafc" stroke="#243447" stroke-width="1.1"/>
        <path d="M78 190 L223 130 L368 190" fill="#eef2f6" stroke="#243447" stroke-width="1.1"/>
        <rect x="110" y="220" width="52" height="44" fill="#fff" stroke="#758397"/>
        <rect x="196" y="220" width="52" height="44" fill="#fff" stroke="#758397"/>
        <rect x="282" y="220" width="52" height="44" fill="#fff" stroke="#758397"/>
        <rect x="196" y="282" width="44" height="48" fill="#eef2f6" stroke="#758397"/>
        <rect x="290" y="150" width="42" height="30" fill="#fff" stroke="#b42318" stroke-width="1.2"/>
        <text x="337" y="162" font-size="6.2" fill="#b42318">HEAT PUMP</text>
        <text x="337" y="172" font-size="5.6" fill="#758397">street-visible · no screen shown</text>
        <text x="88" y="350" font-size="6.5" fill="#758397">Metal roof · fiber-cement siding · synthetic materials</text>
        <text x="88" y="366" font-size="6.5" fill="#758397">Finish floor elevation 312.4' · grade 309.8'</text>
        <!-- west elevation -->
        <text x="470" y="106" font-size="8" font-weight="700" fill="#17263b">WEST ELEVATION</text>
        <line x1="452" y1="330" x2="742" y2="330" stroke="#758397" stroke-width="1"/>
        <rect x="470" y="190" width="240" height="140" fill="#f8fafc" stroke="#243447" stroke-width="1.1"/>
        <path d="M462 190 L590 138 L718 190" fill="#eef2f6" stroke="#243447" stroke-width="1.1"/>
        <rect x="492" y="224" width="44" height="38" fill="#fff" stroke="#758397"/>
        <rect x="556" y="224" width="44" height="38" fill="#fff" stroke="#758397"/>
        <rect x="620" y="224" width="44" height="38" fill="#fff" stroke="#758397"/>
        <rect x="556" y="284" width="44" height="46" fill="#eef2f6" stroke="#758397"/>
        <text x="470" y="350" font-size="6.5" fill="#758397">Synthetic elevation · dimensions omitted for demonstration</text>
        <rect x="70" y="386" width="672" height="54" fill="#fff" stroke="#dbe2ea"/>
        <text x="82" y="402" font-size="7" font-weight="700" fill="#17263b">GENERAL NOTES</text>
        <text x="82" y="415" font-size="6.2" fill="#758397">1. This drawing is fictional and prepared only for a software demonstration.</text>
        <text x="82" y="426" font-size="6.2" fill="#758397">2. Do not use for construction, permitting, or property evaluation.</text>
        ${evidenceRect(evidence)}
      </g>`;
    }

    return `<svg viewBox="0 0 800 560" role="img" aria-label="${escapeHtml(sheetName)} — synthetic demonstration drawing">
      <rect width="800" height="560" fill="#ffffff"/>
      <defs>
        <pattern id="grid-${page.page}" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#eef2f6" stroke-width="0.5"/>
        </pattern>
      </defs>
      <rect x="70" y="90" width="660" height="420" fill="url(#grid-${page.page})" opacity=".55"/>
      <text x="400" y="300" text-anchor="middle" font-size="44" font-weight="700" fill="#0e1b2c" opacity=".035" transform="rotate(-24 400 300)">SYNTHETIC DEMONSTRATION</text>
      ${sheetHeader(sheetName, `${pageNo} · ${sheetName}`, address)}
      ${content}
      ${titleBlock(sheetName, pageNo, page.kind === "cover" ? "N/A" : "1/8\" = 1'-0\"")}
    </svg>`;
  }

  window.CivicUI = {
    icon,
    statusInfo,
    statusBadge,
    ROLE_INFO,
    escapeHtml,
    formatDate,
    daysBetween,
    money,
    percent,
    toast,
    modal,
    closeModal,
    drawing,
  };
})();
