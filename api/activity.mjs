import { readFile } from "node:fs/promises";

// Anonymous Invent reads only. Return counts, never event payloads or profile details.
const invent = "https://invent.kde.org";
const start = "2026-01-01";
const day = 86400000;
const loginPattern = /^[a-z0-9_][a-z0-9_.-]{0,254}$/i;
const utc = date => new Date(date).toISOString().slice(0, 10);
let snapshot;

async function mergeIndex() {
  if (!snapshot) {
    const source = await readFile(new URL("../snapshot.js", import.meta.url), "utf8");
    const { cutoff, merges } = JSON.parse(source.slice(source.indexOf("{"), source.lastIndexOf("}") + 1));
    const byAuthor = new Map();
    for (const [, , , date, login] of merges) {
      if (!login) continue;
      const key = login.toLowerCase();
      if (!byAuthor.has(key)) byAuthor.set(key, new Set());
      byAuthor.get(key).add(date);
    }
    snapshot = { cutoff, byAuthor };
  }
  return snapshot;
}

const activityTypes = {
  Project: new Set(["pushed", "pushed to", "pushed new"]),
  MergeRequest: new Set(["created", "opened", "closed", "reopened", "merged", "approved"]),
  Issue: new Set(["created", "opened", "closed", "reopened"]),
  WorkItem: new Set(["created", "opened", "closed", "reopened"]),
  Note: new Set(["commented", "commented on"]),
  DiscussionNote: new Set(["commented", "commented on"]),
};

async function read(path, deadline) {
  const response = await fetch(invent + path, {
    headers: { Accept: "application/json", "User-Agent": "KDE-Rewind/1.0" },
    redirect: "error",
    signal: AbortSignal.any([deadline, AbortSignal.timeout(6000)]),
  });
  if (!response.ok) throw Error("Invent returned " + response.status);
  return { data: await response.json(), headers: response.headers };
}

function activityDay(event, login) {
  const action = event.action_name ?? event.action;
  const type = event.target_type ?? event.target?.type;
  const author = event.author_username ?? event.author?.username;
  if (author?.toLowerCase() !== login || event.imported || event.note?.system) return;
  if (!activityTypes[type]?.has(action)) return;
  const time = Date.parse(event.created_at);
  if (Number.isFinite(time)) return utc(time);
}

async function profileActivity(login, through, mergeDays) {
  const deadline = AbortSignal.timeout(45000);
  const [{ data: users }, { data: calendar }] = await Promise.all([
    read("/api/v4/users?username=" + encodeURIComponent(login), deadline),
    read("/users/" + encodeURIComponent(login) + "/calendar.json", deadline).catch(() => ({ data: null })),
  ]);
  const user = users.find(person => person.username.toLowerCase() === login);
  if (!user) return null;

  const dates = new Set(mergeDays);
  const add = events => {
    for (const event of events) {
      const date = activityDay(event, login);
      if (date >= start && date <= through) dates.add(date);
    }
  };
  const oldestCalendarDay = new Date();
  oldestCalendarDay.setUTCFullYear(oldestCalendarDay.getUTCFullYear() - 1);
  const calendarCoversYear = calendar !== null && utc(oldestCalendarDay) < start;
  // The public calendar covers approvals and inline reviews. The REST feed
  // supplies a lower bound if the calendar no longer covers the whole window.
  if (!calendarCoversYear) try {
    const params = new URLSearchParams({
      after: "2025-12-30", before: utc(Date.parse(through) + 2 * day), per_page: "100",
    });
    for (let page = 1; ; page++) {
      params.set("page", String(page));
      const { data, headers } = await read("/api/v4/users/" + user.id + "/events?" + params, deadline);
      add(data);
      if (!headers.get("link")?.includes('rel="next"') && !headers.get("x-next-page")) break;
    }
  } catch {
    // Return whatever is verifiable so far.
  }

  // Calendar keys are in the profile's timezone. Read adjacent days too,
  // and use each event's timestamp for the final UTC day.
  const latestCalendarDay = utc(Date.parse(through) + day);
  const candidates = Object.keys(calendar ?? {}).filter(date =>
    (/^2026-\d\d-\d\d$/.test(date) && date <= latestCalendarDay) || date === "2025-12-31");
  candidates.sort((a, b) => Number(dates.has(a)) - Number(dates.has(b)));
  let offset = 0;
  let detailsComplete = true;
  async function inspectDays() {
    while (offset < candidates.length && !deadline.aborted) {
      const date = candidates[offset++];
      // If these three UTC days are already counted, this calendar bucket
      // cannot add another date even when the profile timezone differs.
      if ([-1, 0, 1].every(delta => {
        const neighbor = utc(Date.parse(date) + delta * day);
        return neighbor < start || neighbor > through || dates.has(neighbor);
      })) continue;
      try {
        const { data } = await read("/users/" + encodeURIComponent(login) +
          "/calendar_activities?date=" + date, deadline);
        add(data);
      } catch {
        detailsComplete = false;
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, inspectDays));

  const complete = calendarCoversYear && detailsComplete && offset === candidates.length;
  return { login: user.username, through, days: dates.size, dates: [...dates], complete };
}

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const login = params.get("user")?.toLowerCase();
  if (!login || !loginPattern.test(login)) {
    return Response.json({ error: "Invalid Invent username" }, { status: 400 });
  }
  try {
    const { cutoff, byAuthor } = await mergeIndex();
    const activity = await profileActivity(login, cutoff, byAuthor.get(login));
    if (!activity) return Response.json({ error: "Invent account not found" }, { status: 404 });
    if (params.get("dates") !== "1") delete activity.dates;
    return Response.json(activity, {
      headers: { "Cache-Control": "public, max-age=300",
        "Vercel-CDN-Cache-Control": activity.complete ? "public, s-maxage=86400" : "public, s-maxage=300" },
    });
  } catch {
    return Response.json({ error: "Invent activity is unavailable" }, { status: 502 });
  }
}
