/* All sound is synthesized. Nothing starts before a click, tap or key. */
(function () {
  "use strict";

  var context = null;
  var master = null;
  var effects = null;
  var music = null;
  var noise = null;
  var muted = false;
  var musicOn = true;
  var nextBeat = 0;
  var beat = 0;
  var lastPlayed = {};

  var SCALE = [0, 2, 4, 7, 9];
  var CHORDS = [
    [45, 52, 57, 61],
    [42, 49, 57, 61],
    [38, 50, 57, 66],
    [40, 52, 59, 64]
  ];
  var MELODY = [0, 4, 2, 5, 3, 7, 6, 4, 1, 5, 3, 8, 7, 5, 2, 4];

  function pitch(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
  }

  function ready() {
    return context && context.state === "running" && !muted;
  }

  /* Drops repeats that would stack into a burst of clipping. */
  function limited(name, gap) {
    var now = context.currentTime;
    if (lastPlayed[name] !== undefined && now - lastPlayed[name] < gap) return true;
    lastPlayed[name] = now;
    return false;
  }

  function tone(options) {
    var start = context.currentTime + (options.delay || 0);
    var length = options.length || 0.15;
    var osc = context.createOscillator();
    var gain = context.createGain();
    osc.type = options.wave || "sine";
    osc.frequency.setValueAtTime(options.from, start);
    if (options.to) osc.frequency.exponentialRampToValueAtTime(options.to, start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(options.level || 0.2, start + (options.attack || 0.004));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain);
    gain.connect(options.out || effects);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  function hiss(options) {
    var start = context.currentTime + (options.delay || 0);
    var source = context.createBufferSource();
    var filter = context.createBiquadFilter();
    var gain = context.createGain();
    source.buffer = noise;
    source.loop = true;
    filter.type = options.filter || "bandpass";
    filter.frequency.setValueAtTime(options.from, start);
    filter.frequency.exponentialRampToValueAtTime(options.to || options.from, start + options.length);
    filter.Q.value = options.q || 1;
    gain.gain.setValueAtTime(options.level, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + options.length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(effects);
    source.start(start, Math.random());
    source.stop(start + options.length + 0.02);
  }

  function glass(step, level) {
    var note = 69 + SCALE[step % 5] + 12 * Math.floor(step / 5);
    var base = pitch(Math.min(note, 98));
    tone({ from: base, length: 0.32, level: level, wave: "sine" });
    tone({ from: base * 2.76, length: 0.12, level: level * 0.45, wave: "sine" });
    tone({ from: base * 5.4, length: 0.05, level: level * 0.25, wave: "sine" });
  }

  var sounds = {
    launch: function () {
      tone({ from: 220, to: 660, length: 0.16, level: 0.16, wave: "triangle" });
    },
    paddle: function (offset) {
      if (limited("paddle", 0.03)) return;
      tone({ from: 190 + Math.abs(offset || 0) * 60, to: 120, length: 0.12, level: 0.34, wave: "triangle" });
    },
    wall: function () {
      if (limited("wall", 0.04)) return;
      tone({ from: 520, to: 420, length: 0.05, level: 0.06, wave: "sine" });
    },
    steel: function () {
      if (limited("steel", 0.05)) return;
      tone({ from: 1320, length: 0.09, level: 0.07, wave: "square" });
      tone({ from: 1870, length: 0.16, level: 0.05, wave: "sine" });
    },
    crack: function (combo) {
      if (limited("crack", 0.03)) return;
      glass(Math.min(combo, 14), 0.1);
      hiss({ from: 5200, to: 3000, length: 0.05, level: 0.1 });
    },
    brick: function (combo) {
      if (limited("brick", 0.028)) return;
      glass(Math.min(combo, 14), 0.17);
      hiss({ from: 6800, to: 4200, length: 0.09, level: 0.09 });
    },
    burst: function () {
      if (limited("burst", 0.05)) return;
      tone({ from: 150, to: 38, length: 0.42, level: 0.55, wave: "sine" });
      hiss({ filter: "lowpass", from: 2600, to: 160, length: 0.38, level: 0.4 });
    },
    shoot: function () {
      tone({ from: 1500, to: 380, length: 0.1, level: 0.055, wave: "sawtooth" });
    },
    collect: function () {
      [0, 4, 7, 12].forEach(function (step, index) {
        tone({ from: pitch(69 + step), length: 0.2, level: 0.15, wave: "triangle", delay: index * 0.055 });
      });
    },
    lose: function () {
      tone({ from: 330, to: 70, length: 0.6, level: 0.3, wave: "triangle" });
      hiss({ filter: "lowpass", from: 900, to: 90, length: 0.5, level: 0.2 });
    },
    over: function () {
      [64, 61, 57, 52].forEach(function (note, index) {
        tone({ from: pitch(note), length: 0.5, level: 0.16, wave: "triangle", delay: 0.15 + index * 0.17 });
      });
    },
    clear: function () {
      [57, 61, 64, 69, 73, 76, 81].forEach(function (note, index) {
        tone({ from: pitch(note), length: 0.7, level: 0.15, wave: "triangle", delay: index * 0.075 });
      });
    },
    star: function (index) {
      glass(5 + index * 2, 0.24);
    },
    click: function () {
      tone({ from: 620, to: 780, length: 0.05, level: 0.08, wave: "sine" });
    }
  };

  function applyLevels() {
    if (!context) return;
    var now = context.currentTime;
    master.gain.setTargetAtTime(muted ? 0 : 0.8, now, 0.02);
    music.gain.setTargetAtTime(musicOn ? 0.5 : 0, now, 0.2);
  }

  function build() {
    var Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    context = new Context();
    var limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    limiter.connect(context.destination);
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(limiter);
    effects = context.createGain();
    effects.connect(master);
    music = context.createGain();
    music.gain.value = 0;
    var soften = context.createBiquadFilter();
    soften.type = "lowpass";
    soften.frequency.value = 1500;
    music.connect(soften);
    soften.connect(master);
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    var samples = noise.getChannelData(0);
    for (var i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
    nextBeat = context.currentTime + 0.1;
    applyLevels();
  }

  PM.audio = {
    /* A finger going down is not yet a gesture that may start sound; lifting it is. */
    unlock: function () {
      var activation = navigator.userActivation;
      if (activation && !activation.hasBeenActive) return;
      try {
        if (!context) build();
        if (context && context.state === "suspended") context.resume().catch(function () {});
      } catch (error) {
        context = null;
      }
    },

    suspend: function () {
      if (context && context.state === "running") context.suspend().catch(function () {});
    },

    resume: function () {
      if (context && context.state === "suspended") context.resume().catch(function () {});
    },

    setMuted: function (value) {
      muted = value;
      applyLevels();
    },

    setMusic: function (value) {
      musicOn = value;
      applyLevels();
    },

    state: function () {
      return context ? context.state : "none";
    },

    play: function (name, value) {
      if (!ready()) return;
      sounds[name](value);
    },

    /* Called every frame; schedules the ambient loop slightly ahead. */
    update: function () {
      if (!ready() || !musicOn) return;
      var length = 0.42;
      if (nextBeat < context.currentTime) nextBeat = context.currentTime + 0.05;
      while (nextBeat < context.currentTime + 0.2) {
        var delay = nextBeat - context.currentTime;
        var chord = CHORDS[Math.floor(beat / 16) % CHORDS.length];
        if (beat % 16 === 0) {
          chord.forEach(function (note) {
            tone({ from: pitch(note), length: 7.4, attack: 1.8, level: 0.09, wave: "triangle", delay: delay, out: music });
          });
        }
        if (beat % 2 === 0 || beat % 7 === 3) {
          var step = MELODY[(beat * 5 + Math.floor(beat / 16) * 3) % MELODY.length];
          var note = chord[step % 4] + 12 + 12 * Math.floor(step / 4);
          tone({ from: pitch(note), length: 0.9, attack: 0.01, level: 0.06, wave: "sine", delay: delay, out: music });
        }
        beat += 1;
        nextBeat += length;
      }
    }
  };
})();
