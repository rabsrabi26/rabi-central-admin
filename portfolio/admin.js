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
          button.addEventListener("click", () => { if (run() !== false) { setDirty(true); draw(); } });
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
      });
      group.appendChild(add);
    }

    draw();
    return group;
  }

  function renderSection() {
    const section = schema[state.section];
    [...$("section-list").children].forEach((button, i) => {
      button.classList.toggle("active", i === state.section);
      button.setAttribute("aria-current", i === state.section ? "true" : "false");
    });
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
      state.saving = false;
      // Anything typed while the request was running is still unsaved.
      setDirty(JSON.stringify(state.data, null, 2) + "\n" !== content);
      notice("Saved to GitHub. The page rebuilds in about a minute; then deploy the portfolio from System settings.", "success");
    } catch (error) {
      state.saving = false;
      setDirty(true);
      notice(error.message, "error");
    } finally {
      $("save").textContent = "Publish changes";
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
    } catch (error) {
      notice(error.message, "error");
    } finally {
      $("loading").hidden = true;
    }
  }

  start();
})();
