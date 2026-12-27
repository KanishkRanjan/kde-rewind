"use strict";

(() => {
  const dialog = $("movie");
  const canvas = $("film");
  const player = $("screening");
  const status = $("movie-status");
  const button = $("render");
  const save = $("save-movie");
  const share = $("send-movie");
  const meter = $("movie-progress");
  const formats = $("movie-format");
  const fps = 30;
  const bitrate = 6_000_000;
  const audioOption = $("movie-audio");
  let library, job, film, file, resume;

  // Use the same illustrated stage at a fixed size. Controls and browser UI never
  // enter the frame. Leave space at both ends for story viewers' overlays.
  const view = { width:432, height:768, scale:2.5 };
  const ctx = canvas.getContext("2d", {alpha:false});
  let draw;
  function layout(chapter, book) {
    const tall = view.height === 768;
    const top = tall ? 128 : 62;
    const lines = [];
    const ink = book ? "#073e86" : "#fff0cf";
    const accent = book ? "#095ba6" : storyInk.accent;
    let y = 0;
    function line(text, font, color, height, delay) {
      lines.push({text, font, color, y:y + height / 2, delay});
      y += height;
    }
    if (book) line(chapter.label, "italic bold 21px Georgia", accent, 27, 100);
    else line("◀◀  " + chapter.label.toUpperCase(), "bold 15px monospace", accent, 22, 100);
    const title = book ? chapter.title : chapter.title.toUpperCase();
    ctx.font = book ? "800 100px Barlow" : "100px Anton";
    const titleSize = Math.min(tall ? 70 : 55, 36400 / ctx.measureText(title).width);
    y += 7;
    line(title, book ? "800 " + titleSize + "px Barlow" : titleSize + "px Anton", ink, titleSize * 1.15, 200);
    y += 12;
    if (chapter.description) {
      const textSize = chapter.description.length > 96 ? 16 : tall ? 19 : 17;
      ctx.font = "500 " + textSize + "px system-ui,sans-serif";
      let row = "";
      for (const word of chapter.description.split(" ")) {
        const next = row ? row + " " + word : word;
        if (row && ctx.measureText(next).width > 352) {
          line(row, ctx.font, ink, textSize * 1.36, 300);
          row = word;
        } else row = next;
      }
      line(row, ctx.font, ink, textSize * 1.36, 300);
    }
    // Give short titles more scenery. Reserve the viewer's bottom
    // overlay and expand the text area for long MR titles.
    const base = Math.min(tall ? 491 : 352, (tall ? 659 : 507) - y - 19);
    const visual = {left:0, top, width:view.width, height:base - top};
    for (const line of lines) line.y += base + 19;
    return {visual, lines, ink, accent};
  }

  function anniversarySeal(radius, time) {
    const ink = "#073e86";
    ctx.save();
    ctx.scale(radius / 100, radius / 100);
    ctx.setLineDash([]);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 14px monospace";
    ctx.fillStyle = ink;
    ctx.fillText("1996 – 2026", 0, -65);
    ctx.font = "107px Anton";
    ctx.fillStyle = "#fff6da";
    ctx.fillText("30", -3, 2);
    ctx.fillStyle = ink;
    ctx.fillText("30", 0, -2);
    ctx.fillRect(-82, 48, 164, 28);
    ctx.fillStyle = "#fff6da";
    ctx.font = "800 21px Barlow";
    ctx.fillText("YEARS OF KDE", 0, 62);
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8;
      const distance = 117 + 4 * Math.sin(time * .003 + i);
      star(ctx, Math.cos(angle) * distance, Math.sin(angle) * distance,
        i % 2 ? 3 : 6, i % 2 ? ink : "#ee8526");
    }
    ctx.restore();
  }

  function paperPage(visual, index, t, final) {
    const r = Math.max(1, Math.min(150, visual.height * .42));
    ctx.save();
    ctx.fillStyle = "#fff6da";
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.translate(216, visual.top + visual.height/2);
    ctx.fillStyle = final ? "#ffcc50" : ["#ffcc50","#85daf8","#ffc095","#99e4cd"][index%4];
    ctx.beginPath();
    ctx.arc(0,0,r,0,Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = "#095ba6";
    ctx.setLineDash([4,4]);
    ctx.beginPath();
    ctx.arc(0,0,r+6,0,Math.PI*2);
    ctx.stroke();
    if (final) anniversarySeal(r, t);
    else gear(ctx,r*.77,"#073e86",t*.00025);
    for (let i=0;i<4;i++) {
      star(ctx,(i%2 ? 1 : -1)*r*.9,(i<2 ? -1 : 1)*r*.78,
        10+3*Math.sin(i+t*.004), i%3 ? "#ee8526" : "#095ba6");
    }
    ctx.restore();
  }

  function makeFilm(author, ratio, chapters, book) {
    const opening = book ? 0 : introDuration;
    view.height = ratio === "story" ? 768 : 540;
    sizeCanvas(canvas, view);
    draw ??= storyStage(canvas, null, view);
    const layouts = chapters.map(chapter => layout(chapter, book));
    const last = chapters.length - 1;
    const frames = Math.ceil((opening + last * chapterTime + finaleTime) * fps / 1000);
    function paint(ms) {
      const intro = ms < opening;
      const time = Math.max(0, ms - opening);
      const index = Math.min(last, Math.floor(time / chapterTime));
      const t = time - index * chapterTime;
      const chapter = chapters[index];
      const {visual, lines, ink, accent} = layouts[index];
      view.visual = visual;
      if (book) paperPage(visual, index, t, index === last);
      else draw(chapter.artIndex, index === last ? t : Math.min(t, duration), false);
      ctx.save();
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      const mast = ratio === "story" ? 85 : 24;
      ctx.font = "800 23px Barlow";
      ctx.fillStyle = ink;
      ctx.fillText("KDE REWIND 2026", 216, mast);
      const offset = ctx.measureText("KDE REWIND 2026").width / 2 + 16;
      star(ctx, 216 - offset, mast, 8, accent);
      star(ctx, 216 + offset, mast, 8, accent);
      ctx.fillStyle = accent;
      ctx.font = "bold 14px monospace";
      ctx.fillText(contributorLabel(author), 216, mast + 24, 350);
      for (const line of lines) {
        const entry = index ? Math.min(1, Math.max(0, (t - line.delay) / 620)) : 1;
        ctx.globalAlpha = 1 - (1 - entry) ** 3;
        ctx.font = line.font;
        const y = line.y + 22 * (1 - ctx.globalAlpha);
        if (line.font.endsWith("Anton")) {
          ctx.fillStyle = "#087bcf";
          ctx.fillText(line.text, 214.5, y + 2.6, 370);
        }
        ctx.fillStyle = line.color;
        ctx.fillText(line.text, 216, y, 370);
      }
      ctx.restore();
      if (intro) telescopeIntro(canvas, null, ms / introDuration, view);
      const destination = t >= duration ? index + 1 : index;
      const progress = .5 + (time - destination * chapterTime) / waveDuration;
      if (destination > 0 && destination <= last && progress >= 0 && progress < 1) {
        if (book) turnPaper(canvas, progress, false, view);
        else drawTide(canvas, progress, false, view);
      }
    }
    return {paint, frames, book, count:chapters.length, login:author.login, ratio};
  }

  function loadLibrary() {
    if (!library) library = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "mediabunny-1.66.8.min.js";
      script.onload = () => resolve(window.Mediabunny);
      script.onerror = () => {
        library = null;
        reject(new Error("Could not load the video encoder."));
      };
      document.head.append(script);
    });
    return library;
  }

  async function encode(movie, signal, withAudio) {
    const {Output, BufferTarget, CanvasSource, Mp4OutputFormat, WebMOutputFormat, canEncodeVideo} = movie.lib;
    const options = {width:canvas.width, height:canvas.height, bitrate, frameRate:fps};
    const audioOptions = {numberOfChannels:2, sampleRate:48000, bitrate:160000};
    const supportsAudio = codec => !withAudio || movie.lib.canEncodeAudio(codec, audioOptions);
    const mp4 = await canEncodeVideo("avc", options) && await supportsAudio("aac");
    const codec = mp4 ? "avc" : "vp9";
    if (!mp4 && !(await canEncodeVideo(codec, options) && await supportsAudio("opus"))) {
      throw new DOMException("No compatible video encoder", "NotSupportedError");
    }
    signal.throwIfAborted();
    let mix, audio;
    if (withAudio) {
      status.textContent = "Mixing music and effects…";
      mix = await soundtrack.render(movie.count, movie.frames / fps, movie.book);
      signal.throwIfAborted();
      audio = new movie.lib.AudioBufferSource({codec:mp4 ? "aac" : "opus", bitrate:audioOptions.bitrate});
    }
    const ext = mp4 ? "mp4" : "webm";
    const target = new BufferTarget();
    const output = new Output({target, format:mp4 ? new Mp4OutputFormat({fastStart:"in-memory"}) : new WebMOutputFormat()});
    const source = new CanvasSource(canvas, {codec, bitrate, keyFrameInterval:2});
    output.addVideoTrack(source, {frameRate:fps});
    if (audio) output.addAudioTrack(audio);
    let updated = -1;
    try {
      await output.start();
      for (let frame = 0; frame < movie.frames; frame++) {
        signal.throwIfAborted();
        // Interleave half-second blocks to keep both encoders moving together.
        if (audio && frame % 15 === 0) {
          const start = frame * mix.sampleRate / fps;
          const length = Math.min(mix.length - start, mix.sampleRate / 2);
          const block = new AudioBuffer({length, sampleRate:mix.sampleRate, numberOfChannels:2});
          for (let ch = 0; ch < 2; ch++) mix.copyFromChannel(block.getChannelData(ch), ch, start);
          await audio.add(block);
        }
        movie.paint(frame * 1000 / fps);
        await source.add(frame / fps, 1 / fps);
        signal.throwIfAborted();
        const percent = Math.floor(frame / movie.frames * 100);
        if (updated !== percent) {
          meter.value = updated = percent;
          if (percent % 10 === 0) status.textContent = "Rendering " + ext.toUpperCase() + " · " + percent + "%";
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      await output.finalize();
      return new File([target.buffer], "kde-rewind-2026-" + movie.login + (movie.book ? "-book-" : "-") + movie.ratio + (withAudio ? "-sound." : "-silent.") + ext,
        {type:"video/" + ext});
    } finally {
      if (output.state !== "finalized") await output.cancel();
    }
  }

  function clearMovie() {
    job?.abort();
    job = null;
    film = file = null;
    player.pause();
    player.removeAttribute("src");
    player.load();
    if (save.href) URL.revokeObjectURL(save.href);
    save.removeAttribute("href");
    save.hidden = share.hidden = player.hidden = meter.hidden = true;
    button.hidden = canvas.hidden = audioOption.disabled = formats.disabled = false;
    button.disabled = true;
  }

  async function configure() {
    clearMovie();
    const author = selected;
    const book = bookMode;
    $("movie-title").textContent = book ? "Book video" : "Your film";
    const ratio = formats.querySelector(":checked").value;
    const controller = job = new AbortController();
    status.textContent = "Preparing preview…";
    $("movie-details").textContent = contributorLabel(author);
    $("movie-meta").textContent = "";
    button.textContent = "Create video";
    try {
      const chapters = makeScenes(author, {video: true});
      const [lib] = await Promise.all([loadLibrary(), document.fonts.load("800 60px Barlow"),
        document.fonts.load("60px Anton"), ...(book ? [] : chapters.map(scene => sceneArt(scene.artIndex).decode()))]);
      if (controller.signal.aborted) return;
      film = {...makeFilm(author, ratio, chapters, book), lib};
      film.paint(introDuration + 2350);
      $("movie-details").textContent = film.count + " chapters · " + Math.round(film.frames / fps) + " seconds" + (audioOption.checked ? " · Stereo" : " · Silent");
      $("movie-meta").textContent = "1080 × " + canvas.height + " px · 30 fps";
      status.textContent = book ? "Includes page turns, your stats, KDE gear artwork, and a 30th anniversary finale." : "Your Rewind, from the telescope to the fireworks. Created on this device.";
      button.disabled = false;
    } catch (error) {
      if (!controller.signal.aborted) {
        status.textContent = "Couldn’t load the preview. Check your connection and reopen video export.";
        console.error(error);
      }
    }
  }

  async function render() {
    if (!film || !job) return;
    if (formats.disabled) {
      configure();
      return;
    }
    const {signal} = job;
    formats.disabled = audioOption.disabled = true;
    meter.value = 0;
    meter.hidden = false;
    button.textContent = "Cancel";
    status.textContent = "Checking video support…";
    try {
      const result = await encode(film, signal, audioOption.checked);
      if (signal.aborted) return;
      file = result;
      player.src = save.href = URL.createObjectURL(file);
      save.download = file.name;
      const ext = file.type.split("/")[1].toUpperCase();
      save.textContent = "Download " + ext + " ↓";
      status.textContent = (file.size / 1e6).toFixed(1) + " MB · " +
        (ext === "MP4" ? "Your film is ready." : "This browser supports WebM. For MP4, try Chrome or Safari.");
      canvas.hidden = button.hidden = meter.hidden = true;
      player.hidden = save.hidden = false;
      formats.disabled = audioOption.disabled = false;
      share.hidden = !navigator.canShare?.({files:[file]});
      save.focus({preventScroll:true});
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      meter.hidden = true;
      formats.disabled = audioOption.disabled = false;
      button.textContent = "Try again";
      status.textContent = audioOption.checked
        ? "Couldn’t create a video with sound. Uncheck music and effects for a silent video, or try another browser."
        : error.name === "NotSupportedError" ?
        "Video encoding is unavailable here. Open this page in a recent Chrome or Safari browser." :
        "Couldn’t finish the video. Close other tabs and try again.";
    }
  }

  function open() {
    if (!selected) return;
    resume = story.open && !paused;
    if (resume) $("pause").click();
    audioOption.checked = soundtrack.enabled;
    dialog.showModal();
    configure();
  }
  $("video").onclick = $("final-video").onclick = open;
  $("movie-close").onclick = () => dialog.close();
  dialog.onclose = () => {
    clearMovie();
    if (resume && story.open && paused) $("pause").click();
  };
  formats.onchange = audioOption.onchange = configure;
  button.onclick = render;
  share.onclick = async () => {
    try {
      await navigator.share({files:[file]});
    } catch (error) {
      if (error.name !== "AbortError") status.textContent = "Sharing failed. Download the video to share it manually.";
    }
  };
})();
