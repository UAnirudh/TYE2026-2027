# Phase 2 UI/UX audit

**Captured: 2026-12-07.** Heuristic review of the component tree and routes. **No browser, screenshot, keyboard, screen
reader, contrast, zoom, or responsive testing was performed for this document.** Visual quality claims are therefore
limited to what the code specifies; accessibility conformance is unknown.

---

## 1. What is working well

- **Semantic tokens.** Colours, radii, shadows, and type scale are defined once in CSS variables and mapped through
  Tailwind. New surfaces inherit the identity instead of inventing hex values.
- **Consistent shell.** The sidebar (248/64 px), 60 px header, breadcrumbs, command palette, notifications, assistant
  drawer, and user menu give the staff surface a coherent frame.
- **Density where it matters.** Dashboard tables use compact rows, tabular numerals, and right-aligned counts. Status is
  shown with text plus tone, not colour alone.
- **Honest labels.** Demo data, integration states, and roadmap modules are labelled in the interface rather than implied.
- **Marketing identity.** The public site uses the same type and colour language with more generous spacing and a
  non-submitting demo form that says so.
- **Focus and motion basics.** `:focus-visible` rings are defined globally; `prefers-reduced-motion` collapses animation.

---

## 2. Information architecture vs the Phase 2 target

Current sidebar groups: **Workspace** (Overview, My work, Permits, AI review, Inspections, Applicants, Inbox),
**Intelligence** (Knowledge, Workflows, Analytics, Agents, Evaluations), **Administration** (Departments, Permit types,
Forms, Regulations, Integrations, Audit, Settings).

Phase 2 calls for: **Workspace** (Overview, My Work, Inbox, Search), **Services** (Permits, Inspections, Business
Licensing, 311, Public Records), **Intelligence** (AI Review, Regulation Explorer, Property Intelligence, Analytics,
Forecasting, Evaluation), **Automation** (Workflows, Forms, Rules, Agents, Integrations), **Administration** (Departments,
Users & Roles, Audit, AI Governance, Security, Settings).

**Gap:** there is no Services group and no Search item (search lives in the header). Workflows/Forms/Integrations are in
the wrong group for the target model; Regulations sits under Administration rather than Intelligence. Several target
items have no route. Restructuring is cheap but should happen only when the routes exist, so the sidebar never advertises
a dead end.

---

## 3. Screen-level observations

### Dashboard

- Strong: computed KPIs with definitions, comparison language, sparklines, priority queue, AI attention, audit activity.
- Weak: only the median KPI has a real previous-period comparison; the other cards show operational subtotals instead.
  That is honest but makes the "comparison against previous period" requirement incomplete.
- Weak: chart colours are literal hex values, not tokens; a dark theme would not adapt.
- Missing: loading skeleton, error state, empty state for a brand-new tenant (counts show zeros but the layout assumes
  data), and an accessible table fallback for the chart series.

### Permit list (in progress)

Not present at capture. The query layer supports server-side search, filters, saved-view predicates, pagination, and
sorting. The UI must still deliver sticky headers, density control, column visibility/resizing, accessible sorting,
row selection with bulk actions, preserved filters on return, and a clear empty state. These are table-stakes for the
"professional operational table" goal and should be verified at 360 px width (horizontal scroll inside the table only).

### Permit detail and review workbench (in progress)

Not present at capture. This is the flagship surface. Design risks to avoid when it lands:

- A three-panel layout that collapses badly below 1280 px; define tablet/mobile fallbacks (tabs or stacked panels).
- Highlight boxes that ignore page rotation/zoom; coordinates must be normalized and transformed once, with tests.
- Finding cards that show a citation but no "checks not performed" context, which overstates coverage.
- A PDF canvas with no keyboard page navigation or text alternative.
- Side panels that resize but do not persist or respect reduced motion.

### Knowledge / regulations

- Strong: search, source status, sections, rule library, explicit fictional-source notice.
- Weak: three-column exploration and dependency graph do not exist; the page is a list with expandable text. Version
  comparison is absent. The distinction between official text, staff interpretation, and AI explanation is not yet
  modelled structurally, only by labels.

### Workflows

- Strong: real canvas, palette, configuration panel, validation panel, test output, publish guard.
- Risks: React Flow is mouse-centric by default; keyboard node creation/connection needs explicit support. Canvas node
  labels at low zoom, focus order, and screen-reader description are unverified. Destructive publish needs a clear
  confirmation with the version number.

### Admin and settings

- Strong: read-only clarity, integration honesty, audit chain banner, role matrix.
- Weak: everything is read-only, so the surface looks like a dashboard rather than an administration console. No
  invitation flow, no editable forms/rules, no AI governance controls, no security centre. Users will ask "where do I
  change this?" and the answer is "the seed".

### Marketing

- Strong: original copy, no fake proof, clear product illustration, roadmap labels.
- Weak: no product screenshots from the real app, no pricing/pilot page, no integration/developer pages, no resources,
  no lead capture. The current hero reflects Phase 1 positioning, not "intelligence infrastructure for modern government".

### Applicant portal (in progress)

Not present. The portal is where accessibility matters most: mobile-first, 16 px body, 44 px targets, plain language,
autosave, resumable uploads, per-file progress, explicit required/optional documents, and a precheck that never blocks
submission. These requirements are easy to state and easy to miss in implementation.

---

## 4. Design-system gaps

| Gap | Impact |
| --- | --- |
| No dark theme or theme switch | Phase 2 explicitly asks for a carefully designed dark theme; tokens exist but chart literals and some surfaces are hard-coded |
| No toast system | Actions rely on page refreshes or inline messages; no consistent success/error feedback |
| No progress/job component | Long-running document/review jobs have no stage indicator, cancel, or retry UI |
| No data-table primitive | Each table is hand-built; sticky headers, density, resizing, and saved column state will be reinvented |
| No empty/error/loading route files | No `loading.tsx`, `error.tsx`, or `global-error.tsx` anywhere in the app |
| No pagination component | Admin pages and dashboard lists use ad-hoc links |
| No stepper/wizard primitive | The applicant wizard and onboarding wizard will duplicate logic |
| No file-upload primitive | Progress, validation, and retry are unimplemented |
| No date picker/calendar | Inspections scheduling and filters will need one |
| No accessible chart wrapper | Recharts output has no table alternative by default |

---

## 5. Accessibility risk register

No conformance claim is made. The following are the highest-risk areas and should be tested with axe plus manual
keyboard and screen-reader passes.

| Risk | Where | Why it matters |
| --- | --- | --- |
| Custom dialog without focus trap | Assistant drawer, notification popover | Focus can escape behind the overlay; Escape handling is partial |
| Command palette | Header | Radix Dialog provides focus management, but result list keyboard semantics and live announcements need testing |
| React Flow canvas | Workflow builder | Node graph is not keyboard-operable by default; no text alternative for structure |
| PDF canvas + overlays | Review workbench (planned) | Drawing content and evidence highlights need a text alternative and keyboard page controls |
| Status by colour | Badges | Text labels exist, which is good; verify contrast for all tones and disabled states |
| Small text | 2xs (11 px) metadata | Dense but potentially hard to read; check contrast and zoom/reflow at 200% |
| Tables | Dashboard/admin | Sticky headers and sort controls need `aria-sort`; horizontal scroll containers need labels |
| Form errors | Login, future wizard | Login uses a generic alert; field-level `aria-describedby`/`aria-invalid` needs review |
| Motion | Drawer/overlay animations | Reduced-motion collapses durations globally, good; verify no essential information depends on animation |
| Language | Whole app | English only; no `lang` switching, no Spanish strings, no translated legal notices |

Contrast of the token palette is plausible (dark ink on light surfaces, dark brown warning on pale amber), but **must be
measured**, especially brand blue on brand-soft and subtle text on surface-2.

---

## 6. Responsive and content risks

- Staff tables overflow horizontally inside their container, which is acceptable; the page itself must not overflow.
  No 360/768/1024 verification exists.
- The three-panel workbench has no defined tablet layout; plan a two-panel mode with a finding drawer, and a stacked
  mobile read-only mode.
- Marketing sections are responsive by construction (grid + breakpoints), but long headings and the dashboard preview
  may overflow at 360 px; test.
- Terminology alternates between "permit", "application", "record", and "case". Standardize: an **application** becomes
  a **permit** at issuance; use those words consistently in navigation, status labels, and empty states.
- Applicant-facing copy must avoid "disposition", "supersede", "rule key", and internal status codes.
- Empty states should say what to do next, not only "no data".

---

## 7. Prioritized UX work

| Priority | Change | Reason |
| --- | --- | --- |
| P0 | Ship permit table/detail and portal with mobile-first applicant flows | Core product |
| P0 | Add `loading.tsx`/`error.tsx` for staff and portal segments; add skeletons | Perceived reliability and error recovery |
| P0 | Build data-table, wizard/stepper, upload, toast, and progress primitives | Prevents divergent one-off implementations |
| P0 | Keyboard and axe pass on shell, dialogs, forms, tables; fix focus traps and Escape | Government accessibility baseline |
| P1 | Restructure sidebar when Services routes exist; add Search entry | Matches target IA without dead links |
| P1 | Tokenize chart colours; add dark theme and a switch with persistence | Phase 2 requirement; reduces hard-coded colour debt |
| P1 | Add the AI coverage matrix and "checks not performed" panel to the workbench and report export | Trust differentiator |
| P1 | Replace read-only admin pages with editable, audited forms where APIs exist | Admin console, not a report |
| P2 | Revision comparison UI with synchronized scroll/zoom and a change list | Flagship capability |
| P2 | Onboarding wizard with progress, validation, and draft-only proposals | Commercial onboarding |
| P2 | i18n framework and Spanish catalogue; label machine translation | Accessibility and equity |
| P3 | Guided demo tour and scenario switcher | Sales enablement |

---

## 8. Verdict

The visual foundation is coherent and restrained — closer to enterprise software than a generic AI dashboard — but the
product's most important surfaces are not yet present, and accessibility is asserted by intent rather than evidence.
Before a pilot, the interface must be exercised at 360/768/1024/1440 px, with a keyboard and a screen reader, and the
workbench must prove that a reviewer can go from finding to evidence to decision without ambiguity.
