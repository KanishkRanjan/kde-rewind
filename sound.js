"use strict";

// Playback and export use the same cues. All times here are in seconds.
const soundtrack = (() => {
  let context, clips, playing, loading, wave;
  const waveRate = index => [1, 1.08, .96][index % 3];
  const waveVolume = 1.55;
  let enabled = true;
  try { enabled = localStorage.getItem("kde-rewind-sound") !== "off"; } catch {}

  function load() {
    if (!loading) loading = new Promise((resolve, reject) => {
      if (window.rewindClips) return resolve();
      const script = document.createElement("script");
      script.src = "audio-data.js";
      script.onload = resolve;
      script.onerror = () => reject(new Error("Unable to load sound"));
      document.head.append(script);
    }).then(async () => {
      const decoder = new OfflineAudioContext(2, 1, 48000);
      const audio = {};
      await Promise.all(Object.entries(window.rewindClips).map(async ([key, base64]) => {
        const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
        audio[key] = await decoder.decodeAudioData(bytes.buffer);
      }));
      clips = audio;
    }).catch(error => {
      loading = null;
      throw error;
    });
    return loading;
  }

  function mix(ctx, count, offset, includeWaves, book = false) {
    const intro = book && includeWaves ? 0 : introDuration;
    const finale = (intro + (count - 1) * chapterTime) / 1000;
    const end = finale + finaleTime / 1000;
    if (offset >= end) return null;
    const bus = ctx.createGain();
    bus.connect(ctx.destination);
    const start = ctx.currentTime;
    const sources = [];
    const clock = t => start + t - offset;
    bus.gain.setValueAtTime(0, start);
    bus.gain.linearRampToValueAtTime(1, Math.min(start + .02, clock(end)));
    bus.gain.setValueAtTime(1, Math.max(start + .02, clock(end - .45)));
    bus.gain.linearRampToValueAtTime(0, clock(end));

    function cue(buffer, at, volume, rate = 1, pan = 0, from = 0) {
      const skip = from + Math.max(0, offset - at) * rate;
      if (skip >= buffer.duration || at >= end) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      const level = ctx.createGain();
      level.gain.value = volume;
      const balance = ctx.createStereoPanner();
      balance.pan.value = pan;
      source.connect(level).connect(balance).connect(bus);
      source.start(Math.max(start, clock(at)), skip);
      source.stop(clock(end));
      sources.push(source);
      return level.gain;
    }

    // Shorter recaps crossfade into the same closing phrase under the last wave.
    const join = finale - .4;
    if (count === 9 && intro) {
      cue(clips.score, 0, .66);
    } else {
      if (offset < finale) {
        const bed = cue(clips.score, 0, .66);
        bed.setValueAtTime(.66 * Math.min(1, (finale - offset) / .4), clock(Math.max(offset, join)));
        bed.linearRampToValueAtTime(0, clock(finale));
      }
      const ending = cue(clips.score, join, .66, 1, 0, clips.score.duration - (end - join));
      if (ending && offset < finale) {
        ending.setValueAtTime(.66 * Math.max(0, (offset - join) / .4), clock(Math.max(offset, join)));
        ending.linearRampToValueAtTime(.66, clock(finale));
      }
    }
    if (!book) cue(clips.launch, introDuration / 1000 - .08, .97);
    if (includeWaves) {
      for (let i = 1; i < count; i++) {
        const crest = (intro + i * chapterTime) / 1000;
        const rate = book ? 1.65 : waveRate(i);
        cue(clips.swell, crest - .44 / rate, book ? waveVolume * .48 : waveVolume, rate);
      }
    }
    for (let i = 0; !book && i < 6; i++) {
      const rate = [.9, 1.17, 1, 1.24, .94, 1.1][i];
      cue(clips.burst, finale + firstBurst + i * burstInterval - .055 / rate,
        i % 2 ? .86 : 1.13, rate, i % 2 ? .42 : -.42);
    }
    return {count, origin:start - offset, stop() {
      const now = ctx.currentTime;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setTargetAtTime(0, now, .005);
      for (const source of sources) source.stop(now + .025);
    }};
  }

  function stopWave() {
    wave?.stop();
    wave = null;
  }

  // Audible once per live page turn, independent of score resynchronization.
  function turnPage(index, book) {
    if (!enabled || !clips || context?.state !== "running") return;
    stopWave();
    const source = context.createBufferSource();
    const level = context.createGain();
    source.buffer = clips.swell;
    source.playbackRate.value = book ? 1.65 : waveRate(index);
    level.gain.value = book ? waveVolume * .48 : waveVolume;
    source.connect(level).connect(context.destination);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      if (wave === source) wave = null;
    };
    wave = source;
    source.start();
  }

  function stop() {
    playing?.stop();
    playing = null;
    stopWave();
  }

  function label() {
    const button = document.getElementById("sound");
    const audible = enabled && (!context || context.state === "running");
    button.title = audible ? "Mute sound" : "Enable sound";
    button.setAttribute("aria-label", button.title);
    button.dataset.muted = !audible;
  }

  // Unlock audio during the user's play/toggle gesture. Decoding may finish
  // later, so always join at the current story position.
  async function unlock() {
    if (!enabled) return;
    try {
      if (!context || context.state === "closed") {
        context = new AudioContext();
        context.onstatechange = () => {
          label();
          if (context.state === "running") syncStorySound();
        };
      }
      const resumed = context.resume();
      label();
      await Promise.all([resumed, load()]);
      label();
      syncStorySound();
    } catch {
      enabled = false;
      stop();
      label();
      document.getElementById("sound").title = "Sound unavailable. Click to retry";
    }
  }

  function sync(count, time, book) {
    if (!enabled || !clips || context?.state !== "running") return;
    if (playing?.count === count && Math.abs(context.currentTime - playing.origin - time) < .16) return;
    playing?.stop();
    playing = mix(context, count, time, false, book);
  }

  async function render(count, seconds, book = false) {
    await load();
    const offline = new OfflineAudioContext(2, Math.round(seconds * 48000), 48000);
    mix(offline, count, 0, true, book);
    return offline.startRendering();
  }

  label();
  document.getElementById("sound").onclick = () => {
    // A browser may leave resume() pending until a new tap. In that
    // case the speaker button should retry immediately instead of muting.
    enabled = !enabled || (context != null && context.state !== "running");
    try { localStorage.setItem("kde-rewind-sound", enabled ? "on" : "off"); } catch {}
    label();
    if (enabled) unlock();
    else stop();
  };
  return {unlock, stop, stopWave, turnPage, sync, render, get enabled() { return enabled; }};
})();
