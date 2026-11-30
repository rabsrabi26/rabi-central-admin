(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const LABELS = {
    current: ["Up to date", "good"],
    waiting: ["Changes waiting to be deployed", "act"],
    building: ["Building…", "act"],
    deploying: ["Deploying…", "act"],
    "build-failed": ["Build failed", "bad"],
    "deploy-failed": ["Last deployment failed", "bad"],
    blocked: ["Cannot deploy", "bad"],
    missing: ["Not found in cPanel", "bad"],
    unknown: ["Deploy status unavailable", ""]
  };
  const state = { timer: null, busy: "", loading: false, last: null, polls: 0 };

  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function notice(message, type = "") {
    const el = $("notice");
    el.textContent = message;
    el.className = "notice " + type;
    el.hidden = !message;
  }

  async function api(options = {}) {
    const response = await fetch("/?route=system-api", { ...options, credentials: "same-origin" });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) throw new Error(result?.error || "Request failed (" + response.status + ").");
    return result;
  }

  const when = value => value ? new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";

  function row(list, label, content) {
    const value = element("dd");
    value.append(...content);
    list.append(element("dt", "", label), value);
  }

  function draw(data) {
    $("setup").hidden = data.configured;
    $("sites").replaceChildren(...data.sites.map(site => {
      const card = element("article", "site");
      const [label, tone] = LABELS[site.state] || LABELS.unknown;
      card.append(element("h2", "", site.name), element("p", "address", site.address), element("span", "badge " + tone, label));

      const list = element("dl");
      if (site.latest) row(list, "Latest change on GitHub", [site.latest.message + " · " + when(site.latest.date)]);
      if (site.build) {
        const link = element("a", "", "View build");
        link.href = site.build.url;
        link.target = "_blank";
        link.rel = "noreferrer";
        const text = { running: "Running · ", succeeded: "Passed · ", failed: "Failed · " }[site.build.state];
        row(list, "Page build", [text, link]);
      }
      if (data.configured) {
        row(list, "Last deployment", [site.deployed
          ? when(site.deployed.date * 1000) + " · version " + site.deployed.commit.slice(0, 7)
          : "No information"]);
      }
      card.append(list);
      if (site.message) card.append(element("p", "message", site.message));

      const button = element("button", "btn" + (site.state === "waiting" || site.state === "deploy-failed" ? " primary" : ""),
        state.busy === site.id ? "Starting…" : site.state === "current" ? "Deploy again" : "Deploy");
      button.type = "button";
      button.disabled = !data.configured || !!state.busy || !["waiting", "current", "deploy-failed"].includes(site.state);
      button.addEventListener("click", () => deploy(site));
      card.append(button);
      return card;
    }));
  }

  async function load() {
    if (state.loading) return;
    state.loading = true;
    clearTimeout(state.timer);
    $("refresh").disabled = true;
    try {
      const data = await api();
      state.last = data;
      draw(data);
      if (data.problem) notice(data.problem, "error");
      // Check again by itself while something is running, for up to about ten minutes.
      const running = data.sites.some(site => site.state === "building" || site.state === "deploying");
      state.polls = running ? state.polls + 1 : 0;
      if (running && state.polls < 120) state.timer = setTimeout(load, 5000);
    } catch (error) {
      notice(error.message, "error");
    } finally {
      state.loading = false;
      $("refresh").disabled = false;
      $("loading").hidden = true;
    }
  }

  async function deploy(site) {
    if (!confirm("Deploy " + site.name + " to " + site.address + " now?")) return;
    clearTimeout(state.timer);
    state.busy = site.id;
    state.polls = 0;
    notice("");
    draw(state.last);
    let failure = "";
    try {
      await api({
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "RabiAdmin" },
        body: JSON.stringify({ site: site.id })
      });
      notice(site.name + " deployment started. The status below updates when it finishes.", "success");
    } catch (error) {
      failure = error.message;
    }
    state.busy = "";
    // A status check may still be running from before the click; wait for it, then check again.
    while (state.loading) await new Promise(done => setTimeout(done, 200));
    draw(state.last);
    await load();
    if (failure) notice(failure, "error");
  }

  const signedIn = $("signed-in");
  if (signedIn) signedIn.textContent = when(signedIn.dateTime);

  $("refresh").addEventListener("click", () => { notice(""); state.polls = 0; load(); });
  load();
})();
