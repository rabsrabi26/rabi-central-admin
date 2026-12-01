(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const schema = JSON.parse($("schema").textContent);
  const state = { data: null, sha: null, section: 0, dirty: false, saving: false };

  function notice(message, type = "") {
    const el = $("notice");
    el.textContent = message;
    el.className = "notice " + type;
    el.hidden = false;
    el.scrollIntoView({ block: "nearest" });
  }

  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  async function api(options = {}) {
    const response = await fetch("/?route=portfolio-api", { ...options, credentials: "same-origin" });
    const result = await response.json().catch(() => null);
    if (response.status === 401) {
      throw new Error("Your sign-in has expired. Sign in again in a new tab, then publish here. Your changes are still on this page.");
    }
    if (!response.ok || !result) throw new Error(result?.error || "Request failed (" + response.status + ").");
    return result;
  }

  function setDirty(dirty) {
    state.dirty = dirty;
    $("save").disabled = !dirty || state.saving;
    if (!state.restoreFrom) $("save").textContent = "Publish changes";
    $("save-status").textContent = dirty ? "You have unsaved changes." : "No unsaved changes.";
  }

  const isList = type => type === "tags" || type === "lines";

  function blank(fields) {
    return Object.fromEntries(fields.map(([key, , type]) => [key, type === "items" || isList(type) ? [] : ""]));
  }

  function renderField(target, [key, label, type, options]) {
    if (type === "items") return renderItems(target, key, label, options);

    const wrapper = element("label", "", label + (options.required ? " *" : ""));
    const multiline = type === "area" || isList(type);
    const input = element(multiline ? "textarea" : "input");
    if (multiline) {
      const value = isList(type) ? (target[key] || []).join("\n") : target[key] || "";
      input.value = value;
      // Tall enough to show the whole text, allowing for long lines that wrap.
      const rows = value.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 70)), 0);
      input.rows = Math.min(14, Math.max(type === "area" ? 2 : 3, rows + (isList(type) ? 1 : 0)));
    } else {
      input.type = type === "url" || type === "email" ? type : "text";
      if (type === "number") input.inputMode = "decimal";
      input.value = target[key] || "";
    }
    input.addEventListener("input", () => {
      target[key] = isList(type)
        ? input.value.split("\n").map(line => line.trim()).filter(Boolean)
        : input.value;
      setDirty(true);
    });
    wrapper.appendChild(input);
    if (options.help) wrapper.appendChild(element("span", "hint field-help", options.help));
    return wrapper;
  }

  function renderItems(target, key, label, options) {
    const group = element("div", "group");
    let open = null;

    function draw() {
      const items = target[key] || (target[key] = []);
      group.replaceChildren(element("p", "group-title", label));
      items.forEach((item, index) => {
        const box = element("details", "item");
        box.open = item === open;
        const name = () => item[options.title] || "New " + options.noun;
        const summary = element("summary", "", name());
        const body = element("div", "item-body");
        options.fields.forEach(field => body.appendChild(renderField(item, field)));
        body.addEventListener("input", () => { summary.textContent = name(); });

        const actions = element("div", "item-actions");
        const action = (text, disabled, run, extra = "") => {
          const button = element("button", "btn " + extra, text);
          button.type = "button";
          button.disabled = disabled;
          button.addEventListener("click", () => { if (run() !== false) { setDirty(true); draw(); renderPreview(); } });
          actions.appendChild(button);
        };
        const move = to => { open = item; items.splice(index, 1); items.splice(to, 0, item); };
        action("↑ Move up", index === 0, () => move(index - 1));
        action("↓ Move down", index === items.length - 1, () => move(index + 1));
        action("Delete", false, () => {
          if (!confirm("Delete this " + options.noun + "?")) return false;
          items.splice(index, 1);
        }, "danger quiet");
        body.appendChild(actions);
        box.append(summary, body);
        group.appendChild(box);
      });
      const add = element("button", "btn", "＋ Add " + options.noun);
      add.type = "button";
      add.addEventListener("click", () => {
        open = blank(options.fields);
        // Dated entries go to the top (newest first); other things go to the end.
        if (["job", "qualification", "certification", "training", "project", "research section"].includes(options.noun)) items.unshift(open);
        else items.push(open);
        setDirty(true);
        draw();
        renderPreview();
      });
      group.appendChild(add);
    }

    draw();
    return group;
  }


  function htmlEscape(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  }

  function previewRich(value) {
    return htmlEscape(value).replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(\S(?:[^*]*\S)?)\*/g, '<em>$1</em>');
  }

  function previewField([key, label, type, options], target) {
    const value = target?.[key];
    if (type === "items") {
      const items = Array.isArray(value) ? value : [];
      if (!items.length) return "";
      return '<div class="pv-group"><h3>' + htmlEscape(label) + '</h3>' + items.map((item, index) => {
        const title = item?.[options.title] || options.noun || ("Item " + (index + 1));
        const body = options.fields.map(field => previewField(field, item)).join("");
        return '<article class="card rv pv-card"><h4>' + previewRich(title) + '</h4>' + body + '</article>';
      }).join("") + '</div>';
    }
    if (type === "tags" || type === "lines") {
      const rows = Array.isArray(value) ? value : [];
      if (!rows.length) return "";
      if (type === "tags") return '<div class="tags pv-tags">' + rows.map(v => '<span class="tag">' + previewRich(v) + '</span>').join("") + '</div>';
      return '<ul>' + rows.map(v => '<li>' + previewRich(v) + '</li>').join("") + '</ul>';
    }
    const text = String(value ?? "").trim();
    if (!text) return "";
    if (type === "area") return '<p>' + text.split(/\n+/).map(previewRich).join("</p><p>") + '</p>';
    if (type === "url" && /^https?:\/\//i.test(text)) return '<p><a href="' + htmlEscape(text) + '" target="_blank" rel="noopener">' + htmlEscape(text) + '</a></p>';
    return '<p><span class="pv-label">' + htmlEscape(label) + '</span>' + previewRich(text) + '</p>';
  }

  function renderPreview(data = state.data, sectionIndex = state.section) {
    if (!data || !schema[sectionIndex]) return;
    const section = schema[sectionIndex];
    const content = section.groups.map(group => {
      const target = group.path.reduce((value, key) => value?.[key], data);
      return group.fields.map(field => previewField(field, target)).join("");
    }).join("");
    const heading = htmlEscape(section.label);
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="stylesheet" href="https://rabsrabi.com/assets/brand/tokens.css">
      <link rel="stylesheet" href="https://rabsrabi.com/assets/style.css">
      <style>
        :root{color-scheme:light}*{box-sizing:border-box}body{margin:0;padding:26px 20px;background:#F3F6FA;color:#10202D;font:15px/1.7 'Instrument Sans',Arial,sans-serif}
        .pv-wrap{max-width:760px;margin:0 auto}.pv-brand{font:700 17px 'Bricolage Grotesque',Arial,sans-serif;letter-spacing:-.04em;margin-bottom:28px;color:#10202D}
        .pv-eyebrow{font:600 11px 'JetBrains Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:#067A6C;margin-bottom:8px}
        h1{font:700 clamp(28px,5vw,42px)/1.1 'Bricolage Grotesque',Arial,sans-serif;letter-spacing:-.04em;margin:0 0 20px;color:#10202D}
        h3{font:700 18px 'Bricolage Grotesque',Arial,sans-serif;margin:0 0 10px}h4{font:600 15px 'Bricolage Grotesque',Arial,sans-serif;margin:0 0 8px}
        p{margin:0 0 12px;color:#435463;overflow-wrap:anywhere}ul{padding-left:20px;color:#435463}li{margin:5px 0}
        .pv-card{background:#fff;border:1px solid #dce4eb;border-radius:13px;padding:17px;margin:10px 0}
        .pv-group{margin:20px 0}.pv-label{display:block;color:#687989;font:600 10px 'JetBrains Mono',monospace;text-transform:uppercase;letter-spacing:.06em;margin-bottom:3px}
        .pv-tags{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0}.pv-tags span{border:1px solid #dce4eb;border-radius:99px;padding:4px 10px;color:#067A6C;font-size:12px;background:#fff}
        a{color:#067A6C}.pv-empty{padding:24px;border:1px dashed #cbd6df;border-radius:12px;color:#687989;text-align:center}
        @media(max-width:480px){body{padding:20px 15px}.pv-card{padding:14px}}
      </style></head><body><main class="pv-wrap"><div class="pv-brand">rabs<span style="color:#067A6C">rabi</span></div>
      <div class="pv-eyebrow">Portfolio / ${heading}</div><h1>${heading}</h1>${content || '<div class="pv-empty">This section has no content yet.</div>'}
      </main></body></html>`;
    $("portfolio-preview").srcdoc = html;
  }


  async function historyApi(version = "") {
    const url = "/?route=portfolio-history-api" + (version ? "&version=" + encodeURIComponent(version) : "");
    const response = await fetch(url, { credentials: "same-origin" });
    const result = await response.json().catch(() => null);
    if (response.status === 401) throw new Error("Your sign-in has expired. Sign in again, then reopen Revision history.");
    if (!response.ok || !result) throw new Error(result?.error || "Could not load revision history.");
    return result;
  }

  function readPath(value, path) {
    return path.reduce((current, key) => current?.[key], value);
  }

  function changedSections(previous, selected) {
    if (!previous) return [];
    return schema.filter(section => {
      const before = section.groups.map(group => readPath(previous, group.path));
      const after = section.groups.map(group => readPath(selected, group.path));
      return JSON.stringify(before) !== JSON.stringify(after);
    }).map(section => section.label);
  }

  function historyDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString(undefined, {
      year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
    });
  }

  let historyVersions = [];
  let inspectedVersion = null;
  let inspectedData = null;

  async function loadHistory() {
    const panel = $("history-panel");
    if (!panel) return;
    panel.hidden = false;
    $("history-loading").hidden = false;
    $("history-loading").textContent = "Loading saved versions…";
    $("history-list").replaceChildren();
    $("history-detail").replaceChildren(element("p", "hint", "Choose a version to inspect its details and preview."));
    try {
      const result = await historyApi();
      historyVersions = result.versions || [];
      $("history-loading").hidden = true;
      if (!historyVersions.length) {
        $("history-list").appendChild(element("p", "hint", "No published versions were found."));
        return;
      }
      historyVersions.forEach((version, index) => {
        const button = element("button", "history-version");
        button.type = "button";
        button.dataset.version = version.sha;
        button.append(
          element("strong", "", version.message.split("\\n")[0]),
          element("span", "", historyDate(version.date) + " · " + version.author)
        );
        button.addEventListener("click", () => inspectVersion(version));
        $("history-list").appendChild(button);
        if (index === 0) button.setAttribute("aria-label", "Latest version: " + version.message);
      });
    } catch (error) {
      $("history-loading").textContent = error.message;
    }
  }

  async function inspectVersion(version) {
    $("history-detail").replaceChildren(element("p", "hint", "Loading this version…"));
    [...$("history-list").children].forEach(button => button.classList.toggle("active", button.dataset.version === version.sha));
    try {
      const selected = await historyApi(version.sha);
      const selectedData = JSON.parse(selected.content);
      let previousData = null;
      if (version.parent) {
        try {
          const previous = await historyApi(version.parent);
          previousData = JSON.parse(previous.content);
        } catch (_) { /* The first tracked version may not have a readable parent file. */ }
      }
      inspectedVersion = version;
      inspectedData = selectedData;
      const changed = changedSections(previousData, selectedData);
      const detail = $("history-detail");
      detail.replaceChildren();
      detail.appendChild(element("h3", "", version.message.split("\\n")[0]));
      const meta = element("div", "history-meta");
      meta.append(
        element("span", "", historyDate(version.date)),
        element("span", "", "By " + version.author),
        element("span", "", version.sha.slice(0, 7))
      );
      detail.appendChild(meta);
      detail.appendChild(element("p", "hint", "Sections changed in this revision"));
      const tags = element("div", "history-sections");
      (changed.length ? changed : ["No section-level difference detected"]).forEach(label => tags.appendChild(element("span", "history-section-tag", label)));
      detail.appendChild(tags);
      const frame = element("iframe", "history-preview");
      frame.title = "Preview of selected historical portfolio version";
      frame.setAttribute("sandbox", "allow-same-origin");
      detail.appendChild(frame);
      const actions = element("div", "history-actions");
      const previewButton = element("button", "btn", "Preview selected version");
      previewButton.type = "button";
      previewButton.addEventListener("click", () => {
        frame.srcdoc = buildHistoryPreview(selectedData, state.section);
      });
      const restoreButton = element("button", "btn primary", "Restore this version");
      restoreButton.type = "button";
      restoreButton.disabled = JSON.stringify(selectedData) === JSON.stringify(state.data);
      restoreButton.addEventListener("click", () => {
        if (state.dirty && !confirm("You have unpublished edits. Discard them and load this historical version?")) return;
        if (!confirm("Load this older version into the editor? It will not publish immediately. You can review it and publish it as a new revision.")) return;
        state.data = JSON.parse(JSON.stringify(selectedData));
        state.restoreFrom = version.sha;
        setDirty(true);
        renderSection();
        $("history-panel").hidden = true;
        $("save").textContent = "Publish restored version";
        notice("Historical version loaded into the editor. Review the content and preview, then publish to create a new revision.", "success");
      });
      actions.append(previewButton, restoreButton);
      detail.appendChild(actions);
      frame.srcdoc = buildHistoryPreview(selectedData, state.section);
    } catch (error) {
      $("history-detail").replaceChildren(element("p", "hint", error.message));
    }
  }

  function buildHistoryPreview(data, sectionIndex) {
    const prior = state.data;
    state.data = data;
    renderPreview(data, sectionIndex);
    const html = $("portfolio-preview").srcdoc;
    state.data = prior;
    renderPreview();
    return html;
  }

  if ($("history-open")) {
    $("history-open").addEventListener("click", loadHistory);
    $("history-close").addEventListener("click", () => {
      $("history-panel").hidden = true;
      renderPreview();
    });
  }

  function renderSection() {
    const section = schema[state.section];
    [...$("section-list").children].forEach((button, i) => {
      button.classList.toggle("active", i === state.section);
      button.setAttribute("aria-current", i === state.section ? "true" : "false");
    });
    renderPreview();
    const fields = $("fields");
    fields.replaceChildren(element("h2", "", section.label));
    section.groups.forEach(group => {
      const target = group.path.reduce((value, key) => value[key], state.data);
      group.fields.forEach(field => fields.appendChild(renderField(target, field)));
    });
  }

  // The same rules the server checks, so mistakes are shown before anything is sent.
  function findProblem(target, fields, where) {
    for (const [key, label, type, options] of fields) {
      const name = where + " › " + label;
      const value = target[key];
      if (type === "items") {
        for (let i = 0; i < value.length; i++) {
          const problem = findProblem(value[i], options.fields, name + " #" + (i + 1));
          if (problem) return problem;
        }
      } else if (!isList(type)) {
        const text = String(value ?? "");
        if (options.required && !text.trim()) return name + " is required.";
        if (type === "number" && !/^\d+(\.\d+)?$/.test(text.trim())) return name + " must be a number such as 17 or 99.9.";
        if (type === "email" && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(text)) return name + " must be an email address.";
        if (type === "url" && text && !/^https?:\/\/\S+$/i.test(text)) return name + " must start with http:// or https://";
      }
    }
    return null;
  }

  $("portfolio-form").addEventListener("input", renderPreview);

  document.querySelectorAll("[data-workspace-view]").forEach(button => button.addEventListener("click", () => {
    $("workspace").dataset.mobileView = button.dataset.workspaceView;
    document.querySelectorAll("[data-workspace-view]").forEach(tab => {
      const active = tab === button;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-pressed", String(active));
    });
  }));
  document.querySelectorAll("[data-preview-device]").forEach(button => button.addEventListener("click", () => {
    $("preview-stage").classList.toggle("is-mobile", button.dataset.previewDevice === "mobile");
    document.querySelectorAll("[data-preview-device]").forEach(tab => {
      const active = tab === button;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-pressed", String(active));
    });
  }));

  $("portfolio-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (!state.dirty || state.saving) return;
    for (let i = 0; i < schema.length; i++) {
      for (const group of schema[i].groups) {
        const target = group.path.reduce((value, key) => value[key], state.data);
        const problem = findProblem(target, group.fields, schema[i].label);
        if (problem) {
          state.section = i;
          renderSection();
          notice(problem, "error");
          return;
        }
      }
    }

    const content = JSON.stringify(state.data, null, 2) + "\n";
    state.saving = true;
    $("save").disabled = true;
    $("save").textContent = "Publishing…";
    try {
      const result = await api({
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Requested-With": "RabiAdmin" },
        body: JSON.stringify({ content, sha: state.sha })
      });
      state.sha = result.sha;
      state.restoreFrom = null;
      state.saving = false;
      // Anything typed while the request was running is still unsaved.
      setDirty(JSON.stringify(state.data, null, 2) + "\n" !== content);
      notice("Saved to GitHub. The page rebuilds in about a minute; then deploy the portfolio from System settings.", "success");
    } catch (error) {
      state.saving = false;
      setDirty(true);
      notice(error.message, "error");
    } finally {
      $("save").textContent = state.restoreFrom ? "Publish restored version" : "Publish changes";
    }
  });

  window.addEventListener("beforeunload", event => {
    if (state.dirty) { event.preventDefault(); event.returnValue = ""; }
  });

  async function start() {
    try {
      const result = await api();
      state.data = JSON.parse(result.content);
      state.sha = result.sha;
      if (schema.some(section => section.groups.some(group => group.path.some(key => !state.data[key])))) {
        throw new Error("The portfolio repository does not have these settings yet. Merge and build its latest changes first.");
      }
      const wanted = new URLSearchParams(location.search).get("section");
      state.section = Math.max(0, schema.findIndex(section => section.id === wanted));
      schema.forEach((section, i) => {
        const button = element("button", "post-item");
        button.type = "button";
        button.appendChild(element("strong", "", section.label));
        button.addEventListener("click", () => { state.section = i; $("notice").hidden = true; renderSection(); });
        $("section-list").appendChild(button);
      });
      renderSection();
      $("workspace").hidden = false;
      $("workspace-tabs").hidden = false;
    } catch (error) {
      notice(error.message, "error");
    } finally {
      $("loading").hidden = true;
    }
  }

  start();
})();
