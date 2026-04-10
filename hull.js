function convexHull(points) {
  if (points.length < 2) return points;
  if (points.length === 2) return points;

  // 按經度排序，找最左點
  const pts = [...points].sort((a, b) => a[1] - b[1] || a[0] - b[0]);

  const cross = (O, A, B) =>
    (A[1] - O[1]) * (B[0] - O[0]) -
    (A[0] - O[0]) * (B[0] - O[0]) +
    (A[0] - O[0]) * (B[1] - O[1]) -
    (A[1] - O[1]) * (B[0] - O[0]);

  // 用正確的 2D cross product
  const cross2d = (O, A, B) =>
    (A[0] - O[0]) * (B[1] - O[1]) - (A[1] - O[1]) * (B[0] - O[0]);

  const n = pts.length;
  const hull = [];

  // 下凸包
  for (let i = 0; i < n; i++) {
    while (
      hull.length >= 2 &&
      cross2d(hull[hull.length - 2], hull[hull.length - 1], pts[i]) <= 0
    )
      hull.pop();
    hull.push(pts[i]);
  }

  // 上凸包
  const lower = hull.length + 1;
  for (let i = n - 2; i >= 0; i--) {
    while (
      hull.length >= lower &&
      cross2d(hull[hull.length - 2], hull[hull.length - 1], pts[i]) <= 0
    )
      hull.pop();
    hull.push(pts[i]);
  }

  hull.pop();
  return hull;
}

function buildHulls(tree) {
  // 清掉舊的
  Object.values(hullLayers).forEach((layer) => layer.remove());
  Object.keys(hullLayers).forEach((k) => delete hullLayers[k]);

  Object.entries(tree).forEach(([root, subs]) => {
    Object.entries(subs).forEach(([sub, subData]) => {
      // 支援二層或三層
      const processGroup = (groupKey, items) => {
        if (!Array.isArray(items)) {
          // 還有第三層
          Object.entries(items).forEach(([subsub, subItems]) => {
            if (subsub !== "__root__") {
              processGroup(`${groupKey}/${subsub}`, subItems);
            }
          });
          // 把這一層所有點合併也畫一個
          const allItems = Object.values(items).flat();
          drawHull(groupKey, allItems, root);
          return;
        }
        drawHull(groupKey, items, root);
      };

      if (sub !== "__root__") {
        processGroup(`${root}/${sub}`, subData);
      }
    });
  });
}

function drawHull(groupKey, items, rootFolder) {
  // 過濾掉沒有座標的
  const pts = items
    .filter((i) => i.latitude != null && i.longitude != null)
    .map((i) => [i.latitude, i.longitude]);

  if (pts.length < 2) return; // 1 個點不畫

  const color = getFolderColor(groupKey.split("/")[1] || rootFolder);

  let layer;

  if (pts.length === 2) {
    layer = L.polyline(pts, {
      color,
      weight: 2,
      dashArray: "6 5",
      opacity: 0.15, // 原本 0.25 → 改 0.15
    });
  } else {
    const hull = convexHull(pts);
    layer = L.polygon(hull, {
      color,
      weight: 2,
      dashArray: "6 5",
      fillColor: color,
      fillOpacity: 0.04, // 原本 0.07 → 改 0.04
      opacity: 0.15, // 原本 0.25 → 改 0.15
    });
  }

  layer.addTo(map);
  hullLayers[groupKey] = layer;
}

function highlightHull(groupKey) {
  Object.entries(hullLayers).forEach(([key, layer]) => {
    if (key === groupKey) {
      layer.setStyle({
        fillOpacity: 0.45,
        opacity: 1,
        weight: 4,
        dashArray: null, // hover 時取消虛線，變實線更明顯
      });
      layer.bringToFront();
    } else {
      layer.setStyle({
        fillOpacity: 0.02,
        opacity: 0.1,
        weight: 1.5,
      });
    }
  });
}

function resetHulls() {
  Object.values(hullLayers).forEach((layer) => {
    layer.setStyle({
      fillOpacity: 0.04,
      opacity: 0.15,
      weight: 2,
      dashArray: "6 5",
    });
  });
}
