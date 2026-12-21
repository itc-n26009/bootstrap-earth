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
