"use strict";

// Tyson Tan, KDE mascot gallery. The WebP files keep the source names.
const mascotArt = {
  Anniversary: "Mascot-konqi-kde30logo-30-gear-kde",
  Katie: "Mascot-katie-kde30logo-katie",
  Kori: "Mascot-kori-kde30logo-kori",
  Developer: "Mascot_konqi-app-dev",
  "Bug hunt": "Mascot_konqi-support-bughunt",
  Messenger: "Mascot_konqi-commu-mail",
  Artist: "Mascot_konqi-app-graphics",
  Rockstar: "Mascot_konqi-app-multimedia",
  Kandalf: "Mascot-kandalf-kde6",
};

function gallerySky(ctx, w, h, x, y, radius, motif) {
  ctx.save();
  ctx.fillStyle = "#021039";
  ctx.fillRect(0, 0, w, h);
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  const tau = 2 * Math.PI;
  function ring(r, color, width, start = 0, end = tau) {
    ctx.beginPath();
    ctx.arc(0, 0, r, start, end);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  const glow = ctx.createRadialGradient(0, 0, .1, 0, 0, 1.8);
  glow.addColorStop(0, "#14baff");
  glow.addColorStop(.52, "#064bb6");
  glow.addColorStop(1, "#02103900");
  ctx.fillStyle = glow;
  ctx.fillRect(-2, -2, 4, 4);
  // Screen-printed dots fade out beyond the blue disk.
  ctx.fillStyle = "#38bbff66";
  ctx.beginPath();
  for (let i = -32; i <= 32; i++) {
    for (let j = -32; j <= 32; j++) {
      const d = Math.hypot(i,j);
      if (d < 20 || d > 32) continue;
      ctx.moveTo(i/22 + .017*(32-d)/12, j/22);
      ctx.arc(i/22, j/22, .017*(32-d)/12, 0, tau);
    }
  }
  ctx.fill();
  ring(1, "#83e7ff", .008);
  if (motif === "Bug hunt") {
    for (const r of [.56, .79, 1.12]) ring(r, "#87e8ff99", .006);
    for (let i=0; i<60; i++) ring(1.06, i%5 ? "#adeaff" : "#ffca54", i%5 ? .025 : .08, i*tau/60, i*tau/60+.012);
  } else if (["Kandalf", "Artist", "Rockstar"].includes(motif)) {
    for (let i=0; i<32; i++) {
      const a = i*tau/32;
      ring(1.03, i%4 ? "#38bbff77" : "#ffca54", i%4 ? .18 : .42, a, a+.015);
    }
    ring(.88, "#ffca54", .014);
  } else {
    ctx.save();
    ctx.rotate(motif === "Katie" || motif === "Messenger" ? .37 : -.43);
    ctx.scale(1,.29);
    for (const [r,c,b] of [[1.98,"#0b61d8",.36],[1.77,"#39c9ff",.09],[1.67,"#ffca54",.04]]) {
      ring(r,c,b);
    }
    ring(1.67,"#fff0cf",.055,0,.42);
    ctx.restore();
  }
  for (let i=1;i<=86;i++) {
    const a = i*2.4, r = 1.13 + (i*.3717%1)*2.3;
    const size = i%7 ? .012 : .078;
    ctx.save();
    ctx.translate(Math.cos(a)*r,Math.sin(a)*r);
    ctx.globalAlpha = .78+.21*Math.sin(i);
    ctx.fillStyle = i%3 ? "#fff0cf" : "#ffca54";
    ctx.beginPath();
    for(let j=0;j<8;j++) {
      const s = j%2 ? size*.29 : size;
      ctx.lineTo(Math.cos(j*tau/8)*s,Math.sin(j*tau/8)*s);
    }
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // Fade the orbit behind the poster lettering.
  const mask = ctx.createLinearGradient(0,0,w,0);
  mask.addColorStop(0, "#021039");
  mask.addColorStop(.42, "#021039ed");
  mask.addColorStop(.57, "#02103900");
  ctx.save();
  ctx.fillStyle = mask;
  ctx.fillRect(0,0,w,h);
  ctx.restore();
}

function mascotPrint(image, height, motif) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const size = Math.min(height - 54, 572, 560 * image.naturalHeight / image.naturalWidth);
  const width = size * image.naturalWidth / image.naturalHeight;
  const y = height / 2 - 14;
  gallerySky(ctx,1080,height,785,y,Math.min(height - 54, 572)*.44, motif);
  ctx.shadowColor = "#001743aa";
  ctx.shadowOffsetY = 9;
  ctx.drawImage(image,785-width/2,y-size/2,width,size);
  return canvas;
}

// Still pages share the same contribution data as the classic player.
const bookArt = {
  ...mascotArt,
  Search: "Mascot_konqi-support-search",
  Friends: "Mascot_20140702_konqui-group",
  Engineer: "Mascot_konqi-app-utilities",
  Laptop: "Mascot_konqi-app-dev-katie",
};
function bookPages(chapters, focus) {
  const names = ["Katie", "Rockstar", "Developer", "Anniversary", "Engineer",
    "Search", "Artist", "Friends", "Laptop"];
  const used = new Set();
  return chapters.map(({artIndex}, index) => {
    if (index === chapters.length - 1) {
      return "mascots/" + mascotArt.Anniversary + ".webp";
    }
    let name = names[artIndex];
    if (focus === "triage" && artIndex === 5 || focus === "combined" && artIndex === 5) name = "Bug hunt";
    if (focus && artIndex === 6) name = "Messenger";
    if (focus === "triage" && index === 0 && !chapters.some(c => c.artIndex === 5)) name = "Bug hunt";
    if (used.has(name)) name = ["Kori", "Kandalf", "Artist", "Developer"].find(n => !used.has(n));
    used.add(name);
    return "mascots/" + bookArt[name] + ".webp";
  });
}

// Turn the blank reverse of a sheet across the spread. At halfway the
// sheet covers the viewport, so the illustrations themselves stay still.
function turnPaper(canvas, progress, backwards, view) {
  const ctx = sizeCanvas(canvas, view);
  const w = view?.width ?? canvas.clientWidth, h = view?.height ?? canvas.clientHeight;
  const t = .5 - Math.cos(Math.PI * progress) / 2;
  const span = w + h * .23;
  const leading = (1 - 2*t) * span;
  const trailing = (2 - 2*t) * span;
  const curl = Math.min(w * .24, 190) * Math.sin(Math.PI * t);
  if (!view) ctx.clearRect(0, 0, w, h);
  ctx.save();
  if (backwards) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  // The lower corner lifts first, with a bowed edge and a moving shadow.
  function edge(x, bend, reverse) {
    if (reverse) ctx.quadraticCurveTo(x - h*.115 + bend, h/2, x, -2);
    else ctx.quadraticCurveTo(x - h*.115 + bend, h/2, x - h*.23, h+2);
  }
  ctx.beginPath();
  ctx.moveTo(leading,-2);
  edge(leading,-curl,false);
  ctx.lineTo(trailing-h*.23,h+2);
  edge(trailing,curl,true);
  ctx.closePath();
  ctx.shadowColor = "#041f4a55";
  ctx.shadowBlur = curl*.36;
  ctx.fillStyle = "#fffae9";
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.clip();
  const fold = ctx.createLinearGradient(leading,0,trailing,h*.23);
  for (const [stop, color] of [[0,"#c8ae80"],[.045,"#fffef6"],[.2,"#fff5d9"],[.74,"#fff6da"],[.94,"#edd9ae"],[1,"#fffdf3"]]) fold.addColorStop(stop,color);
  ctx.fillStyle = fold;
  ctx.fillRect(0,0,w,h);
  for (const [offset,color,width] of [[13,"#07539b",4],[21,"#f7b539",2]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(leading+offset,-2);
    edge(leading+offset,-curl,false);
    ctx.stroke();
  }
  ctx.restore();
}
