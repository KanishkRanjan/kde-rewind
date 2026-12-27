const start = "2026-01-01";
function throughToday() {
  const date = new Date().toISOString().slice(0, 10);
  return date > "2026-12-31" ? "2026-12-31" : date;
}

// Keep the upstream response private. Only aggregate counts leave this function.
async function read(url, signal) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "KDE-Rewind/1.0" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]),
    redirect: "error",
  });
  if (response.status === 404 || response.status === 400) throw new Error("account");
  if (!response.ok) throw new Error("unavailable");
  return response.json();
}

function tally() {
  const cutoff = throughToday();
  const dates = new Set();
  const items = new Set();
  const months = Array(12).fill(0);
  const counts = {};
  function add(kind, item, timestamp) {
    const date = new Date(timestamp).toISOString().slice(0, 10);
    if (date < start || date > cutoff) return;
    dates.add(date);
    items.add(item);
    months[Number(date.slice(5, 7)) - 1]++;
    counts[kind] = (counts[kind] ?? 0) + 1;
  }
  return {
    add,
    result: complete => ({ counts, months, days: dates.size, dates: [...dates], items: items.size, cutoff, complete }),
  };
}

async function discuss(username, signal) {
  const stats = tally();
  const seen = new Set();
  const params = new URLSearchParams({ username, filter: "4,5" });
  let offset = 0;
  for (let page = 0; page < 40; page++) {
    params.set("offset", offset);
    const { user_actions: actions } = await read("https://discuss.kde.org/user_actions.json?" + params, signal);
    if (!actions.length) return stats.result(true);
    for (const action of actions) {
      if (action.deleted || action.hidden || (action.action_type === 5 && action.post_type !== 1)) continue;
      const key = action.action_type === 4 ? "topic-" + action.topic_id : action.post_id;
      if (seen.has(key)) continue;
      if (action.acting_username?.toLowerCase() !== username.toLowerCase()) continue;
      if (![4, 5].includes(action.action_type)) continue;
      seen.add(key);
      stats.add(action.action_type === 4 ? "topics" : "replies", action.topic_id, action.created_at);
    }
    if (actions.at(-1).created_at.slice(0, 10) < start) return stats.result(true);
    offset += actions.length;
  }
  return stats.result(false);
}

const fields = ["commenter", "reporter", "bug_status", "resolution", "component",
  "product", "priority", "bug_severity", "keywords", "assigned_to", "version"];
const bugs = "https://bugs.kde.org/rest/bug";

async function triage(email, signal) {
  const stats = tally();
  // Search by participant, then attribute each change to its actual actor and date.
  const query = new URLSearchParams({
    j_top: "AND", f1: "OP", j1: "OR", include_fields: "id", limit: "201", order: "changeddate DESC",
  });
  fields.forEach((field, index) => {
    const i = index + 2;
    query.set("f" + i, field);
    query.set("o" + i, ["commenter", "reporter"].includes(field) ? "equals" : "changedby");
    query.set("v" + i, email);
  });
  const end = fields.length + 2;
  query.set("f" + end, "CP");
  query.set("f" + (end + 1), "delta_ts");
  query.set("o" + (end + 1), "greaterthaneq");
  query.set("v" + (end + 1), start);
  const { bugs: reports } = await read(bugs + "?" + query, signal);
  const ids = reports.slice(0, 200).map(report => report.id);
  for (let i = 0; i < ids.length; i += 25) {
    const [first, ...rest] = ids.slice(i, i + 25);
    const base = bugs + "/" + first;
    const more = new URLSearchParams(rest.map(id => ["ids", id]));
    const [history, comments] = await Promise.all([
      read(base + "/history?" + more, signal),
      read(base + "/comment?include_fields=creator,creation_time,id&" + more, signal),
    ]);
    if (history.bugs.length !== rest.length + 1) throw new Error("incomplete");
    for (const bug of history.bugs) {
      for (const entry of bug.history) {
        if (entry.who?.toLowerCase() !== email) continue;
        const changed = entry.changes.map(change => change.field_name);
        if (changed.some(field => fields.includes(field) || field === "status" || field === "severity")) {
          stats.add("updates", bug.id, entry.when);
        }
      }
      comments.bugs[bug.id].comments.forEach((comment, index) => {
        if (comment.creator?.toLowerCase() === email) {
          stats.add(index === 0 ? "filed" : "comments", bug.id, comment.creation_time);
        }
      });
    }
  }
  return stats.result(reports.length <= 200);
}

export async function POST(request) {
  const reply = (value, status = 200) => Response.json(value, {
    status, headers: { "Cache-Control": "no-store" },
  });
  const body = await request.json().catch(() => null);
  const user = typeof body?.user === "string" ? body.user.trim() : "";
  const forum = body?.focus === "discuss";
  const valid = forum ? /^[A-Za-z0-9_.-]{1,80}$/.test(user) :
    body?.focus === "triage" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user) && user.length <= 254;
  if (!valid) return reply({ error: "account" }, 400);
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(48000)]);
  try {
    const data = await (forum ? discuss(user, signal) : triage(user.toLowerCase(), signal));
    if (body.dates !== true) delete data.dates;
    return reply(data);
  } catch (error) {
    return error.message === "account" ? reply({ error: "account" }, 404) :
      reply({ error: "unavailable" }, 502);
  }
}
