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
  renderEnergyAnalysis();
  renderObservationChanges(data);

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



// 地震エネルギー分析
let energyScale = "linear";

function relativeEnergy(mag) {
  return 10 ** (1.5 * mag) / 10 ** (1.5 * 4.5);
}

function renderEnergyAnalysis() {
  const summary = document.getElementById("energy-summary");
  const ranking = document.getElementById("energy-ranking");
  const comparison = document.getElementById("energy-comparison");

  if (!summary || !ranking || !comparison) return;

  summary.replaceChildren();
  ranking.replaceChildren();
  comparison.replaceChildren();

  const records = earthquakes
    .filter(q => Number.isFinite(q.properties.mag))
    .map(q => ({
      quake: q,
      mag: q.properties.mag,
      energy: relativeEnergy(q.properties.mag)
    }))
    .sort((a, b) => b.energy - a.energy);

  if (!records.length) {
    summary.textContent = "観測データがありません";
    return;
  }

  const total = records.reduce(
    (sum, item) => sum + item.energy, 0
  );

  const largest = records[0];

  const format = value => value.toLocaleString("ja-JP", {
    maximumFractionDigits: 1
  });

  const items = [
    {
      label: "総相対エネルギー",
      value: format(total),
      note: "M4.5換算",
      color: "#67e8f9"
    },
    {
      label: "最大エネルギー地震",
      value: "M" + largest.mag.toFixed(1),
      note: format(largest.energy) + "倍",
      color: "#fbbf24"
    },
    {
      label: "最大地震のエネルギー占有率",
      value: (largest.energy / total * 100).toFixed(1) + "%",
      note: "全観測地震に対する割合",
      color: "#a78bfa"
    }
  ];

  for (const item of items) {
    const col = document.createElement("div");
    col.className = "col-12 col-md-4";

    const card = document.createElement("div");
    card.className = "profile-stat";

    const label = document.createElement("div");
    label.textContent = item.label;

    const value = document.createElement("strong");
    value.style.color = item.color;
    value.textContent = item.value;

    const note = document.createElement("div");
    note.className = "text-secondary small";
    note.textContent = item.note;

    card.append(label, value, note);
    col.appendChild(card);
    summary.appendChild(col);
  }

  function createBar(parent, label, detail, ratio, color, url) {
    const row = document.createElement("div");
    row.className = "energy-row";

    const header = document.createElement("div");
    header.className = "energy-row-header";

    const name = document.createElement(url ? "a" : "span");
    name.textContent = label;

    if (url) {
      name.href = url;
      name.target = "_blank";
      name.rel = "noopener noreferrer";
    }

    const amount = document.createElement("strong");
    amount.textContent = detail;

    header.append(name, amount);

    const track = document.createElement("div");
    track.className = "progress energy-track";
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-label", label);
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", ratio.toFixed(2));

    const fill = document.createElement("div");
    fill.className = "progress-bar";
    fill.style.width = ratio + "%";
    fill.style.background = color;

    track.appendChild(fill);
    row.append(header, track);
    parent.appendChild(row);
  }

  // マグニチュード別の理論上の比較
  const magnitudes = [...new Set([
    4.5, 5, 6, 7, largest.mag
  ])].sort((a, b) => a - b);

  const comparisonMax = relativeEnergy(
    Math.max(...magnitudes)
  );

  for (const mag of magnitudes) {
    const energy = relativeEnergy(mag);

    createBar(
      comparison,
      "M" + mag.toFixed(1),
      format(energy) + "倍",
      energy / comparisonMax * 100,
      "#38bdf8"
    );
  }

  // 実際の観測データのランキング
  records.slice(0, 10).forEach((item, index) => {
    const q = item.quake;

    const ratio = energyScale === "log"
      ? Math.log10(1 + item.energy) /
        Math.log10(1 + largest.energy) * 100
      : item.energy / largest.energy * 100;

    createBar(
      ranking,
      `${index + 1}. M${item.mag.toFixed(1)} — ${q.properties.place}`,
      format(item.energy) + "倍",
      ratio,
      index === 0 ? "#fbbf24" : "#38bdf8",
      "https://earthquake.usgs.gov/earthquakes/eventpage/" +
        encodeURIComponent(q.id)
    );
  });
}

function setEnergyScale(scale) {
  energyScale = scale;

  document.getElementById("energy-linear")
    .classList.toggle("active", scale === "linear");

  document.getElementById("energy-log")
    .classList.toggle("active", scale === "log");

  renderEnergyAnalysis();
}

document.getElementById("energy-linear")
  ?.addEventListener("click", () => setEnergyScale("linear"));

document.getElementById("energy-log")
  ?.addEventListener("click", () => setEnergyScale("log"));



// 観測データ差分分析
async function renderObservationChanges(currentData) {
  const status = document.getElementById("change-status");
  const dates = document.getElementById("change-dates");
  const summary = document.getElementById("change-summary");
  const results = document.getElementById("change-results");

  if (!status || !dates || !summary || !results) return;

  dates.replaceChildren();
  summary.replaceChildren();
  results.replaceChildren();

  try {
    const savedData = await fetchData("data/observation.json");

    const saved = getEarthquakes(savedData);
    const current = getEarthquakes(currentData);

    const savedMap = new Map(saved.map(q => [q.id, q]));
    const currentMap = new Map(current.map(q => [q.id, q]));

    const added = current.filter(q => !savedMap.has(q.id));
    const removed = saved.filter(q => !currentMap.has(q.id));

    const updated = [];

    for (const q of current) {
      const old = savedMap.get(q.id);

      if (!old) continue;

      const changes = [];

      const fields = [
        ["マグニチュード", old.properties.mag, q.properties.mag],
        ["震源深度 (km)", old.geometry.coordinates[2], q.geometry.coordinates[2]],
        ["緯度", old.geometry.coordinates[1], q.geometry.coordinates[1]],
        ["経度", old.geometry.coordinates[0], q.geometry.coordinates[0]],
        ["観測地点", old.properties.place, q.properties.place],
        ["発生時刻", old.properties.time, q.properties.time]
      ];

      for (const [name, before, after] of fields) {
        if (before !== after) {
          changes.push({ name, before, after });
        }
      }

      if (changes.length) {
        updated.push({ quake: q, changes });
      }
    }

    const savedTime = savedData.metadata.generated;
    const currentTime = currentData.metadata.generated;

    if (currentTime <= savedTime) {
      status.className = "text-warning small mb-3";
      status.textContent =
        "保存時点より新しいデータではありません。最新観測との差分は未確認です。";
    } else {
      status.className = "text-info small mb-3";
      status.textContent =
        "保存時点と最新取得時点の比較が完了しました";
    }

    function stat(parent, label, value, note, color, columns) {
      const col = document.createElement("div");
      col.className = "col-12 col-md-" + columns;

      const card = document.createElement("div");
      card.className = "profile-stat";

      const title = document.createElement("div");
      title.textContent = label;

      const amount = document.createElement("strong");
      amount.style.color = color;
      amount.textContent = value;

      const caption = document.createElement("div");
      caption.className = "text-secondary small";
      caption.textContent = note;

      card.append(title, amount, caption);
      col.appendChild(card);
      parent.appendChild(col);
    }

    stat(
      dates,
      "保存済み観測データ",
      saved.length + " 件",
      new Date(savedTime).toLocaleString("ja-JP"),
      "#67e8f9", 6
    );

    stat(
      dates,
      "今回取得した観測データ",
      current.length + " 件",
      new Date(currentTime).toLocaleString("ja-JP"),
      "#67e8f9", 6
    );

    stat(
      summary, "新規追加",
      "+" + added.length,
      "最新一覧に追加された地震",
      "#4ade80", 4
    );

    stat(
      summary, "観測対象外",
      "-" + removed.length,
      "最新一覧から外れた地震",
      "#f87171", 4
    );

    stat(
      summary, "情報更新",
      updated.length + " 件",
      "観測値が変更された地震",
      "#38bdf8", 4
    );

    function createSection(title, color, records, isUpdate) {
      const section = document.createElement("section");
      section.className = "change-section";

      const heading = document.createElement("h3");
      heading.className = "h5";
      heading.style.color = color;
      heading.textContent = title + " (" + records.length + "件)";

      section.appendChild(heading);

      if (!records.length) {
        const empty = document.createElement("p");
        empty.className = "text-secondary mb-0";
        empty.textContent = "該当する変化はありません";
        section.appendChild(empty);
      }

      for (const item of records) {
        const q = isUpdate ? item.quake : item;

        const row = document.createElement("div");
        row.className = "change-event";

        const link = document.createElement("a");
        link.href =
          "https://earthquake.usgs.gov/earthquakes/eventpage/" +
          encodeURIComponent(q.id);

        link.target = "_blank";
        link.rel = "noopener noreferrer";

        link.textContent =
          "M" + q.properties.mag + " — " + q.properties.place;

        const meta = document.createElement("div");
        meta.className = "text-secondary small mt-1";

        meta.textContent =
          q.id + " | 深さ " +
          q.geometry.coordinates[2].toFixed(1) + " km";

        row.append(link, meta);

        if (isUpdate) {
          for (const change of item.changes) {
            const detail = document.createElement("div");
            detail.className = "change-value";

            const before = change.name === "発生時刻"
              ? new Date(change.before).toLocaleString("ja-JP")
              : change.before;

            const after = change.name === "発生時刻"
              ? new Date(change.after).toLocaleString("ja-JP")
              : change.after;

            detail.textContent =
              change.name + ": " + before + " → " + after;

            row.appendChild(detail);
          }
        }

        section.appendChild(row);
      }

      results.appendChild(section);
    }

    createSection("新規追加", "#4ade80", added, false);
    createSection("観測対象外", "#f87171", removed, false);
    createSection("情報更新", "#38bdf8", updated, true);

  } catch (error) {
    console.error(error);

    status.className = "text-warning small mb-3";
    status.textContent = "保存済みデータとの比較に失敗しました";
  }
}

