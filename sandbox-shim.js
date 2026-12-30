/*
 * Sandbox shim. Loads before everything else.
 * Sandboxed frames without a real origin throw on storage and history access,
 * so storage falls back to memory and history calls become harmless.
 */
(function () {
  "use strict";

  function memoryStorage() {
    var data = Object.create(null);
    return {
      getItem: function (key) {
        return key in data ? data[key] : null;
      },
      setItem: function (key, value) {
        data[key] = String(value);
      },
      removeItem: function (key) {
        delete data[key];
      },
      clear: function () {
        data = Object.create(null);
      },
      key: function (index) {
        return Object.keys(data)[index] || null;
      },
      get length() {
        return Object.keys(data).length;
      }
    };
  }

  var works = false;
  try {
    var probe = "__prismallet_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    works = true;
  } catch (error) {
    works = false;
  }

  if (!works) {
    try {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        value: memoryStorage()
      });
    } catch (error) {
      window.__memoryStorage = memoryStorage();
    }
  }

  ["pushState", "replaceState"].forEach(function (name) {
    try {
      var original = window.history[name];
      window.history[name] = function () {
        try {
          return original.apply(window.history, arguments);
        } catch (error) {
          return undefined;
        }
      };
    } catch (error) {
      return;
    }
  });
})();
