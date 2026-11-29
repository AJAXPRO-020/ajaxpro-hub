const contentRoot = () => document.querySelector("main.content-hub");

const navigateContentHub = async (href, push = true) => {
  const current = contentRoot();
  if (!current) return;
  current.setAttribute("aria-busy", "true");
  try {
    const response = await fetch(href, { headers: { Accept: "text/html" }, cache: "no-store" });
    if (!response.ok) throw new Error("CONTENT_HUB_NAVIGATION_FAILED");
    const documentHtml = new DOMParser().parseFromString(await response.text(), "text/html");
    const next = documentHtml.querySelector("main.content-hub");
    if (!next) throw new Error("CONTENT_HUB_PAGE_MISSING");
    current.replaceWith(next);
    if (push) history.pushState({}, "", href);
    bindContentHub();
  } catch {
    current.removeAttribute("aria-busy");
  }
};

const bindContentHub = () => {
  const root = contentRoot();
  if (!root) return;
  root.querySelectorAll(".content-calendar__day.is-selected").forEach((day) => day.setAttribute("aria-current", "date"));
  root.querySelectorAll("dialog").forEach((dialog) => {
    const heading = dialog.querySelector("h2");
    if (heading && !heading.id) heading.id = `${dialog.id}-heading`;
    if (heading && !dialog.hasAttribute("aria-labelledby")) dialog.setAttribute("aria-labelledby", heading.id);
  });
  const actionIcons = [
    ["a[href*='content-hub-download']", "download"],
    ["[data-save-content]", "download"],
    ["[data-open-content-preview]", "play"],
    ["a[href*='&edit=']", "pencil"],
    ["form button.danger", "trash"],
  ];
  actionIcons.forEach(([selector, name]) => root.querySelectorAll(selector).forEach((action) => {
    if (action.querySelector(".content-action-icon")) return;
    const icon = document.createElement("img");
    icon.className = "content-action-icon";
    icon.src = `/assets/icons/lucide-${name}.svg`;
    icon.alt = "";
    icon.setAttribute("aria-hidden", "true");
    action.prepend(icon);
  }));
  root.querySelectorAll("[data-save-content]").forEach((button) => button.addEventListener("click", async () => {
    if (button.disabled) return;
    button.disabled = true;
    const original = button.textContent;
    try {
      const response = await fetch(button.dataset.downloadUrl, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error("CONTENT_HUB_DOWNLOAD_FAILED");
      const blob = await response.blob();
      const file = new File([blob], button.dataset.fileName || "ajaxpro-bestand", { type: button.dataset.mimeType || blob.type || "application/octet-stream" });
      let shared = false;
      try { shared = typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }); } catch {}
      if (shared) {
        try { await navigator.share({ files: [file] }); return; } catch (error) { if (error?.name === "AbortError") return; }
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch { button.textContent = "Opslaan mislukt"; setTimeout(() => { button.textContent = original; }, 2200); }
    finally { button.disabled = false; }
  }));
  root.querySelectorAll(".content-post__thumbnail-media").forEach((media) => {
    const thumbnail = media.closest(".content-post__thumbnail");
    const showFallback = () => { thumbnail?.classList.add("is-fallback"); media.remove(); };
    media.addEventListener("error", showFallback, { once: true });
  });
  root.querySelectorAll(".content-calendar__day[href], .content-calendar__toolbar a[href]").forEach((link) => link.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigateContentHub(link.href);
  }));

  const dialog = root.querySelector("#content-hub-form");
  if (dialog?.hasAttribute("open") && dialog.showModal) {
    dialog.removeAttribute("open");
    dialog.showModal();
  }
  root.querySelectorAll("[data-open-content-form]").forEach((trigger) => trigger.addEventListener("click", (event) => {
    if (!dialog?.showModal) return;
    event.preventDefault();
    dialog.showModal();
    dialog.querySelector("[name=scheduledFor]")?.focus();
  }));
  root.querySelector("[data-close-content-form]")?.addEventListener("click", () => dialog?.close());
  dialog?.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });

  const preview = root.querySelector("#content-hub-preview");
  const media = preview?.querySelector(".content-preview__media");
  const closePreview = () => { preview?.close(); if (media) { media.replaceChildren(); media.style.width = ""; } };
  root.querySelectorAll("[data-open-content-preview]").forEach((button) => button.addEventListener("click", () => {
    if (!preview?.showModal || !media) return;
    const isVideo = button.dataset.type === "video";
    const element = document.createElement(isVideo ? "video" : "img");
    element.src = `/api/club-tools?view=content-hub-preview&id=${encodeURIComponent(button.dataset.id)}`;
    if (isVideo) { element.controls = true; element.preload = "metadata"; }
    else element.alt = button.dataset.name || "Geplande afbeelding";
    const fitMedia = () => {
      const width = isVideo ? element.videoWidth : element.naturalWidth;
      const height = isVideo ? element.videoHeight : element.naturalHeight;
      if (width && height) media.style.width = `${Math.floor(Math.min(780, window.innerWidth - 72, width * Math.max(160, window.innerHeight - 200) / height))}px`;
    };
    element.addEventListener(isVideo ? "loadedmetadata" : "load", fitMedia, { once: true });
    preview.querySelector("[data-preview-title]").textContent = button.dataset.fileName || "Bestand";
    const note = preview.querySelector("[data-preview-note]");
    note.textContent = button.dataset.note || "";
    note.hidden = !note.textContent;
    media.style.width = "min(360px, calc(100vw - 72px))";
    media.replaceChildren(element);
    preview.showModal();
  }));
  preview?.querySelector("[data-close-content-preview]")?.addEventListener("click", closePreview);
  preview?.addEventListener("click", (event) => { if (event.target === preview) closePreview(); });
  preview?.addEventListener("close", () => { if (media) { media.replaceChildren(); media.style.width = ""; } });

  const form = root.querySelector(".content-form");
  if (!form?.querySelector("[data-content-hub-file]")) return;
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const file = form.querySelector("[data-content-hub-file]")?.files[0];
    const type = form.querySelector("[name=type]")?.value;
    const message = form.querySelector(".content-form__hint");
    const submit = form.querySelector("button[type=submit]");
    if (message) { message.setAttribute("aria-live", "polite"); message.setAttribute("role", "status"); }
    const setStatus = (text) => { if (message) message.textContent = text; };
    const allowedTypes = type === "video" ? ["video/mp4", "video/quicktime"] : ["image/jpeg", "image/png", "image/webp"];
    const allowedLabel = type === "video" ? "MP4 of MOV" : "JPG, PNG of WebP";
    const maxSize = type === "video" ? 100 * 1024 * 1024 : 15 * 1024 * 1024;
    if (!file) { setStatus(`Kies eerst een bestand voor het type ${type === "video" ? "Video" : "Foto"}.`); return; }
    if (!allowedTypes.includes(file.type)) {
      const extension = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toUpperCase() : "dit bestandstype";
      setStatus(`Dit bestand (${extension}) is geen ${type === "video" ? "video" : "foto"}. Kies ${allowedLabel}, of wijzig Type naar ${type === "video" ? "Foto" : "Video"}.`);
      return;
    }
    if (file.size > maxSize) { setStatus(`Dit bestand is te groot. ${type === "video" ? "Video's" : "Foto's"} mogen maximaal ${type === "video" ? "100 MB" : "15 MB"} zijn.`); return; }
    if (submit) { submit.disabled = true; submit.textContent = "Bezig…"; }
    let step = "Uploadsessie aanvragen bij AjaxPro";
    try {
      setStatus(`1/3 ${step}…`);
      const session = await fetch(`/api/club-tools?view=content-hub-upload-session&type=${type}&mime=${encodeURIComponent(file.type)}&size=${file.size}&name=${encodeURIComponent(file.name)}`);
      if (!session.ok) {
        const body = await session.json().catch(() => null);
        throw new Error(`AjaxPro HTTP ${session.status}: ${body?.error || "Uploadsessie kon niet worden aangemaakt."}`);
      }
      const { ticket } = await session.json();
      if (typeof ticket !== "string" || !ticket) throw new Error("AjaxPro gaf geen geldige uploadsessie terug.");
      step = "Bestand uploaden naar AjaxPro";
      setStatus("2/3 Bestand uploaden naar AjaxPro… 0%");
      let uploaded;
      for (let offset = 0; offset < file.size;) {
        const chunk = file.slice(offset, Math.min(offset + 2 * 1024 * 1024, file.size));
        const response = await fetch("/api/club-tools?view=content-hub-upload-chunk", {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream", "X-Content-Hub-Ticket": ticket, "X-Content-Hub-Start": String(offset) },
          body: chunk,
        });
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(`AjaxPro HTTP ${response.status}: ${result?.error || "Uploadchunk kon niet worden verwerkt."}`);
        if (result?.complete) { uploaded = result.file; break; }
        if (!Number.isSafeInteger(result?.next) || result.next <= offset || result.next > file.size) throw new Error("Google Drive gaf geen geldige uploadvoortgang terug.");
        offset = result.next;
        setStatus(`2/3 Bestand uploaden naar AjaxPro… ${Math.round(offset / file.size * 100)}%`);
      }
      if (!uploaded?.id) throw new Error("Google Drive gaf geen voltooid bestand terug.");
      step = "Upload afronden en post opslaan";
      setStatus(`3/3 ${step}…`);
      for (const [name, value] of [["driveFileId", uploaded.id], ["driveFileName", uploaded.name || file.name], ["driveMimeType", uploaded.mimeType || file.type], ["driveFileSize", String(file.size)]]) { const input = document.createElement("input"); input.type = "hidden"; input.name = name; input.value = value; form.append(input); }
      form.submit();
    } catch (error) { setStatus(`${step} mislukt: ${error instanceof Error ? error.message : "Onbekende fout."}`); if (submit) { submit.disabled = false; submit.textContent = "Post toevoegen"; } }
  });
};

window.addEventListener("popstate", () => navigateContentHub(location.href, false));
bindContentHub();
