import { all, count, nowIso, one, run, tx, uid } from "@civiclayer/database";
import { DEMO_MUNICIPALITY_ID, DEMO_STATE, SEED_ADDRESSES, SEED_STAFF } from "./catalog";
import { classifyServiceRequest } from "../service-request-catalog";

/**
 * Synthetic 311 data for the fictional City of Cedarbrook.
 *
 * Deterministic (fixed seed) and idempotent: if any service request already
 * exists for the tenant, it does nothing. Clearly fictional.
 */

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = mulberry32(311_2026);
const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

const DESCRIPTIONS: Record<string, string[]> = {
  pothole: [
    "A deep pothole has opened in the westbound lane just past the crosswalk. Cars are swerving into the bike lane to avoid it.",
    "The pavement at the end of my driveway is crumbling into a hole about two feet wide. It fills with water when it rains.",
    "There is a sunken utility patch in the middle of the block that is hard to see at night.",
  ],
  streetlight: [
    "The streetlight on the corner has been dark for about a week. The sidewalk is very dark and children walk to school here in the morning.",
    "One of the pedestrian signal lights is not working, so people are crossing against traffic.",
    "The lamp outside the park entrance flickers constantly after sunset.",
  ],
  sidewalk: [
    "A sidewalk panel is lifted about three inches and is a serious trip hazard, especially for wheelchair users.",
    "Construction material is blocking the curb ramp at the corner, so there is no accessible route.",
  ],
  graffiti: [
    "Large spray-painted tags cover the utility box and the side of the restroom building.",
    "Someone painted graffiti on the retaining wall along the trail.",
  ],
  illegal_dumping: [
    "A mattress and several bags of household trash have been left in the alley behind the shops.",
    "Construction debris is piled at the trailhead and has been there for over a week.",
  ],
  park_maintenance: [
    "One of the swings at the playground is broken and hanging by a single chain.",
    "A picnic table in the north shelter has a cracked top with splinters.",
  ],
  tree_hazard: [
    "A large branch is hanging low over the roadway and looks like it could fall.",
    "A street tree is leaning toward the sidewalk and the root plate looks lifted.",
  ],
  other: [
    "An abandoned shopping cart has been left in the planting strip for several days.",
    "A public bench near the bus stop is missing slats.",
  ],
};

const STATUS_PLAN: [string, number][] = [
  ["submitted", 9],
  ["triaged", 6],
  ["assigned", 8],
  ["in_progress", 7],
  ["resolved", 7],
  ["closed", 5],
  ["rejected", 3],
];

const CATEGORY_PLAN: string[] = [
  "pothole",
  "streetlight",
  "sidewalk",
  "graffiti",
  "illegal_dumping",
  "park_maintenance",
  "tree_hazard",
  "other",
  "pothole",
  "streetlight",
  "sidewalk",
  "illegal_dumping",
];

const REPORTERS = [
  { name: "Avery Morgan", email: "avery.morgan@example.com", phone: "206-555-0142" },
  { name: "Sam Rivera", email: "sam.rivera@example.com", phone: "206-555-0177" },
  { name: "Casey Lin", email: "casey.lin@example.com", phone: null },
  { name: "Devon Park", email: "devon.park@example.com", phone: "206-555-0193" },
  { name: "Riley Chen", email: "riley.chen@example.com", phone: null },
  { name: "Morgan Blake", email: "morgan.blake@example.com", phone: "206-555-0128" },
];

export function seedServiceRequests(): number {
  const existing = count("SELECT COUNT(*) AS c FROM service_requests WHERE municipality_id = ?", [DEMO_MUNICIPALITY_ID]);
  if (existing > 0) return existing;

  const departments = all<{ id: string; code: string }>(
    "SELECT id, code FROM departments WHERE municipality_id = ?",
    [DEMO_MUNICIPALITY_ID],
  );
  const departmentByCode = new Map(departments.map((department) => [department.code, department.id]));
  const fieldStaff = SEED_STAFF.filter((member) => ["permit_technician", "inspector", "department_manager"].includes(member.role));
  const now = nowIso();

  let index = 0;
  const created: { id: string; reference: string; category: string; createdAt: string }[] = [];

  tx(() => {
    for (const [status, repeats] of STATUS_PLAN) {
      for (let instance = 0; instance < repeats; instance += 1) {
        index += 1;
        const category = CATEGORY_PLAN[(index * 5 + instance) % CATEGORY_PLAN.length];
        const description = DESCRIPTIONS[category][index % DESCRIPTIONS[category].length];
        const address = SEED_ADDRESSES[(index * 3) % SEED_ADDRESSES.length];
        const ageDays =
          status === "submitted" ? 1 + (index % 5) : status === "closed" || status === "resolved" ? 32 + (index % 35) : 5 + (index % 24);
        const createdAt = daysAgo(ageDays);
        const updatedAt = daysAgo(Math.max(0.2, ageDays - (status === "submitted" ? 0 : 2)));
        const classification = classifyServiceRequest(description, category, true);
        const departmentId = departmentByCode.get(classification.departmentCode) ?? departmentByCode.get("PW") ?? null;
        const anonymous = index % 11 === 0;
        const reporter = REPORTERS[index % REPORTERS.length];
        const priority = index % 13 === 0 ? "urgent" : index % 5 === 0 ? "high" : index % 7 === 0 ? "low" : "normal";
        const assignee = status === "submitted" || status === "triaged" || status === "rejected" ? null : pick(fieldStaff).id;
        const id = uid("sr");
        const reference = `SR-2026-${String(1000 + index)}`;
        const resolved = status === "resolved" || status === "closed";
        const resolutionNote = resolved
          ? category === "pothole"
            ? "Crew patched the pavement and checked the adjacent utility cut."
            : category === "streetlight"
              ? "Replaced the failed lamp head and verified the photocell."
              : category === "graffiti"
                ? "Removed the graffiti and applied an anti-graffiti coating."
                : category === "tree_hazard"
                  ? "Urban forestry removed the hazardous limb and inspected the tree."
                  : "Work completed by the assigned crew. Closing the request."
          : status === "rejected"
            ? "This location is on private property and is outside the city's maintenance responsibility."
            : null;

        run(
          `INSERT INTO service_requests (id, municipality_id, reference, category, description, address_line1, city, state, postal_code,
            latitude, longitude, status, priority, department_id, assigned_to, reporter_name, reporter_email, reporter_phone,
            is_anonymous, ai_category, ai_confidence_label, ai_summary, duplicate_of, resolution_note, created_at, updated_at, closed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
          [
            id,
            DEMO_MUNICIPALITY_ID,
            reference,
            category,
            description,
            address.line1,
            address.city,
            DEMO_STATE,
            address.postal,
            address.lat,
            address.lng,
            status,
            priority,
            departmentId,
            assignee,
            anonymous ? null : reporter.name,
            anonymous ? null : reporter.email,
            anonymous ? null : reporter.phone,
            anonymous ? 1 : 0,
            classification.category,
            classification.confidence,
            classification.summary,
            resolutionNote,
            createdAt,
            updatedAt,
            resolved ? updatedAt : null,
          ],
        );

        run(
          `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
           VALUES (?, ?, NULL, 'Resident', 'submitted', 'public', ?, ?)`,
          [
            uid("sre"),
            id,
            `Request received as ${classification.category.replace(/_/g, " ")}. A staff member will review it. This is not an emergency service.`,
            createdAt,
          ],
        );

        if (status !== "submitted") {
          run(
            `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
             VALUES (?, ?, ?, 'Permit technician', 'triage', 'internal', ?, ?)`,
            [uid("sre"), id, "user_tech", "Triaged at intake. Category and routing confirmed; priority set for the crew queue.", daysAgo(ageDays - 0.5)],
          );
          run(
            `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
             VALUES (?, ?, ?, 'City of Cedarbrook', 'status_change', 'public', ?, ?)`,
            [uid("sre"), id, "user_tech", "Triaged. The request has been routed to the responsible crew.", daysAgo(ageDays - 0.6)],
          );
        }
        if (assignee) {
          run(
            `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
             VALUES (?, ?, ?, 'City of Cedarbrook', 'status_change', 'public', ?, ?)`,
            [uid("sre"), id, "user_tech", "Assigned to a field crew.", daysAgo(Math.max(0.2, ageDays - 1))],
          );
        }
        if (status === "in_progress" || resolved) {
          run(
            `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
             VALUES (?, ?, ?, 'City of Cedarbrook', 'status_change', 'public', ?, ?)`,
            [uid("sre"), id, assignee, "Crew work has started.", daysAgo(Math.max(0.1, ageDays - 2))],
          );
        }
        if (resolutionNote) {
          run(
            `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
             VALUES (?, ?, ?, 'City of Cedarbrook', 'status_change', 'public', ?, ?)`,
            [uid("sre"), id, assignee, resolutionNote, updatedAt],
          );
        }
        if (status === "rejected") {
          run(
            `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
             VALUES (?, ?, ?, 'City of Cedarbrook', 'status_change', 'public', ?, ?)`,
            [uid("sre"), id, "user_manager", resolutionNote as string, updatedAt],
          );
        }

        created.push({ id, reference, category, createdAt });
      }
    }

    // Deliberate duplicate pair so the suggestion path is visible in the demo.
    const first = created[0];
    const duplicate = created.find((row, rowIndex) => rowIndex > 5 && row.category === first.category);
    if (first && duplicate) {
      run("UPDATE service_requests SET duplicate_of = ? WHERE id = ?", [first.id, duplicate.id]);
      run(
        `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
         VALUES (?, ?, NULL, 'CivicLayer', 'duplicate_suggestion', 'internal', ?, ?)`,
        [
          uid("sre"),
          duplicate.id,
          `Possible duplicate of ${first.reference}. Suggested by rule-based matching; not confirmed by staff.`,
          now,
        ],
      );
    }
  });

  return created.length;
}

/** Backfill demo requests into an already-seeded database. */
export function ensureServiceRequestsSeeded(): void {
  const municipality = one<{ id: string }>("SELECT id FROM municipalities WHERE id = ?", [DEMO_MUNICIPALITY_ID]);
  if (!municipality) return;
  seedServiceRequests();
}
