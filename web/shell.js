"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const library = window.folioWebLibrary;
  const transfer = window.folioWebTransfer;
  const status = $("webTransferStatus");

  window.folioWebShell = ({tell, openCollection, showHome, getCollection, flush, refresh}) => {
    const dialog = $("webTransfer");
    $("nearbyButton").setAttribute("aria-label", "Transfer and backup");
    $("nearbyButton").title = "Transfer and backup";
    $("nearbyButton").setAttribute("aria-controls", dialog.id);
    $("nearbyButton").onclick = () => {
      status.textContent = "";
      const active = getCollection();
      $("webBackupCollection").disabled = !active;
      const picker = $("webTransferDecks");
      picker.open = false;
      picker.hidden = !(active?.docs.length > 1);
      $("webTransferDeckList").replaceChildren(...(active?.docs || []).map(deck => {
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = true;
        box.value = deck.id;
        label.append(box, " " + deck.title);
        return label;
      }));
      dialog.showModal();
    };
    $("webCloseTransfer").onclick = () => dialog.close();

    async function transferAction(action) {
      const buttons = [...dialog.querySelectorAll("[data-transfer]")];
      const disabled = buttons.map(button => button.disabled);
      buttons.forEach(button => { button.disabled = true; });
      try {
        await action();
      } catch (error) {
        status.textContent = error.message;
      } finally {
        buttons.forEach((button, index) => { button.disabled = disabled[index]; });
      }
    }

    $("webBackupCollection").onclick = () => void transferAction(async () => {
      status.textContent = "Preparing collection…";
      await flush();
      const picker = $("webTransferDecks");
      const chosen = picker.open ? new Set(Array.from(
        $("webTransferDeckList").querySelectorAll("input:checked"), input => input.value)) : null;
      await transfer.backup(getCollection()?.path, chosen);
      status.textContent = "Collection exported.";
    });
    $("webBackupLibrary").onclick = () => void transferAction(async () => {
      status.textContent = "Preparing library…";
      await flush();
      await transfer.backup();
      status.textContent = "Library exported.";
    });
    $("webRestore").onclick = () => void transferAction(async () => {
      const [file] = await library.chooseFiles({accept: ".folio"});
      if (!file) return;
      status.textContent = "Checking and importing backup…";
      await flush();
      const count = await transfer.restore(file);
      await refresh();
      status.textContent = "Imported " + count + (count === 1 ? " PDF." : " PDFs.");
    });

    $("webOpenAudio").onclick = async () => {
      const [file] = await library.chooseFiles({accept: "audio/*"});
      if (!file) return;
      const player = $("webAudio");
      if (player.src.startsWith("blob:")) URL.revokeObjectURL(player.src);
      player.src = URL.createObjectURL(file);
      $("webAudioName").textContent = file.name;
      player.hidden = false;
      try { await player.play(); }
      catch { player.focus(); }
    };
    $("webMusicButton").onclick = () => $("webMusic").showModal();
    $("webMusicClose").onclick = () => $("webMusic").close();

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
      reload = true;
      worker.postMessage("activate");
    };
  }
})();
