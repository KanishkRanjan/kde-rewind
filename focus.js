"use strict";

const sources = {
  invent: { label: "Invent" },
  discuss: { label: "KDE Discuss" },
  combined: { label: "Across KDE" },
  triage: { label: "Bug triage" },
};
const platforms = ["invent", "discuss", "triage"];
let focusSource = "invent";
let communityRequest;

function accountValue(source) {
  const input = $(source + "-account");
  return input.disabled ? "" : input.value.trim();
}

function chooseSource(source, enabled = source === "combined" ? platforms : [source]) {
  communityRequest?.abort();
  activityRequest?.abort();
  focusSource = source;
  for (const button of $("focus-picker").children) {
    const key = button.dataset.focus;
    const active = enabled.includes(key);
    button.setAttribute("aria-pressed", active);
    const field = $(key + "-account");
    field.disabled = !active;
    field.parentElement.hidden = !active;
  }
  $("examples").hidden = source !== "invent";
  $("email-note").hidden = !enabled.includes("triage");
  $("triage-name").disabled = source !== "triage";
  $("triage-name").parentElement.hidden = source !== "triage";
  $("lookup-status").textContent = enabled.length ? "" : "Choose a source to start.";
  $("lookup").removeAttribute("aria-busy");
  $("lookup").querySelector(".primary").disabled = !enabled.length;
}

function installSources() {
  $("lookup").addEventListener("input", () => {
    if (!$("lookup").hasAttribute("aria-busy")) $("lookup-status").textContent = "";
  });
  for (const button of $("focus-picker").children) {
    button.onclick = () => {
      const key = button.dataset.focus;
      const adding = $(key + "-account").disabled;
      const enabled = platforms.filter(id => id === key ? adding : !$(id + "-account").disabled);
      chooseSource(enabled.length > 1 ? "combined" : enabled[0] ?? "", enabled);
      $("contributor").hidden = true;
      selected = null;
      const url = new URL(location.href);
      url.search = "";
      url.hash = "";
      if (focusSource && focusSource !== "invent") url.searchParams.set("focus", focusSource);
      if (focusSource === "combined") url.searchParams.set("sources", enabled.join(","));
      history.replaceState(null, "", url);
    };
  }
}

function playAccounts() {
  const filled = platforms.filter(accountValue);
  if (!filled.length) {
    $("lookup-status").textContent = "Enter a username or email to play your year.";
    $("fields").querySelector("input:enabled")?.focus();
    return;
  }
  const source = filled.length > 1 ? "combined" : filled[0];
  if (source !== focusSource) chooseSource(source, filled);
  if (source === "invent") lookup(accountValue("invent"), true);
  else lookupCommunity(source === "discuss" ? accountValue("discuss") : accountValue("triage"), true);
}

function contributorLabel(person) {
  return person.focus === "triage" ? person.login : "@" + person.login;
}

function communityProfile(focus, login, data) {
  const forum = focus === "discuss";
  const { topics = 0, replies = 0, updates = 0, filed = 0, comments = 0 } = data.counts;
  const measures = forum
    ? [[replies, "reply", "replies"], [topics, "topic started", "topics started"], [data.items, "discussion", "discussions"]]
    : [[updates, "triage update", "triage updates"], [comments, "comment", "comments"], [filed, "bug filed", "bugs filed"]];
  const total = data.months.reduce((sum, n) => sum + n, 0);
  const peak = Math.max(...data.months);
  const peaks = months.filter((_, i) => data.months[i] === peak);
  return {
    ...data, login, focus, measures, total, peak,
    peakLabel: peaks.length > 2 ? peaks.length + " months" : peaks.join(" · "),
    unit: forum ? "post" : "action",
    source: sources[focus].label,
    coverage: (data.complete ? "" : "Partial history · ") + "Through " + dateLabel(data.cutoff) + " UTC",
  };
}

function focusScenes(person) {
  const { days, total, unit, coverage, peak, peakLabel, source, measures } = person;
  const noun = (n, word) => number.format(n) + " " + word + (n === 1 ? "" : "s");
  const scene = (artIndex, label, title, description) => ({ artIndex, label, title, description });
  if (person.focus === "combined") {
    const { merged, approvals, forum, bugs, shared, inventDays } = person;
    const changes = [merged && noun(merged, "merged MR"), approvals && reviewLabel(approvals) + " on merged requests"].filter(Boolean);
    return [
      scene(0, "Your year across KDE", noun(days, "active day"), coverage),
      inventDays != null && scene(4, "KDE Invent", noun(inventDays, "active day"), changes.length ? changes.join(" and ") + "." : "Public activity across KDE Invent."),
      forum && scene(6, "KDE Discuss", noun(forum.total, "post"), breakdown(forum)),
      bugs && scene(5, "Bug triage", noun(bugs.total, "action"), breakdown(bugs)),
      ...(shared ? [scene(7, "Across communities", noun(shared, "shared day"), "You contributed on two or more platforms on the same UTC day.")] : []),
      scene(1, "Peak activity", peakLabel, noun(peak, "active day") + " per peak month."),
      scene(3, "Thank you, " + contributorLabel(person), noun(days, "active day"), person.platforms + (person.complete ? "" : " · Partial history")),
    ].filter(Boolean);
  }
  const forum = person.focus === "discuss";
  const scenes = [scene(0, source + " · 2026", noun(days, "active day"), coverage)];
  for (const [i, [count, singular, plural]] of measures.entries()) {
    if (!count) continue;
    scenes.push(scene([6, 4, 2][i], source, number.format(count) + " " + (count === 1 ? singular : plural),
      forum ? ["Replies you wrote in public conversations.", "Conversations you started.", "Distinct topics you started or replied to."][i]
        : ["Changes to report details or status.", "Comments you left on public reports.", "New reports you submitted."][i]));
  }
  scenes.push(scene(1, "Peak activity", peakLabel, noun(peak, unit) + (person.months.filter(n => n === peak).length > 1 ? " in each peak month." : " that month.")));
  scenes.push(scene(3, "Thank you, " + contributorLabel(person), noun(total, unit), source + " · " + coverage));
  return scenes;
}

async function lookupCommunity(raw, navigate) {
  const focus = focusSource;
  const forum = focus === "discuss";
  const status = $("lookup-status");
  const combined = focus === "combined";
  const inventInput = combined ? accountValue("invent") : "";
  const discussInput = (combined ? accountValue("discuss") : raw).trim();
  const inventLogin = parseHandle(inventInput);
  if (inventInput && !inventLogin) {
    status.textContent = "Enter an Invent username or profile URL.";
    return;
  }
  const discussLogin = discussInput
    .replace(/^https?:\/\/discuss\.kde\.org\/u\//i, "").replace(/^@/, "").replace(/\/$/, "");
  const user = forum ? discussLogin : raw.trim();
  const alias = $("triage-name").disabled ? "" : $("triage-name").value.trim().replace(/^@/, "");
  if ((forum || (combined && discussInput)) && !/^[a-z0-9_.-]{1,80}$/i.test(discussLogin)) {
    status.textContent = "Enter a Discuss username or profile URL.";
    return;
  }
  if (!forum && /[@\\/]/.test(alias)) {
    status.textContent = "Choose a display name without an email address.";
    return;
  }
  if (combined && [inventLogin, discussLogin, user].filter(Boolean).length < 2) {
    status.textContent = "Enter at least two accounts, or choose a single source above.";
    return;
  }
  const login = forum ? user : alias || "KDE contributor";
  communityRequest?.abort();
  const request = communityRequest = new AbortController();
  const submit = $("lookup").querySelector(".primary");
  submit.disabled = true;
  $("lookup").setAttribute("aria-busy", "true");
  $("contributor").hidden = true;
  status.textContent = combined ? "Checking your selected accounts…" :
    forum ? "Reading public posts…" : "Checking public bug histories…";
  try {
    const profile = combined ? await combinedProfile(inventLogin, discussLogin, user, request.signal)
      : communityProfile(focus, login, await readSource(focus, user, request.signal));
    if (request.signal.aborted) return;
    if (!profile.days) {
      status.textContent = "No public activity found for 2026" + (profile.complete ? "." : " in the available sample.");
      return;
    }
    selected = profile;
    if (!forum) $("triage-account").value = "";
    status.textContent = "";
    $("contributor").dataset.source = focus;
    $("contributor-title").textContent = contributorLabel(selected);
    const showDiscuss = forum || (combined && !inventLogin);
    $("profile").textContent = inventLogin ? "Invent profile ↗" : showDiscuss ? "Discuss profile ↗" : "KDE Bugzilla ↗";
    $("profile").href = inventLogin ? invent + selected.login : showDiscuss ? "https://discuss.kde.org/u/" + selected.login : "https://bugs.kde.org/";
    $("copy").hidden = !forum;
    $("share-status").textContent = "";
    $("focus-coverage").hidden = false;
    $("focus-coverage").textContent = selected.source + " · " + selected.coverage;
    $("standing").replaceChildren();
    for (const [amount, one, many] of [...selected.measures, [selected.days, "active day", "active days"]]) {
      const item = element("div");
      item.append(element("strong", number.format(amount)), element("span", amount === 1 ? one : many));
      $("standing").append(item);
    }
    $("contributor").hidden = false;
    renderCard();
    if (navigate) {
      if (forum) history.pushState(null, "", cardURL(user, focus));
      play(selected);
    } else $("contributor").scrollIntoView();
  } catch (error) {
    if (!request.signal.aborted) status.textContent = error.publicMessage ?? "Couldn’t load " + sources[focus].label + " activity. Please try again.";
  } finally {
    if (!request.signal.aborted) {
      submit.disabled = false;
      $("lookup").removeAttribute("aria-busy");
    }
  }
}

function breakdown(profile) {
  return profile.measures.map(([n, one, many]) => number.format(n) + " " + (n === 1 ? one : many)).join(" · ");
}

async function readSource(focus, user, signal, dates = false) {
  const response = focus === "invent"
    ? await fetch("/api/activity?dates=1&user=" + encodeURIComponent(user), { signal })
    : await fetch("/api/community", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ focus, user, dates }), signal,
    });
  if (!response.ok) {
    const message = [400, 404].includes(response.status)
      ? "Check your " + (focus === "triage" ? "KDE Bugzilla email" : sources[focus].label + " username") + "."
      : "Couldn’t load " + sources[focus].label + " activity. Please try again.";
    throw Object.assign(new Error(message), { publicMessage: message });
  }
  return response.json();
}

async function combinedProfile(login, discussLogin, email, signal) {
  const [code, posts, reports] = await Promise.all([
    login ? readSource("invent", login, signal, true) : null,
    discussLogin ? readSource("discuss", discussLogin, signal, true) : null,
    email ? readSource("triage", email, signal, true) : null,
  ]);
  const forum = posts && communityProfile("discuss", discussLogin, posts);
  const bugs = reports && communityProfile("triage", "", reports);
  const contributor = code && handles.get(code.login.toLowerCase());
  const merged = contributor?.pulls.length ?? 0;
  const approvals = contributor?.given ?? 0;
  const frequency = new Map();
  const included = [code, posts, reports].filter(Boolean);
  for (const source of included) {
    for (const date of source.dates) frequency.set(date, (frequency.get(date) ?? 0) + 1);
  }
  const monthly = Array(12).fill(0);
  for (const date of frequency.keys()) monthly[monthOf(date)]++;
  const shared = [...frequency.values()].filter(count => count > 1).length;
  const complete = included.every(source => source.complete);
  const cutoff = posts?.cutoff ?? reports.cutoff;
  const platforms = [code && "Invent", posts && "Discuss", reports && "Bug triage"].filter(Boolean).join(" · ");
  const dates = [
    code && ["Invent", code.through],
    posts && ["Discuss", posts.cutoff],
    reports && ["Bugzilla", reports.cutoff],
  ].filter(Boolean);
  const groups = new Map();
  for (const [name, date] of dates) {
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(name);
  }
  const coverageDates = [...groups].map(([date, names]) => names.join(" + ") + " through " + dateLabel(date)).join(" · ");
  const coverage = (complete ? "" : "Partial history · ") + coverageDates + " UTC";
  const summary = communityProfile("combined", code?.login ?? discussLogin, {
    days: frequency.size, months: monthly, complete, cutoff, counts: {},
  });
  return {
    ...summary, coverage, forum, bugs, shared, merged, approvals, inventDays: code?.days,
    platforms, coverageDates, unit: "active day",
    measures: [
      code && (merged ? [merged, "merged MR", "merged MRs"] : approvals ? [approvals, "approval", "approvals"] : [code.days, "Invent day", "Invent days"]),
      forum && [forum.total, "Discuss post", "Discuss posts"],
      bugs && [bugs.total, "Bugzilla action", "Bugzilla actions"],
    ].filter(Boolean),
  };
}
