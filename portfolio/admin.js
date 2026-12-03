(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const schema = JSON.parse($("schema").textContent);
  const state = { data: null, originalData: null, sha: null, section: 0, dirty: false, draftSaved: false, saving: false };
  const draftEnabled = document.body.dataset.portfolioArea === "updates";
  const draftKey = "rabi-portfolio-updates-draft-v1";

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
    if (dirty) state.draftSaved = false;
    $("publish").disabled = !dirty || state.saving;
    if ($("save-draft")) {
      $("save-draft").disabled = !dirty || state.saving;
      if (dirty) $("save-draft").textContent = "Save draft";
    }
    $("save-status").textContent = dirty
      ? (state.draftSaved ? "Draft saved in this browser." : "Unpublished changes.")
      : "No unpublished changes.";
  }

  function changedSectionLabels(before, after) {
    return schema.filter(section => section.groups.some(group => {
      const read = data => group.path.reduce((value, key) => value?.[key], data);
      const beforeTarget = read(before);
      const afterTarget = read(after);

      return group.fields.some(([key]) =>
        JSON.stringify(beforeTarget?.[key]) !== JSON.stringify(afterTarget?.[key])
      );
    })).map(section => section.label);
  }

  function saveDraft() {
    if (!draftEnabled || !state.dirty || state.saving) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify({
        baseSha: state.sha,
        data: state.data,
        savedAt: new Date().toISOString()
      }));
      state.draftSaved = true;
      $("save-status").textContent = "Draft saved in this browser.";
      $("save-draft").textContent = "Draft saved ✓";
      notice("Draft saved on this browser only. It has not been sent to GitHub or published.", "success");
    } catch (error) {
      notice("Could not save the draft in this browser. Check available site storage and try again.", "error");
    }
  }

  function restoreLocalDraft(remoteSha) {
    if (!draftEnabled) return;
    let draft;
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return;
      draft = JSON.parse(raw);
      if (!draft || !draft.data || !draft.baseSha) throw new Error("Invalid draft");
    } catch (_) {
      try { localStorage.removeItem(draftKey); } catch (_) {}
      return;
    }
    if (!confirm("A saved Portfolio Updates draft was found on this browser. Load it into the editor? It will not be published automatically.")) return;
    if (draft.baseSha !== remoteSha) {
      notice("A saved draft exists, but the portfolio has changed on GitHub since it was created. The draft was kept safely and was not loaded, to prevent overwriting newer content. Reconcile it against the current portfolio before publishing.", "error");
      return;
    }
    state.data = draft.data;
    state.draftSaved = true;
    setDirty(JSON.stringify(state.data) !== JSON.stringify(state.originalData));
    state.draftSaved = true;
    $("save-status").textContent = "Saved draft loaded · " + new Date(draft.savedAt).toLocaleString();
    notice("Draft loaded. Review the preview before publishing.", "success");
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

  function renderPreview() {
    if (!state.data || !schema[state.section]) return;
    const section = schema[state.section];
    const content = section.groups.map(group => {
      const target = group.path.reduce((value, key) => value?.[key], state.data);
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
        .rv{opacity:1!important;transform:none!important}
        .pv-group{margin:20px 0}.pv-label{display:block;color:#687989;font:600 10px 'JetBrains Mono',monospace;text-transform:uppercase;letter-spacing:.06em;margin-bottom:3px}
        .pv-tags{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0}.pv-tags span{border:1px solid #dce4eb;border-radius:99px;padding:4px 10px;color:#067A6C;font-size:12px;background:#fff}
        a{color:#067A6C}.pv-empty{padding:24px;border:1px dashed #cbd6df;border-radius:12px;color:#687989;text-align:center}
        @media(max-width:480px){body{padding:20px 15px}.pv-card{padding:14px}}
      </style></head><body><main class="pv-wrap"><div class="pv-brand">rabs<span style="color:#067A6C">rabi</span></div>
      <div class="pv-eyebrow">Portfolio / ${heading}</div><h1>${heading}</h1>${content || '<div class="pv-empty">This section has no content yet.</div>'}
      </main></body></html>`;
    $("portfolio-preview").srcdoc = html;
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
    $("preview-stage").dataset.device = button.dataset.previewDevice;
    document.querySelectorAll("[data-preview-device]").forEach(tab => {
      const active = tab === button;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-pressed", String(active));
    });
  }));

  $("save-draft")?.addEventListener("click", saveDraft);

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

    const changed = changedSectionLabels(state.originalData, state.data);
    const summary = changed.length ? changed.map(label => "• " + label).join("\n") : "• Portfolio content";
    if (!confirm("Publish these changes to your live portfolio?\n\nChanged sections:\n" + summary + "\n\nThis will update the portfolio repository on GitHub.")) return;

    const content = JSON.stringify(state.data, null, 2) + "\n";
    state.saving = true;
    $("publish").disabled = true;
    if ($("save-draft")) $("save-draft").disabled = true;
    $("publish").textContent = "Publishing…";
    try {
      const result = await api({
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Requested-With": "RabiAdmin" },
        body: JSON.stringify({ content, sha: state.sha })
      });
      state.sha = result.sha;
      state.originalData = JSON.parse(content);
      state.saving = false;
      // Anything typed while the request was running remains an unpublished draft.
      const hasMoreEdits = JSON.stringify(state.data, null, 2) + "\n" !== content;
      if (!hasMoreEdits && draftEnabled) {
        try { localStorage.removeItem(draftKey); } catch (_) {}
        state.draftSaved = false;
        if ($("save-draft")) $("save-draft").textContent = "Save draft";
      }
      setDirty(hasMoreEdits);
      if (hasMoreEdits && draftEnabled) saveDraft();
      notice("Published to GitHub. The portfolio build will start shortly; then deploy the portfolio from System settings.", "success");
    } catch (error) {
      state.saving = false;
      setDirty(true);
      notice(error.message, "error");
    } finally {
      $("publish").textContent = "Publish to portfolio";
    }
  });

  window.addEventListener("beforeunload", event => {
    if (state.dirty && !state.draftSaved) { event.preventDefault(); event.returnValue = ""; }
  });

  async function start() {
    try {
      const result = await api();
      state.data = JSON.parse(result.content);
      state.originalData = JSON.parse(JSON.stringify(state.data));
      state.sha = result.sha;
      restoreLocalDraft(result.sha);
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
