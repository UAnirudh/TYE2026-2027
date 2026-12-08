/*
 * CivicLayer interactive demonstration. Runs entirely in the browser against
 * synthetic data in localStorage. No server, model, database, or municipal
 * system is called.
 */
(function () {
  "use strict";

  const D = window.CivicDemoData;
  const Store = window.CivicDemoStore;
  const UI = window.CivicUI;
  const esc = UI.escapeHtml;

  const S = {
    role: "",
    route: "",
    param: "",
    tab: "overview",
    focusFindingId: "",
    docPage: 1,
    docVersion: null,
    docZoom: 1,
    permitQuery: "",
    permitStatus: "all",
    permitDept: "all",
    analytics: { range: "90", department: "all", type: "all" },
    sim: { reviewers: 3, volume: 48, minutes: 95, completeness: 72, corrections: 38, savings: 35 },
    simResult: null,
    wfNode: "",
    wfScale: 1,
    wfSimulating: false,
    wfPath: [],
    wfSimStep: 0,
    inspectionId: "",
    reviewing: false,
    reviewStage: 0,
  };

  const REVIEW_STAGES = [
    "Reading synthetic documents",
    "Extracting structured information",
    "Identifying applicable fictional regulations",
    "Evaluating deterministic requirements",
    "Reviewing supporting evidence",
    "Preparing findings for human review",
  ];

  const NAV = {
    reviewer: [
      { route: "dashboard", label: "Overview", icon: "grid" },
      { route: "review-queue", label: "Review queue", icon: "clipboard", count: "queue" },
      { route: "permits", label: "All applications", icon: "file" },
      { route: "regulations", label: "Regulations", icon: "book" },
      { route: "analytics", label: "Analytics", icon: "chart" },
      { route: "workflow", label: "Workflow", icon: "workflow" },
    ],
    applicant: [
      { route: "home", label: "My overview", icon: "home" },
      { route: "apply", label: "Start an application", icon: "plus" },
      { route: "applications", label: "My applications", icon: "file" },
      { route: "corrections", label: "Corrections", icon: "message" },
      { route: "requests", label: "311 requests", icon: "mapPin" },
    ],
    admin: [
      { route: "dashboard", label: "Overview", icon: "grid" },
      { route: "permits", label: "Applications", icon: "file" },
      { route: "analytics", label: "Analytics", icon: "chart" },
      { route: "workflow", label: "Workflow", icon: "workflow" },
      { route: "regulations", label: "Regulations", icon: "book" },
      { route: "inspections", label: "Inspections", icon: "clipboard" },
      { route: "requests", label: "311 requests", icon: "mapPin" },
    ],
    inspector: [
      { route: "inspections", label: "Inspections", icon: "clipboard" },
      { route: "permits", label: "Permits", icon: "file" },
      { route: "requests", label: "311 requests", icon: "mapPin" },
      { route: "regulations", label: "Regulations", icon: "book" },
    ],
  };

  let reviewTimer = null;
  let wfTimer = null;

  function defaultRoute(role) {
    if (role === "applicant") return "home";
    if (role === "inspector") return "inspections";
    return "dashboard";
  }

  function readRoute() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    if (!parts.length || !UI.ROLE_INFO[parts[0]]) {
      S.role = "";
      S.route = "";
      S.param = "";
      S.tab = "overview";
      return;
    }
    S.role = parts[0];
    S.route = parts[1] || defaultRoute(S.role);
    S.param = parts[2] ? decodeURIComponent(parts[2]) : "";
    S.tab = parts[3] || "overview";
  }

  function go(hash) {
    if (location.hash === hash) {
      render();
    } else {
      location.hash = hash;
    }
  }

  function permitHash(permitId, tab) {
    return `#/${S.role}/permit/${encodeURIComponent(permitId)}/${tab || "overview"}`;
  }

  function roleHash(role) {
    return `#/${role}/${defaultRoute(role)}`;
  }

  function stopReview() {
    if (reviewTimer) {
      clearInterval(reviewTimer);
      reviewTimer = null;
    }
    S.reviewing = false;
    S.reviewStage = 0;
  }

  function stopWorkflowSim() {
    if (wfTimer) {
      clearInterval(wfTimer);
      wfTimer = null;
    }
    S.wfSimulating = false;
  }

  function counts() {
    const permits = Store.get().permits;
    return {
      queue: permits.filter((p) => ["SUBMITTED", "INTAKE_REVIEW", "DEPARTMENT_REVIEW", "RESUBMITTED"].includes(p.status)).length,
      open: permits.filter((p) => !["COMPLETED", "WITHDRAWN", "DENIED", "EXPIRED"].includes(p.status)).length,
      corrections: permits.reduce((total, p) => total + Store.openCorrectionItems(p.id).length, 0),
    };
  }

  function metric(label, value, note) {
    return `<div class="metric"><div class="metric-label">${esc(label)}</div><div class="metric-value">${value}</div>${note ? `<div class="metric-note">${esc(note)}</div>` : ""}</div>`;
  }

  function empty(title, text, action) {
    return `<div class="empty-state">
      <div class="empty-icon">${UI.icon("file")}</div>
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
      ${action || ""}
    </div>`;
  }

  function getPermitNumber(permitId) {
    const permit = Store.permit(permitId);
    return permit ? permit.number : "Application";
  }

  function permitTable(permits) {
    if (!permits.length) return empty("No applications match", "Adjust the filters or start a synthetic application.");
    const rows = permits
      .map(
        (p) => `<tr class="clickable" tabindex="0" data-action="open-permit" data-permit="${p.id}">
          <td><strong>${esc(p.number)}</strong><span class="cell-sub">${esc(p.address)}</span></td>
          <td>${esc(p.type)}<span class="cell-sub">${esc(p.department)}</span></td>
          <td>${esc(p.applicant)}</td>
          <td>${UI.statusBadge(p.status)}</td>
          <td>${UI.formatDate(p.submittedAt, "short")}</td>
          <td>${UI.formatDate(p.targetAt, "short")}</td>
        </tr>`,
      )
      .join("");
    return `<div class="table-wrap"><table class="data-table">
      <thead><tr><th>Application</th><th>Type</th><th>Applicant</th><th>Status</th><th>Submitted</th><th>Target</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
  }

  function activityList(limit, permitId) {
    const items = Store.get()
      .activity.filter((item) => !permitId || item.permitId === permitId)
      .slice(0, limit || 8);
    if (!items.length) return `<p class="small muted">No activity recorded yet.</p>`;
    return `<div class="activity-list">${items
      .map(
        (item) => `<div class="activity-row">
          <span class="activity-dot"></span>
          <div><strong>${esc(getPermitNumber(item.permitId))}</strong><p>${esc(item.text)}</p><span>${UI.formatDate(item.at)}</span></div>
        </div>`,
      )
      .join("")}</div>`;
  }

  function correctionStatusBadge(status) {
    const map = {
      sent: ["Correction sent", "status-amber"],
      responded: ["Applicant responded", "status-blue"],
      resolved: ["Resolved", "status-green"],
    };
    const info = map[status] || ["Open", "status"];
    return `<span class="status ${info[1]}">${esc(info[0])}</span>`;
  }

  function guidedState() {
    const permit = Store.permit("permit_101");
    if (!permit) return { step: 0, total: 6, next: "Review the application" };
    const findings = Store.findingsFor(permit.id);
    const pending = findings.filter((finding) => finding.disposition === "pending").length;
    const confirmed = findings.filter((finding) => ["confirmed", "modified"].includes(finding.disposition)).length;
    const notices = Store.correctionsFor(permit.id);
    const latest = notices[notices.length - 1];
    if (!permit.reviewRun) return { step: 1, total: 6, next: "Run the simulated review" };
    if (pending) return { step: 2, total: 6, next: "Disposition each finding" };
    if (!latest && confirmed) return { step: 3, total: 6, next: "Generate a correction notice" };
    if (latest && latest.status === "sent") return { step: 4, total: 6, next: "Respond as the applicant" };
    if (latest && latest.status === "responded") return { step: 5, total: 6, next: "Verify the resubmission" };
    if (latest && latest.status === "resolved" && !["APPROVED", "ISSUED", "COMPLETED"].includes(permit.status)) {
      return { step: 6, total: 6, next: "Record human approval" };
    }
    return { step: 7, total: 6, next: "Explore the analytics" };
  }

  function guidedBar(permit) {
    if (!permit || permit.id !== "permit_101" || S.role === "applicant") return "";
    const progress = guidedState();
    const dots = Array.from({ length: 6 }, (_, index) => {
      const step = index + 1;
      const cls = step < progress.step ? "done" : step === progress.step ? "current" : "";
      return `<span class="guided-step-dot ${cls}"></span>`;
    }).join("");
    return `<div class="guided-bar" aria-label="Guided demonstration progress">
      <span class="guided-label">${UI.icon("play")} Guided scenario · Cedarbrook addition</span>
      <span class="guided-steps">${dots}</span>
      <span class="small muted">Next: ${esc(progress.next)}</span>
      <button type="button" class="button button-sm button-primary" data-action="guided-next">Continue walkthrough</button>
    </div>`;
  }

  function guidedNext() {
    const progress = guidedState();
    const permit = Store.permit("permit_101");
    if (!permit) return;
    if (progress.step === 1) {
      S.role = "reviewer";
      go(permitHash(permit.id, "overview"));
      UI.toast("Open the application, then run the simulated AI review.");
    } else if (progress.step === 2) {
      S.role = "reviewer";
      go(permitHash(permit.id, "findings"));
      UI.toast("Confirm, modify, or dismiss each finding. A person makes every decision.");
    } else if (progress.step === 3) {
      S.role = "reviewer";
      go(permitHash(permit.id, "findings"));
      UI.toast("Confirmed findings are ready for a correction notice.");
    } else if (progress.step === 4) {
      S.role = "applicant";
      go("#/applicant/corrections");
      UI.toast("You are now in the applicant experience. Respond to COR-2026-015.");
    } else if (progress.step === 5) {
      S.role = "reviewer";
      go(permitHash(permit.id, "corrections"));
      UI.toast("Verify the applicant response and resolve the correction item.");
    } else if (progress.step === 6) {
      S.role = "reviewer";
      go(permitHash(permit.id, "overview"));
      UI.toast("Record the final human approval with a written reason.");
    } else {
      S.role = "reviewer";
      go("#/reviewer/analytics");
      UI.toast("The dashboard now reflects the completed demonstration lifecycle.");
    }
  }

  function roleGate() {
    const cards = Object.entries(UI.ROLE_INFO)
      .map(([key, role]) => {
        const icon = key === "reviewer" ? "clipboard" : key === "applicant" ? "home" : key === "admin" ? "settings" : "mapPin";
        return `<a class="role-card" href="${roleHash(key)}">
          <span class="role-icon">${UI.icon(icon)}</span>
          <h2>${esc(role.label)}</h2>
          <p>${esc(role.description)}</p>
          <span class="role-enter">Enter demonstration ${UI.icon("arrowRight")}</span>
        </a>`;
      })
      .join("");
    return `<div class="role-page">
      <div class="role-shell">
        <div class="role-head">
          <span class="eyebrow">Interactive demonstration</span>
          <h1>Explore Cedarbrook's permitting workspace</h1>
          <p>Choose a role to explore a fictional municipal permitting workflow. No account, installation, or real government data is involved. State is saved only in this browser.</p>
        </div>
        <div class="role-grid">${cards}</div>
        <div class="guided-start">
          <div>
            <strong>Prefer a guided path?</strong>
            <span>Walk a residential addition from submission through correction, resubmission, and human approval.</span>
          </div>
          <button type="button" class="button button-primary" data-action="start-guided">Start the 5-minute walkthrough ${UI.icon("arrowRight")}</button>
        </div>
        <p class="role-footnote">All records, properties, people, drawings, citations, and findings are synthetic. The AI review is precomputed and deterministic; no model inference runs in this static demonstration. Do not enter sensitive information.</p>
      </div>
    </div>`;
  }

  function sidebar(role) {
    const info = UI.ROLE_INFO[role];
    const c = counts();
    const items = (NAV[role] || [])
      .map((item) => {
        const active =
          S.route === item.route ||
          (item.route === "permits" && S.route === "permit") ||
          (item.route === "applications" && S.route === "permit");
        let count = "";
        if (item.count === "queue") count = `<span class="count">${c.queue}</span>`;
        if (item.route === "corrections" && c.corrections) count = `<span class="count">${c.corrections}</span>`;
        return `<a class="sidebar-link ${active ? "active" : ""}" href="#/${role}/${item.route}">
          ${UI.icon(item.icon)}<span>${esc(item.label)}</span>${count}
        </a>`;
      })
      .join("");
    return `<div class="sidebar-section-label">${esc(D.MUNICIPALITY.name)} · Workspace</div>
      <nav class="sidebar-nav" aria-label="Workspace navigation">${items}</nav>
      <div class="sidebar-foot">
        <button type="button" class="role-switch" data-action="open-role-switch">
          <span class="avatar ${info.avatar}">${esc(info.initials)}</span>
          <span><strong>${esc(info.short)}</strong><br><span class="small muted">Switch demonstration role</span></span>
          ${UI.icon("chevronRight")}
        </button>
      </div>`;
  }

  function headerActions(extra) {
    return `${extra || ""}
      <button type="button" class="button button-sm button-secondary" data-action="open-role-switch">${UI.icon("user")} Switch role</button>
      <button type="button" class="button button-sm button-ghost" data-action="reset-demo">Reset demo</button>`;
  }

  function render() {
    const roleGateNode = document.getElementById("role-gate");
    const workspace = document.getElementById("workspace");
    const sidebarNode = document.getElementById("demo-sidebar");
    const layout = document.getElementById("demo-layout");
    const appbarRole = document.getElementById("active-role");

    if (!S.role) {
      roleGateNode.hidden = false;
      roleGateNode.innerHTML = roleGate();
      workspace.hidden = true;
      sidebarNode.hidden = true;
      layout.classList.add("no-role");
      appbarRole.innerHTML = `<span class="pill pill-accent">Public demo</span>`;
      document.title = "Interactive demonstration · CivicLayer";
      return;
    }

    roleGateNode.hidden = true;
    workspace.hidden = false;
    sidebarNode.hidden = false;
    layout.classList.remove("no-role");
    sidebarNode.innerHTML = sidebar(S.role);
    const info = UI.ROLE_INFO[S.role];
    appbarRole.innerHTML = `<span class="avatar ${info.avatar}">${esc(info.initials)}</span><span class="demo-role-label">${esc(info.short)}</span>`;

    const view = routeView();
    document.getElementById("app-crumb").textContent = view.crumb || "";
    document.getElementById("app-title").textContent = view.title || "";
    document.getElementById("app-actions").innerHTML = headerActions(view.actions);
    document.getElementById("app-content").innerHTML = view.body;
    document.title = `${view.title} · CivicLayer demo`;

    if (S.route === "workflow") {
      wireWorkflowCanvas();
    }
  }

  function routeView() {
    const role = S.role;
    if (role === "reviewer") {
      if (S.route === "dashboard") return reviewerDashboard();
      if (S.route === "review-queue") return permitsView({ queue: true });
      if (S.route === "regulations") return regulationsView();
      if (S.route === "analytics") return analyticsView();
      if (S.route === "workflow") return workflowView();
    }
    if (role === "applicant") {
      if (S.route === "home") return applicantHome();
      if (S.route === "apply") return applyView();
      if (S.route === "applications") return permitsView({ mine: true });
      if (S.route === "corrections") return applicantCorrectionsView();
      if (S.route === "requests") return requestsView();
    }
    if (role === "admin") {
      if (S.route === "dashboard") return adminDashboard();
      if (S.route === "analytics") return analyticsView();
      if (S.route === "workflow") return workflowView();
      if (S.route === "regulations") return regulationsView();
      if (S.route === "inspections") return inspectionsView();
      if (S.route === "requests") return requestsView();
    }
    if (role === "inspector") {
      if (S.route === "inspections") return inspectionsView();
      if (S.route === "requests") return requestsView();
      if (S.route === "regulations") return regulationsView();
    }
    if (S.route === "permit") return permitView();
    if (S.route === "permits") return permitsView();
    return role === "applicant" ? applicantHome() : role === "inspector" ? inspectionsView() : reviewerDashboard();
  }

  /* ---------------- Reviewer dashboard ---------------- */

  function reviewerDashboard() {
    const state = Store.get();
    const queue = state.permits.filter((p) => ["SUBMITTED", "INTAKE_REVIEW", "DEPARTMENT_REVIEW", "RESUBMITTED", "FINAL_REVIEW"].includes(p.status));
    const pending = state.permits.reduce((total, p) => total + Store.pendingFindings(p.id).length, 0);
    const analytics = Store.analytics({ range: "90" });
    const progress = guidedState();
    const guidedCard = progress.step <= 6
      ? `<div class="panel guided-panel">
          <div class="panel-body">
            <div class="row-between">
              <div>
                <span class="eyebrow" style="margin-bottom:8px">Guided flagship scenario</span>
                <h3 style="font-size:17px;margin-bottom:5px">A residential addition in Cedarbrook</h3>
                <p class="small" style="margin:0;max-width:620px">Follow a synthetic application from intake through AI-assisted review, human disposition, applicant correction, resubmission, and approval.</p>
              </div>
              <button type="button" class="button button-primary" data-action="guided-next">${progress.step > 6 ? "Review analytics" : "Continue walkthrough"}</button>
            </div>
            <div class="guided-steps" style="margin-top:14px">${Array.from({ length: 6 }, (_, index) => `<span class="guided-step-dot ${index + 1 < progress.step ? "done" : index + 1 === progress.step ? "current" : ""}"></span>`).join("")}</div>
          </div>
        </div>`
      : "";
    return {
      title: "Review overview",
      crumb: "Cedarbrook · Building & Planning",
      body: `<div class="page-intro"><div><h2>Good morning, Dana</h2><p>Review synthetic applications, disposition evidence-backed findings, and keep the demonstration workflow moving.</p></div><span class="pill pill-accent">${UI.icon("shield")} Human decisions required</span></div>
        <div class="metric-row">
          ${metric("Open applications", analytics.open, "Synthetic records in review")}
          ${metric("Awaiting my review", queue.length, "Across all demonstration stages")}
          ${metric("Median processing", `${analytics.medianDays.toFixed(1)} d`, "Based on decided records")}
          ${metric("Pending findings", pending, "Need a reviewer disposition")}
        </div>
        ${guidedCard}
        <div class="two-col">
          <div class="panel">
            <div class="panel-head"><div><h3>My review queue</h3><div class="sub">Oldest target dates first</div></div><a class="text-link" href="#/reviewer/review-queue">Open queue ${UI.icon("arrowRight")}</a></div>
            <div class="panel-body flush">${permitTable(queue.slice(0, 6))}</div>
          </div>
          <div class="stack">
            <div class="panel">
              <div class="panel-head"><h3>Review posture</h3></div>
              <div class="panel-body">
                <div class="stack-sm">
                  <div class="row-between small"><span>Simulated review status</span><span class="pill pill-amber">${pending ? `${pending} pending` : "Clear"}</span></div>
                  <div class="row-between small"><span>Open correction items</span><span class="pill ${analytics.corrections ? "pill-red" : "pill-green"}">${analytics.corrections}</span></div>
                  <div class="row-between small"><span>Applications decided (90 d)</span><span class="pill">${analytics.decided}</span></div>
                  <div class="row-between small"><span>Human approval required</span><span class="pill pill-green">Always</span></div>
                </div>
                <div class="divider"></div>
                <p class="small muted" style="margin:0">Findings are recommendations. Every disposition and approval is recorded as a human action in this demonstration.</p>
              </div>
            </div>
            <div class="panel">
              <div class="panel-head"><h3>Recent activity</h3></div>
              <div class="panel-body">${activityList(5)}</div>
            </div>
          </div>
        </div>`,
    };
  }

  /* ---------------- Permits ---------------- */

  function permitsView(options) {
    const opts = options || {};
    const state = Store.get();
    let permits = state.permits.slice();
    if (opts.mine) permits = permits.filter((p) => p.applicantEmail === D.APPLICANT.email);
    if (opts.queue) permits = permits.filter((p) => ["SUBMITTED", "INTAKE_REVIEW", "DEPARTMENT_REVIEW", "RESUBMITTED", "FINAL_REVIEW"].includes(p.status));
    if (S.permitStatus !== "all") permits = permits.filter((p) => p.status === S.permitStatus);
    if (S.permitDept !== "all") permits = permits.filter((p) => p.department === S.permitDept);
    if (S.permitQuery.trim()) {
      const query = S.permitQuery.trim().toLowerCase();
      permits = permits.filter((p) => [p.number, p.address, p.applicant, p.type].join(" ").toLowerCase().includes(query));
    }
    permits.sort((a, b) => (a.targetAt || "").localeCompare(b.targetAt || ""));
    const statuses = [...new Set(state.permits.map((p) => p.status))];
    const title = opts.queue ? "Review queue" : opts.mine ? "My applications" : "Applications";
    return {
      title,
      crumb: "Cedarbrook · Permit management",
      actions:
        S.role === "applicant"
          ? `<a class="button button-sm button-primary" href="#/applicant/apply">${UI.icon("plus")} New application</a>`
          : "",
      body: `<div class="page-intro"><div><h2>${title}</h2><p>${opts.queue ? "Applications waiting for intake, department, or final review." : "Search synthetic permit records and open a workspace."}</p></div><span class="pill">${permits.length} record${permits.length === 1 ? "" : "s"}</span></div>
        <div class="panel">
          <div class="panel-head">
            <form id="permit-filter-form" class="row" style="gap:8px;flex:1;min-width:240px">
              <label class="sr-only" for="permit-search">Search applications</label>
              <input class="input" id="permit-search" placeholder="Search number, address, applicant…" value="${esc(S.permitQuery)}" style="max-width:320px">
              <select class="select" id="permit-status" aria-label="Filter by status" style="max-width:190px">
                <option value="all">All statuses</option>
                ${statuses.map((status) => `<option value="${status}" ${S.permitStatus === status ? "selected" : ""}>${esc(UI.statusInfo(status).label)}</option>`).join("")}
              </select>
              <select class="select" id="permit-dept" aria-label="Filter by department" style="max-width:160px">
                <option value="all">All departments</option>
                ${["Building", "Planning"].map((dept) => `<option value="${dept}" ${S.permitDept === dept ? "selected" : ""}>${dept}</option>`).join("")}
              </select>
              <button type="submit" class="button button-sm button-secondary">Filter</button>
              ${S.permitQuery || S.permitStatus !== "all" || S.permitDept !== "all" ? `<button type="button" class="button button-sm button-ghost" data-action="clear-permit-filter">Clear</button>` : ""}
            </form>
          </div>
          <div class="panel-body flush">${permitTable(permits)}</div>
        </div>`,
    };
  }

  function detailHeader(permit) {
    return `<div class="detail-header">
      <div class="detail-title-row">
        <div>
          <div class="row small muted" style="margin-bottom:4px"><span>${esc(permit.number)}</span><span>·</span><span>${esc(permit.department)}</span></div>
          <h2>${esc(permit.type)}</h2>
          <div class="small muted">${esc(permit.address)} · ${esc(permit.applicant)}</div>
        </div>
        <div class="row">${UI.statusBadge(permit.status)}<span class="pill">${UI.money(permit.valuation)} valuation</span></div>
      </div>
      <dl class="detail-meta">
        <div><dt>Submitted</dt><dd>${UI.formatDate(permit.submittedAt)}</dd></div>
        <div><dt>Target</dt><dd>${UI.formatDate(permit.targetAt)}</dd></div>
        <div><dt>Reviewer</dt><dd>${esc(permit.reviewer)}</dd></div>
        <div><dt>Documents</dt><dd>${Store.documentsFor(permit.id).length} version${Store.documentsFor(permit.id).length === 1 ? "" : "s"}</dd></div>
        <div><dt>Findings</dt><dd>${Store.findingsFor(permit.id).length || "—"}</dd></div>
      </dl>
    </div>`;
  }

  function permitView() {
    const permit = Store.permit(S.param);
    if (!permit) {
      return {
        title: "Application not found",
        crumb: "Cedarbrook · Permit management",
        body: empty("That demonstration record does not exist", "It may have been reset. Return to the queue or reset the demo data.", `<a class="button button-primary" href="#/${S.role}/${S.role === "applicant" ? "applications" : "permits"}">Back to applications</a>`),
      };
    }
    const tabs = [
      ["overview", "Overview"],
      ["findings", `AI review${Store.findingsFor(permit.id).length ? ` (${Store.findingsFor(permit.id).length})` : ""}`],
      ["documents", "Documents"],
      ["corrections", `Corrections${Store.correctionsFor(permit.id).length ? ` (${Store.correctionsFor(permit.id).length})` : ""}`],
      ["activity", "Activity"],
    ];
    const tab = tabs.some(([key]) => key === S.tab) ? S.tab : "overview";
    let content = "";
    if (tab === "overview") content = overviewTab(permit);
    if (tab === "findings") content = findingsTab(permit);
    if (tab === "documents") content = documentsTab(permit);
    if (tab === "corrections") content = correctionsTab(permit);
    if (tab === "activity") content = activityTab(permit);
    return {
      title: permit.number,
      crumb: `Cedarbrook · ${permit.type}`,
      body: `${guidedBar(permit)}${detailHeader(permit)}
        <div class="tabs" role="tablist" aria-label="Application sections">
          ${tabs.map(([key, label]) => `<button type="button" class="tab ${tab === key ? "active" : ""}" role="tab" aria-selected="${tab === key}" data-action="permit-tab" data-tab="${key}">${esc(label)}</button>`).join("")}
        </div>
        <div style="margin-top:16px">${content}</div>`,
    };
  }

  function overviewTab(permit) {
    const findings = Store.findingsFor(permit.id);
    const pending = findings.filter((f) => f.disposition === "pending").length;
    const confirmed = findings.filter((f) => ["confirmed", "modified"].includes(f.disposition)).length;
    const notices = Store.correctionsFor(permit.id);
    const openItems = Store.openCorrectionItems(permit.id).length;
    const canAdvance = Store.canAdvanceToFinal(permit.id);
    const canApprove = Store.canApprove(permit.id);
    const gate = reviewerGate(permit, pending, confirmed, openItems);
    let reviewerActions = "";
    if (S.role === "reviewer") {
      reviewerActions = `<div class="row" style="margin-top:14px">
        ${!permit.reviewRun ? `<button type="button" class="button button-sm button-primary" data-action="run-review" data-permit="${permit.id}" ${S.reviewing ? "disabled" : ""}>${UI.icon("sparkles")} Run simulated AI review</button>` : ""}
        ${pending ? `<a class="button button-sm button-secondary" href="${permitHash(permit.id, "findings")}">Disposition ${pending} pending finding${pending === 1 ? "" : "s"}</a>` : ""}
        ${confirmed ? `<button type="button" class="button button-sm button-secondary" data-action="create-correction" data-permit="${permit.id}">Create correction notice</button>` : ""}
        ${canAdvance.ok ? `<button type="button" class="button button-sm button-secondary" data-action="advance-final" data-permit="${permit.id}">Advance to final review</button>` : ""}
        ${canApprove.ok ? `<button type="button" class="button button-sm button-primary" data-action="approve-permit" data-permit="${permit.id}">Record final approval</button>` : ""}
        ${permit.status === "APPROVED" ? `<button type="button" class="button button-sm button-primary" data-action="issue-permit" data-permit="${permit.id}">Issue permit</button>` : ""}
      </div>`;
    }
    if (S.role === "applicant" && openItems) {
      reviewerActions = `<div class="row" style="margin-top:14px"><a class="button button-sm button-primary" href="${permitHash(permit.id, "corrections")}">Respond to correction notice</a></div>`;
    }
    const workflowLink = S.role === "reviewer" || S.role === "admin" ? `<a class="text-link" href="#/${S.role}/workflow">View the synthetic workflow ${UI.icon("arrowRight")}</a>` : "";
    return `<div class="two-col">
      <div class="stack">
        <div class="panel"><div class="panel-head"><h3>Project description</h3></div>
          <div class="panel-body">
            <p style="font-size:13px;line-height:1.65;margin:0 0 14px">${esc(permit.description)}</p>
            ${gate}
            ${reviewerActions}
          </div>
        </div>
        <div class="panel"><div class="panel-head"><h3>Documents</h3><span class="pill">Version ${Store.documentsFor(permit.id).length ? Math.max(...Store.documentsFor(permit.id).map((doc) => doc.version)) : 0}</span></div>
          <div class="panel-body">
            ${Store.documentsFor(permit.id).length ? `<div class="stack-sm">${Store.documentsFor(permit.id).map((doc) => `<div class="row-between"><div><strong class="small">${esc(doc.name)}</strong><span class="cell-sub">v${doc.version} · ${doc.pages.length} sheets · uploaded ${UI.formatDate(doc.uploadedAt, "short")}</span></div><a class="button button-sm button-ghost" href="${permitHash(permit.id, "documents")}">Open viewer</a></div>`).join("")}</div>` : `<p class="small muted">No documents attached.</p>`}
          </div>
        </div>
      </div>
      <div class="stack">
        <div class="panel"><div class="panel-head"><h3>Review state</h3></div>
          <div class="panel-body">
            <div class="stack-sm">
              <div class="row-between small"><span>Simulated review</span><span class="pill ${permit.reviewRun ? "pill-green" : ""}">${permit.reviewRun ? "Completed" : "Not run"}</span></div>
              <div class="row-between small"><span>Findings</span><span>${findings.length || "—"}</span></div>
              <div class="row-between small"><span>Pending dispositions</span><span>${pending}</span></div>
              <div class="row-between small"><span>Correction notices</span><span>${notices.length}</span></div>
              <div class="row-between small"><span>Decision</span><span>${permit.decisionReason ? esc(permit.decisionReason) : "Not recorded"}</span></div>
            </div>
            <div class="divider"></div>
            ${workflowLink}
          </div>
        </div>
        <div class="panel"><div class="panel-head"><h3>Applicant</h3></div>
          <div class="panel-body"><strong class="small">${esc(permit.applicant)}</strong><div class="small muted">${esc(permit.applicantEmail)}</div><div class="small muted" style="margin-top:8px">${esc(permit.address)}</div></div>
        </div>
      </div>
    </div>`;
  }

  function reviewerGate(permit, pending, confirmed, openItems) {
    if (!permit.reviewRun) {
      return `<div class="gate-note">${UI.icon("sparkles")}<span>Run the simulated review to see precomputed findings. No AI model is called in this static demonstration.</span></div>`;
    }
    if (pending) {
      return `<div class="gate-note">${UI.icon("alert")}<span>${pending} finding${pending === 1 ? "" : "s"} still need a human disposition. Approval remains blocked.</span></div>`;
    }
    if (openItems) {
      return `<div class="gate-note">${UI.icon("alert")}<span>${openItems} correction item${openItems === 1 ? "" : "s"} remain open. The applicant must respond and a reviewer must verify.</span></div>`;
    }
    if (confirmed && !Store.correctionsFor(permit.id).length) {
      return `<div class="gate-note">${UI.icon("alert")}<span>Confirmed findings exist. Create a correction notice or record an approved alternative before advancing.</span></div>`;
    }
    if (permit.status === "FINAL_REVIEW") {
      return `<div class="gate-note ok">${UI.icon("checkCircle")}<span>All findings and correction items are reviewed. A human administrator can now record the final decision.</span></div>`;
    }
    if (permit.status === "APPROVED") {
      return `<div class="gate-note ok">${UI.icon("checkCircle")}<span>Approved by a human with a recorded reason. Issuance is a separate action.</span></div>`;
    }
    return `<div class="gate-note ok">${UI.icon("checkCircle")}<span>No blocking findings. Continue the demonstration with the next human review step.</span></div>`;
  }

  function reviewRunner(permit) {
    const current = S.reviewStage;
    const stages = REVIEW_STAGES.map((label, index) => {
      const cls = S.reviewing ? (index < current ? "done" : index === current ? "active" : "") : "";
      return `<div class="review-stage ${cls}"><span class="stage-mark">${S.reviewing && index < current ? "✓" : index + 1}</span><span>${esc(label)}</span></div>`;
    }).join("");
    const percent = S.reviewing ? Math.round((current / REVIEW_STAGES.length) * 100) : 0;
    return `<div class="panel">
      <div class="panel-head"><div><h3>Simulated AI review</h3><div class="sub">Deterministic, precomputed, and clearly labeled</div></div><span class="pill pill-accent">${UI.icon("sparkles")} Simulated</span></div>
      <div class="panel-body">
        <p class="small" style="margin-bottom:12px">This demonstration walks through the review experience without executing model inference. Findings are fixed synthetic examples; you make every disposition.</p>
        <div class="review-stages" aria-live="polite">${stages}</div>
        <div class="review-progress"><span style="width:${percent}%"></span></div>
        <div class="row-between" style="margin-top:12px">
          <span class="small muted">${S.reviewing ? "Processing synthetic evidence…" : "Six stages · approximately 3 seconds"}</span>
          <button type="button" class="button button-sm button-primary" data-action="run-review" data-permit="${permit.id}" ${S.reviewing ? "disabled" : ""}>${S.reviewing ? "Reviewing…" : "Run simulated review"}</button>
        </div>
      </div>
    </div>`;
  }

  function findingsTab(permit) {
    if (!permit.reviewRun) {
      return `${reviewRunner(permit)}
        <div class="panel" style="margin-top:14px"><div class="panel-body"><p class="small muted" style="margin:0">No findings are shown until the simulated review runs. Later, each finding links to a synthetic drawing location and a fictional citation.</p></div></div>`;
    }
    const findings = Store.findingsFor(permit.id);
    if (!findings.length) {
      return `<div class="panel"><div class="panel-head"><div><h3>No findings</h3><div class="sub">The deterministic demo review found no blocking issues in this synthetic record.</div></div><span class="pill pill-green">Clear</span></div><div class="panel-body">${empty("Nothing to disposition", "This record has no precomputed demonstration findings. Continue to the final human review or inspect the documents.")}</div></div>`;
    }
    const counts = { pending: 0, confirmed: 0, dismissed: 0, modified: 0 };
    findings.forEach((f) => (counts[f.disposition] = (counts[f.disposition] || 0) + 1));
    return `<div class="panel">
      <div class="panel-head"><div><h3>Review findings</h3><div class="sub">Recommendations only. A person confirms, modifies, or dismisses each one.</div></div>
        <div class="row"><span class="pill pill-amber">${counts.pending} pending</span><span class="pill pill-red">${counts.confirmed + counts.modified} confirmed</span><span class="pill">${counts.dismissed} dismissed</span></div>
      </div>
      <div class="panel-body">${findings.map((finding) => findingCard(permit, finding)).join("")}</div>
      <div class="panel-footer"><span>Every disposition is stored locally in this browser.</span><div class="row">${Store.confirmedFindings(permit.id).length ? `<button type="button" class="button button-sm button-primary" data-action="create-correction" data-permit="${permit.id}">Generate correction notice</button>` : ""}</div></div>
    </div>`;
  }

  function findingCard(permit, finding) {
    const canAct = S.role === "reviewer";
    const disp = finding.disposition || "pending";
    return `<article class="finding-card sev-${esc(finding.severity)} ${disp === "confirmed" ? "is-confirmed" : ""} ${disp === "dismissed" ? "is-dismissed" : ""}" data-finding-card="${finding.id}">
      <div class="finding-top"><h4>${esc(finding.title)}</h4><span class="disposition disposition-${disp}">${disp}</span></div>
      <p class="finding-desc">${esc(finding.description)}</p>
      <div class="finding-meta">
        <span class="cite">${esc(finding.regulation)}</span>
        <span>${esc(finding.category)}</span>
        <span>·</span>
        <span>${esc(finding.severity)} severity</span>
        <span>·</span>
        <span>${esc(finding.extracted)}</span>
      </div>
      ${finding.note ? `<div class="finding-note">Reviewer note: ${esc(finding.note)}</div>` : ""}
      <div class="finding-actions">
        <button type="button" class="button button-sm button-secondary" data-action="evidence-finding" data-finding="${finding.id}">${UI.icon("eye")} View evidence</button>
        ${canAct ? `<button type="button" class="button button-sm button-ghost" data-action="confirm-finding" data-finding="${finding.id}">Confirm</button>
        <button type="button" class="button button-sm button-ghost" data-action="modify-finding" data-finding="${finding.id}">Modify</button>
        <button type="button" class="button button-sm button-ghost" data-action="dismiss-finding" data-finding="${finding.id}">Dismiss</button>` : ""}
      </div>
    </article>`;
  }

  function documentsTab(permit) {
    const docs = Store.documentsFor(permit.id);
    if (!docs.length) return `<div class="panel"><div class="panel-body">${empty("No documents attached", "This synthetic application has no plan set. Create an application to generate a demonstration drawing set.")}</div></div>`;
    return `<div class="doc-workbench">${documentPanel(permit, docs)}${documentSide(permit, docs)}</div>`;
  }

  function documentPanel(permit, docs) {
    const versions = docs.map((doc) => doc.version);
    let version = S.docVersion && versions.includes(Number(S.docVersion)) ? Number(S.docVersion) : Math.max(...versions);
    const doc = Store.documentFor(permit.id, version) || docs[docs.length - 1];
    const pageCount = doc.pages.length;
    let page = Math.min(Math.max(Number(S.docPage) || 1, 1), pageCount);
    const pageInfo = doc.pages[page - 1];
    const findings = Store.findingsFor(permit.id);
    const focus = findings.find((finding) => finding.id === S.focusFindingId && finding.evidence.page === page);
    const zoom = S.docZoom || 1;
    return `<div class="doc-panel">
      <div class="doc-toolbar" aria-label="Document controls">
        <button type="button" class="icon-button" data-action="doc-zoom" data-delta="-0.15" aria-label="Zoom out">${UI.icon("zoomOut")}</button>
        <span class="mono">${Math.round(zoom * 100)}%</span>
        <button type="button" class="icon-button" data-action="doc-zoom" data-delta="0.15" aria-label="Zoom in">${UI.icon("zoomIn")}</button>
        <button type="button" class="button button-sm button-ghost" data-action="doc-fit">Fit</button>
        <span class="spacer"></span>
        <span class="mono">${esc(pageInfo.title)}</span>
      </div>
      <div class="doc-stage">
        <div class="doc-svg-wrap" style="--doc-zoom:${zoom}">
          ${UI.drawing({ ...pageInfo, page, address: permit.address }, { evidence: focus ? focus.evidence : null })}
        </div>
      </div>
      <div class="doc-page-nav">
        <button type="button" class="button button-sm button-ghost" data-action="doc-page" data-page="${Math.max(1, page - 1)}" ${page === 1 ? "disabled" : ""}>${UI.icon("chevronLeft")} Previous</button>
        <span aria-live="polite">Sheet ${page} of ${pageCount} · Version ${doc.version}</span>
        <button type="button" class="button button-sm button-ghost" data-action="doc-page" data-page="${Math.min(pageCount, page + 1)}" ${page === pageCount ? "disabled" : ""}>Next ${UI.icon("chevronRight")}</button>
      </div>
      <div class="doc-thumbs" aria-label="Drawing sheets">
        ${doc.pages.map((sheet, index) => `<button type="button" class="doc-thumb ${index + 1 === page ? "active" : ""}" data-action="doc-page" data-page="${index + 1}">${esc(sheet.title.split(" ")[0])}<br>${esc(sheet.title.slice(sheet.title.indexOf(" ") + 1))}</button>`).join("")}
      </div>
      ${focus ? `<div class="doc-page-nav" style="justify-content:flex-start;gap:8px"><span class="dot" style="background:var(--red)"></span><span>Highlighted evidence: ${esc(focus.title)}</span></div>` : ""}
    </div>`;
  }

  function documentSide(permit, docs) {
    const findings = Store.findingsFor(permit.id);
    const latest = Math.max(...docs.map((doc) => doc.version));
    const activeVersion = S.docVersion && docs.some((doc) => doc.version === Number(S.docVersion)) ? Number(S.docVersion) : latest;
    return `<div class="doc-side">
      <div class="doc-side-head">Referenced locations</div>
      <div class="doc-side-body">
        ${findings.length ? `<div class="evidence-list">${findings.map((finding) => `<button type="button" class="evidence-item ${S.focusFindingId === finding.id ? "active" : ""}" data-action="evidence-finding" data-finding="${finding.id}" data-render="1">
          <strong>${esc(finding.title)}</strong>
          <span>Sheet ${finding.evidence.page} · ${esc(finding.evidence.label)}</span>
        </button>`).join("")}</div>` : `<p class="small muted">No evidence locations until the simulated review runs.</p>`}
        <div class="doc-legend"><strong>Version history</strong><div class="version-row">${docs.map((doc) => `<button type="button" class="version-chip ${doc.version === activeVersion ? "active" : ""}" data-action="doc-version" data-version="${doc.version}">v${doc.version} · ${UI.formatDate(doc.uploadedAt, "short")}</button>`).join("")}</div>
          ${docs.length > 1 ? `<p style="margin:9px 0 0">${esc(docs[docs.length - 1].changed[0] || "A revised synthetic set is available.")}</p>` : `<p style="margin:9px 0 0">Only one synthetic version exists.</p>`}
        </div>
        <div class="doc-legend"><strong>About this viewer</strong><p style="margin:4px 0 0">The drawings are original SVG illustrations generated for this demonstration. They are not real construction documents and must not be used for construction or permitting.</p></div>
      </div>
    </div>`;
  }

  function correctionsTab(permit) {
    const notices = Store.correctionsFor(permit.id);
    if (!notices.length) {
      return `<div class="panel"><div class="panel-head"><h3>Correction notices</h3></div><div class="panel-body">${empty("No correction notices", "After a reviewer confirms findings, a synthetic correction notice can be sent to the applicant.", S.role === "reviewer" && Store.confirmedFindings(permit.id).length ? `<button type="button" class="button button-sm button-primary" data-action="create-correction" data-permit="${permit.id}">Create correction notice</button>` : "")}</div></div>`;
    }
    return notices.map((notice) => correctionPanel(permit, notice)).join("");
  }

  function correctionPanel(permit, notice) {
    const docs = Store.documentsFor(permit.id);
    const latest = docs[docs.length - 1];
    const items = notice.items
      .map((item) => {
        const finding = Store.get().findings.find((candidate) => candidate.id === item.findingId);
        const canRespond = S.role === "applicant" && item.status !== "resolved";
        const canResolve = S.role === "reviewer" && item.status === "responded";
        return `<div class="correction-item">
          <div class="row-between"><strong class="small">${esc(finding ? finding.title : "Correction item")}</strong><span class="status ${item.status === "resolved" ? "status-green" : item.status === "responded" ? "status-blue" : "status-amber"}">${item.status}</span></div>
          ${finding ? `<p class="small muted" style="margin:5px 0 8px">${esc(finding.suggestion)}</p>` : ""}
          ${item.responseNote ? `<div class="response-note"><strong>Applicant response</strong><p>${esc(item.responseNote)}</p>${item.documentId ? `<span class="mono">Revised document attached</span>` : ""}</div>` : ""}
          ${item.resolvedNote ? `<div class="response-note resolved"><strong>Reviewer verification</strong><p>${esc(item.resolvedNote)}</p></div>` : ""}
          ${canRespond ? `<div class="correction-response">
            <div class="field"><label for="resp-note-${item.id}">Describe the change</label><textarea class="textarea" id="resp-note-${item.id}" rows="2" placeholder="Example: Revised the north setback to ten feet and updated the site plan.">${esc(finding ? finding.suggestion : "Revised the synthetic plan to address this item and attached the updated sheet.")}</textarea></div>
            <div class="field"><label for="resp-doc-${item.id}">Attach a synthetic revised sheet</label><select class="select" id="resp-doc-${item.id}">${docs.map((doc) => `<option value="${doc.id}" ${latest && doc.id === latest.id ? "selected" : ""}>v${doc.version} · ${esc(doc.name)}</option>`).join("")}</select></div>
            <button type="button" class="button button-sm button-primary" data-action="respond-correction" data-correction="${notice.id}" data-item="${item.id}">Send response</button>
          </div>` : ""}
          ${canResolve ? `<div class="correction-response">
            <div class="field"><label for="resolve-note-${item.id}">Verification note</label><textarea class="textarea" id="resolve-note-${item.id}" rows="2">Response verified against the synthetic revised sheet.</textarea></div>
            <button type="button" class="button button-sm button-primary" data-action="resolve-correction" data-correction="${notice.id}" data-item="${item.id}">Accept response</button>
          </div>` : ""}
        </div>`;
      })
      .join("");
    return `<div class="panel">
      <div class="panel-head"><div><h3>${esc(notice.number)}</h3><div class="sub">Created ${UI.formatDate(notice.createdAt)} · ${esc(notice.summary)}</div></div>${correctionStatusBadge(notice.status)}</div>
      <div class="panel-body"><div class="stack-sm">${items}</div></div>
      <div class="panel-footer"><span>Correction notices and responses are synthetic demonstration records.</span></div>
    </div>`;
  }

  function activityTab(permit) {
    return `<div class="panel"><div class="panel-head"><h3>Application activity</h3><span class="pill">${Store.get().activity.filter((item) => item.permitId === permit.id).length} events</span></div><div class="panel-body">${activityList(20, permit.id)}</div></div>`;
  }

  /* ---------------- Applicant ---------------- */

  function applicantHome() {
    const state = Store.get();
    const mine = state.permits.filter((p) => p.applicantEmail === D.APPLICANT.email);
    const primary = Store.permit("permit_101");
    const notices = state.corrections.filter((correction) => mine.some((p) => p.id === correction.permitId) && correction.status !== "resolved");
    return {
      title: "My overview",
      crumb: "Cedarbrook · Applicant portal",
      actions: `<a class="button button-sm button-primary" href="#/applicant/apply">${UI.icon("plus")} Start an application</a>`,
      body: `<div class="page-intro"><div><h2>Welcome, Morgan</h2><p>Track a synthetic residential application, respond to corrections, and explore the applicant experience.</p></div><span class="pill pill-accent">${UI.icon("home")} Applicant demo</span></div>
        ${notices.length ? `<div class="panel" style="border-color:#efd9b2;background:#fffaf0"><div class="panel-body"><div class="row-between"><div><strong>Action needed</strong><p class="small" style="margin:3px 0 0">${notices.length} synthetic correction notice${notices.length === 1 ? "" : "s"} await${notices.length === 1 ? "s" : ""} your response.</p></div><a class="button button-sm button-primary" href="#/applicant/corrections">Review corrections</a></div></div></div>` : ""}
        <div class="two-col">
          <div class="stack">
            <div class="panel"><div class="panel-head"><div><h3>${primary ? esc(primary.number) : "Residential addition"}</h3><div class="sub">${primary ? `${esc(primary.type)} · ${esc(primary.address)}` : "Synthetic application"}</div></div>${primary ? UI.statusBadge(primary.status) : ""}</div>
              <div class="panel-body">
                ${primary ? `<p class="small" style="line-height:1.6">${esc(primary.description)}</p>
                  <div class="stack-sm">
                    <div class="row-between small"><span>Submitted</span><span>${UI.formatDate(primary.submittedAt)}</span></div>
                    <div class="row-between small"><span>Target decision</span><span>${UI.formatDate(primary.targetAt)}</span></div>
                    <div class="row-between small"><span>Reviewer</span><span>${esc(primary.reviewer)}</span></div>
                    <div class="row-between small"><span>Documents</span><span>${Store.documentsFor(primary.id).length} version(s)</span></div>
                  </div>
                  <div class="row" style="margin-top:14px"><a class="button button-sm button-primary" href="${permitHash(primary.id, "overview")}">Open application</a>${Store.openCorrectionItems(primary.id).length ? `<a class="button button-sm button-secondary" href="${permitHash(primary.id, "corrections")}">Respond to correction</a>` : ""}</div>` : `<p class="small muted">No synthetic application yet.</p><a class="button button-sm button-primary" href="#/applicant/apply">Start one</a>`}
              </div>
            </div>
            <div class="panel"><div class="panel-head"><h3>What to expect</h3></div><div class="panel-body"><div class="timeline">
              <div class="timeline-item"><h3>Submit a synthetic application</h3><p>Upload a fictional plan set and describe the project.</p></div>
              <div class="timeline-item"><h3>Review and corrections</h3><p>A reviewer can send a correction notice. You respond with a revised synthetic sheet.</p></div>
              <div class="timeline-item"><h3>Human decision</h3><p>A named reviewer records the outcome. No automated approval occurs.</p></div>
            </div></div></div>
          </div>
          <div class="stack">
            <div class="panel"><div class="panel-head"><h3>Corrections</h3></div><div class="panel-body">${notices.length ? notices.map((notice) => `<div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--line-2)"><div><strong class="small">${esc(notice.number)}</strong><span class="cell-sub">${esc(notice.summary)}</span></div>${correctionStatusBadge(notice.status)}</div>`).join("") : `<p class="small muted" style="margin:0">No open corrections.</p>`}<div style="margin-top:12px"><a class="text-link" href="#/applicant/corrections">View all corrections ${UI.icon("arrowRight")}</a></div></div></div>
            <div class="panel"><div class="panel-head"><h3>My applications</h3></div><div class="panel-body flush">${mine.length ? `<div class="stack-sm" style="padding:12px">${mine.map((p) => `<a class="application-row" href="${permitHash(p.id, "overview")}"><div><strong>${esc(p.number)}</strong><span>${esc(p.type)} · ${esc(p.address)}</span></div>${UI.statusBadge(p.status)}</a>`).join("")}</div>` : `<p class="small muted" style="padding:14px">No applications.</p>`}</div></div>
          </div>
        </div>`,
    };
  }

  function applyView() {
    return {
      title: "Start an application",
      crumb: "Cedarbrook · Applicant portal",
      body: `<div class="page-intro"><div><h2>Submit a synthetic residential application</h2><p>This form creates a demonstration record in your browser. Do not enter real personal, financial, or government information.</p></div></div>
        <div class="two-col">
          <div class="panel"><div class="panel-head"><h3>Application details</h3><span class="pill pill-accent">Demo data only</span></div>
            <div class="panel-body">
              <form id="apply-form">
                <div class="form-grid">
                  <div class="field"><label for="apply-type">Project type</label><select class="select" id="apply-type" required><option>Residential addition</option><option>Deck remodel</option><option>Detached garage</option><option>Accessory dwelling unit</option></select></div>
                  <div class="field"><label for="apply-valuation">Estimated value (USD)</label><input class="input" id="apply-valuation" type="number" min="1000" step="1000" value="85000" required></div>
                  <div class="field full"><label for="apply-address">Project address</label><input class="input" id="apply-address" value="1842 Alder Way" required></div>
                  <div class="field full"><label for="apply-description">Project description</label><textarea class="textarea" id="apply-description" rows="4" required>Two-storey rear addition with a new kitchen and bedroom, plus a small deck. Synthetic demonstration submission.</textarea><span class="hint">A fictional plan set will be attached automatically.</span></div>
                </div>
                <div class="row-between" style="margin-top:16px"><span class="small muted">No fee, payment, or account is required.</span><button type="submit" class="button button-primary">Submit synthetic application</button></div>
              </form>
            </div>
          </div>
          <div class="stack">
            <div class="panel"><div class="panel-head"><h3>What happens next</h3></div><div class="panel-body"><ol class="small" style="padding-left:18px;line-height:1.8;margin:0"><li>Your synthetic record is created with a fictional plan set.</li><li>You can review requirements and track status.</li><li>If a reviewer sends a correction, you can respond with a revised sheet.</li><li>Only a simulated human decision changes the status.</li></ol></div></div>
            <div class="panel"><div class="panel-head"><h3>Privacy</h3></div><div class="panel-body"><p class="small" style="margin:0">Everything stays in this browser's localStorage. There is no upload, no account, no email, and no request to a server. Clearing site data or using Reset demo removes it.</p></div></div>
          </div>
        </div>`,
    };
  }

  function applicantCorrectionsView() {
    const state = Store.get();
    const mine = state.permits.filter((p) => p.applicantEmail === D.APPLICANT.email);
    const notices = state.corrections.filter((notice) => mine.some((p) => p.id === notice.permitId));
    return {
      title: "Corrections",
      crumb: "Cedarbrook · Applicant portal",
      body: `<div class="page-intro"><div><h2>Correction notices</h2><p>Respond to a synthetic correction with a written explanation and a revised demonstration sheet.</p></div><span class="pill">${notices.length} notice${notices.length === 1 ? "" : "s"}</span></div>
        ${notices.length ? notices.map((notice) => correctionPanel(Store.permit(notice.permitId), notice)).join("") : `<div class="panel"><div class="panel-body">${empty("No correction notices", "When a reviewer confirms a finding and creates a correction notice, it appears here.", `<a class="button button-sm button-primary" href="#/applicant/home">Back to overview</a>`)}</div></div>`}`,
    };
  }

  /* ---------------- Admin ---------------- */

  function adminDashboard() {
    const state = Store.get();
    const analytics = Store.analytics({ range: "90" });
    const activeWorkflow = state.workflows.find((workflow) => workflow.id === state.activeWorkflowId) || state.workflows[0];
    const openRequests = state.requests.filter((request) => request.status !== "Resolved").length;
    return {
      title: "Municipal overview",
      crumb: "Cedarbrook · Administration",
      actions: `<a class="button button-sm button-secondary" href="#/admin/analytics">${UI.icon("chart")} Open analytics</a>`,
      body: `<div class="page-intro"><div><h2>Cedarbrook operations</h2><p>A synthetic municipal administator view of workload, workflow configuration, service requests, and review quality.</p></div><span class="pill pill-accent">${UI.icon("building")} Synthetic municipality</span></div>
        <div class="metric-row">
          ${metric("Applications (90 d)", analytics.total, "Synthetic records")}
          ${metric("Median cycle time", `${analytics.medianDays.toFixed(1)} d`, "Decided applications")}
          ${metric("Correction rate", UI.percent(analytics.correctionRate), "Share with a notice")}
          ${metric("Open 311 requests", openRequests, "Synthetic service requests")}
        </div>
        <div class="two-col">
          <div class="panel"><div class="panel-head"><div><h3>Application volume</h3><div class="sub">Last six months · synthetic records</div></div><a class="text-link" href="#/admin/analytics">Details ${UI.icon("arrowRight")}</a></div><div class="panel-body">${barChart(analytics.months)}</div></div>
          <div class="stack">
            <div class="panel"><div class="panel-head"><h3>Active workflow</h3><span class="pill">${activeWorkflow.nodes.length} nodes</span></div><div class="panel-body"><strong class="small">${esc(activeWorkflow.name)}</strong><p class="small" style="margin:4px 0 12px">${esc(activeWorkflow.description)}</p><a class="button button-sm button-secondary" href="#/admin/workflow">Open workflow builder</a></div></div>
            <div class="panel"><div class="panel-head"><h3>Review dispositions</h3></div><div class="panel-body">${dispositionBars(analytics.dispositions)}</div></div>
          </div>
        </div>
        <div class="two-col">
          <div class="panel"><div class="panel-head"><h3>Recent service requests</h3><a class="text-link" href="#/admin/requests">All requests ${UI.icon("arrowRight")}</a></div><div class="panel-body flush">${requestTable(state.requests.slice(0, 4))}</div></div>
          <div class="panel"><div class="panel-head"><h3>Recent activity</h3></div><div class="panel-body">${activityList(6)}</div></div>
        </div>`,
    };
  }

  /* ---------------- Analytics ---------------- */

  function barChart(months) {
    const max = Math.max(...months.map((month) => month.value), 1);
    return `<div class="chart-bars" role="img" aria-label="Applications by month">${months
      .map(
        (month, index) => `<div class="chart-bar-col">
          <span class="chart-bar-value">${month.value}</span>
          <div class="chart-bar ${index === months.length - 1 ? "current" : ""}" style="height:${Math.max(4, Math.round((month.value / max) * 100))}%"></div>
          <span class="chart-bar-label">${UI.formatDate(`${month.label}-01`, "short")}</span>
        </div>`,
      )
      .join("")}</div>`;
  }

  function hbars(items) {
    const max = Math.max(...items.map((item) => item.value), 1);
    return `<div class="hbar-list">${items
      .map(
        (item) => `<div class="hbar-row"><span>${esc(item.label)}</span><div class="hbar-track"><div class="hbar-fill" style="width:${Math.round((item.value / max) * 100)}%"></div></div><span>${item.value}</span></div>`,
      )
      .join("")}</div>`;
  }

  function dispositionBars(dispositions) {
    const total = Object.values(dispositions).reduce((sum, value) => sum + value, 0);
    if (!total) return `<p class="small muted">No findings in the selected range.</p>`;
    const colors = { confirmed: "var(--red)", pending: "var(--amber)", dismissed: "var(--muted)", modified: "var(--purple)" };
    return `<div class="stack-sm">${Object.entries(dispositions)
      .map(
        ([key, value]) => `<div class="row-between small"><span style="text-transform:capitalize">${esc(key)}</span><span class="row" style="gap:6px"><span class="dot" style="background:${colors[key] || "var(--accent)"}"></span>${value}</span></div>`,
      )
      .join("")}</div>`;
  }

  function analyticsView() {
    const filters = S.analytics;
    const analytics = Store.analytics(filters);
    const types = [...new Set(Store.get().permits.map((p) => p.type))];
    return {
      title: "Analytics",
      crumb: "Cedarbrook · Operational intelligence",
      body: `<div class="page-intro"><div><h2>Operational analytics</h2><p>Every chart below is calculated from the synthetic records in this browser. Change a filter and the numbers recalculate.</p></div><span class="pill pill-accent">${UI.icon("chart")} Synthetic data</span></div>
        <div class="panel"><div class="panel-head"><h3>Filters</h3><div class="row">
          <label class="sr-only" for="filter-range">Date range</label><select class="select" id="filter-range" data-analytics-filter="range"><option value="30" ${filters.range === "30" ? "selected" : ""}>Last 30 days</option><option value="90" ${filters.range === "90" ? "selected" : ""}>Last 90 days</option><option value="all" ${filters.range === "all" ? "selected" : ""}>All records</option></select>
          <label class="sr-only" for="filter-dept">Department</label><select class="select" id="filter-dept" data-analytics-filter="department"><option value="all">All departments</option><option value="Building" ${filters.department === "Building" ? "selected" : ""}>Building</option><option value="Planning" ${filters.department === "Planning" ? "selected" : ""}>Planning</option></select>
          <label class="sr-only" for="filter-type">Permit type</label><select class="select" id="filter-type" data-analytics-filter="type"><option value="all">All types</option>${types.map((type) => `<option value="${esc(type)}" ${filters.type === type ? "selected" : ""}>${esc(type)}</option>`).join("")}</select>
        </div></div></div>
        <div class="metric-row">
          ${metric("Applications", analytics.total, "Filtered synthetic records")}
          ${metric("Open workload", analytics.open, "Not completed or denied")}
          ${metric("Median processing", `${analytics.medianDays.toFixed(1)} d`, `${analytics.decided} decided records`)}
          ${metric("Correction frequency", UI.percent(analytics.correctionRate), `${analytics.corrections} with a notice`)}
        </div>
        <div class="two-col">
          <div class="panel"><div class="panel-head"><div><h3>Application volume</h3><div class="sub">Submissions by month</div></div></div><div class="panel-body">${barChart(analytics.months)}</div></div>
          <div class="panel"><div class="panel-head"><h3>By department</h3></div><div class="panel-body">${analytics.byDepartment.length ? hbars(analytics.byDepartment) : `<p class="small muted">No records.</p>`}<div class="divider"></div><h4 class="small" style="margin-bottom:8px">AI finding dispositions</h4>${dispositionBars(analytics.dispositions)}</div></div>
        </div>
        <div class="panel"><div class="panel-head"><div><h3>Scenario simulator</h3><div class="sub">Hypothetical planning tool · not an observed result</div></div><span class="pill pill-amber">Projection</span></div>
          <div class="panel-body">
            <div class="two-col-even">
              <form id="sim-form">
                <div class="sim-grid">
                  <div class="field"><label for="sim-reviewers">Reviewers</label><input class="input" id="sim-reviewers" data-sim="reviewers" type="number" min="1" max="20" value="${S.sim.reviewers}"></div>
                  <div class="field"><label for="sim-volume">Incoming applications / week</label><input class="input" id="sim-volume" data-sim="volume" type="number" min="1" max="500" value="${S.sim.volume}"></div>
                  <div class="field"><label for="sim-minutes">Average review minutes</label><input class="input" id="sim-minutes" data-sim="minutes" type="number" min="10" max="480" value="${S.sim.minutes}"></div>
                  <div class="field"><label for="sim-completeness">First-pass completeness (%)</label><input class="input" id="sim-completeness" data-sim="completeness" type="number" min="0" max="100" value="${S.sim.completeness}"></div>
                  <div class="field"><label for="sim-corrections">Correction frequency (%)</label><input class="input" id="sim-corrections" data-sim="corrections" type="number" min="0" max="100" value="${S.sim.corrections}"></div>
                  <div class="field"><label for="sim-savings">AI-assisted time savings (%)</label><input class="input" id="sim-savings" data-sim="savings" type="number" min="0" max="80" value="${S.sim.savings}"></div>
                </div>
                <button type="button" class="button button-sm button-primary" data-action="calculate-sim" style="margin-top:12px">Project impact</button>
              </form>
              <div class="sim-result" id="sim-result">
                ${S.simResult ? simResult(S.simResult) : `<p class="small muted" style="margin:0">Adjust assumptions and project a four-week workload. Calculations are transparent and use only the inputs shown.</p>`}
              </div>
            </div>
            <p class="small muted" style="margin:12px 0 0">Assumptions: 5 working days per week, 6 productive review hours per reviewer per day, and a four-week horizon. This is a planning illustration, not a claim about CivicLayer performance.</p>
          </div>
        </div>`,
    };
  }

  function simResult(result) {
    return `<div class="stack-sm">
      <span class="small muted">Projected with AI assistance</span>
      <div class="row-between"><span class="small">Reviewer capacity / week</span><strong>${result.capacity.toFixed(1)}</strong></div>
      <div class="row-between"><span class="small">Projected utilization</span><strong>${Math.round(result.utilization * 100)}%</strong></div>
      <div class="row-between"><span class="small">Four-week backlog</span><strong>${result.backlog.toFixed(0)} applications</strong></div>
      <div class="row-between"><span class="small">Review hours avoided</span><strong>${result.hoursSaved.toFixed(1)} h</strong></div>
      <div class="row-between"><span class="small">Correction workload</span><strong>${result.correctionLoad.toFixed(1)} / week</strong></div>
      <p class="small muted" style="margin:6px 0 0">Hypothetical projection, not an observed result.</p>
    </div>`;
  }

  function calculateSim() {
    const data = { ...S.sim };
    document.querySelectorAll("[data-sim]").forEach((input) => {
      data[input.dataset.sim] = Number(input.value) || 0;
    });
    S.sim = data;
    const effectiveMinutes = Math.max(10, data.minutes * (1 - data.savings / 100));
    const capacity = data.reviewers * 5 * (360 / effectiveMinutes);
    const utilization = data.volume / Math.max(capacity, 0.01);
    const backlog = Math.max(0, data.volume - capacity) * 4;
    const hoursSaved = data.volume * ((data.minutes - effectiveMinutes) / 60) * 4;
    const correctionLoad = data.volume * (data.corrections / 100);
    S.simResult = { capacity, utilization, backlog, hoursSaved, correctionLoad };
    render();
  }

  /* ---------------- Regulations ---------------- */

  function regulationsView() {
    const cards = D.REGULATIONS.map(
      (regulation) => `<div class="panel">
        <div class="panel-head"><div><h3>${esc(regulation.code)}</h3><div class="sub">${esc(regulation.title)}</div></div><span class="pill">Fictional</span></div>
        <div class="panel-body">
          <p class="small" style="line-height:1.6">${esc(regulation.summary)}</p>
          <blockquote style="margin:10px 0;padding:9px 12px;border-left:2px solid var(--line-strong);background:var(--canvas);font-size:11.5px;color:var(--slate)">“${esc(regulation.quote)}”</blockquote>
          <div class="small muted">Referenced by ${regulation.usedBy.length ? regulation.usedBy.map((findingId) => { const finding = Store.get().findings.find((f) => f.id === findingId); return finding ? esc(finding.title) : "a finding"; }).join(", ") : "no current finding"}.</div>
        </div>
      </div>`,
    ).join("");
    return {
      title: "Regulations",
      crumb: "Cedarbrook · Regulation library",
      body: `<div class="page-intro"><div><h2>Synthetic regulation library</h2><p>Short, fictional standards used by the demonstration findings. They are not legal text and must not be used for a real permit.</p></div><span class="pill pill-accent">${UI.icon("book")} ${D.REGULATIONS.length} demo standards</span></div>
        <div class="two-col-even">${cards}</div>`,
    };
  }

  /* ---------------- Inspections ---------------- */

  function inspectionsView() {
    const state = Store.get();
    const inspections = state.inspections;
    const selected = inspections.find((inspection) => inspection.id === S.inspectionId) || inspections[0];
    const permit = selected ? Store.permit(selected.permitId) : null;
    const eligible = state.permits.filter((p) => ["ISSUED", "INSPECTION_PENDING", "INSPECTIONS_IN_PROGRESS"].includes(p.status));
    return {
      title: "Inspections",
      crumb: "Cedarbrook · Field operations",
      body: `<div class="page-intro"><div><h2>Inspection management</h2><p>Schedule synthetic inspections, complete field checklists, and record evidence notes. No real property visit occurs.</p></div><span class="pill pill-accent">${UI.icon("mapPin")} Field demo</span></div>
        <div class="two-col">
          <div class="panel"><div class="panel-head"><h3>Scheduled inspections</h3><span class="pill">${inspections.length}</span></div><div class="panel-body flush">
            ${inspections.length ? `<div class="stack-sm" style="padding:10px">${inspections.map((inspection) => {
              const p = Store.permit(inspection.permitId);
              return `<button type="button" class="application-row ${selected && selected.id === inspection.id ? "active" : ""}" data-action="select-inspection" data-inspection="${inspection.id}">
                <div><strong>${esc(inspection.type)}</strong><span>${esc(p ? p.number : "")} · ${UI.formatDate(inspection.scheduledFor)} · ${esc(inspection.inspector)}</span></div>
                <span class="status ${inspection.status === "passed" ? "status-green" : inspection.status === "failed" ? "status-red" : "status-amber"}">${esc(inspection.status)}</span>
              </button>`;
            }).join("")}</div>` : `<p class="small muted" style="padding:14px">No inspections scheduled.</p>`}
          </div>
          ${eligible.length ? `<div class="panel-footer"><form id="inspection-form" class="row" style="width:100%"><select class="select" id="inspection-permit" aria-label="Permit" style="max-width:180px">${eligible.map((p) => `<option value="${p.id}">${esc(p.number)}</option>`).join("")}</select><input class="input" id="inspection-type" value="Progress inspection" aria-label="Inspection type" style="max-width:190px"><input class="input" id="inspection-date" type="date" value="${D.TODAY}" aria-label="Inspection date" style="max-width:150px"><button type="button" class="button button-sm button-primary" data-action="schedule-inspection">Schedule</button></form></div>` : ""}
          </div>
          <div class="panel"><div class="panel-head"><h3>${selected ? esc(selected.type) : "Inspection detail"}</h3>${selected ? `<span class="pill">${esc(permit ? permit.number : "")}</span>` : ""}</div>
            <div class="panel-body">
              ${selected ? `<div class="stack-sm">
                <div class="row-between small"><span>Property</span><strong>${esc(permit ? permit.address : "Synthetic property")}</strong></div>
                <div class="row-between small"><span>Scheduled</span><span>${UI.formatDate(selected.scheduledFor)}</span></div>
                <div class="row-between small"><span>Inspector</span><span>${esc(selected.inspector)}</span></div>
                <div class="divider"></div>
                <h4 class="small">Field checklist</h4>
                ${selected.checklist.map((item, index) => `<label class="check-row"><input type="checkbox" ${item.done ? "checked" : ""} data-checklist="${selected.id}" data-index="${index}"> <span>${esc(item.label)}</span></label>`).join("")}
                <div class="field" style="margin-top:10px"><label for="inspection-notes">Evidence notes</label><textarea class="textarea" id="inspection-notes" rows="3" placeholder="Record observations from the synthetic field visit.">${esc(selected.notes || "")}</textarea></div>
                <div class="row"><button type="button" class="button button-sm button-primary" data-action="complete-inspection" data-inspection="${selected.id}" data-result="passed">Record passed</button><button type="button" class="button button-sm button-secondary" data-action="complete-inspection" data-inspection="${selected.id}" data-result="failed">Record failed</button></div>
                <p class="small muted" style="margin:0">This records a synthetic result in browser storage only.</p>
              </div>` : `<p class="small muted">No inspection selected.</p>`}
            </div>
          </div>
        </div>`,
    };
  }

  /* ---------------- 311 requests ---------------- */

  function requestTable(requests) {
    if (!requests.length) return `<p class="small muted" style="padding:14px">No service requests.</p>`;
    return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Reference</th><th>Category</th><th>Location</th><th>Status</th><th>Created</th></tr></thead><tbody>${requests
      .map(
        (request) => `<tr><td><strong>${esc(request.ref)}</strong><span class="cell-sub">${esc(request.description)}</span></td><td>${esc(request.category)}</td><td>${esc(request.address)}</td><td><span class="status ${request.status === "Resolved" ? "status-green" : "status-amber"}">${esc(request.status)}</span></td><td>${UI.formatDate(request.createdAt, "short")}</td></tr>`,
      )
      .join("")}</tbody></table></div>`;
  }

  function requestsView() {
    const state = Store.get();
    return {
      title: "311 service requests",
      crumb: "Cedarbrook · Resident services",
      body: `<div class="page-intro"><div><h2>311 service requests</h2><p>Submit and track a synthetic non-emergency request. Nothing is sent to a real municipality.</p></div><span class="pill pill-accent">${UI.icon("mapPin")} Synthetic</span></div>
        <div class="two-col">
          <div class="panel"><div class="panel-head"><h3>Recent requests</h3><span class="pill">${state.requests.length}</span></div><div class="panel-body flush">${requestTable(state.requests)}</div></div>
          <div class="panel"><div class="panel-head"><h3>Submit a request</h3></div><div class="panel-body">
            <form id="request-form">
              <div class="field"><label for="request-category">Category</label><select class="select" id="request-category"><option>Streetlight</option><option>Sidewalk</option><option>Noise</option><option>Street maintenance</option><option>Graffiti</option></select></div>
              <div class="field"><label for="request-address">Location</label><input class="input" id="request-address" value="Alder Way and 4th Street" required></div>
              <div class="field"><label for="request-description">Description</label><textarea class="textarea" id="request-description" rows="3" required>Streetlight is out on the north side of the intersection. Synthetic demonstration request.</textarea></div>
              <button type="submit" class="button button-primary">Submit synthetic request</button>
            </form>
          </div></div>
        </div>`,
    };
  }

  /* ---------------- Workflow ---------------- */

  function workflowView() {
    const state = Store.get();
    const workflow = state.workflows.find((w) => w.id === state.activeWorkflowId) || state.workflows[0];
    const selected = workflow.nodes.find((node) => node.id === S.wfNode) || workflow.nodes[0];
    const scale = S.wfScale || 1;
    const nodeMarkup = workflow.nodes
      .map((node) => {
        const active = S.wfSimulating && S.wfPath[S.wfSimStep] === node.id;
        const done = S.wfSimulating && S.wfPath.indexOf(node.id) >= 0 && S.wfPath.indexOf(node.id) < S.wfSimStep;
        return `<button type="button" class="wf-node ${esc(node.type)} ${selected && selected.id === node.id ? "selected" : ""} ${active ? "sim-active" : ""} ${done ? "sim-done" : ""}" style="left:${node.x}px;top:${node.y}px" data-action="wf-select-node" data-node="${node.id}" aria-label="${esc(node.label)}">
          <span class="node-type">${esc(node.type.replace(/_/g, " "))}</span><strong>${esc(node.label)}</strong>
        </button>`;
      })
      .join("");
    const edges = workflow.edges
      .map(([from, to]) => {
        const a = workflow.nodes.find((node) => node.id === from);
        const b = workflow.nodes.find((node) => node.id === to);
        if (!a || !b) return "";
        const active = S.wfSimulating && S.wfPath.indexOf(from) >= 0 && S.wfPath.indexOf(to) <= S.wfSimStep;
        return `<path class="wf-edge ${active ? "active" : ""}" data-edge-from="${from}" data-edge-to="${to}" d="${edgePath(a, b)}" marker-end="url(#wf-arrow)"></path>`;
      })
      .join("");
    return {
      title: "Workflow builder",
      crumb: "Cedarbrook · Process configuration",
      actions: `<button type="button" class="button button-sm button-secondary" data-action="validate-workflow">${UI.icon("shield")} Validate</button><button type="button" class="button button-sm button-primary" data-action="run-workflow" ${S.wfSimulating ? "disabled" : ""}>${UI.icon("play")} Run synthetic</button>`,
      body: `<div class="page-intro"><div><h2>Configure a municipal workflow</h2><p>Drag nodes, add steps, connect stages, validate, and run a synthetic simulation. This executes local demonstration logic only.</p></div><span class="pill pill-amber">No workflow engine service runs</span></div>
        <div class="wf-layout">
          <div class="wf-templates">
            <div class="sidebar-section-label" style="padding-left:2px">Templates</div>
            ${state.workflows.map((template) => `<button type="button" class="wf-template ${template.id === workflow.id ? "active" : ""}" data-action="select-workflow" data-workflow="${template.id}"><strong>${esc(template.name)}</strong><span>${template.nodes.length} nodes</span></button>`).join("")}
            <div class="divider"></div>
            <button type="button" class="button button-sm button-secondary" data-action="reset-workflow" style="width:100%">${UI.icon("reset")} Reset template</button>
          </div>
          <div class="wf-canvas-panel">
            <div class="wf-toolbar">
              <button type="button" class="button button-sm button-secondary" data-action="add-node">${UI.icon("plus")} Add task</button>
              <span class="spacer"></span>
              <button type="button" class="icon-button" data-action="wf-zoom" data-delta="-0.1" aria-label="Zoom out">${UI.icon("zoomOut")}</button><span class="mono">${Math.round(scale * 100)}%</span><button type="button" class="icon-button" data-action="wf-zoom" data-delta="0.1" aria-label="Zoom in">${UI.icon("zoomIn")}</button>
              ${S.wfSimulating ? `<button type="button" class="button button-sm button-ghost" data-action="stop-workflow">Stop</button>` : ""}
            </div>
            <div class="wf-canvas" id="wf-canvas">
              <div class="wf-canvas-inner" style="transform:scale(${scale})">
                <svg class="wf-edge-layer" width="1400" height="620" aria-hidden="true"><defs><marker id="wf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#a7b4c4"/></marker></defs>${edges}</svg>
                ${nodeMarkup}
              </div>
            </div>
            <div class="wf-legend"><span><i style="background:var(--green)"></i>Start</span><span><i style="background:var(--purple)"></i>Human approval</span><span><i style="background:var(--amber)"></i>Applicant wait</span><span><i style="background:var(--accent)"></i>Notification</span><span><i style="background:var(--ink)"></i>End</span></div>
          </div>
          <div class="wf-inspector">
            <h3>Node properties</h3>
            ${selected ? `<form id="wf-inspector-form">
              <div class="field"><label for="wf-label">Label</label><input class="input" id="wf-label" value="${esc(selected.label)}"></div>
              <div class="field"><label for="wf-type">Type</label><select class="select" id="wf-type">${["task", "human_approval", "wait_for_applicant", "notification", "start", "end"].map((type) => `<option value="${type}" ${selected.type === type ? "selected" : ""}>${type.replace(/_/g, " ")}</option>`).join("")}</select></div>
              <div class="field"><label for="wf-role">Assigned role (human steps)</label><input class="input" id="wf-role" value="${esc((selected.config && selected.config.role) || "")}" placeholder="e.g. Plan reviewer"></div>
              <button type="submit" class="button button-sm button-primary" style="width:100%">Save node</button>
              <button type="button" class="button button-sm button-ghost" data-action="delete-node" style="width:100%;margin-top:6px;color:var(--red)">Delete node</button>
            </form>
            <div class="divider"></div>
            <div class="field"><label for="wf-connect-target">Add outgoing connection</label><select class="select" id="wf-connect-target">${workflow.nodes.filter((node) => node.id !== selected.id).map((node) => `<option value="${node.id}">${esc(node.label)}</option>`).join("")}</select></div>
            <button type="button" class="button button-sm button-secondary" data-action="connect-node" style="width:100%">Connect selected → target</button>` : `<p class="small muted">Select a node to edit it.</p>`}
            <div class="divider"></div>
            <p class="small muted" style="margin:0">Position: ${selected ? `${selected.x}, ${selected.y}` : "—"}<br>Drag nodes to move them. Scroll the canvas to pan.</p>
          </div>
        </div>`,
    };
  }

  function edgePath(a, b) {
    const ax = a.x + 158;
    const ay = a.y + 26;
    const bx = b.x;
    const by = b.y + 26;
    const mid = (ax + bx) / 2;
    return `M ${ax} ${ay} C ${mid} ${ay}, ${mid} ${by}, ${bx} ${by}`;
  }

  function wireWorkflowCanvas() {
    const canvas = document.getElementById("wf-canvas");
    if (!canvas) return;
    const state = Store.get();
    const workflow = state.workflows.find((w) => w.id === state.activeWorkflowId) || state.workflows[0];
    if (!workflow) return;
    const scale = S.wfScale || 1;
    const updateEdges = () => {
      workflow.edges.forEach(([from, to]) => {
        const path = canvas.querySelector(`[data-edge-from="${from}"][data-edge-to="${to}"]`);
        const a = workflow.nodes.find((node) => node.id === from);
        const b = workflow.nodes.find((node) => node.id === to);
        if (path && a && b) path.setAttribute("d", edgePath(a, b));
      });
    };
    canvas.querySelectorAll(".wf-node").forEach((nodeEl) => {
      let start = null;
      nodeEl.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        const node = workflow.nodes.find((candidate) => candidate.id === nodeEl.dataset.node);
        if (!node) return;
        start = { x: event.clientX, y: event.clientY, ox: node.x, oy: node.y, node };
        nodeEl.setPointerCapture(event.pointerId);
        event.preventDefault();
      });
      nodeEl.addEventListener("pointermove", (event) => {
        if (!start) return;
        const node = start.node;
        node.x = Math.max(0, Math.round(start.ox + (event.clientX - start.x) / scale));
        node.y = Math.max(0, Math.round(start.oy + (event.clientY - start.y) / scale));
        nodeEl.style.left = `${node.x}px`;
        nodeEl.style.top = `${node.y}px`;
        updateEdges();
      });
      const finish = (event) => {
        if (!start) return;
        nodeEl.releasePointerCapture(event.pointerId);
        start = null;
        const latest = Store.get().workflows.find((w) => w.id === workflow.id);
        if (latest) {
          const node = latest.nodes.find((candidate) => candidate.id === nodeEl.dataset.node);
          const live = workflow.nodes.find((candidate) => candidate.id === nodeEl.dataset.node);
          if (node && live) {
            node.x = live.x;
            node.y = live.y;
            Store.saveWorkflow(latest);
          }
        }
      };
      nodeEl.addEventListener("pointerup", finish);
      nodeEl.addEventListener("pointercancel", finish);
    });
    let panning = null;
    canvas.addEventListener("pointerdown", (event) => {
      if (event.target !== canvas && event.target.closest(".wf-node")) return;
      panning = { x: event.clientX, y: event.clientY, left: canvas.scrollLeft, top: canvas.scrollTop };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!panning) return;
      canvas.scrollLeft = panning.left - (event.clientX - panning.x);
      canvas.scrollTop = panning.top - (event.clientY - panning.y);
    });
    canvas.addEventListener("pointerup", () => {
      panning = null;
    });
  }

  function validateWorkflow(workflow) {
    const checks = [];
    const starts = workflow.nodes.filter((node) => node.type === "start");
    const ends = workflow.nodes.filter((node) => node.type === "end");
    checks.push({ ok: starts.length === 1, text: "Exactly one start node" });
    checks.push({ ok: ends.length === 1, text: "Exactly one end node" });
    checks.push({ ok: workflow.nodes.some((node) => node.type === "human_approval"), text: "At least one human approval step" });
    const ids = new Set(workflow.nodes.map((node) => node.id));
    checks.push({ ok: workflow.edges.every(([from, to]) => ids.has(from) && ids.has(to)), text: "All connections reference existing nodes" });
    const reachable = new Set();
    if (starts[0]) {
      const queue = [starts[0].id];
      while (queue.length) {
        const current = queue.shift();
        if (reachable.has(current)) continue;
        reachable.add(current);
        workflow.edges.filter(([from]) => from === current).forEach(([, to]) => queue.push(to));
      }
    }
    checks.push({ ok: reachable.size === workflow.nodes.length, text: "Every node is reachable from start" });
    const waits = workflow.nodes.filter((node) => node.type === "wait_for_applicant");
    checks.push({ ok: waits.every((wait) => workflow.edges.some(([from]) => from === wait.id)), text: "Applicant-wait steps have an outgoing path" });
    return checks;
  }

  function workflowPath(workflow) {
    const start = workflow.nodes.find((node) => node.type === "start");
    if (!start) return [];
    const path = [];
    let current = start.id;
    const seen = new Set();
    while (current && !seen.has(current) && path.length < 16) {
      seen.add(current);
      path.push(current);
      const edge = workflow.edges.find(([from]) => from === current);
      current = edge ? edge[1] : null;
    }
    return path;
  }

  function runWorkflow() {
    const state = Store.get();
    const workflow = state.workflows.find((w) => w.id === state.activeWorkflowId) || state.workflows[0];
    if (!workflow) return;
    const checks = validateWorkflow(workflow);
    const failed = checks.filter((check) => !check.ok);
    if (failed.length) {
      UI.modal({
        title: "Workflow needs attention",
        subtitle: "Synthetic validation",
        body: `<div class="stack-sm">${checks.map((check) => `<div class="check-row">${check.ok ? UI.icon("checkCircle") : UI.icon("alert")}<span>${esc(check.text)}</span></div>`).join("")}</div>`,
        footer: `<button type="button" class="button button-secondary" data-modal-close>Close</button>`,
      });
      return;
    }
    const path = workflowPath(workflow);
    S.wfPath = path;
    S.wfSimStep = 0;
    S.wfSimulating = true;
    stopWorkflowSim();
    S.wfSimulating = true;
    render();
    wfTimer = setInterval(() => {
      S.wfSimStep += 1;
      if (S.wfSimStep >= path.length - 1) {
        S.wfSimStep = path.length - 1;
        S.wfSimulating = false;
        clearInterval(wfTimer);
        wfTimer = null;
        render();
        UI.toast("Synthetic workflow run complete. No municipal system was contacted.");
      } else {
        render();
      }
    }, 750);
  }

  function saveNode() {
    const state = Store.get();
    const workflow = state.workflows.find((w) => w.id === state.activeWorkflowId) || state.workflows[0];
    const node = workflow.nodes.find((candidate) => candidate.id === S.wfNode) || workflow.nodes[0];
    if (!node) return;
    const label = document.getElementById("wf-label");
    const type = document.getElementById("wf-type");
    const role = document.getElementById("wf-role");
    node.label = (label && label.value.trim()) || node.label;
    node.type = type ? type.value : node.type;
    node.config = node.config || {};
    node.config.role = role ? role.value.trim() : "";
    Store.saveWorkflow(workflow);
    UI.toast("Node updated in the synthetic workflow.");
  }

  /* ---------------- Global handlers ---------------- */

  function onClick(event) {
    const target = event.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    const permitId = target.dataset.permit;
    if (action === "select-role") {
      go(roleHash(target.dataset.role));
      return;
    }
    if (action === "open-role-switch") {
      UI.modal({
        title: "Switch demonstration role",
        subtitle: "No sign-in or account is required.",
        body: `<div class="role-grid">${Object.entries(UI.ROLE_INFO).map(([key, role]) => `<a class="role-card" href="${roleHash(key)}" data-modal-close><span class="role-icon">${UI.icon(key === "reviewer" ? "clipboard" : key === "applicant" ? "home" : key === "admin" ? "settings" : "mapPin")}</span><h2>${esc(role.label)}</h2><p>${esc(role.description)}</p><span class="role-enter">Switch role ${UI.icon("arrowRight")}</span></a>`).join("")}</div>`,
        footer: `<button type="button" class="button button-secondary" data-modal-close>Close</button>`,
      });
      return;
    }
    if (action === "start-guided") {
      S.role = "reviewer";
      go("#/reviewer/permit/permit_101/overview");
      return;
    }
    if (action === "guided-next") {
      guidedNext();
      return;
    }
    if (action === "open-permit") {
      go(permitHash(target.dataset.permit, "overview"));
      return;
    }
    if (action === "permit-tab") {
      go(permitHash(S.param, target.dataset.tab));
      return;
    }
    if (action === "run-review") {
      runReviewFlow(permitId);
      return;
    }
    if (action === "confirm-finding") {
      const finding = Store.get().findings.find((candidate) => candidate.id === target.dataset.finding);
      if (finding) {
        Store.dispositionFinding(finding.id, "confirmed", "Confirmed after human review.");
        UI.toast("Finding confirmed by a human reviewer.");
      }
      return;
    }
    if (action === "modify-finding") {
      openFindingModal(target.dataset.finding, "modified");
      return;
    }
    if (action === "dismiss-finding") {
      openFindingModal(target.dataset.finding, "dismissed");
      return;
    }
    if (action === "submit-finding") {
      const note = document.getElementById("finding-note");
      const findingId = target.dataset.finding;
      const disposition = target.dataset.disposition;
      Store.dispositionFinding(findingId, disposition, note ? note.value.trim() : "");
      UI.closeModal();
      UI.toast(`Finding marked ${disposition}.`);
      return;
    }
    if (action === "evidence-finding") {
      const state = Store.get();
      const finding = state.findings.find((candidate) => candidate.id === target.dataset.finding);
      if (!finding) return;
      S.focusFindingId = finding.id;
      S.docPage = finding.evidence.page;
      S.tab = "documents";
      if (S.route === "permit") {
        if (target.dataset.render === "1") render();
        else go(permitHash(finding.permitId, "documents"));
      }
      return;
    }
    if (action === "doc-page") {
      const page = Number(target.dataset.page);
      if (page) {
        S.docPage = page;
        S.tab = "documents";
        render();
      }
      return;
    }
    if (action === "doc-zoom") {
      S.docZoom = Math.min(2.5, Math.max(0.6, (S.docZoom || 1) + Number(target.dataset.delta)));
      render();
      return;
    }
    if (action === "doc-fit") {
      S.docZoom = 1;
      render();
      return;
    }
    if (action === "doc-version") {
      S.docVersion = Number(target.dataset.version);
      render();
      return;
    }
    if (action === "create-correction") {
      const result = Store.createCorrection(permitId);
      if (!result.ok) UI.toast(result.message, "error");
      else UI.toast(`Correction notice ${result.correction.number} created.`);
      return;
    }
    if (action === "advance-final") {
      const result = Store.advanceToFinal(permitId);
      if (!result.ok) UI.toast(result.message, "error");
      else UI.toast("Advanced to final review.");
      return;
    }
    if (action === "approve-permit") {
      UI.modal({
        title: "Record final human approval",
        subtitle: "A written reason is stored with this synthetic decision.",
        body: `<div class="field"><label for="approval-reason">Approval reason</label><textarea class="textarea" id="approval-reason" rows="3" placeholder="Summarize the review and why the application can proceed."></textarea></div><p class="small muted">This button does not issue a permit or contact any municipal system.</p>`,
        footer: `<button type="button" class="button button-secondary" data-modal-close>Cancel</button><button type="button" class="button button-primary" data-action="submit-approval" data-permit="${permitId}">Approve application</button>`,
      });
      return;
    }
    if (action === "submit-approval") {
      const reason = document.getElementById("approval-reason");
      const result = Store.approve(permitId, reason ? reason.value : "");
      if (!result.ok) {
        UI.toast(result.message, "error");
        return;
      }
      UI.closeModal();
      UI.toast("Human approval recorded. Analytics now reflect the decision.");
      return;
    }
    if (action === "issue-permit") {
      UI.modal({
        title: "Issue the permit?",
        subtitle: "This is a separate synthetic action after approval.",
        body: `<p class="small">Issuing records a demonstration permit document in browser storage. No real permit is created or sent.</p>`,
        footer: `<button type="button" class="button button-secondary" data-modal-close>Cancel</button><button type="button" class="button button-primary" data-action="submit-issue" data-permit="${permitId}">Issue synthetic permit</button>`,
      });
      return;
    }
    if (action === "submit-issue") {
      const result = Store.issue(permitId);
      if (!result.ok) UI.toast(result.message, "error");
      else {
        UI.closeModal();
        UI.toast("Synthetic permit issued.");
      }
      return;
    }
    if (action === "respond-correction") {
      const note = document.getElementById(`resp-note-${target.dataset.item}`);
      const documentSelect = document.getElementById(`resp-doc-${target.dataset.item}`);
      const result = Store.respondToCorrection(target.dataset.correction, target.dataset.item, note ? note.value : "", documentSelect ? documentSelect.value : "");
      if (!result.ok) UI.toast(result.message, "error");
      else UI.toast("Response recorded. Switch to the reviewer role to verify it.");
      return;
    }
    if (action === "resolve-correction") {
      const note = document.getElementById(`resolve-note-${target.dataset.item}`);
      const result = Store.resolveCorrectionItem(target.dataset.correction, target.dataset.item, note ? note.value : "");
      if (!result.ok) UI.toast(result.message, "error");
      else UI.toast("Correction response verified. The application is ready for final review.");
      return;
    }
    if (action === "clear-permit-filter") {
      S.permitQuery = "";
      S.permitStatus = "all";
      S.permitDept = "all";
      render();
      return;
    }
    if (action === "select-inspection") {
      S.inspectionId = target.dataset.inspection;
      render();
      return;
    }
    if (action === "schedule-inspection") {
      const permitSelect = document.getElementById("inspection-permit");
      const type = document.getElementById("inspection-type");
      const date = document.getElementById("inspection-date");
      const result = Store.scheduleInspection(permitSelect ? permitSelect.value : "", type ? type.value : "", date ? date.value : "");
      if (!result.ok) UI.toast(result.message, "error");
      else UI.toast("Synthetic inspection scheduled.");
      return;
    }
    if (action === "complete-inspection") {
      const notes = document.getElementById("inspection-notes");
      const result = Store.completeInspection(target.dataset.inspection, target.dataset.result, notes ? notes.value : "");
      if (!result.ok) UI.toast(result.message, "error");
      else UI.toast(`Inspection recorded as ${target.dataset.result}.`);
      return;
    }
    if (action === "calculate-sim") {
      calculateSim();
      return;
    }
    if (action === "select-workflow") {
      Store.selectWorkflow(target.dataset.workflow);
      S.wfNode = "";
      stopWorkflowSim();
      render();
      return;
    }
    if (action === "add-node") {
      addWorkflowNode();
      return;
    }
    if (action === "delete-node") {
      deleteWorkflowNode();
      return;
    }
    if (action === "validate-workflow") {
      showWorkflowValidation();
      return;
    }
    if (action === "run-workflow") {
      runWorkflow();
      return;
    }
    if (action === "stop-workflow") {
      stopWorkflowSim();
      render();
      return;
    }
    if (action === "reset-workflow") {
      resetWorkflow();
      return;
    }
    if (action === "connect-node") {
      connectWorkflowNodes();
      return;
    }
    if (action === "wf-select-node") {
      S.wfNode = target.dataset.node;
      render();
      return;
    }
    if (action === "wf-zoom") {
      S.wfScale = Math.min(1.6, Math.max(0.6, (S.wfScale || 1) + Number(target.dataset.delta)));
      render();
      return;
    }
    if (action === "reset-demo") {
      UI.modal({
        title: "Reset demonstration data?",
        subtitle: "This clears every synthetic change in this browser.",
        body: `<p class="small">Applications, findings, corrections, inspections, service requests, workflow edits, and role state return to the original synthetic seed. This cannot be undone.</p>`,
        footer: `<button type="button" class="button button-secondary" data-modal-close>Cancel</button><button type="button" class="button button-danger" data-action="submit-reset">Reset demonstration</button>`,
      });
      return;
    }
    if (action === "submit-reset") {
      Store.reset();
      stopReview();
      stopWorkflowSim();
      UI.closeModal();
      S.role = "";
      S.route = "";
      S.param = "";
      S.tab = "overview";
      S.focusFindingId = "";
      S.docPage = 1;
      S.docVersion = null;
      S.docZoom = 1;
      S.permitQuery = "";
      S.permitStatus = "all";
      S.permitDept = "all";
      S.simResult = null;
      S.wfNode = "";
      location.hash = "#/";
      UI.toast("Demonstration reset to synthetic seed data.");
      render();
      return;
    }
  }

  function openFindingModal(findingId, disposition) {
    const label = disposition === "dismissed" ? "Reason for dismissal" : "Describe the modification";
    UI.modal({
      title: disposition === "dismissed" ? "Dismiss this finding" : "Modify this finding",
      subtitle: "Your note is stored as the human reviewer's rationale.",
      body: `<div class="field"><label for="finding-note">${label}</label><textarea class="textarea" id="finding-note" rows="3" placeholder="Explain the evidence you considered."></textarea></div><p class="small muted">Dismissing a finding does not delete the underlying synthetic evidence.</p>`,
      footer: `<button type="button" class="button button-secondary" data-modal-close>Cancel</button><button type="button" class="button button-primary" data-action="submit-finding" data-finding="${findingId}" data-disposition="${disposition}">Save disposition</button>`,
    });
  }

  function runReviewFlow(permitId) {
    if (!permitId || S.reviewing) return;
    stopReview();
    S.reviewing = true;
    S.reviewStage = 0;
    render();
    reviewTimer = setInterval(() => {
      S.reviewStage += 1;
      if (S.reviewStage >= REVIEW_STAGES.length) {
        clearInterval(reviewTimer);
        reviewTimer = null;
        S.reviewing = false;
        S.reviewStage = 0;
        const result = Store.runReview(permitId);
        if (!result.ok) UI.toast(result.message, "error");
        else UI.toast("Simulated review complete. Findings are recommendations only.");
        render();
      } else {
        render();
      }
    }, 450);
  }

  /* ---------------- Workflow helpers ---------------- */

  function currentWorkflow() {
    const state = Store.get();
    return state.workflows.find((w) => w.id === state.activeWorkflowId) || state.workflows[0];
  }

  function addWorkflowNode() {
    const workflow = currentWorkflow();
    const node = {
      id: `n_${Math.random().toString(36).slice(2, 7)}`,
      type: "task",
      label: "New review step",
      x: 60 + Math.round((workflow.nodes.length % 4) * 190),
      y: 420,
      config: {},
    };
    workflow.nodes.push(node);
    S.wfNode = node.id;
    Store.saveWorkflow(workflow);
    UI.toast("Task added. Drag it into place and save its properties.");
  }

  function deleteWorkflowNode() {
    const workflow = currentWorkflow();
    const node = workflow.nodes.find((candidate) => candidate.id === S.wfNode);
    if (!node) return;
    workflow.nodes = workflow.nodes.filter((candidate) => candidate.id !== node.id);
    workflow.edges = workflow.edges.filter(([from, to]) => from !== node.id && to !== node.id);
    S.wfNode = workflow.nodes[0] ? workflow.nodes[0].id : "";
    Store.saveWorkflow(workflow);
    UI.toast("Node deleted from the synthetic workflow.");
  }

  function connectWorkflowNodes() {
    const workflow = currentWorkflow();
    const targetSelect = document.getElementById("wf-connect-target");
    if (!targetSelect || !S.wfNode) return;
    const to = targetSelect.value;
    if (!to || to === S.wfNode) return;
    if (workflow.edges.some(([from, edgeTo]) => from === S.wfNode && edgeTo === to)) {
      UI.toast("That connection already exists.", "error");
      return;
    }
    workflow.edges.push([S.wfNode, to]);
    Store.saveWorkflow(workflow);
    UI.toast("Connection added.");
  }

  function resetWorkflow() {
    const workflow = currentWorkflow();
    const template = D.WORKFLOW_TEMPLATES.find((candidate) => candidate.id === workflow.id);
    if (!template) return;
    workflow.nodes = D.clone(template.nodes);
    workflow.edges = D.clone(template.edges);
    S.wfNode = "";
    stopWorkflowSim();
    Store.saveWorkflow(workflow);
    UI.toast("Workflow reset to its synthetic template.");
  }

  function showWorkflowValidation() {
    const workflow = currentWorkflow();
    const checks = validateWorkflow(workflow);
    const failed = checks.filter((check) => !check.ok).length;
    UI.modal({
      title: failed ? "Workflow validation failed" : "Workflow validated",
      subtitle: "Local structural checks, not a production workflow engine.",
      body: `<div class="stack-sm">${checks.map((check) => `<div class="check-row">${check.ok ? UI.icon("checkCircle") : UI.icon("alert")}<span>${esc(check.text)}</span></div>`).join("")}</div>`,
      footer: `<button type="button" class="button button-secondary" data-modal-close>Close</button>`,
    });
  }

  /* ---------------- Forms and changes ---------------- */

  function onSubmit(event) {
    if (event.target.id === "apply-form") {
      event.preventDefault();
      const address = document.getElementById("apply-address");
      const description = document.getElementById("apply-description");
      const type = document.getElementById("apply-type");
      const valuation = document.getElementById("apply-valuation");
      if (!address.value.trim() || !description.value.trim()) {
        UI.toast("Add an address and description.", "error");
        return;
      }
      const result = Store.createApplication({
        address: address.value.trim(),
        description: description.value.trim(),
        type: type.value,
        valuation: valuation.value,
      });
      if (!result.ok) {
        UI.toast(result.message || "Could not create the application.", "error");
        return;
      }
      UI.toast("Synthetic application created. A fictional plan set is attached.");
      go(permitHash(result.permitId, "overview"));
      return;
    }
    if (event.target.id === "permit-filter-form") {
      event.preventDefault();
      S.permitQuery = document.getElementById("permit-search").value;
      S.permitStatus = document.getElementById("permit-status").value;
      S.permitDept = document.getElementById("permit-dept").value;
      render();
      return;
    }
    if (event.target.id === "request-form") {
      event.preventDefault();
      const address = document.getElementById("request-address");
      const description = document.getElementById("request-description");
      if (!address.value.trim() || !description.value.trim()) {
        UI.toast("Add a location and description.", "error");
        return;
      }
      Store.createRequest({
        category: document.getElementById("request-category").value,
        address: address.value.trim(),
        description: description.value.trim(),
      });
      UI.toast("Synthetic 311 request submitted.");
      render();
      return;
    }
    if (event.target.id === "wf-inspector-form") {
      event.preventDefault();
      saveNode();
    }
  }

  function onChange(event) {
    const filter = event.target.dataset.analyticsFilter;
    if (filter) {
      S.analytics[filter] = event.target.value;
      render();
      return;
    }
    const checklist = event.target.dataset.checklist;
    if (checklist) {
      Store.toggleChecklist(checklist, Number(event.target.dataset.index));
    }
  }

  function onKeydown(event) {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches("tr[data-action], .application-row[data-action]")) {
      event.preventDefault();
      event.target.click();
    }
    if (event.key === "Escape") {
      UI.closeModal();
    }
  }

  function init() {
    readRoute();
    render();
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    document.addEventListener("change", onChange);
    document.addEventListener("keydown", onKeydown);
    window.addEventListener("hashchange", () => {
      const previousPermit = S.param;
      stopReview();
      stopWorkflowSim();
      readRoute();
      if (S.param && S.param !== previousPermit) {
        S.docPage = 1;
        S.docVersion = null;
        S.focusFindingId = "";
      }
      render();
    });
    Store.subscribe(() => {
      if (S.role) render();
    });
    const menu = document.getElementById("sidebar-toggle");
    if (menu) {
      menu.addEventListener("click", () => {
        const sidebar = document.getElementById("demo-sidebar");
        const open = sidebar.classList.toggle("open");
        menu.setAttribute("aria-expanded", String(open));
        const scrim = document.getElementById("sidebar-scrim");
        if (scrim) scrim.hidden = !open;
      });
    }
    const scrim = document.getElementById("sidebar-scrim");
    if (scrim) {
      scrim.addEventListener("click", () => {
        document.getElementById("demo-sidebar").classList.remove("open");
        document.getElementById("sidebar-toggle").setAttribute("aria-expanded", "false");
        scrim.hidden = true;
      });
    }
  }

  init();
})();
