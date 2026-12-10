"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const library = window.folioWebLibrary;
  const transfer = window.folioWebTransfer;
  const status = $("webTransferStatus");

  function pesumateTransfer() {
    const fragment = new URLSearchParams(location.hash.slice(1));
    const extension = fragment.get("pesumate");
    const token = fragment.get("transfer");
    if (!extension && !token) return null;
    history.replaceState(history.state, "", location.pathname + location.search);
    const runtime = globalThis.chrome?.runtime;
    const expired = "Couldn’t receive this PESU export. Download its .folio backup and use Import backup.";
    if (!/^[a-p]{32}$/.test(extension) || !/^[a-f0-9]{32}$/.test(token) || !runtime?.sendMessage) {
      throw new Error(expired);
    }

    const request = (action, offset) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(expired)), 15_000);
      const finish = result => {
        clearTimeout(timer);
        if (runtime.lastError || !result?.ok) reject(new Error(expired));
        else resolve(result);
      };
      try { runtime.sendMessage(extension, {type: "pesumate:folio", token, action, offset}, finish); }
      catch {
        clearTimeout(timer);
        reject(new Error(expired));
      }
    });

    async function read() {
      const {size, chunkSize} = await request("info");
      if (!Number.isSafeInteger(size) || size < 5 || size > 512 * 1024 * 1024 ||
          chunkSize !== 512 * 1024) throw new Error(expired);
      const parts = [];
      for (let offset = 0; offset < size; offset += chunkSize) {
        const part = await request("read", offset);
        const length = Math.min(chunkSize, size - offset);
        if (part.offset !== offset || typeof part.data !== "string" ||
            part.data.length !== 4 * Math.ceil(length / 3)) throw new Error(expired);
        const binary = atob(part.data);
        if (binary.length !== length) throw new Error(expired);
        parts.push(Uint8Array.from(binary, char => char.charCodeAt(0)));
      }
      return new Blob(parts);
    }

    return {read, complete: imported => request(imported ? "done" : "failed")};
  }

  window.folioWebShell = ({tell, openCollection, openImportedCollections, showHome, getCollection, getDesktopSession, flush, refresh}) => {
    const dialog = $("webTransfer");
    const button = $("nearbyButton");
    const scope = $("webBackupScope");
    const saveButton = $("webBackupCollection");
    const deckPicker = $("webTransferDecks");
    const draftLabel = document.createElement("span");
    draftLabel.className = "web-backup-label";
    draftLabel.textContent = "Back up changes";
    draftLabel.hidden = true;
    button.append(draftLabel);
    button.setAttribute("aria-controls", dialog.id);

    const confirmLeave = event => {
      event.preventDefault();
      event.returnValue = true;
    };
    let hasLibrary = false;
    function syncBackupStatus() {
      void library.backupStatus().then(({needed, hasLibrary: available}) => {
        hasLibrary = available;
        const title = needed ? "Changes need a backup. Open Save backup, then Download .folio." : "Save backup";
        button.title = title;
        button.setAttribute("aria-label", title);
        draftLabel.hidden = !needed;
        if (needed) window.addEventListener("beforeunload", confirmLeave);
        else window.removeEventListener("beforeunload", confirmLeave);
      }).catch(error => console.error("Folio backup status:", error));
    }
    window.addEventListener("folio-backup-change", syncBackupStatus);
    window.addEventListener("pageshow", syncBackupStatus);
    syncBackupStatus();

    let active;
    function updateScope() {
      deckPicker.hidden = scope.value !== "selected";
      saveButton.disabled = !hasLibrary || (scope.value === "selected" &&
        !deckPicker.querySelector("input:checked"));
    }
    scope.onchange = deckPicker.onchange = updateScope;
    button.onclick = () => {
      active = getCollection();
      status.textContent = "";
      scope.options[0].hidden = scope.options[0].disabled = !active;
      scope.options[1].hidden = scope.options[1].disabled = !(active?.docs.length > 1);
      scope.value = active ? "collection" : "library";
      $("webTransferDeckList").replaceChildren(...(active?.docs || []).map(deck => {
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = true;
        box.value = deck.id;
        label.append(box, " " + deck.title);
        return label;
      }));
      updateScope();
      dialog.showModal();
    };
    $("webCloseTransfer").onclick = () => dialog.close();

    async function transferAction(action) {
      const controls = [...dialog.querySelectorAll("[data-transfer], #webTransferDeckList input")];
      controls.forEach(control => { control.disabled = true; });
      try {
        await action();
      } catch (error) {
        status.textContent = error.message;
      } finally {
        controls.forEach(control => { control.disabled = false; });
        updateScope();
      }
    }

    saveButton.onclick = () => void transferAction(async () => {
      status.textContent = "Preparing backup…";
      await flush();
      const selected = scope.value === "selected" ? new Set(Array.from(
        deckPicker.querySelectorAll("input:checked"), input => input.value)) : null;
      await transfer.backup(scope.value === "library" ? null : active.path, selected);
      status.textContent = "Backup download started.";
    });
    $("webRestore").onclick = () => void transferAction(async () => {
      const [file] = await library.chooseFiles();
      if (!file) return;
      status.textContent = "Checking and importing backup…";
      await flush();
      const {count, openCollections} = await transfer.restore(file);
      hasLibrary = true;
      await refresh();
      const message = "Imported " + count + (count === 1 ? " PDF." : " PDFs.");
      if (openCollections?.length) {
        dialog.close();
        await openImportedCollections(openCollections);
        tell(message);
      } else {
        status.textContent = message;
      }
    });

    const desktopButton = $("webDesktop");
    const {userAgent, userAgentData, maxTouchPoints} = navigator;
    // iPadOS can identify itself as macOS even when a trackpad is connected.
    const mobileDevice = userAgentData?.mobile || userAgentData?.platform === "Android" ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ||
      (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) ||
      (maxTouchPoints > 0 && matchMedia("(pointer: coarse)").matches);
    desktopButton.hidden = Boolean(mobileDevice);
    const desktopDialog = $("webDesktopDialog");
    const desktopStart = $("webDesktopStart");
    const desktopHelp = $("webDesktopHelp");
    const desktopTitle = $("webDesktopTitle");
    const desktopStatus = $("webDesktopStatus");
    const desktopDownload = $("webDownloadDesktop");
    const openDownloaded = $("webOpenDownloaded");
    let desktopBackup;
    let desktopRequest = 0;
    desktopButton.onclick = async event => {
      event.preventDefault();
      const session = getDesktopSession();
      const hasTabs = session.tabs.length > 0;
      const request = ++desktopRequest;
      desktopBackup = null;
      desktopTitle.textContent = "Open in desktop";
      desktopStart.hidden = false;
      desktopHelp.hidden = true;
      desktopDownload.hidden = !hasTabs;
      desktopDownload.disabled = true;
      openDownloaded.hidden = true;
      openDownloaded.removeAttribute("href");
      desktopStatus.textContent = hasTabs ? "Preparing a backup of your open tabs…" : "";
      desktopDialog.showModal();
      if (!hasTabs) return;
      try {
        await flush();
        const blob = await transfer.prepareDesktopBackup(session);
        if (request !== desktopRequest) return;
        const token = crypto.randomUUID().replaceAll("-", "");
        desktopBackup = {filename: "Folio-" + token + ".folio", blob, token};
        desktopDownload.disabled = false;
        desktopStatus.textContent = "Download your open tabs to import them into the desktop app.";
      } catch (error) {
        if (request === desktopRequest) desktopStatus.textContent = error.message;
      }
    };
    $("webLaunchDesktop").onclick = () => {
      const request = desktopRequest;
      // Let the anchor launch the protocol in this click before changing its view.
      setTimeout(() => {
        if (request !== desktopRequest || !desktopDialog.open) return;
        desktopTitle.textContent = "Folio didn’t open?";
        desktopStart.hidden = true;
        desktopHelp.hidden = false;
        (desktopDownload.hidden || desktopDownload.disabled ? $("webUpdateDesktop") : desktopDownload).focus();
      }, 0);
    };
    desktopDownload.onclick = () => {
      if (!desktopBackup) return;
      const {filename, blob, token} = desktopBackup;
      library.download(filename, blob);
      openDownloaded.href = "folio-reader://open/" + token + "/" + blob.size;
      openDownloaded.hidden = false;
      desktopStatus.textContent = "When the download finishes, open your tabs or use Import backup in Folio.";
    };
    $("webCloseDesktop").onclick = () => desktopDialog.close();
    desktopDialog.onclose = () => {
      desktopRequest++;
      desktopBackup = null;
    };

    const homeImport = $("openBackup");
    homeImport.onclick = async () => {
      try {
        const [file] = await library.chooseFiles();
        if (!file) return;
        homeImport.disabled = true;
        tell("Importing Folio backup…");
        await flush();
        const {count, primary, openCollections} = await transfer.restore(file);
        await refresh();
        await openImportedCollections(openCollections || (primary ? [primary] : []));
        tell("Imported " + count + (count === 1 ? " PDF." : " PDFs."));
      } catch (error) {
        tell(error.message);
      } finally {
        homeImport.disabled = false;
      }
    };
    $("webHome").onclick = showHome;
    $("webAddDecks").onclick = async () => {
      const active = getCollection();
      if (!active || active.kind !== "folder") {
        tell("Open a study folder or select multiple PDFs to create a collection.");
        return;
      }
      try {
        const files = await library.chooseFiles({multiple: true, accept: ".pdf,application/pdf"});
        if (!files.length) return;
        await library.importFiles(files, "folder", active.title, {path: active.path});
        await openCollection(active.path, active.kind);
      } catch (error) { tell(error.message); }
    };
    if (matchMedia("(pointer:fine)").matches) {
      document.addEventListener("dragover", event => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      });
      document.addEventListener("drop", async event => {
        const files = [...event.dataTransfer.files];
        if (!files.length) return;
        event.preventDefault();
        try {
          const kind = files.length > 1 ? "folder" : "file";
          await openCollection(await library.importFiles(files, kind), kind);
        } catch (error) { tell(error.message); }
      });
    }
    return async () => {
      const fragment = new URLSearchParams(location.hash.slice(1));
      if (!fragment.has("pesumate") && !fragment.has("transfer")) return;
      let handoff;
      try {
        tell("Receiving your PESU decks…");
        handoff = pesumateTransfer();
        if (!handoff) return;
        const {count, primary, openCollections} = await transfer.restore(await handoff.read(), {importSettings: false});
        void handoff.complete(true).catch(() => {});
        await refresh();
        await openImportedCollections(openCollections || (primary ? [primary] : []));
        tell("Imported " + count + (count === 1 ? " PESU deck." : " PESU decks."));
      } catch (error) {
        if (handoff) void handoff.complete(false).catch(() => {});
        tell(error.message);
      }
    };
  };

  if ("serviceWorker" in navigator) {
    let worker;
    let reload = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reload) location.reload();
    });
    navigator.serviceWorker.register("./sw.js").then(registration => {
      function offer() {
        if (!registration.waiting || !navigator.serviceWorker.controller) return;
        worker = registration.waiting;
        $("webUpdate").hidden = false;
      }
      offer();
      registration.addEventListener("updatefound", () => {
        registration.installing?.addEventListener("statechange", offer);
      });
    }).catch(error => console.error("Folio offline setup:", error));
    $("webUpdate").onclick = async () => {
      if (!worker) return;
      await window.folioBridge.flush();
      sessionStorage.setItem("folio-restore-after-update", "1");
      reload = true;
      worker.postMessage("activate");
    };
  }
})();
