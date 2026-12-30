/* Saved progress and settings. Every access is guarded. */
(function () {
  "use strict";

  var KEY = "prismallet.save.v1";

  function blank() {
    return { version: 1, muted: false, music: true, stages: [], last: 0 };
  }

  function clean(raw) {
    var data = blank();
    if (!raw || typeof raw !== "object") return data;
    data.muted = raw.muted === true;
    data.music = raw.music !== false;
    data.last = PM.clamp(Math.floor(Number(raw.last)) || 0, 0, PM.LEVELS.length - 1);
    var list = Array.isArray(raw.stages) ? raw.stages : [];
    for (var i = 0; i < Math.min(list.length, PM.LEVELS.length); i += 1) {
      var item = list[i] || {};
      data.stages[i] = {
        best: Math.max(0, Math.floor(Number(item.best)) || 0),
        goals: [0, 1, 2].map(function (index) {
          return !!(item.goals && item.goals[index]);
        })
      };
    }
    return data;
  }

  var data = blank();
  try {
    data = clean(JSON.parse(window.localStorage.getItem(KEY)));
  } catch (error) {
    data = blank();
  }

  var store = {
    data: data,

    save: function () {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(data));
      } catch (error) {
        return false;
      }
      return true;
    },

    stage: function (index) {
      return data.stages[index] || { best: 0, goals: [false, false, false] };
    },

    stars: function (index) {
      return store.stage(index).goals.filter(Boolean).length;
    },

    totalStars: function () {
      var sum = 0;
      for (var i = 0; i < PM.LEVELS.length; i += 1) sum += store.stars(i);
      return sum;
    },

    unlocked: function (index) {
      return index === 0 || store.stage(index - 1).goals[0] || store.stage(index).goals[0];
    },

    /* The first open stage without a clear, or the last one played. */
    nextStage: function () {
      for (var i = 0; i < PM.LEVELS.length; i += 1) {
        if (!store.stage(i).goals[0]) return i;
      }
      return data.last;
    },

    /* Stars are kept per goal, so they can be collected over several runs. */
    record: function (index, score, goals) {
      var before = store.stage(index);
      for (var i = 0; i < index; i += 1) {
        if (!data.stages[i]) data.stages[i] = { best: 0, goals: [false, false, false] };
      }
      data.stages[index] = {
        best: Math.max(before.best, score),
        goals: before.goals.map(function (had, slot) {
          return had || goals[slot];
        })
      };
      store.save();
      return { newBest: score > before.best && before.best > 0, before: before };
    }
  };

  PM.store = store;
})();
