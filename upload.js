// ── Upload Panel ──────────────────────────────────────────────────
function togglePanel() {
  document.getElementById("upload-panel").classList.toggle("open");
}

function setupDropZone() {
  const dz = document.getElementById("drop-zone");
  dz.addEventListener("dragover", (e) => {
    e.preventDefault();
    dz.classList.add("dragover");
  });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", (e) => {
    e.preventDefault();
    dz.classList.remove("dragover");
    addFiles(e.dataTransfer.files);
  });
}

// function addFiles(fileList) {
//   const heicFiles = Array.from(fileList).filter((f) => {
//     const n = f.name.toLowerCase(),
//       t = f.type.toLowerCase();
//     return (
//       n.endsWith(".heic") ||
//       n.endsWith(".heif") ||
//       t === "image/heic" ||
//       t === "image/heif" ||
//       t === ""
//     );
//   });
//   if (!heicFiles.length) {
//     alert(UI.uploadAlertWrongType);
//     return;
//   }
//   heicFiles.forEach((f) => {
//     if (!pendingFiles.find((p) => p.file.name === f.name))
//       pendingFiles.push({ file: f, status: "pending" });
//   });
//   renderFileList();
// }
function addFiles(fileList) {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

  const heicFiles = Array.from(fileList).filter((f) => {
    const n = f.name.toLowerCase();
    const t = f.type.toLowerCase();

    // iOS 相簿選出來的檔案，不管副檔名和 type，只要是圖片就接受
    if (isIOS && t.startsWith("image/")) return true;

    return (
      n.endsWith(".heic") ||
      n.endsWith(".heif") ||
      t === "image/heic" ||
      t === "image/heif" ||
      t === ""
    );
  });

  if (!heicFiles.length) {
    alert(UI.uploadAlertWrongType);
    return;
  }
  heicFiles.forEach((f) => {
    if (!pendingFiles.find((p) => p.file.name === f.name))
      pendingFiles.push({ file: f, status: "pending" });
  });
  renderFileList();
}

function renderFileList() {
  const list = document.getElementById("file-list");
  if (!pendingFiles.length) {
    list.innerHTML = "";
    return;
  }
  const labels = {
    pending: UI.fileStatusPending,
    uploading: UI.fileStatusUploading,
    done: UI.fileStatusDone,
    error: UI.fileStatusError,
  };
  list.innerHTML = pendingFiles
    .map(
      (p) => `
      <div class="file-item">
        <span class="file-name">${p.file.name}</span>
        <span class="file-status ${p.status}">${labels[p.status]}</span>
      </div>`,
    )
    .join("");
}

async function startUpload() {
  const folder =
    document.getElementById("folder-input").value.trim() ||
    UI.uploadFolderDefault;
  const btn = document.getElementById("btn-start-upload");
  if (!pendingFiles.length) {
    alert(UI.uploadAlertNoFile);
    return;
  }

  btn.disabled = true;
  btn.textContent = UI.uploadBtnActive;

  for (const p of pendingFiles) {
    if (p.status === "done") continue;
    p.status = "uploading";
    renderFileList();

    try {
      const presignRes = await fetch(CFG.PRESIGN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: p.file.name, folder }),
      });
      if (!presignRes.ok)
        throw new Error(`Presign failed ${presignRes.status}`);
      const { uploadUrl } = await presignRes.json();

      const uploadRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/heic" },
        body: p.file,
      });
      if (!uploadRes.ok)
        throw new Error(`S3 upload failed ${uploadRes.status}`);
      p.status = "done";
    } catch (err) {
      console.error(err);
      p.status = "error";
    }
    renderFileList();
  }

  btn.disabled = false;
  btn.textContent = UI.uploadBtnStart;

  if (pendingFiles.some((p) => p.status === "done")) {
    setText("status", UI.statusProcessing);
    setTimeout(() => {
      pendingFiles = pendingFiles.filter((p) => p.status !== "done");
      renderFileList();
      loadMarkers();
    }, 3000);
  }
}
