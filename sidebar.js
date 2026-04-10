function buildSidebar(tree) {
  const container = document.getElementById("sidebar-tree");
  if (!container) return;

  const countItems = (node) => {
    if (Array.isArray(node)) return node.length;
    return Object.values(node).reduce((s, v) => s + countItems(v), 0);
  };

  const totalCount = Object.values(tree).reduce((s, v) => s + countItems(v), 0);

  let html = `
        <div class="sb-select-all">
          <input class="sb-checkbox" type="checkbox" id="cb-all" checked
            onchange="toggleAll(this.checked)" />
          <label for="cb-all" style="cursor:pointer;">All (${totalCount})</label>
        </div>`;

  Object.entries(tree).forEach(([root, subs]) => {
    const rootColor = getFolderColor(root);
    const rootCount = countItems(subs);
    const subEntries = Object.entries(subs).filter(([k]) => k !== "__root__");
    if (!(root in folderState)) folderState[root] = true;

    html += `
          <div class="sb-folder" id="sb-folder-${root}">
            <div class="sb-folder-row"
                onclick="toggleFolderOpen('${root}')"
                onmouseenter="highlightHull('${root}')"
                onmouseleave="resetHulls()">
              <input class="sb-checkbox" type="checkbox" id="cb-${root}"
                ${folderState[root] ? "checked" : ""}
                onchange="toggleFolderCheck('${root}', this.checked)"
                onclick="event.stopPropagation()" />
              <span class="sb-chevron ${subEntries.length ? "open" : ""}" id="chev-${root}">
                ${subEntries.length ? "▶" : ""}
              </span>
              <span class="sb-dot" style="background:${rootColor}"></span>
              <span class="sb-folder-name">${root.replace(/_/g, " ")}</span>
              <span class="sb-count">${rootCount}</span>
            </div>`;

    if (subEntries.length) {
      html += `<div class="sb-children" id="sb-children-${root}">`;

      subEntries.forEach(([sub, subData]) => {
        const subKey = `${root}/${sub}`;
        const subColor = getFolderColor(sub);
        const subCount = countItems(subData);
        if (!(subKey in folderState)) folderState[subKey] = true;

        // subData 可能是 array（第二層葉節點）或 object（有第三層）
        const subSubEntries = Array.isArray(subData)
          ? []
          : Object.entries(subData).filter(([k]) => k !== "__root__");
        const hasThirdLevel = subSubEntries.length > 0;

        html += `
              <div class="sb-folder" id="sb-folder-${subKey.replace(/\//g, "-")}">
                <div class="sb-folder-row" onclick="toggleFolderOpen('${subKey.replace(/\//g, "-")}')"
                    onmouseenter="highlightHull('${subKey}')"
                    onmouseleave="resetHulls()">
                  <input class="sb-checkbox" type="checkbox"
                    id="cb-${subKey.replace(/\//g, "-")}"
                    ${folderState[subKey] ? "checked" : ""}
                    onchange="toggleLeafCheck('${subKey}', this.checked)"
                    onclick="event.stopPropagation()" />
                  <span class="sb-chevron ${hasThirdLevel ? "open" : ""}"
                    id="chev-${subKey.replace(/\//g, "-")}">
                    ${hasThirdLevel ? "▶" : ""}
                  </span>
                  <span class="sb-dot" style="background:${subColor};opacity:0.8;"></span>
                  <span class="sb-folder-name">${sub.replace(/_/g, " ")}</span>
                  <span class="sb-count">${subCount}</span>
                </div>`;

        if (hasThirdLevel) {
          html += `<div class="sb-children" id="sb-children-${subKey.replace(/\//g, "-")}">`;
          subSubEntries.forEach(([subsub, items]) => {
            const subsubKey = `${subKey}/${subsub}`;
            const subsubColor = getFolderColor(subsub);
            const cbId = `cb-${subsubKey.replace(/\//g, "-")}`;
            if (!(subsubKey in folderState)) folderState[subsubKey] = true;
            html += `
                  <div class="sb-leaf"
                    onmouseenter="highlightHull('${subsubKey}')"
                    onmouseleave="resetHulls()">
                    <input class="sb-checkbox" type="checkbox" id="${cbId}"
                      ${folderState[subsubKey] ? "checked" : ""}
                      onchange="toggleLeafCheck('${subsubKey}', this.checked)" />
                    <span class="sb-dot" style="background:${subsubColor};opacity:0.7;"></span>
                    <span class="sb-leaf-name">${subsub.replace(/_/g, " ")}</span>
                    <span class="sb-count">${Array.isArray(items) ? items.length : countItems(items)}</span>
                  </div>`;
          });
          html += `</div>`;
        }

        html += `</div>`;
      });

      html += `</div>`;
    }
    html += `</div>`;
  });

  container.innerHTML = html;
}

function toggleFolderOpen(root) {
  const children = document.getElementById(`sb-children-${root}`);
  const chev = document.getElementById(`chev-${root}`);
  if (!children) return;
  const isOpen = children.style.display !== "none";
  children.style.display = isOpen ? "none" : "block";
  chev.classList.toggle("open", !isOpen);
}

function toggleAll(checked) {
  Object.keys(folderState).forEach((k) => (folderState[k] = checked));
  applyFolderVisibility();
  buildSidebar(currentTree);
}

function toggleFolderCheck(root, checked) {
  folderState[root] = checked;
  Object.keys(folderState).forEach((k) => {
    if (k.startsWith(root + "/")) folderState[k] = checked;
  });
  applyFolderVisibility();
}

function toggleLeafCheck(key, checked) {
  folderState[key] = checked;
  const parts = key.split("/");

  // 向上同步 parent 的勾選狀態
  for (let i = parts.length - 1; i > 0; i--) {
    const parentKey = parts.slice(0, i).join("/");
    const childPrefix = parentKey + "/";
    const allOff = Object.entries(folderState)
      .filter(
        ([k]) => k.startsWith(childPrefix) && k.split("/").length === i + 1,
      )
      .every(([, v]) => !v);
    folderState[parentKey] = !allOff;
    const cb = document.getElementById(`cb-${parentKey.replace(/\//g, "-")}`);
    if (cb) cb.checked = !allOff;
  }

  applyFolderVisibility();
}

function applyFolderVisibility() {
  Object.entries(markerMap).forEach(([s3Key, { marker }]) => {
    const parts = s3Key.split("/");
    const root = parts[0];
    const sub = parts.length > 2 ? parts[1] : "__root__";
    const subsub = parts.length > 3 ? parts[2] : "__root__";
    const subKey = `${root}/${sub}`;
    const subsubKey = `${root}/${sub}/${subsub}`;

    const visible =
      folderState[root] !== false &&
      (sub === "__root__" || folderState[subKey] !== false) &&
      (subsub === "__root__" || folderState[subsubKey] !== false);

    if (visible) markerLayer.addLayer(marker);
    else markerLayer.removeLayer(marker);
  });

  // hull 顯示/隱藏同步
  Object.entries(hullLayers).forEach(([groupKey, layer]) => {
    const parts = groupKey.split("/");
    const root = parts[0];
    const sub = parts[1];
    const subsub = parts[2];

    // 判斷這個 hull 對應的資料夾是否勾選
    let visible = folderState[root] !== false;
    if (visible && sub) visible = folderState[`${root}/${sub}`] !== false;
    if (visible && subsub)
      visible = folderState[`${root}/${sub}/${subsub}`] !== false;

    if (visible) layer.addTo(map);
    else layer.remove();
  });
}

function filterSidebar(query) {
  const q = query.toLowerCase().trim();

  // 只抓 root level 的 folder（sidebar-tree 的直接子節點）
  const tree = document.getElementById("sidebar-tree");
  if (!tree) return;

  tree.querySelectorAll(":scope > .sb-folder").forEach((rootEl) => {
    if (!q) {
      // 清空搜尋：全部恢復
      rootEl.style.display = "block";
      rootEl.querySelectorAll(".sb-folder, .sb-leaf").forEach((el) => {
        el.style.display = el.classList.contains("sb-leaf") ? "flex" : "block";
      });
      return;
    }

    const rootName =
      rootEl.querySelector(".sb-folder-name")?.textContent.toLowerCase() ?? "";

    let anySubVisible = false;

    // 第二層
    rootEl
      .querySelectorAll(":scope > .sb-children > .sb-folder")
      .forEach((subEl) => {
        const subName =
          subEl.querySelector(".sb-folder-name")?.textContent.toLowerCase() ??
          "";

        let anyLeafVisible = false;

        // 第三層
        subEl
          .querySelectorAll(":scope > .sb-children > .sb-leaf")
          .forEach((leaf) => {
            const leafName =
              leaf.querySelector(".sb-leaf-name")?.textContent.toLowerCase() ??
              "";
            const match = leafName.startsWith(q);
            leaf.style.display = match ? "flex" : "none";
            if (match) anyLeafVisible = true;
          });

        const subMatch = subName.startsWith(q);
        subEl.style.display = subMatch || anyLeafVisible ? "block" : "none";
        if (subMatch || anyLeafVisible) anySubVisible = true;

        if (!subMatch && anyLeafVisible) {
          const childrenEl = subEl.querySelector(".sb-children");
          const chevEl = subEl.querySelector(".sb-chevron");
          if (childrenEl) childrenEl.style.display = "block";
          if (chevEl) chevEl.classList.add("open");
        }
      });

    // 第二層的直接 leaf（沒有第三層的情況）
    rootEl
      .querySelectorAll(":scope > .sb-children > .sb-leaf")
      .forEach((leaf) => {
        const leafName =
          leaf.querySelector(".sb-leaf-name")?.textContent.toLowerCase() ?? "";
        const match = leafName.startsWith(q);
        leaf.style.display = match ? "flex" : "none";
        if (match) anySubVisible = true;
      });

    const rootMatch = rootName.startsWith(q);
    rootEl.style.display = rootMatch || anySubVisible ? "block" : "none";

    if (!rootMatch && anySubVisible) {
      const childrenEl = rootEl.querySelector(":scope > .sb-children");
      const chevEl = rootEl.querySelector(
        ":scope > .sb-folder-row .sb-chevron",
      );
      if (childrenEl) childrenEl.style.display = "block";
      if (chevEl) chevEl.classList.add("open");
    }
  });
}

function toggleSidebar() {
  const sidebar = document.getElementById("sidebar");
  const btn = document.getElementById("btn-sidebar-toggle");
  const isMobile = window.innerWidth <= 640;

  if (isMobile) {
    const isOpen = sidebar.classList.toggle("mobile-open");
    sidebar.classList.remove("collapsed");
    btn.style.color = isOpen ? "#2c2c2a" : "#888";
  } else {
    const collapsed = sidebar.classList.toggle("collapsed");
    sidebar.classList.remove("mobile-open");
    btn.style.color = collapsed ? "#2c2c2a" : "#888";
    setTimeout(() => map.invalidateSize(), 220);
  }
}

function buildFolderTree(items) {
  const tree = {};
  items.forEach((item) => {
    const parts = item.s3Key.split("/");
    const root = parts[0];
    const sub = parts.length > 2 ? parts[1] : "__root__";
    const subsub = parts.length > 3 ? parts[2] : "__root__";

    if (!tree[root]) tree[root] = {};
    if (!tree[root][sub]) tree[root][sub] = {};
    if (!tree[root][sub][subsub]) tree[root][sub][subsub] = [];
    tree[root][sub][subsub].push(item);
  });
  return tree;
}
