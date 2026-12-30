/*
 * Ad bridge. Asks the host page for a break and always resolves, whether the
 * host answers, stays silent, or there is no host at all.
 */
(function () {
  "use strict";

  var LIMITS = { interstitial: 25000, rewarded: 60000 };
  var counter = 0;
  var pending = null;

  function settle(status) {
    if (!pending) return;
    var job = pending;
    pending = null;
    window.clearTimeout(job.timer);
    job.done(status);
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent) return;
    var data = event.data;
    if (!data || data.type !== "playdesk:ad-result") return;
    if (!pending || data.requestId !== pending.id) return;
    settle(data.status === "completed" || data.status === "skipped" ? data.status : "unavailable");
  });

  PM.ads = {
    hosted: function () {
      return window.parent !== window;
    },

    /* done(status): "completed", "skipped" or "unavailable". */
    request: function (placement, reason, done) {
      if (pending) settle("unavailable");
      if (!PM.ads.hosted()) {
        done("unavailable");
        return;
      }
      counter += 1;
      pending = {
        id: "pm_" + Date.now().toString(36) + "_" + counter,
        done: done,
        timer: window.setTimeout(function () {
          settle("unavailable");
        }, LIMITS[placement])
      };
      try {
        window.parent.postMessage(
          { type: "playdesk:ad-break", requestId: pending.id, placement: placement, reason: reason },
          "*"
        );
      } catch (error) {
        settle("unavailable");
      }
    },

    cancel: function () {
      settle("skipped");
    }
  };
})();
