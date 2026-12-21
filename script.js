"use strict";

const API_URL =
  "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson";

const SAVED_URL = "./data/observation.json";

const $ = (id) => document.getElementById(id);

let earthquakes = [];
let savedData = null;

function getEarthquakes(data) {
  return data.features.filter(
    q => q.properties.type === "earthquake"
  );
}

async function fetchData(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data.features)) {
    throw new Error("不正なデータ形式");
  }

  return data;
}

function formatDate(timestamp) {
  return new Date(timestamp).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo"
  });
}

function updateSummary(data, source) {
  $("status").textContent = source;

  $("status").className =
    source === "最新データ"
      ? "badge text-bg-success"
      : "badge text-bg-warning";

  $("generated").textContent =
    formatDate(data.metadata.generated) + " JST";

  $("count").textContent = earthquakes.length;

  if (!earthquakes.length) return;

  const largest = earthquakes.reduce((a, b) =>
    a.properties.mag > b.properties.mag ? a : b
  );

  const deepest = earthquakes.reduce((a, b) =>
    a.geometry.coordinates[2] >
    b.geometry.coordinates[2] ? a : b
  );

  $("max-mag").textContent =
    `M${largest.properties.mag.toFixed(1)}`;

  $("max-place").textContent =
    largest.properties.place;

  $("max-depth").textContent =
    `${deepest.geometry.coordinates[2].toFixed(1)} km`;

  $("deep-place").textContent =
    deepest.properties.place;
}

function drawMap() {
  const svg = $("map");
  const ns = "http://www.w3.org/2000/svg";

  svg.replaceChildren();

  earthquakes.forEach(q => {
    const [lon, lat, depth] = q.geometry.coordinates;
    const mag = q.properties.mag;

    const x = (lon + 360) % 360;
    const y = 90 - lat;

    const circle = document.createElementNS(ns, "circle");

    circle.setAttribute("cx", x);
    circle.setAttribute("cy", y);
    circle.setAttribute("r", Math.max(0.6, mag * 0.2));

    const title = document.createElementNS(ns, "title");

    title.textContent =
      `${q.properties.place} / M${mag} / 深さ${depth}km`;

    circle.appendChild(title);
    svg.appendChild(circle);
  });
}

function countDepth(limit) {
  const under = earthquakes.filter(
    q => q.geometry.coordinates[2] < limit
  ).length;

  const upto = earthquakes.filter(
    q => q.geometry.coordinates[2] <= limit
  ).length;

  return {
    under,
    upto,
    diff: upto - under
  };
}

function updateProgress(id, count) {
  const percent = earthquakes.length
    ? count / earthquakes.length * 100
    : 0;

  $(`${id}-bar`).style.width = `${percent}%`;

  $(`${id}-progress`).setAttribute(
    "aria-valuenow",
    percent.toFixed(1)
  );

  return percent.toFixed(1);
}

function updateDepth() {
  const limit = Number($("depth-range").value);
  const { under, upto, diff } = countDepth(limit);

  $("depth-value").textContent = limit;

  const underPercent = updateProgress("under", under);
  const uptoPercent = updateProgress("upto", upto);

  $("under-text").textContent =
    `${limit}km未満 (<)：${under}件 (${underPercent}%)`;

  $("upto-text").textContent =
    `${limit}km以下 (<=)：${upto}件 (${uptoPercent}%)`;

  $("depth-diff").textContent = diff;

  $("border-total").textContent =
    `全${earthquakes.length}件の地震を対象に比較`;
}

function renderResearch(data) {
  const quakes = getEarthquakes(data);
  const container = $("research-result");

  container.replaceChildren();

  const info = document.createElement("p");

  info.textContent =
    `保存データ：${formatDate(data.metadata.generated)} JST ／ ` +
    `過去30日間・M4.5以上 ／ ${quakes.length}件`;

  container.appendChild(info);

  const groups = [
    { name: "浅発地震", min: -Infinity, max: 70 },
    { name: "中深発地震", min: 70, max: 300 },
    { name: "深発地震", min: 300, max: Infinity }
  ];

  groups.forEach(group => {
    const items = quakes.filter(q => {
      const depth = q.geometry.coordinates[2];

      return depth >= group.min && depth < group.max;
    });

    const average = items.length
      ? items.reduce((sum, q) =>
          sum + q.properties.mag, 0) / items.length
      : null;

    const percent = quakes.length
      ? items.length / quakes.length * 100
      : 0;

    const label = document.createElement("p");

    label.className = "mb-1";

    label.textContent =
      `${group.name}：${items.length}件 ／ ` +
      `平均M ${average === null ? "対象なし" : average.toFixed(2)}`;

    const progress = document.createElement("div");

    progress.className = "progress mb-4";
    progress.setAttribute("role", "progressbar");
    progress.setAttribute("aria-label", group.name);
    progress.setAttribute("aria-valuemin", "0");
    progress.setAttribute("aria-valuemax", "100");
    progress.setAttribute("aria-valuenow", percent.toFixed(1));

    const bar = document.createElement("div");

    bar.className = "progress-bar bg-info";
    bar.style.width = `${percent}%`;

    progress.appendChild(bar);

    container.append(label, progress);
  });

  if (!quakes.length) return;

  const largest = quakes.reduce((a, b) =>
    a.properties.mag > b.properties.mag ? a : b
  );

  const deepest = quakes.reduce((a, b) =>
    a.geometry.coordinates[2] >
    b.geometry.coordinates[2] ? a : b
  );

  for (const [label, q] of [
    ["最大規模", largest],
    ["最大深度", deepest]
  ]) {
    const p = document.createElement("p");

    p.textContent =
      `${label}：M${q.properties.mag} ／ ` +
      `深さ${q.geometry.coordinates[2]}km ／ ID：${q.id}`;

    container.appendChild(p);
  }
}

async function init() {
  let data;
  let source;

  try {
    data = await fetchData(API_URL);
    source = "最新データ";
  } catch (error) {
    console.warn("最新データの取得に失敗", error);

    try {
      savedData = await fetchData(SAVED_URL);
      data = savedData;
      source = "保存データ";
    } catch (error) {
      $("status").textContent = "取得失敗";
      $("status").className = "badge text-bg-danger";
      console.error(error);
      return;
    }
  }

  earthquakes = getEarthquakes(data);
  renderDepthProfile();

  updateSummary(data, source);
  drawMap();
  updateDepth();

  try {
    savedData ??= await fetchData(SAVED_URL);
    renderResearch(savedData);
  } catch (error) {
    $("research-result").textContent =
      "保存データを読み込めませんでした。";
    console.error(error);
  }
}

$("depth-range").addEventListener("input", updateDepth);

init();


// 震源深度断面図
function renderDepthProfile() {
  const svg = document.getElementById("depth-profile");
  const stats = document.getElementById("profile-stats");

  if (!svg || !stats) return;

  svg.replaceChildren();
  stats.replaceChildren();

  const NS = "http://www.w3.org/2000/svg";

  const left = 75;
  const right = 970;
  const top = 30;
  const bottom = 405;

  const width = right - left;
  const height = bottom - top;

  const minDepth = Math.min(
    0, ...earthquakes.map(q => q.geometry.coordinates[2])
  );

  const maxDepth = Math.max(
    700, ...earthquakes.map(q => q.geometry.coordinates[2])
  );

  const x = lon => left + (lon + 180) / 360 * width;

  const y = depth => top +
    (depth - minDepth) / (maxDepth - minDepth) * height;

  function add(tag, attrs, content) {
    const el = document.createElementNS(NS, tag);

    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, value);
    }

    if (content !== undefined) el.textContent = content;

    svg.appendChild(el);
    return el;
  }

  const groups = [
    { name: "浅発地震", min: minDepth, max: 70, color: "#ffb74d", count: 0 },
    { name: "中深発地震", min: 70, max: 300, color: "#38bdf8", count: 0 },
    { name: "深発地震", min: 300, max: maxDepth, color: "#a78bfa", count: 0 }
  ];

  add("rect", {
    x: 0, y: 0, width: 1000, height: 460,
    rx: 12, fill: "#0b1523"
  });

  for (const group of groups) {
    add("rect", {
      x: left,
      y: y(group.min),
      width,
      height: y(group.max) - y(group.min),
      fill: group.color,
      opacity: 0.055
    });
  }

  for (let depth = 0; depth <= maxDepth; depth += 100) {
    add("line", {
      x1: left, x2: right,
      y1: y(depth), y2: y(depth),
      stroke: "#334155",
      "stroke-dasharray": "4 5"
    });

    add("text", {
      x: left - 12,
      y: y(depth) + 5,
      fill: "#94a3b8",
      "font-size": 13,
      "text-anchor": "end"
    }, depth);
  }

  for (let lon = -180; lon <= 180; lon += 45) {
    add("line", {
      x1: x(lon), x2: x(lon),
      y1: top, y2: bottom,
      stroke: "#334155",
      "stroke-dasharray": "4 5"
    });

    add("text", {
      x: x(lon), y: bottom + 22,
      fill: "#94a3b8",
      "font-size": 13,
      "text-anchor": "middle"
    }, lon + "°");
  }

  add("text", {
    x: 520, y: 450,
    fill: "#94a3b8",
    "font-size": 14,
    "text-anchor": "middle"
  }, "経度");

  add("text", {
    x: 18, y: 220,
    transform: "rotate(-90 18 220)",
    fill: "#94a3b8",
    "font-size": 14,
    "text-anchor": "middle"
  }, "震源深度 (km)");

  for (const q of earthquakes) {
    const [lon, lat, depth] = q.geometry.coordinates;
    const mag = q.properties.mag;

    const group = depth < 70 ? groups[0] :
                  depth < 300 ? groups[1] : groups[2];

    group.count++;

    const point = add("circle", {
      cx: x(lon),
      cy: y(depth),
      r: 2.5 + Math.max(0, mag - 4.5) * 1.7,
      fill: group.color,
      opacity: 0.85,
      class: "profile-point",
      tabindex: 0,
      role: "button",
      "aria-label": `M${mag} ${q.properties.place}`
    });

    const tip = document.createElementNS(NS, "title");

    tip.textContent =
      `M${mag} | 深さ ${depth.toFixed(1)}km | ${q.properties.place}`;

    point.appendChild(tip);

    function openDetail() {
      const id = encodeURIComponent(q.id);

      window.open(
        "https://earthquake.usgs.gov/earthquakes/eventpage/" + id,
        "_blank",
        "noopener,noreferrer"
      );
    }

    point.addEventListener("click", openDetail);

    point.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openDetail();
      }
    });
  }

  for (const group of groups) {
    const percent = earthquakes.length
      ? group.count / earthquakes.length * 100 : 0;

    const col = document.createElement("div");
    col.className = "col-12 col-md-4";

    const card = document.createElement("div");
    card.className = "profile-stat";

    const label = document.createElement("div");
    label.textContent = group.name;

    const count = document.createElement("strong");
    count.style.color = group.color;
    count.textContent = group.count + " 件";

    const ratio = document.createElement("div");
    ratio.className = "text-secondary small";
    ratio.textContent = percent.toFixed(1) + "%";

    card.append(label, count, ratio);
    col.appendChild(card);
    stats.appendChild(col);
  }
}

