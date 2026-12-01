(() => {
  "use strict";
  const API = "";
  const LOCAL_MODE = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const LOCAL_KEY = "rabinotes-local-posts-v1";
  const $ = id => document.getElementById(id);
  const state = { posts: [], sha: null, selected: null, isNew: false };
  const mathJaxScript = document.querySelector('script[src*="tex-chtml.js"]');
  const mathJaxLoaded = window.MathJax?.startup?.promise
    ? Promise.resolve()
    : mathJaxScript
      ? new Promise((resolve, reject) => {
          mathJaxScript.addEventListener("load", resolve, { once: true });
          mathJaxScript.addEventListener("error", () => reject(new Error("MathJax could not load. Check your internet connection or content blocker.")), { once: true });
        })
      : Promise.reject(new Error("MathJax script was not found on this page."));

  function notice(message, type = "") {
    const el = $("notice");
    el.textContent = message;
    el.className = "notice " + type;
    el.hidden = false;
  }
  function clearNotice() { $("notice").hidden = true; }

  async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body) headers["Content-Type"] = "application/json";

  const response = await fetch("/?route=notes-api", {
    ...options,
    headers,
    credentials: "same-origin"
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Request failed (" + response.status + ").");
  }

  return data;
}

  function showLogin() {
    $("login-screen").hidden = false;
    $("app-screen").hidden = true;
    $("logout").hidden = true;
  }
  function showApp() {
    $("login-screen").hidden = true;
    $("app-screen").hidden = false;
    $("logout").hidden = false;
  }

  async function loadPosts() {
    const result = LOCAL_MODE
      ? { content: await fetch("/assets/posts.js").then(response => { if (!response.ok) throw new Error("Could not load /assets/posts.js. Check that Live Server is running from the project root."); return response.text(); }), sha: null }
      : await api("/api/posts");
    state.sha = result.sha;
    // Run the repository's own posts.js in a sandboxed frame, not in the CMS page.
    const frame = document.createElement("iframe");
    frame.sandbox = "allow-scripts";
    frame.hidden = true;
    document.body.appendChild(frame);
    const source = result.content.replace(/<\/script/gi, "<\\/script");
    const payload = "<!doctype html><script>" + source +
      "<\/script><script>parent.postMessage({type:'rabinotes-posts',posts:window.RABI_POSTS||[]},'*')<\/script>";
    const posts = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Could not read the current posts file.")), 5000);
      const listener = event => {
        if (event.source !== frame.contentWindow || event.data?.type !== "rabinotes-posts") return;
        clearTimeout(timeout);
        window.removeEventListener("message", listener);
        resolve(event.data.posts);
      };
      window.addEventListener("message", listener);
      frame.srcdoc = payload;
    }).finally(() => frame.remove());
    if (!Array.isArray(posts)) throw new Error("The posts file has an unexpected format.");
    const savedLocal = LOCAL_MODE ? localStorage.getItem(LOCAL_KEY) : null;
    state.posts = savedLocal ? JSON.parse(savedLocal) : posts;
    if (!Array.isArray(state.posts)) throw new Error("The saved local posts have an unexpected format.");
    renderList();
  }

  function renderList() {
    $("post-count").textContent = state.posts.length;
    const list = $("post-list");
    list.innerHTML = "";
    state.posts.forEach((post, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "post-item" + (state.selected === index && !state.isNew ? " active" : "");
      const title = document.createElement("strong");
      title.textContent = post.title || "Untitled post";
      const meta = document.createElement("small");
      meta.textContent = (post.category || "Uncategorized") + " · " + (post.date || "");
      button.append(title, meta);
      button.addEventListener("click", () => selectPost(index));
      list.appendChild(button);
    });
  }

  function selectPost(index) {
    state.selected = index;
    state.isNew = false;
    const post = state.posts[index];
    $("empty-editor").hidden = true;
    $("post-form").hidden = false;
    $("editor-mode").textContent = "EDIT POST";
    $("form-heading").textContent = "Edit post";
    $("delete-post").hidden = false;
    $("title").value = post.title || "";
    $("slug").value = post.slug || "";
    $("category").value = post.category || "Notes";
    $("tags").value = (post.tags || []).join(", ");
    $("date").value = post.date || new Date().toISOString().slice(0, 10);
    $("read").value = post.read || "3 min read";
    $("description").value = post.description || "";
    $("body").value = post.body || "";
    $("rich-editor").innerHTML = post.body || "";
    selectedImage = null;
    updateImageSelection();
    $("preview").hidden = true;
    $("rich-editor").hidden = false;
    $("preview-toggle").textContent = "Preview";
    renderList();
    clearNotice();
  }

  function newPost() {
    state.selected = null;
    state.isNew = true;
    $("empty-editor").hidden = true;
    $("post-form").hidden = false;
    $("editor-mode").textContent = "NEW POST";
    $("form-heading").textContent = "Create a post";
    $("delete-post").hidden = true;
    $("post-form").reset();
    $("category").value = "Notes";
    $("date").value = new Date().toISOString().slice(0, 10);
    $("read").value = "3 min read";
    $("preview").hidden = true;
    $("body").value = "";
    $("rich-editor").innerHTML = "";
    selectedImage = null;
    updateImageSelection();
    $("rich-editor").hidden = false;
    $("preview-toggle").textContent = "Preview";
    clearNotice();
  }

  function slugify(value) {
    return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }
  $("title").addEventListener("input", () => {
    if (state.isNew || !$("slug").dataset.edited) $("slug").value = slugify($("title").value);
  });
  $("slug").addEventListener("input", () => { $("slug").dataset.edited = "true"; });

  document.querySelectorAll(".editor-toolbar [data-command]").forEach(button => {
    button.addEventListener("click", () => {
      $("rich-editor").focus();
      const command = button.dataset.command;
      document.execCommand(command, false, button.dataset.value || null);
      syncEditor();
    });
  });
  document.querySelectorAll(".editor-toolbar [data-block]").forEach(button => {
    button.addEventListener("click", () => {
      $("rich-editor").focus();
      document.execCommand("formatBlock", false, button.dataset.block);
      syncEditor();
    });
  });
  // Preserve the editor selection when a toolbar button receives the pointer.
  ["insert-inline-math", "insert-equation"].forEach(id => {
    $(id).addEventListener("mousedown", event => {
      event.preventDefault();
      rememberEditorSelection();
    });
  });

  function insertMathSource(source) {
    const editor = $("rich-editor");
    restoreEditorSelection();
    const selection = window.getSelection();
    const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
    if (range && editorContains(range.startContainer) && editorContains(range.endContainer)) {
      range.deleteContents();
      const node = document.createTextNode(source);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    } else {
      editor.appendChild(document.createTextNode(source));
    }
    syncEditor();
    editor.focus();
    rememberEditorSelection();
  }

  $("insert-inline-math").addEventListener("click", () => {
    const latex = prompt("Enter an inline LaTeX expression (without delimiters):", "P_T");
    if (latex === null || !latex.trim()) return;
    insertMathSource(" \\(" + latex.trim() + "\\) ");
    notice("Inline equation inserted. Select Preview to check its rendering.", "success");
  });

  $("insert-equation").addEventListener("click", () => {
    const latex = prompt("Enter a display LaTeX equation (without delimiters):", "\\text{Link Margin (dB)} = P_T - P_R");
    if (latex === null || !latex.trim()) return;
    insertMathSource("\n\n$$\n" + latex.trim() + "\n$$\n\n");
    notice("Display equation inserted. Select Preview to check its rendering.", "success");
  });

  $("insert-link").addEventListener("click", () => {
    const url = prompt("Enter the link URL (including https://):");
    if (!url) return;
    $("rich-editor").focus();
    document.execCommand("createLink", false, url);
    syncEditor();
  });

  // Image insertion: local uploads are stored as data URLs for local testing.
  // Use hosted image URLs for online posts; permanent uploads will use R2 later.
  let savedEditorRange = null;
  let selectedImage = null;
  function updateImageSelection() {
    const active = !!selectedImage && $("rich-editor").contains(selectedImage);
    $("replace-image-upload").disabled = !active;
    $("edit-image-url").disabled = !active;
    $("remove-image").disabled = !active;
    $("rich-editor").querySelectorAll("img.selected-image").forEach(image => image.classList.remove("selected-image"));
    if (active) selectedImage.classList.add("selected-image");
    else selectedImage = null;
  }
  $("rich-editor").addEventListener("click", event => {
    const image = event.target.closest("img");
    selectedImage = image && $("rich-editor").contains(image) ? image : null;
    updateImageSelection();
    if (!selectedImage) rememberEditorSelection();
  });
  function rememberEditorSelection() {
    const selection = window.getSelection();
    if (selection && selection.rangeCount) savedEditorRange = selection.getRangeAt(0).cloneRange();
  }
  function restoreEditorSelection() {
    const editor = $("rich-editor");
    editor.focus();
    if (savedEditorRange) {
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(savedEditorRange);
    }
  }
  function insertImage(src, alt) {
    const image = document.createElement("img");
    image.src = src;
    image.alt = alt || "Article image";
    image.loading = "lazy";
    if (selectedImage && editorContains(selectedImage)) {
      selectedImage.replaceWith(image);
      selectedImage = null;
      updateImageSelection();
      syncEditor();
      return;
    }
    restoreEditorSelection();
    const selection = window.getSelection();
    if (selection && selection.rangeCount && editorContains(selection.anchorNode)) {
      const range = selection.getRangeAt(0);
      range.deleteContents();
      range.insertNode(image);
      range.setStartAfter(image);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    } else {
      $("rich-editor").appendChild(image);
    }
    selectedImage = null;
    updateImageSelection();
    syncEditor();
  }
  function editorContains(node) {
    return !!node && $("rich-editor").contains(node);
  }
  $("insert-image-url").addEventListener("click", () => {
    if (!selectedImage) rememberEditorSelection();
    const url = prompt("Paste the direct image URL (https://...):");
    if (!url) return;
    let parsed;
    try { parsed = new URL(url); } catch (_) { notice("Please enter a valid image URL.", "error"); return; }
    if (!["https:", "http:"].includes(parsed.protocol)) {
      notice("Image URLs must start with http:// or https://.", "error");
      return;
    }
    const alt = prompt("Describe the image briefly (for accessibility):") || "Article image";
    insertImage(parsed.href, alt);
  });
  $("upload-image").addEventListener("click", () => {
    if (!LOCAL_MODE) {
      notice("For online posts, use Insert image URL for now. Direct uploads will be enabled with permanent image storage before deployment.", "error");
      return;
    }
    if (!selectedImage) rememberEditorSelection();
    $("image-file").click();
  });
  $("replace-image-upload").addEventListener("click", () => {
    if (!selectedImage || !editorContains(selectedImage)) return;
    if (!LOCAL_MODE) {
      notice("For online posts, use Change image URL for now. Direct uploads will be enabled with permanent image storage before deployment.", "error");
      return;
    }
    $("image-file").click();
  });
  $("edit-image-url").addEventListener("click", () => {
    if (!selectedImage || !editorContains(selectedImage)) return;
    const url = prompt("Paste the new direct image URL (https://...):", selectedImage.src);
    if (!url) return;
    let parsed;
    try { parsed = new URL(url); } catch (_) { notice("Please enter a valid image URL.", "error"); return; }
    if (!["https:", "http:"].includes(parsed.protocol)) {
      notice("Image URLs must start with http:// or https://.", "error");
      return;
    }
    const alt = prompt("Describe the replacement image briefly:", selectedImage.alt || "Article image");
    selectedImage.src = parsed.href;
    selectedImage.alt = alt || "Article image";
    selectedImage = null;
    updateImageSelection();
    syncEditor();
    notice("Image updated. Save the post to keep the change.", "success");
  });
  $("remove-image").addEventListener("click", () => {
    if (!selectedImage || !editorContains(selectedImage)) return;
    selectedImage.remove();
    selectedImage = null;
    updateImageSelection();
    syncEditor();
    notice("Image removed. Save the post to keep the change.", "success");
  });
  $("image-file").addEventListener("change", event => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notice("Please choose an image file.", "error");
      return;
    }
    if (file.size > 1024 * 1024) {
      notice("For local testing, choose an image smaller than 1 MB to avoid filling browser storage.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const alt = prompt("Describe the image briefly (for accessibility):") || file.name;
      insertImage(String(reader.result), alt);
      notice("Image inserted. It will be saved with this post in this browser only.", "success");
    };
    reader.onerror = () => notice("Could not read that image file.", "error");
    reader.readAsDataURL(file);
  });
  $("rich-editor").addEventListener("input", syncEditor);

  $("preview-toggle").addEventListener("click", async () => {
    const preview = $("preview");
    if (preview.hidden) {
      syncEditor();
      if (window.MathJax?.typesetClear) window.MathJax.typesetClear([preview]);
      preview.innerHTML = $("body").value;
      preview.hidden = false;
      $("rich-editor").hidden = true;
      $("preview-toggle").textContent = "Back to editor";
      try {
        await mathJaxLoaded;
        await window.MathJax.startup.promise;
        await window.MathJax.typesetPromise([preview]);
      } catch (error) {
        console.error("MathJax preview rendering failed:", error);
        notice("Equation rendering failed: " + error.message, "error");
      }
    } else {
      preview.hidden = true;
      $("rich-editor").hidden = false;
      $("preview-toggle").textContent = "Preview";
    }
  });

  function formatBody(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    // Keep intentional HTML markup; otherwise convert plain text into safe paragraphs.
    if (/<[a-z][\s\S]*>/i.test(text)) return text;
    const escapeHtml = value => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    return text.split(/\n\s*\n/).map(paragraph =>
      "<p>" + escapeHtml(paragraph).replace(/\r?\n/g, "<br>") + "</p>"
    ).join("\n");
  }

  function syncEditor() {
    $("body").value = $("rich-editor").innerHTML.trim();
  }

  function readForm() {
    syncEditor();
    const title = $("title").value.trim();
    const slug = $("slug").value.trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Use a URL slug with lowercase letters, numbers and hyphens.");
    const duplicate = state.posts.some((p, i) => p.slug === slug && (state.isNew || i !== state.selected));
    if (duplicate) throw new Error("That URL slug is already used by another post.");
    return {
      slug, title, category: $("category").value.trim() || "Notes",
      tags: [...new Set($("tags").value.split(",").map(tag => tag.trim()).filter(Boolean))],
      date: $("date").value,
      read: $("read").value.trim() || "3 min read",
      description: $("description").value.trim(),
      body: $("body").value || ""
    };
  }

  $("post-form").addEventListener("submit", async event => {
    event.preventDefault();
    clearNotice();
    const save = $("save-post");
    save.disabled = true;
    save.textContent = "Publishing…";
    try {
      const post = readForm();
      if (state.isNew) state.posts.unshift(post);
      else state.posts[state.selected] = post;
      const content = "/* Managed with RabiNotes CMS. */\nwindow.RABI_POSTS = " + JSON.stringify(state.posts, null, 2) + ";\n";
      if (LOCAL_MODE) {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(state.posts));
      } else {
        const result = await api("/api/posts", {
          method: "PUT",
          body: JSON.stringify({ content, sha: state.sha })
        });
        state.sha = result.sha || state.sha;
      }
      state.selected = state.isNew ? 0 : state.selected;
      state.isNew = false;
      renderList();
      selectPost(state.selected);
      notice(LOCAL_MODE ? "Saved in this browser only. Your GitHub repository and website files have not been changed." : "Your post has been published to GitHub. The live site will update after deployment.", "success");
    } catch (error) {
      notice(error.message, "error");
      // Restore the authoritative version from GitHub if a save failed.
      try { await loadPosts(); } catch (_) {}
    } finally {
      save.disabled = false;
      save.textContent = "Publish changes";
    }
  });

  $("delete-post").addEventListener("click", async () => {
    if (state.selected === null || !confirm("Delete this post permanently?")) return;
    const index = state.selected;
    const old = state.posts[index];
    state.posts.splice(index, 1);
    try {
      const content = "/* Managed with RabiNotes CMS. */\nwindow.RABI_POSTS = " + JSON.stringify(state.posts, null, 2) + ";\n";
      if (LOCAL_MODE) {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(state.posts));
      } else {
        const result = await api("/api/posts", {
          method: "PUT",
          body: JSON.stringify({ content, sha: state.sha })
        });
        state.sha = result.sha || state.sha;
      }
      state.selected = null;
      $("post-form").hidden = true;
      $("empty-editor").hidden = false;
      renderList();
      notice(LOCAL_MODE ? "Post removed from this browser's local test data only." : "Post deleted. The live site will update after deployment.", "success");
    } catch (error) {
      state.posts.splice(index, 0, old);
      renderList();
      notice(error.message, "error");
    }
  });

  $("new-post").addEventListener("click", newPost);
  $("logout").addEventListener("click", () => {
  window.location.href = "/?route=logout";
});

async function start() {
  try {
    $("login-screen").hidden = false;
    $("app-screen").hidden = true;
    $("logout").hidden = true;

    await loadPosts();

    showApp();

    if (LOCAL_MODE) {
      $("save-status").textContent =
        "Local test mode: changes stay in this browser and are not sent to GitHub.";

      $("save-post").textContent = "Save locally";

      notice(
        "Local test mode is active. You can create, edit, preview and delete test posts safely. Nothing is published online.",
        "success"
      );
    }
  } catch (error) {
    $("login-screen").hidden = false;
    $("app-screen").hidden = true;
    $("logout").hidden = true;

    notice(error.message, "error");
  }
}

  start();
})();