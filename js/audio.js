// 8分音符ごとのメロディーと小節ごとのベース（MIDIノート番号、0は休符）。
const songs = {
  normal: { bpm: 122, wave: "triangle", bass: [48, 45, 41, 43], notes: [
    72, 0, 76, 79, 0, 76, 74, 0, 69, 72, 0, 76, 0, 72, 0, 0,
    69, 0, 72, 77, 0, 81, 79, 0, 74, 0, 71, 0, 74, 76, 0, 0
  ] },
  praise: { bpm: 144, wave: "sine", bass: [50, 54, 55, 57], notes: [
    78, 81, 86, 0, 81, 0, 86, 0, 85, 81, 78, 73, 0, 78, 81, 0,
    79, 83, 86, 0, 83, 79, 86, 0, 88, 0, 85, 81, 0, 85, 88, 0
  ] },
  insult: { bpm: 98, wave: "square", bass: [45, 41, 44, 40], notes: [
    69, 0, 0, 72, 0, 71, 70, 0, 69, 65, 0, 0, 60, 0, 0, 0,
    68, 0, 71, 0, 74, 0, 71, 0, 68, 0, 64, 65, 0, 64, 0, 0
  ] }
};

export function setupAudio(notify) {
  const button = document.querySelector("#audio-button");
  const adjust = document.querySelector("#volume-button");
  const volume = document.querySelector("#volume");
  const mixer = document.querySelector("#mixer");
  let ctx, master, timer, next, step;
  let active = false;
  let mode = "normal";

  function tone(note, start, length, amplitude, wave = "triangle") {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.value = 440 * 2 ** ((note - 69) / 12);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(amplitude, start + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + length);
  }

  function schedule() {
    if (!active || ctx.state !== "running") return;
    const song = songs[mode];
    const beat = 30 / song.bpm;
    next = Math.max(next, ctx.currentTime);
    while (next < ctx.currentTime + .11) {
      const note = song.notes[step];
      const root = song.bass[Math.floor(step / 8)];
      if (note) tone(note, next, beat * 1.8, song.wave === "square" ? .042 : .14, song.wave);
      if (step % 2 === 0) tone(root + (step % 4 ? 7 : 0), next, beat * 2.3, .17, "sine");
      if (step % 4 === 2) tone(89, next, .044, .04, "square");
      step = (step + 1) % song.notes.length;
      next += beat;
    }
  }

  function switchMode(value) {
    mode = value;
    step = 0;
    next = (ctx?.currentTime || 0) + .03;
  }

  function showVolume(value) {
    mixer.hidden = !value;
    adjust.setAttribute("aria-expanded", String(value));
  }

  function display(value) {
    active = value;
    adjust.hidden = !value;
    showVolume(value);
    button.setAttribute("aria-pressed", String(active));
    button.querySelector("span").textContent = active ? "ON" : "OFF";
    button.querySelector("use").setAttribute("href", active ? "#icon-sound" : "#icon-mute");
  }

  function stop(failed = false) {
    clearInterval(timer);
    display(false);
    ctx?.close().catch(() => {});
    ctx = null;
    if (failed) notify("音声を再生できませんでした。消音で続けられます。");
  }

  button.addEventListener("click", async () => {
    if (active) return stop();
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = volume.value / 100;
      master.connect(ctx.destination);
      display(true);
      const starting = ctx;
      await ctx.resume();
      if (ctx !== starting) return;
      if (ctx.state !== "running") return stop(true);
      switchMode(mode);
      timer = setInterval(() => {
        try { schedule(); } catch { stop(true); }
      }, 65);
    } catch { stop(true); }
  });

  adjust.addEventListener("click", () => showVolume(mixer.hidden));
  volume.addEventListener("input", () => {
    mixer.querySelector("output").textContent = volume.value + "%";
    if (active) master.gain.setTargetAtTime(volume.value / 100, ctx.currentTime, .015);
  });
  for (const event of ["pointerdown", "focusin"]) {
    document.addEventListener(event, e => {
      if (!mixer.hidden && !e.target.closest(".sound-control")) showVolume(false);
    });
  }
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !mixer.hidden) {
      showVolume(false);
      adjust.focus();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (active) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => stop(true));
  });

  function play(type) {
    if (!active) return;
    try {
      const notes = {
        roll: [55, 55, 55, 57, 59, 59, 62, 62, 64, 67, 71, 74],
        appeal: [72, 65, 60],
        retake: [76, 81],
        normal: [64, 67, 72, 79],
        praise: [62, 66, 69, 74, 0, 74, 78, 81, 86],
        insult: [64, 61, 58, 55, 49, 40]
      }[type];
      notes.forEach((note, i) => {
        if (!note) return;
        const start = ctx.currentTime + i * (type === "roll" ? .082 : .117);
        tone(note, start, type === "roll" ? .1 : .55, .32);
        if (type === "praise") tone(note - 12, start, .4, .062, "sawtooth");
      });
    } catch { stop(true); }
  }
  return { play, switchMode };
}
