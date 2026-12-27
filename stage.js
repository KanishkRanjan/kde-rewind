"use strict";

const firstBurst = .9;
const burstInterval = .88;
const storyInk = {
  sky: "#021039",
  accent: "#ffca54",
  waves: ["#06439d", "#138aed", "#9de4ff"]
};

// An export supplies a fixed logical viewport, independent of the browser window.
function sizeCanvas(canvas, view) {
  const scale = view?.scale ?? Math.min(devicePixelRatio, 1.6);
  const width = view?.width ?? canvas.clientWidth;
  const height = view?.height ?? canvas.clientHeight;
  if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return ctx;
}


// The cards and the player use the same unmoving prints underneath the animation.
const framing = {4:1.7, 5:1.64, 6:1.64, 7:1.48};
const sceneNames = ["Launch","Summit","Desktop","Fireworks","Station","Cleanup","Repairs","Crew","Telescope"];
function sceneArt(index) {
  return illustrations[motifs.indexOf(sceneNames[index])];
}

function storyStage(canvas, visual, view) {
  const subjects = animatePrint();
  return (index, milliseconds, still) => {
    const ctx = sizeCanvas(canvas, view);
    const w = view?.width ?? canvas.clientWidth;
    const h = view?.height ?? canvas.clientHeight;
    const portrait = !!view || matchMedia("(max-aspect-ratio: 9/10), (max-width:700px) and (orientation:portrait)").matches;
    const bounds = view?.visual ?? visual.getBoundingClientRect();
    const clock = still ? (index === 3 ? 3.08 : 2.35) : milliseconds / 1000;
    const {sky, accent} = storyInk;
    ctx.fillStyle = sky;
    ctx.fillRect(0,0,w,h);

    // The subjects occupy the right side of each print. Crop the empty
    // left sky first, then extend the sky instead of clipping a face or flag.
    const image = sceneArt(index);
    const aspect = image?.naturalWidth ? image.naturalWidth / image.naturalHeight : 16 / 9;
    const headroom = Math.min(86, h * .115);
    const telescope = !view && index === 8;
    const cropLimit = w * (framing[index] ?? 1.8);
    let width, height;
    if (view) {
      // Video exports keep their original fixed framing.
      height = Math.min(bounds.height, w * 1.12);
      width = Math.max(w, Math.min(height * 1.78, cropLimit));
    } else {
      // Reserve the controls before scaling. Keep wide subjects out of
      // the headline on square displays and crop left sky on phones.
      const available = portrait ? bounds.height : h - headroom;
      const landscapeWidth = index === 7 ? 1.04 : telescope ? 1.07 : 1.18;
      width = Math.min(available * aspect, portrait ? cropLimit : w * landscapeWidth);
      height = width / aspect;
    }
    const left = w - width;
    // Share spare height above and below the print in near-square windows.
    // The foreground fades into the navigation area instead of ending in a seam.
    const lift = portrait ? 0 : Math.max(0, h - headroom - height) * .60;
    const base = portrait ? bounds.top + bounds.height : h - lift;
    const top = base - height;
    if (image?.naturalWidth && height > 0) {
      ctx.save();
      ctx.translate(left, top);
      ctx.scale(width / 768, view ? height / 432 : width / 768);
      ctx.drawImage(image, 0, 0, 768, view ? 432 : 768 / aspect);
      if (telescope) {
        // The source print cuts through the sun at its top edge. Trim the
        // exposed corners along the disc's curve, clear of the lens at x=714.
        ctx.fillStyle = sky;
        ctx.beginPath();
        ctx.moveTo(492, -1);
        ctx.lineTo(492, 17);
        ctx.quadraticCurveTo(579, -13, 666, 17);
        ctx.lineTo(666, -1);
        ctx.fill();
      }
      subjects(ctx, index, clock);
      ctx.restore();
    }

    function shade(x,y,dx,dy,stops) {
      const gradient = ctx.createLinearGradient(x,y,x+dx,y+dy);
      for (const [stop,color] of stops) gradient.addColorStop(stop,color);
      ctx.fillStyle = gradient;
      ctx.fillRect(0,0,w,h);
    }
    shade(0,top,0,height*(telescope ? .01 : .10),[[0,sky],[1,sky+"00"]]);
    if (lift > 0) {
      const fade = Math.min(height * .17, lift * 1.8);
      shade(0,base-fade,0,fade,[[0,sky+"00"],[1,sky]]);
    }
    if (left > 0) {
      shade(left,0,width*.23,0,[[0,sky],[1,sky+"00"]]);
      // Continue the star field through the extra space on wide displays.
      ctx.save();
      ctx.fillStyle = "#cce9ff";
      for (let i = 1; i <= Math.ceil(left * h / 7500); i++) {
        const x = (i * .618034 % 1) * (left + width * .12);
        const y = (i * .414214 % 1) * h;
        ctx.globalAlpha = .35 + .18 * Math.sin(i + clock);
        ctx.beginPath();
        ctx.arc(x, y, .7 + (i % 4) * .23, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (portrait) {
      // A three-color print edge connects art and copy without a box.
      for (const [i,color] of ["#169ef2",accent,sky].entries()) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, base-5+i*3);
        ctx.lineTo(w, base-16+i*3);
        ctx.lineTo(w,h);
        ctx.lineTo(0,h);
        ctx.fill();
      }
    } else {
      shade(0,0,w*.53,0,[[0,sky+"b0"],[.62,index === 7 ? sky+"da" : sky+"68"],[1,sky+"00"]]);
      shade(0,h*.75,0,h*.25,[[0,"#010b2400"],[1,"#010b24f0"]]);
    }
  };
}

// Sweep the old scene away in layers. Only change the text once it is fully covered.
function drawTide(canvas, progress, backwards, view) {
  const ctx = sizeCanvas(canvas, view);
  const w = view?.width ?? canvas.clientWidth;
  const h = view?.height ?? canvas.clientHeight;
  if (!view) ctx.clearRect(0,0,w,h);
  ctx.save();
  if (backwards) {
    ctx.translate(w,h);
    ctx.rotate(Math.PI);
  }
  for (let i = 0; i < 3; i++) {
    const edge = h * (1.2 - 3.08 * progress + i * .11);
    const swell = x => .13 * h * Math.sin(x / w * 5.3 - progress * 4 + i * .42);
    ctx.beginPath();
    for (let x = 0; x < w + 10; x += 9) ctx.lineTo(x, edge + swell(x));
    for (let x = w + 9; x >= -9; x -= 9) ctx.lineTo(x, edge + h * 1.48 + swell(x));
    ctx.fillStyle = storyInk.waves[i];
    ctx.fill();
  }
  ctx.restore();
}
