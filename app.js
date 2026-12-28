"use strict";

const $ = (id) => document.getElementById(id);
const snapshot = window.rewindSnapshot;
const number = new Intl.NumberFormat("en");
const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const dateLabel = (date) => new Intl.DateTimeFormat("en", {
  dateStyle: "medium", timeZone: "UTC",
}).format(new Date(date + "T00:00:00Z"));
const monthOf = (date) => Number(date.slice(5, 7)) - 1;
const format = () => document.querySelector('input[name="format"]:checked').value;
const invent = "https://invent.kde.org/";
const projectName = pull => pull.project.split("/").at(-1);
const mrLabel = pull => projectName(pull) + " !" + pull.iid;
const mrURL = pull => invent + pull.project + "/-/merge_requests/" + pull.iid;
const reviewLabel = count => number.format(count) + (count === 1 ? " approval" : " approvals");
document.documentElement.style.setProperty("--sky", "url(" + window.rewindArt + ")");
const authors = new Map();
const handles = new Map();
const reviewersByLogin = new Map();
const projects = new Map();
const totals = Array(12).fill(0);
let selected = null;

function contributor(login) {
  const key = login.toLowerCase();
  if (!handles.has(key)) handles.set(key, {
    login, pulls: [], reviews: [], given: 0, months: Array(12).fill(0), mergeDays: new Set()
  });
  return handles.get(key);
}

for (const [project, iid, title, date, login, approvals, added, deleted] of snapshot?.merges ?? []) {
  const pull = {project, iid, title, date, login, approvals, added, deleted};
  totals[monthOf(date)]++;
  if (!projects.has(project)) projects.set(project, {count:0, authors:new Set()});
  projects.get(project).count++;
  if (login) {
    const author = contributor(login);
    authors.set(login, author);
    author.pulls.push(pull);
    author.mergeDays.add(date);
    projects.get(project).authors.add(login);
  }
  for (const name of approvals) {
    const reviewer = contributor(name);
    reviewersByLogin.set(name, reviewer);
    reviewer.reviews.push(pull);
    reviewer.given++;
  }
}

// Aggregate only after all MRs are indexed. Approval-only profiles use merge dates.
for (const person of handles.values()) {
  for (const {date} of person.pulls.length ? person.pulls : person.reviews) {
    person.months[monthOf(date)]++;
  }
}

const projectOrder = [...projects].sort(([a,x],[b,y]) => y.count - x.count || a.localeCompare(b));
function showProjects() {
  const query = $("find-project").value.toLowerCase().trim();
  const matches = projectOrder.filter(([path]) => path.toLowerCase().includes(query));
  const list = $("projects");
  list.replaceChildren();
  for (const [path, stats] of matches) {
    const row = element("tr");
    const head = element("th");
    head.scope = "row";
    const link = element("a", path + " ↗");
    link.href = invent + path;
    head.append(link);
    row.append(head, element("td",number.format(stats.count)),element("td",stats.authors.size));
    list.append(row);
  }
  $("project-status").textContent = matches.length + " of " + projects.size + " projects";
}
$("find-project").oninput = showProjects;
showProjects();

function rankPeople(people, score, key) {
  const ordered = [...people].sort((a, b) => score(b) - score(a) || a.login.localeCompare(b.login));
  let rank = 0;
  for (const [index, person] of ordered.entries()) {
    if (!index || score(person) !== score(ordered[index - 1])) rank = index + 1;
    person[key] = rank;
  }
  return ordered;
}

const mergeLeaders = rankPeople(authors.values(), person => person.pulls.length, "rank");
const reviewLeaders = rankPeople(reviewersByLogin.values(), person => person.given, "reviewRank");

if (snapshot) {
  $("cutoff").textContent = "Through " + dateLabel(snapshot.cutoff) + " · UTC";
  $("pr-count").textContent = number.format(snapshot.merges.length);
  $("author-count").textContent = number.format(authors.size);
  const max = Math.max(1, ...totals);
  for (const [month, count] of totals.entries()) {
    const row = document.createElement("li");
    row.innerHTML = "<span></span><span class='track' aria-hidden='true'><i></i></span><span></span>";
    row.firstElementChild.textContent = months[month];
    row.lastElementChild.textContent = number.format(count);
    row.querySelector("i").style.width = (100 * count / max) + "%";
    row.classList.toggle("peak", count === max);
    $("activity").append(row);
  }

  $("project-count").textContent = number.format(projects.size);
  if (mergeLeaders.length) $("examples").append("Try ");
  for (const [index, author] of mergeLeaders.slice(0, 2).entries()) {
    if (index) $("examples").append(" · ");
    const link = rewindLink(author);
    link.textContent = "@" + author.login;
    $("examples").append(link);
  }
} else {
  $("cutoff").textContent = "Contribution snapshot unavailable";
}

function cardURL(login, focus = "invent") {
  const url = new URL(location.href);
  url.search = new URLSearchParams({ user: login }).toString();
  if (focus === "discuss") url.searchParams.set("focus", focus);
  if ($("book-choice").getAttribute("aria-pressed") === "true") url.searchParams.set("edition", "book");
  url.hash = "contributor";
  return url;
}

function rewindLink(person) {
  const link = element("a");
  link.href = cardURL(person.login);
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    lookup(person.login, true);
  });
  return link;
}

let sortReviews = false;
let visibleRanks = 10;
let matchCount = 0;
function showLeaders() {
  const query = $("find-person").value.trim().replace(/^@/, "").toLowerCase();
  const people = sortReviews ? reviewLeaders : mergeLeaders;
  const matches = people.filter(person => person.login.toLowerCase().includes(query));
  matchCount = matches.length;
  $("by-merges").setAttribute("aria-pressed", !sortReviews);
  $("by-reviews").setAttribute("aria-pressed", sortReviews);
  $("leaderboard").classList.toggle("reviews", sortReviews);
  const list = $("leaders");
  list.replaceChildren();
  for (const person of matches.slice(0, visibleRanks)) {
    const rank = sortReviews ? person.reviewRank : person.rank;
    const item = element("li");
    const link = rewindLink(person);
    link.className = "board-row";
    link.setAttribute("aria-label", "Play @" + person.login + "’s Rewind, rank " + rank + ", " +
      person.pulls.length + " merged MRs, " + reviewLabel(person.given ?? 0) + " given");
    if (rank <= 3) link.classList.add("place-" + rank);
    const arrow = element("span", "▶");
    arrow.setAttribute("aria-hidden", "true");
    link.append(element("span", "#" + rank), element("strong", "@" + person.login),
      element("span", number.format(person.pulls.length)), element("span", number.format(person.given ?? 0)), arrow);
    item.append(link);
    list.append(item);
  }
  const noun = sortReviews ? "approver" : "author";
  const status = matches.length ? list.childElementCount + " of " + matches.length + " " + noun +
    (matches.length === 1 ? "" : "s") + " · Bots excluded" : "No matching " + noun + "s.";
  $("board-status").textContent = status;
  $("show-more").hidden = matches.length <= 10;
  $("show-more").textContent = visibleRanks >= matches.length ? "Show fewer ↑" : "Show more ↓";
}

function resetBoard(reviews) {
  visibleRanks = 10;
  sortReviews = reviews;
  showLeaders();
}
$("by-merges").onclick = () => resetBoard(false);
$("by-reviews").onclick = () => resetBoard(true);
$("find-person").oninput = () => resetBoard(sortReviews);
$("show-more").onclick = () => {
  const previous = visibleRanks;
  visibleRanks = visibleRanks >= matchCount ? 10 : visibleRanks + 10;
  showLeaders();
  const next = $("leaders").children[visibleRanks === 10 ? 0 : previous];
  next?.firstElementChild.focus();
};
showLeaders();

function parseHandle(raw) {
  let value = raw.trim().replace(/^@/, "");
  if (value.includes("/")) {
    try {
      const url = new URL(/^invent\.kde\.org\//i.test(value) ? "https://" + value : value);
      if (url.hostname !== "invent.kde.org" || !/^https?:$/.test(url.protocol)) return null;
      value = decodeURIComponent(url.pathname.replace(/^\//, "").replace(/\/$/, ""));
    } catch {
      return null;
    }
  }
  return /^[a-z0-9_.-]+$/i.test(value) ? value : null;
}

function summarize(author) {
  const result = {
    added: 0, deleted: 0, projects: new Map(),
    given: author.given, received: 0,
    incoming: new Map(), outgoing: new Map(),
  };
  const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
  for (const pull of author.pulls) {
    const {added, deleted, approvals} = pull;
    result.added += added;
    result.deleted += deleted;
    if (added > (result.largest?.lines ?? 0)) result.largest = {pull, lines: added};
    if (deleted > (result.cleanup?.lines ?? 0)) result.cleanup = {pull, lines: deleted};
    for (const reviewer of approvals) bump(result.incoming, reviewer);
    result.received += approvals.length;
    bump(result.projects, pull.project);
  }
  for (const {login,project} of author.reviews) {
    if (login) bump(result.outgoing, login);
    if (!author.pulls.length) bump(result.projects, project);
  }
  return result;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function lineCounts(added, deleted, className) {
  const row = element("span", undefined, className);
  row.append(element("span", "+" + number.format(added), "plus"), "  ",
             element("span", "−" + number.format(deleted), "minus"));
  return row;
}

function topFour(counts) {
  return [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b)).slice(0, 4);
}

function showMetrics(author) {
  const stats = author.stats;
  const standing = $("standing");
  standing.replaceChildren();
  const reviewOnly = !author.pulls.length;
  const measures = reviewOnly ? [["#" + author.reviewRank, "Approval rank of " + reviewLeaders.length],
    [stats.projects.size, "Projects"]] : [["#" + author.rank, "Merge rank of " + authors.size],
    [author.pulls.length, "MRs merged"]];
  if (stats) measures.push([stats.given, "Approvals given"]);
  if (stats && !reviewOnly) measures.push([stats.received, "Approvals received"]);
  for (const [value, name] of measures) {
    const block = element("div");
    block.append(element("strong", value), element("span", name));
    standing.append(block);
  }
  const panel = $("impact");
  const summary = $("line-summary");
  panel.replaceChildren();
  summary.replaceChildren();
  summary.hidden = reviewOnly;
  if (!stats) return;
  if (!reviewOnly) showChanges(summary, stats);
  showContributions(panel, author, reviewOnly);
}

function showChanges(summary, stats) {
  summary.append(element("h3", number.format(stats.added + stats.deleted) + " lines changed"),
    lineCounts(stats.added, stats.deleted, "change"));
  summary.querySelector(".plus").append(" added");
  summary.querySelector(".minus").append(" deleted");
  const highlights = element("div", undefined, "spread");
  for (const [title, record, action] of [["Biggest MR", stats.largest, "added"], ["Biggest cleanup", stats.cleanup, "deleted"]]) {
    const block = element("div");
    block.append(element("h4", title));
    if (record) {
      const link = element("a", mrLabel(record.pull) + " · " + record.pull.title);
      link.href = mrURL(record.pull);
      block.append(link, element("p", number.format(record.lines) + (record.lines === 1 ? " line " : " lines ") + action, "hint"));
    } else {
      block.append("No lines " + action + ".");
    }
    highlights.append(block);
  }
  summary.append(highlights);
}

function showContributions(panel, author, reviewOnly) {
  const stats = author.stats;
  const people = element("div", undefined, "spread");
  for (const [title, counts] of [["Who approved your MRs", stats.incoming], ["Whose MRs you approved", stats.outgoing]]) {
    if (reviewOnly && counts === stats.incoming) continue;
    const column = element("div");
    column.append(element("h4", title));
    const list = element("ol");
    const ranked = topFour(counts);
    if (!ranked.length) column.append(element("p", "No matching approvals in this snapshot.", "hint"));
    for (const [login, count] of ranked) {
      const item = element("li");
      const link = element("a", "@" + login);
      link.href = invent + login;
      item.append(link, element("span", number.format(count) + (count === 1 ? " MR" : " MRs")));
      list.append(item);
    }
    column.append(list);
    people.append(column);
  }
  panel.append(element("h3", "Approvals"), people);
  const work = element("div", undefined, "spread");
  for (const [project,count] of topFour(stats.projects)) {
    const item = element("div");
    const link = element("a", project + " ↗");
    link.href = invent + project;
    item.append(link, element("p", count + (count === 1 ? " MR" : " MRs") + (reviewOnly ? " approved" : " merged"), "hint"));
    work.append(item);
  }
  panel.append(element("h3", "Top projects"), work);
}

let activityRequest;

async function showActiveDays(login, author) {
  activityRequest?.abort();
  const value = $("active-days");
  value.textContent = login ? "…" : "—";
  if (!login || !snapshot) return;

  const request = activityRequest = new AbortController();
  const params = new URLSearchParams({ user: login.toLowerCase() });
  try {
    const response = await fetch("/api/activity?" + params, { signal: request.signal });
    if (request.signal.aborted) return;
    if (response.status === 404 && !author) {
      $("lookup-status").textContent = "No public Invent profile found for @" + login + ".";
      return;
    }
    if (!response.ok) throw Error("Activity unavailable");
    const activity = await response.json();
    if (request.signal.aborted) return;
    if (!Number.isInteger(activity.days) || activity.days < 0) throw Error("Invalid activity count");
    const count = number.format(activity.days) + (activity.complete ? "" : "+");
    value.textContent = count;
    if (author) {
      author.activeDays = activity;
      $("activity-note").textContent = activity.complete
        ? "Public activity across KDE Invent through " + dateLabel(activity.through) + " UTC."
        : "At least " + number.format(activity.days) + " days. Some Invent activity could not be verified.";
      renderCard();
    } else {
      $("lookup-status").textContent = "@" + activity.login + " · " + count + " active " +
        (activity.days === 1 && activity.complete ? "day" : "days") +
        " on Invent. A Rewind card requires a merged MR or an approval in the snapshot.";
    }
  } catch {
    if (request.signal.aborted) return;
    value.textContent = "—";
    if (author) $("activity-note").textContent = "Invent activity is unavailable right now.";
    else $("lookup-status").textContent = "No merged MRs or approvals for @" + login +
      " in this snapshot. Invent activity is unavailable right now.";
  }
}

function lookup(raw, navigate = false) {
  if (focusSource !== "invent") chooseSource("invent");
  delete $("contributor").dataset.source;
  $("focus-coverage").hidden = true;
  $("credit").hidden = true;
  $("copy").hidden = false;
  $("profile").textContent = "Invent profile ↗";
  const status = $("lookup-status");
  const login = parseHandle(raw);
  selected = login ? handles.get(login.toLowerCase()) : null;
  $("contributor").hidden = !selected;
  $("share-status").textContent = "";
  $("merge-days").textContent = number.format(selected?.mergeDays.size ?? 0);
  $("activity-note").textContent = "Looking up public activity across KDE Invent…";
  if (selected) delete selected.activeDays;
  showActiveDays(login, selected);
  if (navigate) {
    const url = login ? cardURL(selected?.login ?? login) : new URL(location.href);
    if (!selected) url.hash = "";
    if (!login) url.searchParams.delete("user");
    if (url.href !== location.href) history.pushState(null, "", url);
  }
  if (!selected) {
    status.textContent = !snapshot ? "The contribution snapshot could not be loaded."
      : !login ? "Enter a KDE Invent username or profile URL."
      : "No merged MRs or approvals for @" + login + " in this snapshot. Checking public Invent activity…";
    return;
  }

  status.textContent = "";
  $("invent-account").value = selected.login;
  $("contributor-title").textContent = "@" + selected.login;
  $("profile").href = invent + selected.login;
  $("pull-heading").textContent = number.format(selected.pulls.length) + (selected.pulls.length === 1 ? " merged MR" : " merged MRs");
  if (!selected.pulls.length) $("pull-heading").textContent = "MRs approved · by merge date";
  selected.stats = summarize(selected);
  showMetrics(selected);
  const list = $("pull-list");
  list.replaceChildren();
  const historyItems = selected.pulls.length ? selected.pulls : selected.reviews;
  for (const pull of [...historyItems].reverse()) {
    const entry = document.createElement("li");
    const link = document.createElement("a");
    const date = document.createElement("time");
    link.href = mrURL(pull);
    link.textContent = mrLabel(pull) + " · " + pull.title;
    date.dateTime = pull.date;
    date.textContent = dateLabel(pull.date);
    entry.append(link, date);
    if (selected.pulls.length) entry.append(lineCounts(pull.added, pull.deleted, "delta"));
    list.append(entry);
  }
  renderCard();
  if (navigate) {
    play(selected);
  }
}

$("lookup").addEventListener("submit", (event) => {
  event.preventDefault();
  playAccounts();
});
document.querySelectorAll('input[name="format"]').forEach((radio) => radio.addEventListener("change", renderCard));
let typeReady = false;
Promise.allSettled([
  document.fonts.load("800 60px Barlow"),
  document.fonts.load("400 60px Anton"),
]).then(() => {
  typeReady = true;
  renderCard();
});

$("download").addEventListener("click", () => {
  if (!selected) return;
  const file = ["kde-rewind-2026", selected.login, motifs[cover].toLowerCase(), format()].join("-") + ".png";
  $("card").toBlob((blob) => {
    if (!blob) {
      $("share-status").textContent = "Could not export the card. Try again.";
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    $("share-status").textContent = "PNG ready.";
  }, "image/png");
});
$("copy").addEventListener("click", async () => {
  if (!selected) return;
  if (selected.focus === "triage" || selected.focus === "combined") return;
  const url = cardURL(selected.login, selected.focus);
  url.searchParams.set("cover", motifs[cover].toLowerCase());
  url.searchParams.set("format", format());
  const local = url.protocol === "file:" || ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  try {
    await navigator.clipboard.writeText(url.href);
    $("share-status").textContent = local ? "Local link copied. Host the site for a public link." : "Link copied.";
  } catch {
    const input = document.createElement("input");
    input.readOnly = true;
    input.value = url.href;
    input.setAttribute("aria-label", "Recap link");
    $("share-status").replaceChildren(document.createTextNode(local ? "Copy this local link: " : "Copy this link: "), input);
    input.select();
  }
});
function restore() {
  const params = new URLSearchParams(location.search);
  const focus = params.get("focus");
  $("lookup").reset();
  chooseEdition(params.get("edition") === "book");
  const keys = (params.get("sources") ?? "").split(",");
  const enabled = platforms.filter(key => keys.includes(key));
  if (focus === "combined") chooseSource("combined", enabled.length >= 2 ? enabled : platforms);
  else chooseSource(platforms.includes(focus) ? focus : "invent");
  const user = ["combined", "triage"].includes(focusSource) ? null : params.get("user");
  const choice = motifs.findIndex(name => name.toLowerCase() === params.get("cover"));
  cover = choice < 0 ? 0 : choice;
  const size = params.get("format") === "story" ? "story" : "feed";
  document.querySelector('input[name="format"][value="' + size + '"]').checked = true;
  if ($("movie").open) $("movie").close();
  if (story.open) story.close();
  if ($("preview").open) $("preview").close();
  if (user) {
    $(focusSource + "-account").value = user;
    if (focusSource === "discuss") return lookupCommunity(user, false);
    lookup(user);
    if (selected && location.hash === "#contributor") $("contributor").scrollIntoView();
  } else {
    selected = null;
    activityRequest?.abort();
    $("contributor").hidden = true;
    $("lookup-status").textContent = "";
  }
}
window.addEventListener("popstate", restore);

const gold = "#ffce8d";
const paper = "#fff3dc";
const azure = "#459fff";
const tau = Math.PI * 2;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const story = $("story");
const ink = $("gear").getContext("2d");

function point(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}

function star(ctx, x, y, radius, color, rays = 4) {
  ctx.beginPath();
  for (let i = 0; i < rays * 2; i++) {
    const angle = Math.PI * i / rays;
    const length = i % 2 ? radius * .3 : radius;
    ctx.lineTo(x + length * Math.cos(angle), y + length * Math.sin(angle));
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

// A stationary K inside a rotating gear, repeated on the poster and the boot screen.
function gear(ctx, radius, color, angle = 0) {
  ctx.save();
  ctx.scale(radius / 100, radius / 100);
  ctx.save();
  ctx.rotate(angle);
  ctx.beginPath();
  for (let i=0; i<10; i++) {
    for (const [offset, r] of [[-.5,80],[-.26,80],[-.19,100],[.19,100],[.26,80]]) {
      const a = (i + offset) * tau / 10;
      ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
  }
  ctx.closePath();
  ctx.moveTo(60,0);
  ctx.arc(0,0,60,0,tau);
  ctx.fillStyle=color;
  ctx.fill("evenodd");
  ctx.restore();
  ctx.fillStyle=color;
  ctx.fill(new Path2D("M-31 -39H-11V-7L16 -39H40L7 -2L42 39H16L-11 6V39H-31Z"));
  ctx.restore();
}

function emblem(time) {
  ink.clearRect(0,0,780,380);
  ink.save();
  ink.translate(390,190);
  for (const [i,x] of [-276,-209,213,292].entries()) {
    star(ink,x,[45,-82,74,-52][i],16+6*Math.sin(time/630+i*2),i%2 ? paper : gold);
  }
  ink.translate(0,10);
  gear(ink,150,"#0750ad",time/4500);
  ink.translate(0,-10);
  gear(ink,150,"#65cdff",time/4500);
  ink.restore();
}

const observer = new IntersectionObserver(([entry]) => {
  cancelAnimationFrame(gearFrame);
  if (entry.isIntersecting) {
    gearStart = performance.now();
    animateGear(gearStart);
  }
});
let gearFrame, gearStart;
function animateGear(time) {
  emblem(time);
  if (!reduced.matches && time - gearStart < 4800) gearFrame = requestAnimationFrame(animateGear);
}
emblem(0);
observer.observe($("gear"));

const konqiCovers = window.konqiCovers ?? {};
const motifs = [
  ...Object.keys(mascotArt), "Telescope", "Launch", "Summit", "Desktop", "Fireworks", "Station", "Cleanup", "Repairs", "Crew",
  ...Object.keys(konqiCovers),
];
function coverLabel(name) {
  if (name === "Anniversary") return "30 Years of KDE";
  return konqiCovers[name] ? "Konqi · " + name : name;
}
let cover = 0;
const illustrations = [];
const coverArt = [];
const coverSeconds = { Launch: 2.4, Summit: 2, Cleanup: 1.65, Fireworks: 3.08 };
const drawForeground = animatePrint();

// Pose the animated subjects once at print resolution, leaving the original
// sky clear for playback. The picker and both PNG sizes use the same frame.
function coverFrame(name, image) {
  if (!(name in coverSeconds)) return image;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);
  ctx.scale(canvas.width / 768, canvas.height / 432);
  drawForeground(ctx, sceneNames.indexOf(name), coverSeconds[name], true);
  return canvas;
}

function setIllustration(index, src) {
  const image = new Image();
  illustrations[index] = image;
  image.onload = () => {
    coverArt[index] = coverFrame(motifs[index], image);
    const preview = document.createElement("canvas");
    preview.width = 384;
    preview.height = 216;
    const frame = mascotArt[motifs[index]] ? mascotPrint(image, 608, motifs[index]) : coverArt[index];
    preview.getContext("2d").drawImage(frame, 0, 0, 384, 216);
    $("covers").children[index].prepend(preview);
    if (cover === index) renderCard();
    if (story.open && paused) paintScene();
  };
  image.onerror = () => unavailableCover(index);
  image.src = src;
}

function unavailableCover(index) {
  $("covers").children[index].disabled = true;
  if (cover !== index) return;
  cover = motifs.indexOf("Telescope");
  $("share-status").textContent = "Illustration unavailable. Reload to try again.";
  if (index !== cover) renderCard();
}

const collections = [$("mascot-set"), $("classic-set")];
const lastCover = [0, motifs.indexOf("Telescope")];
collections.forEach((button, i) => {
  button.onclick = () => {
    cover = lastCover[i];
    renderCard();
  };
});

for (const [index, name] of motifs.entries()) {
  const button = document.createElement("button");
  const label = element("span", name === "Anniversary" ? "KDE at 30" : name);
  if (konqiCovers[name]) label.prepend(element("small", "Konqi"));
  button.append(label);
  button.title = coverLabel(name);
  button.setAttribute("aria-label", button.title);
  button.onclick = () => {
    cover = index;
    renderCard();
  };
  $("covers").append(button);
  const src = mascotArt[name] ? "mascots/" + mascotArt[name] + ".webp"
    : name === "Telescope" ? window.kdeCover : konqiCovers[name] ?? window.rewindPanoramas?.[name];
  if (src) setIllustration(index, src);
  else unavailableCover(index);
}

function renderCard() {
  if (!selected) return;
  if ($("covers").children[cover].disabled) cover = motifs.indexOf("Telescope");
  const group = mascotArt[motifs[cover]] ? 0 : 1;
  lastCover[group] = cover;
  collections.forEach((button, i) => button.setAttribute("aria-pressed", i === group));
  [...$("covers").children].forEach((button, i) => {
    button.hidden = Boolean(mascotArt[motifs[i]]) !== (group === 0);
    button.setAttribute("aria-pressed", i === cover);
  });
  const canvas = $("card");
  const tall = format() === "story";
  $("chosen").textContent = coverLabel(motifs[cover]);
  $("dimensions").textContent = tall ? "1080 × 1920 px" : "1080 × 1350 px";
  const illustration = coverArt[cover];
  const ready = typeReady && illustration?.width > 0;
  $("download").disabled = !ready;
  $("enlarge").disabled = !ready;
  if (!ready) {
    $("chosen").textContent += " …";
    return;
  }
  drawPoster(canvas, selected, tall, illustration, motifs[cover]);
}

$("enlarge").onclick = () => {
  $("proof").src = $("card").toDataURL();
  $("proof").alt = $("card").getAttribute("aria-label");
  $("preview").showModal();
};
$("close-preview").onclick = () => $("preview").close();
$("preview").onclick = event => {
  if (event.target !== $("close-preview")) $("preview").close();
};

function makeScenes(author, {video = false} = {}) {
  if (author?.focus) return focusScenes(author);
  const counts = author ? author.months : totals;
  const peak = Math.max(...counts);
  const leaders = counts.flatMap((value, i) => value === peak ?
    [new Date(2026, i, 1).toLocaleString("en", {month:"long"})] : []);
  const peakNames = leaders.length <= 2 ? leaders.join(" and ") : leaders.length + " months";
  const scene = (artIndex,label,title,description) => ({artIndex,label,title,description});
  const busiest = scene(1,"Peak activity",peakNames,leaders.length === 1
    ? number.format(peak) + (peak === 1 ? " merge" : " merges") + " that month."
    : "Tied for the lead with " + number.format(peak) + (peak === 1 ? " merge each." : " merges each."));
  const projectsLabel = n => number.format(n) + (n === 1 ? " project" : " projects");
  if (!author) return [
    scene(0, "KDE in 2026", projectsLabel(projects.size), "From desktop tools to creative apps, these projects landed changes on KDE Invent."),
    busiest,
    scene(2, "Behind the code", number.format(authors.size) + " authors", "Each opened a merge request that landed in a KDE project."),
    scene(3, "Thank you, KDE", number.format(snapshot.merges.length) + " merges", "Across KDE Invent through " + dateLabel(snapshot.cutoff) + "."),
  ];
  const {given,received,projects:work,incoming,outgoing,added,deleted,largest,cleanup} = author.stats;
  const count = author.pulls.length;
  const thanks = "Thank you, @" + author.login;
  const clean = pull => {
    const title = pull.title.replaceAll("`", "");
    return title.length > 108 ? title.slice(0,105).trimEnd() + "…" : title;
  };
  const team = topFour(count ? incoming : outgoing);
  const crew = !video && team.length ? [{
    ...scene(7,"Your review crew",count ? "Who helped you land it" : "Whose MRs you approved",""),
    reviewers: team,
  }] : [];
  if (!count) {
    const first = author.reviews[0];
    return [
      scene(0, "Your year on Invent", reviewLabel(given) + " given", "You approved changes across " + projectsLabel(work.size) + "."),
      scene(8, "First approved MR to merge", mrLabel(first), dateLabel(first.date) + " · " + clean(first)),
      ...crew,
      scene(3,thanks,"#" + author.reviewRank + " in approvals", "You were one of " + reviewLeaders.length + " people who approved merged requests."),
    ];
  }
  const first = author.pulls[0];
  const change = (record,addition) => {
    const direction = addition ? "added" : "deleted";
    return scene(addition ? 4 : 5, addition ? "Your biggest MR" : "Your biggest cleanup",
      number.format(record.lines) + (record.lines === 1 ? " line " : " lines ") + direction,
      mrLabel(record.pull) + " · " + clean(record.pull));
  };
  const top = topFour(work);
  const list = top.map(([path]) => path.split("/").at(-1)).join(", ");
  const chapters = [
    scene(0, "Your first merge of 2026", "!" + first.iid, first.project + " · " + dateLabel(first.date) + " · " + clean(first)),
    busiest,
    scene(2, "Across your merged MRs", number.format(added + deleted) + " lines changed",
      number.format(added) + " added and " + number.format(deleted) + " deleted."),
  ];
  if (largest) chapters.push(change(largest,true));
  if (cleanup) chapters.push(change(cleanup,false));
  chapters.push(scene(6, "Where you contributed", projectsLabel(work.size),
    list + (work.size > 4 ? " and " + (work.size - 4) + " more." : ".")));
  if (given || (!video && received)) {
    const approvalProjects = new Set(author.reviews.map(pull => pull.project));
    chapters.push(scene(8, "Code review", given ? reviewLabel(given) + " given" : reviewLabel(received) + " received",
      given ? "You approved changes across " + projectsLabel(approvalProjects.size) + "." :
        "Your work was approved by " + incoming.size + (incoming.size === 1 ? " teammate." : " teammates.")));
  }
  chapters.push(...crew, scene(3,thanks,number.format(count) + (count === 1 ? " merged MR" : " merged MRs"),
    "You ranked #" + author.rank + " of " + number.format(authors.size) + " authors, with " +
    author.mergeDays.size + (author.mergeDays.size === 1 ? " day with a merge." : " days with a merge.")));
  return chapters;
}

let slides, current, elapsed, frame, lastTime, paused, personal;
const duration = 5200;
const introDuration = 1650;
const waveDuration = 720;
const chapterTime = duration + waveDuration / 2;
const finaleTime = 6400;

function syncStorySound() {
  if (!story.open || paused || document.hidden) return soundtrack.stop();
  const switching = transition && current !== transition.index;
  const offset = switching
    ? transition.index * chapterTime + performance.now() - transition.start - waveDuration / 2
    : current * chapterTime + elapsed;
  soundtrack.sync(slides.length, Math.max(0, introDuration + offset) / 1000, bookMode);
}
const bars = document.querySelector(".progress");
const drawStage = storyStage($("sky-stage"), $("visual"));
const tide = $("tide");
let transition;
let tideFrame;

function stopTide() {
  cancelAnimationFrame(tideFrame);
  transition = null;
  tide.hidden = true;
}

function goTo(index) {
  if (index < 0 || index >= slides.length) return;
  if (index === current) {
    if (transition && transition.index !== current) soundtrack.stopWave();
    stopTide();
    refreshStage();
    return;
  }
  if (paused || reduced.matches || elapsed < 0) {
    stopTide();
    showSlide(index);
    return;
  }
  stopTide();
  cancelAnimationFrame(frame);
  transition = {index, start: performance.now(), backwards: index < current};
  tide.hidden = false;
  syncStorySound();
  soundtrack.turnPage(index, bookMode);
  sweepScene(transition.start);
}

function sweepScene(now) {
  if (!transition || !story.open) return;
  const {index, start, backwards} = transition;
  const progress = (now - start) / waveDuration;
  if (progress >= .5 && current !== index) showSlide(index);
  if (progress >= 1) return stopTide();
  if (bookMode) turnPaper(tide, progress, backwards);
  else drawTide(tide, progress, backwards);
  tideFrame = requestAnimationFrame(sweepScene);
}

function updatePauseButton() {
  $("pause").dataset.paused = paused;
  $("pause").textContent = paused ? "Play" : "Pause";
  $("pause").setAttribute("aria-label", $("pause").textContent);
}

let bookMode = false;
let pageArt = [];
function chooseEdition(book) {
  bookMode = book;
  $("book-choice").setAttribute("aria-pressed", book);
  $("classic-choice").setAttribute("aria-pressed", !book);
  $("play-label").textContent = book ? "Play my book" : "Play my year";
  $("community-play").textContent = book ? "Play the community book →" : "▶  Watch the community rewind";
  $("watch").textContent = book ? "Play community book →" : "▶ Play community story";
  $("replay").textContent = book ? "Replay book" : "▶ Replay year";
  $("alternate").textContent = book ? "Play the classic Rewind →" : "Play the mascot book →";
  $("video").textContent = book ? "Book video ↓" : "Save video ↓";
}
$("book-choice").onclick = () => chooseEdition(true);
$("classic-choice").onclick = () => chooseEdition(false);
$("alternate").onclick = () => {
  chooseEdition(!bookMode);
  play(selected);
};

function play(author) {
  stopTide();
  personal = Boolean(author);
  slides = makeScenes(author);
  bars.replaceChildren(...slides.map(() => document.createElement("i")));
  story.classList.toggle("book", bookMode);
  pageArt = bookMode ? bookPages(slides, author?.focus) : [];
  $("book-art").hidden = !bookMode;
  if (bookMode && personal && !mascotArt[motifs[cover]]) {
    cover = lastCover[0];
    renderCard();
  }
  paused = reduced.matches;
  soundtrack.stop();
  if (!paused) soundtrack.unlock();
  if (!story.open) story.showModal();
  showSlide(0, true);
}

function showSlide(index, opening = false) {
  cancelAnimationFrame(frame);
  if (index >= slides.length) return finish();
  current = index;
  elapsed = opening && !bookMode && !reduced.matches ? -introDuration : 0;
  $("aperture").hidden = elapsed >= 0;
  lastTime = performance.now();
  const final = current === slides.length - 1;

  for (const animation of $("scene").getAnimations({ subtree: true })) animation.cancel();
  const { label: chapter, title: headline, description: caption, artIndex, reviewers } = slides[index];
  story.dataset.page = artIndex;
  if (bookMode) {
    $("book-art").src = pageArt[index];
    if (pageArt[index + 1]) new Image().src = pageArt[index + 1];
    story.dataset.tint = final ? 0 : index % 4;
  }
  story.classList.toggle("pr-number", artIndex === 0 && headline.startsWith("!"));
  story.style.setProperty("--sky-color", storyInk.sky);
  story.style.setProperty("--accent", storyInk.accent);
  $("crew").replaceChildren();
  for (const [name, count] of reviewers ?? []) {
    const row = element("li");
    row.append(element("strong", "@" + name), element("span", count + (count === 1 ? " MR" : " MRs")));
    $("crew").append(row);
    if (!reduced.matches && !paused) {
      row.animate([{ opacity: .35, transform: "translateX(-10px)" }, { opacity: 1, transform: "none" }],
        {duration: 360, delay: ($("crew").childElementCount - 1) * 300, fill: "backwards"});
    }
  }
  $("anniversary").hidden = !bookMode || !final;
  $("chapter").textContent = chapter;
  $("headline").textContent = headline;
  $("caption").textContent = caption;
  $("moment").textContent = personal ? contributorLabel(selected) : "KDE 2026";
  $("position").textContent = (index + 1) + " / " + slides.length;
  $("prev").disabled = index === 0;
  $("final-video").hidden = !final || !personal;
  $("final-video").textContent = bookMode ? "Book video ↓" : "Save video ↓";
  $("position").hidden = final && (!bookMode || personal);
  $("next").textContent = final ? (personal ? "Make my card →" : "Explore recap →") : "Next →";
  $("skip").textContent = final ? "Replay ↻" : personal ? "Skip to card ↗" : "Skip to recap ↗";
  if (bookMode) {
    $("position").textContent = "Page " + (index + 1) + " of " + slides.length;
    if (final) $("skip").textContent = "Replay book ↻";
  }
  updatePauseButton();
  $("scene").scrollTop = 0;
  if (!reduced.matches && !paused && elapsed >= 0) {
    for (const [i, id] of ["chapter", "headline", "caption"].entries()) {
      $(id).animate([{opacity:0, translate:"0 25px"}, {opacity:1, translate:"0 0"}],
        {duration:620, delay:100 + i * 100, easing:"cubic-bezier(.2,.7,.26,1)", fill:"backwards"});
    }
  }
  tick(lastTime);
}

function tick(now) {
  if (!story.open) return;
  const final = current === slides.length - 1;
  if (!paused && !document.hidden) elapsed += Math.min(now - lastTime, 100);
  lastTime = now;
  syncStorySound();
  if (elapsed < 0) {
    drawStage(0, 0, false);
    telescopeIntro($("aperture"), $("visual"), 1 + elapsed / introDuration);
    if (!paused) frame = requestAnimationFrame(tick);
    return;
  }
  $("aperture").hidden = true;
  if (!paused && !final && elapsed >= duration) return goTo(current + 1);
  [...bars.children].forEach((bar, index) => {
    const percent = index < current || final ? 100 : index === current ? elapsed / duration * 100 : 0;
    bar.style.setProperty("--done", percent + "%");
  });
  paintScene();
  if (!paused && !document.hidden && !(final && reduced.matches)) frame = requestAnimationFrame(tick);
}

function paintScene() {
  if (bookMode) return;
  const still = reduced.matches || (paused && elapsed === 0);
  drawStage(slides[current].artIndex, Math.max(0, elapsed), still);
}

function refreshStage() {
  if (!story.open || document.hidden) return;
  cancelAnimationFrame(frame);
  if (transition && current !== transition.index) return;
  lastTime = performance.now();
  tick(lastTime);
}
window.addEventListener("resize", refreshStage);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) soundtrack.stop();
  else refreshStage();
});
window.addEventListener("pagehide", soundtrack.stop);
$("scene").addEventListener("scroll", () => {
  if (story.open && paused) paintScene();
});

function finish() {
  soundtrack.stop();
  stopTide();
  cancelAnimationFrame(frame);
  const destination = personal ? $("contributor") : $("community");
  story.close();
  $("aperture").hidden = true;
  destination.scrollIntoView();
  destination.querySelector("h2").focus({preventScroll:true});
  if (personal && !bookMode && !reduced.matches) {
    $("card").animate([{opacity:.4, transform:"translateY(18px)"},{opacity:1,transform:"none"}],
      {duration:600,easing:"ease-out"});
  }
}
story.onclose = () => {
  if (story.open) return;
  soundtrack.stop();
  stopTide();
  cancelAnimationFrame(frame);
};
story.oncancel = event => { event.preventDefault(); finish(); };
$("pause").onclick = () => {
  stopTide();
  if (elapsed < 0) elapsed = 0;
  paused = !paused;
  if (!paused) soundtrack.unlock();
  updatePauseButton();
  if (paused) {
    // Keep the text readable even when paused during its entrance.
    for (const animation of $("scene").getAnimations({ subtree: true })) animation.finish();
  }
  cancelAnimationFrame(frame);
  lastTime = performance.now();
  tick(lastTime);
};
$("skip").onclick = () => current === slides.length - 1 ? play(personal ? selected : null) : finish();
function move(direction) {
  const index = (transition?.index ?? current) + direction;
  if (index === slides.length && current === slides.length - 1) finish();
  else goTo(index);
}
$("next").onclick = () => move(1);
$("prev").onclick = () => move(-1);
story.onkeydown = event => {
  if (event.key === "ArrowRight") move(1);
  if (event.key === "ArrowLeft") move(-1);
};
$("replay").onclick = () => play(selected);
$("watch").onclick = $("community-play").onclick = () => play(null);
installSources();
restore();
