// Draw at export resolution so the preview and downloaded PNG share one layout.
function drawPoster(canvas, author, tall, illustration, motif) {
  const height = tall ? 1920 : 1350;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const plum = "#071d42";
  const cream = "#fff0cf";
  const gold = "#ffbf42";
  const red = "#0956ac";
  const violet = "#6fcfff";
  const display = "Barlow, Impact, sans-serif";
  const condensed = "Anton, Impact, sans-serif";
  const left = 54;
  const right = 1080 - left;
  const { stats, pulls, mergeDays, activeDays } = author;
  const community = Boolean(author.focus);
  const reviewOnly = !community && !pulls.length;
  const handle = contributorLabel(author);
  const rank = reviewOnly ? author.reviewRank : author.rank;
  const population = reviewOnly ? reviewLeaders.length : authors.size;
  const rankName = reviewOnly ? "Approval rank" : "Merge rank";
  const description = ["KDE Rewind 2026", handle, community ? author.source : rankName + " #" + rank + " of " + population];

  function text(value, x, y, size, color = plum, align = "left", width = 970, face = display) {
    const weight = face === condensed ? 400 : face === display ? 800 : 700;
    ctx.font = weight + " " + size + "px " + face;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(String(value), x, y, width);
  }
  function label(value, x, y, size, color = plum, align = "left", width = 460) {
    text(value, x, y, size, color, align, width, "monospace");
  }
  // Center the whole pair so a two-digit delta and a six-digit one line up equally well.
  function pair(x, y, first, second, gap) {
    const width = ([value, size, , limit, face = display]) => {
      ctx.font = (face === display ? "800 " : "700 ") + size + "px " + face;
      return Math.min(limit, ctx.measureText(value).width);
    };
    const draw = ([value, size, color, limit, face], at) => text(value, at, y, size, color, "left", limit, face);
    const advance = width(first);
    const start = x - (advance + gap + width(second)) / 2;
    draw(first, start);
    draw(second, start + advance + gap);
  }
  function rule(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  // All panoramas reserve their left-hand sky for the lettering.
  const horizon = tall ? 710 : 550;
  const bleed = { Telescope: tall ? 28 : 56, Summit: 34, Launch: 18, Desktop: 12 };
  const fireworksFeed = motif === "Fireworks" && !tall;
  ctx.save();
  // Follow the name strip here so the astronaut stands just above the seal.
  if (fireworksFeed) ctx.transform(1, -.035, 0, 1, 0, 0);
  if (mascotArt[motif]) ctx.drawImage(mascotPrint(illustration, horizon, motif), 0, 0);
  else ctx.drawImage(illustration, 0, 0, 1080, horizon + (bleed[motif] ?? 2));
  ctx.restore();

  // Offset ink layers and a slightly sloping baseline form the cover lettering.
  ctx.save();
  // Allow space for the fireworks, crew and other silhouettes near the center.
  const titleScale = {
    Fireworks: .74, Crew: .81, Repairs: .87, Station: .9, Cleanup: .84,
    Stargazer: .68, Coder: .81, Explorer: .88,
  };
  ctx.translate(left, horizon * .15);
  ctx.scale(titleScale[motif] ?? 1, 1);
  ctx.rotate(-.055);
  ctx.transform(1, 0, -.085, 1, 0, 0);
  ctx.save();
  ctx.translate(43, tall ? 0 : -9);
  gear(ctx,43,cream,-.21);
  ctx.restore();
  text("KDE", 101, tall ? 29 : 20, 83, cream, "left", 340, "Arial");
  const titleY = horizon * .33;
  const titleSize = tall ? 201 : 156;
  for (const [offset, color] of [[16, "#003177"], [9, "#1587e0"], [0, cream]]) {
    text("REWIND", -offset * .55, titleY + offset, titleSize, color, "left", 452, condensed);
  }
  const yearY = horizon * .61;
  text("2026", 0, yearY, tall ? 174 : 132, gold, "left", 250, condensed);
  for (const [index, color] of ["#3cb9ff", gold].entries()) {
    const x = 269 + index * 43;
    const y = yearY - (tall ? 56 : 43);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 41, y - 35);
    ctx.lineTo(x + 41, y + 35);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();

  // A diagonal name strip carries the personal details and rank seal.
  const paperY = tall ? 938 : 704;
  rule(0, paperY - 40, 1080, height - paperY + 40, cream);
  ctx.save();
  ctx.translate(0, horizon);
  ctx.transform(1, -.035, 0, 1, 0, 0);
  rule(0, 0, 1080, paperY - horizon, gold);
  const maxSize = tall ? 112 : 92;
  ctx.font = "800 " + maxSize + "px " + display;
  const fit = Math.max(50, Math.min(maxSize, maxSize * 700 / ctx.measureText(handle).width));
  text(handle, left, (tall ? 80 : 52) + fit * .34, fit, plum, "left", 700);
  const first = community ? author.source + (author.complete ? "  /  2026" : "  /  Partial history") : reviewOnly ? "MR approver  /  KDE Invent" : "First merge  " + dateLabel(pulls[0].date);
  const activity = activeDays ? number.format(activeDays.days) + (activeDays.complete ? "" : "+") +
    (activeDays.days === 1 && activeDays.complete ? " active day" : " active days") + " on Invent" : "";
  label((activity ? first + "   /   " + activity : first).toUpperCase(),
    left + 4, tall ? 177 : 129, tall ? 28 : 25, plum, "left", 700);
  description.push(first);
  if (activity) description.push(activity);
  ctx.restore();

  ctx.save();
  ctx.translate(922, (horizon + paperY) / 2 - (tall ? 31 : fireworksFeed ? 37 : 48));
  ctx.rotate(.1);
  const scale = tall ? 1.05 : fireworksFeed ? .84 : .9;
  ctx.scale(scale, scale);
  ctx.beginPath();
  for (let i = 0; i < 72; i++) {
    const angle = i * tau / 72;
    const r = i % 2 ? 109 : 116;
    ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  ctx.closePath();
  ctx.lineWidth = 5;
  ctx.strokeStyle = cream;
  ctx.stroke();
  ctx.fillStyle = red;
  ctx.fill();
  point(ctx, 0, 0, 99, cream);
  point(ctx, 0, 0, 96, red);
  if (community) {
    label("ACTIVE", 0, -48, 21, cream, "center");
    text(author.days, 0, 33, 86, cream, "center", 160, condensed);
    label(author.days === 1 ? "DAY" : "DAYS", 0, 68, 21, cream, "center");
    description.push(author.days + (author.days === 1 ? " active day" : " active days"));
  } else {
    label(rankName.toUpperCase(), 0, -48, 21, cream, "center", 145);
    text("#" + rank, 0, 33, 86, cream, "center", 160, condensed);
    label("OF " + population, 0, 68, 21, cream, "center");
  }
  ctx.restore();

  const measures = community ? author.measures.slice(0, 3) : [
    reviewOnly ? [stats.given, "approval", "approvals"] : [pulls.length, "merged MR", "merged MRs"],
    [mergeDays.size, "day with a merge", "days with a merge"],
    [stats.projects.size, "project", "projects"],
  ];
  if (!community && !reviewOnly && stats.given) measures.push([stats.given, "approval given", "approvals given"]);
  const metricY = paperY + (tall ? 124 : 93);
  const column = 1000 / measures.length;
  measures.forEach(([amount, singular, plural], index) => {
    const name = amount === 1 ? singular : plural;
    description.push(number.format(amount) + " " + name);
    const x = 40 + column * (index + .5);
    text(number.format(amount), x, metricY, tall ? 126 : 90,
      index ? plum : red, "center", column - 32, condensed);
    text(name, x, metricY + (tall ? 56 : 43), tall ? 37 : 31, plum, "center", column - 18, "Arial");
    if (index) rule(x - column / 2, metricY - (tall ? 88 : 65), 2, tall ? 132 : 100, "#bca38c");
  });

  const divider = tall ? 1163 : 867;
  const graph = tall ? 1454 : 1059;
  rule(left, divider, right - left, 3, plum);
  const split = community || (reviewOnly ? author.reviews.length > 1 : stats?.largest && stats.cleanup);
  const separator = split ? graph - divider - 48 : reviewOnly ? 0 : (tall ? 85 : 53);
  rule(539, divider + 24, 2, separator, "#bca38c");
  const centers = [286, 794];
  if (community) {
    const highlights = [
      author.focus === "combined" && !author.shared ? ["ACTIVE MONTHS", author.months.filter(Boolean).length, "Across your accounts"] :
      author.focus === "combined" ? ["SHARED DAYS", number.format(author.shared), "Active on 2+ platforms"] :
      author.focus === "triage" && author.measures.length > 3 ?
        ["REPORTS FILED", number.format(author.counts.filed), "New bugs reported"] :
      author.focus === "discuss" ? ["TOTAL MESSAGES", number.format(author.total), "Topics + replies"] :
      ["TOTAL " + author.unit.toUpperCase() + "S", number.format(author.total), author.source],
      ["PEAK ACTIVITY", author.peakLabel, number.format(author.peak) + " " + author.unit + (author.peak === 1 ? "" : "s") + (author.months.filter(n => n === author.peak).length > 1 ? " each" : " that month")],
    ];
    const featured = milestoneHighlights(author);
    [...featured, ...highlights].slice(0, 2).forEach(([heading, value, detail], i) => {
      const x = centers[i];
      label(heading, x, divider + (tall ? 66 : 43), 26, plum, "center");
      if (Array.isArray(value)) {
        const width = 424 / value.length;
        for (const [column, [count, name]] of value.entries()) {
          const center = x + (column - (value.length - 1) / 2) * width;
          text(count, center, divider + (tall ? 174 : 116), tall ? 100 : 68, red, "center", width - 16, condensed);
          text(name, center, graph - (tall ? 51 : 27), tall ? 25 : 23, plum, "center", width - 12, "Arial");
          description.push(heading + ". " + name + " " + count);
        }
        return;
      }
      text(value, x, divider + (tall ? 174 : 116), tall ? 100 : 68, red, "center", 410, condensed);
      text(detail, x, graph - (tall ? 51 : 27), tall ? 38 : 30, plum, "center", 424, "Arial");
      description.push(heading + " " + value + " " + detail);
    });
  } else if (reviewOnly) {
    const milestones = split ? [author.reviews[0], author.reviews.at(-1)] : [author.reviews[0]];
    for (const [i, pull] of milestones.entries()) {
      const title = split ? (i ? "Latest approved MR to merge" : "First approved MR to merge") : "Approved MR";
      const x = split ? centers[i] : 540;
      const when = "Merged " + dateLabel(pull.date);
      label(title.toUpperCase(), x, divider + (tall ? 66 : 43), 26, plum, "center");
      text(mrLabel(pull), x, divider + (tall ? 174 : 116), tall ? 100 : 68, red, "center", 410, condensed);
      text(when, x, graph - (tall ? 51 : 27), tall ? 38 : 30, plum, "center", 424, "Arial");
      description.push(title + " " + mrLabel(pull) + " " + when);
    }
  } else if (stats) {
    // Each side pairs a line total with the MR that contributed most to it.
    const highlights = [
      [stats.added, "added", "#136353", "+", "Biggest MR", stats.largest],
      [stats.deleted, "deleted", "#bc3432", "−", "Biggest cleanup", stats.cleanup],
    ];
    highlights.forEach(([amount, action, color, sign, title, record], i) => {
      const x = centers[i];
      const caption = (amount === 1 ? "line " : "lines ") + action;
      const value = sign + number.format(amount);
      pair(x, divider + (tall ? 95 : 67), [value, tall ? 91 : 71, color, 242],
        [caption, tall ? 35 : 30, plum, 193, "Arial"], 14);
      description.push(number.format(amount) + " " + caption);
      if (!record) return;
      const center = split ? x : 540;
      label(title.toUpperCase() + "  /  " + projectName(record.pull).toUpperCase(), center, divider + (tall ? 163 : 113), tall ? 30 : 24, plum, "center");
      const row = graph - (tall ? 46 : 25);
      const size = tall ? 72 : 52;
      pair(center, row, ["!" + record.pull.iid, size, plum, 218],
        [sign + number.format(record.lines), size, color, 218], 20);
      description.push(title + " " + mrLabel(record.pull) + " " + sign + number.format(record.lines));
    });
  }

  // A stereo equalizer runs across the bottom of the sleeve.
  rule(0, graph, 1080, height - graph, plum);
  const max = Math.max(...author.months, 1);
  const peaks = months.filter((_, i) => author.months[i] === max);
  const peakLabel = peaks.length > 2 ? peaks.length + " MONTHS" : peaks.join(" + ");
  const heading = author.focus === "discuss" ? "Topics + replies" : community ? "Monthly " + author.unit + "s" : reviewOnly ? "Approved MRs by merge month" : "Monthly merges";
  const y = graph + (tall ? 66 : 44);
  label(heading.toUpperCase(), left, y, tall ? 32 : 28, cream, "left", 550);
  const unit = community ? author.unit.toUpperCase() : "MR";
  label("PEAK  /  " + peakLabel + "   " + max + " " + unit + (max === 1 ? "" : "S"), right, y,
    tall ? 30 : 26, gold, "right", 401);
  const bottom = height - (tall ? 156 : 109);
  const spacing = (right - left) / 12;
  author.months.forEach((value, i) => {
    const x = left + (i + .5) * spacing;
    const peak = value === max;
    const bar = value ? Math.max(7, Math.round(value / max * (tall ? 175 : 96))) : 0;
    const color = peak ? gold : violet;
    if (value) {
      rule(x - 26, bottom - bar, 52, bar, color);
      for (let j = 13; j < bar - 2; j += 15) rule(x - 26, bottom - j, 52, 2, plum);
      label(value, x, bottom - bar - 10, tall ? 31 : 25, peak ? gold : cream, "center", 77);
    } else {
      rule(x - 26, bottom - 4, 52, 4, "#395687");
    }
    label(months[i], x, bottom + (tall ? 44 : 34), tall ? 29 : 24, peak ? gold : cream, "center");
  });
  rule(left, height - (tall ? 83 : 55), right - left, 2, "#395687");
  const footer = height - (tall ? 31 : 17);
  star(ctx, left + 16, footer - 11, 19, gold, 8);
  text("#KDERewind", left + 48, footer, tall ? 36 : 30, cream, "left", 480, "Arial");
  const dates = author.focus === "combined"
    ? author.coverageDates.replaceAll(", 2026", "").replaceAll(" through ", " to ")
    : "Through " + dateLabel(author.cutoff ?? snapshot.cutoff);
  label(dates.toUpperCase(), right, footer, tall ? 26 : 23, cream, "right", 672);
  description.push(dates);
  description.push(coverLabel(motif) + " illustration", heading, months.map((month, i) => month + " " + author.months[i]).join(", "));
  canvas.setAttribute("aria-label", description.join(". "));
}
