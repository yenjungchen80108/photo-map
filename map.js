// ── Map ───────────────────────────────────────────────────────────
function initMap() {
  map = L.map("map").setView([23.5, 121.0], 7);

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => map.setView([pos.coords.latitude, pos.coords.longitude], 13),
      (err) => console.log("Geolocation failed:", err.message),
    );
  }

  L.tileLayer(
    "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/">CARTO</a>',
      maxZoom: 19,
    },
  ).addTo(map);

  markerLayer = L.layerGroup().addTo(map);
}

// ── Load markers ──────────────────────────────────────────────────
async function loadMarkers() {
  setText("status", UI.statusLoading);
  markerLayer.clearLayers();
  Object.keys(markerMap).forEach((k) => delete markerMap[k]);

  try {
    const r = await fetch(CFG.API_URL);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const items = await r.json();

    if (!items.length) {
      setText("status", UI.statusNoData);
      return;
    }

    const bounds = [];
    items.forEach((item) => {
      if (item.latitude == null || item.longitude == null) return;
      //   const marker = L.marker([item.latitude, item.longitude]);
      const rootFolder = item.s3Key.split("/")[0];
      const subFolder =
        item.s3Key.split("/").length > 2
          ? item.s3Key.split("/")[1]
          : rootFolder;
      const color = getFolderColor(subFolder);
      const marker = L.marker([item.latitude, item.longitude], {
        icon: createColorMarker(color),
      });
      marker.bindPopup(buildPopup(item), { maxWidth: 280, minWidth: 260 });
      markerLayer.addLayer(marker);
      markerMap[item.s3Key] = { marker, item };
      bounds.push([item.latitude, item.longitude]);
    });

    if (bounds.length) map.fitBounds(bounds, { padding: [40, 40] });

    const count = Object.keys(markerMap).length;
    setText("status", `${count} photos`);
    setText("num-photos", `${count} pins`);
    currentTree = buildFolderTree(items);
    buildSidebar(currentTree);
    buildHulls(currentTree);
    // Object.keys(currentTree).forEach((root) => {
    //   console.log(`[Color] ${root} →`, getFolderColor(root));
    //   Object.keys(currentTree[root]).forEach((sub) => {
    //     const key = sub === "__root__" ? root : sub;
    //     console.log(`  [Color] ${key} →`, getFolderColor(key));
    //   });
    // });
    // console.log("[FolderTree]", JSON.stringify(currentTree, null, 2));
  } catch (err) {
    console.error(err);
    setText("status", UI.statusFailed);
  }
}

function buildPopup(item) {
  const id = safeId(item.s3Key);
  const desc = item.description ?? "";
  const date = formatDate(item.takenAt);

  const imgHtml = item.imageUrl
    ? `<img class="popup-img" src="${item.imageUrl}" alt="photo"
           onclick="openLightbox('${item.imageUrl}', '${(item.description ?? "").replace(/'/g, "\\'")}', '${item.takenAt ?? ""}')"
           onerror="this.outerHTML='<div class=\\'popup-no-img\\'>${UI.popupImgError}</div>'">`
    : `<div class="popup-no-img">${UI.popupNoImage}</div>`;

  return `
      ${imgHtml}
      <div class="popup-body">
        <div class="popup-key">${item.s3Key}</div>
        <div class="popup-meta">
          ${date ? `<div class="popup-date">${date}</div>` : ""}
          <div class="popup-coords">${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}</div>
        </div>
        <div class="popup-desc-label">${UI.popupNotesLabel}</div>
        <div class="popup-desc-view ${desc ? "" : "empty"}"
             id="desc-view-${id}" onclick="startEdit('${id}')">
          ${desc || UI.popupNotesEmpty}
        </div>
        <textarea class="popup-desc-input" id="desc-input-${id}"
                  maxlength="${CFG.MAX_DESC}"
                  placeholder="${UI.popupNotesPlaceholder}"
                  oninput="updateCharCount('${id}')">${desc}</textarea>
        <div class="popup-char-count" id="char-count-${id}">${desc.length} / ${CFG.MAX_DESC}</div>
        <div class="popup-actions">
          <button class="btn-edit"   id="btn-edit-${id}"   onclick="startEdit('${id}')">${UI.popupBtnEdit}</button>
          <button class="btn-save"   id="btn-save-${id}"   onclick="saveDesc('${item.s3Key}','${id}')">${UI.popupBtnSave}</button>
          <button class="btn-cancel" id="btn-cancel-${id}" onclick="cancelEdit('${id}',\`${desc.replace(/`/g, "\\`")}\`)">${UI.popupBtnCancel}</button>
          <button class="btn-delete" onclick="deleteItem('${item.s3Key}')">${UI.popupBtnDelete}</button>
        </div>
        <div class="popup-feedback" id="fb-${id}"></div>
      </div>`;
}

// ── Lightbox ──────────────────────────────────────────────────────
function openLightbox(url, desc, takenAt) {
  document.getElementById("lightbox-img").src = url;

  const caption = document.getElementById("lightbox-caption");
  const date = takenAt ? formatDate(takenAt) : null;

  const parts = [];
  if (date) parts.push(date);
  if (desc) parts.push(desc);

  if (parts.length) {
    caption.innerHTML = parts.join("<br>");
    caption.style.display = "block";
  } else {
    caption.style.display = "none";
  }

  document.getElementById("lightbox").classList.add("open");
}
function closeLightbox() {
  document.getElementById("lightbox").classList.remove("open");
}
