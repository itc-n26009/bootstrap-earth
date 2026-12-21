import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const container = document.getElementById("globe");

const RADIUS = 5;
const EARTH_RADIUS_KM = 6371;

let initialized = false;

function initializeGlobe() {
  if (initialized) return;

  initialized = true;
  container.replaceChildren();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030914);

  const camera = new THREE.PerspectiveCamera(
    45, 1, 0.1, 100
  );

  camera.position.set(8, 5, 12);

  const renderer = new THREE.WebGLRenderer({
    antialias: true
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
  );

  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(
    camera, renderer.domElement
  );

  controls.enableDamping = true;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.6;
  controls.enablePan = false;
  controls.minDistance = 7;
  controls.maxDistance = 30;

  
  const starPositions = [];

  for (let i = 0; i < 1200; i++) {
    const theta = Math.random() * Math.PI * 2;
    const z = Math.random() * 2 - 1;
    const r = Math.sqrt(1 - z * z);
    const distance = 40;

    starPositions.push(
      distance * r * Math.cos(theta),
      distance * z,
      distance * r * Math.sin(theta)
    );
  }

  const starGeometry = new THREE.BufferGeometry();

  starGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(starPositions, 3)
  );

  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({
      color: 0x91b9d8,
      size: 1.5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.5,
      depthWrite: false
    })
  );

  scene.add(stars);

  const detailModal = document.createElement("div");
  detailModal.className = "modal fade";
  detailModal.tabIndex = -1;
  detailModal.setAttribute("aria-label", "震源観測詳細");

  detailModal.innerHTML = `
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content quake-detail">
        <div class="modal-header">
          <h5 class="modal-title">震源観測詳細</h5>
          <button type="button" class="btn-close"
            data-bs-dismiss="modal" aria-label="閉じる"></button>
        </div>
        <div class="modal-body">
          <div class="detail-caption">EARTHQUAKE INFORMATION</div>
          <div id="detail-mag" class="detail-mag"></div>
          <h5 id="detail-place"></h5>
          <hr>
          <dl class="detail-grid">
            <dt>震源深度</dt><dd id="detail-depth"></dd>
            <dt>地震分類</dt><dd id="detail-category"></dd>
            <dt>発生日時</dt><dd id="detail-time"></dd>
            <dt>緯度</dt><dd id="detail-lat"></dd>
            <dt>経度</dt><dd id="detail-lon"></dd>
            <dt>地震ID</dt><dd id="detail-id"></dd>
          </dl>
          <div class="detail-caption">SOURCE: USGS</div>
        </div>
        <div class="modal-footer">
          <a id="detail-link"
            class="btn btn-outline-info"
            target="_blank" rel="noopener noreferrer">
            USGS公式観測情報
          </a>
          <button class="btn btn-secondary"
            data-bs-dismiss="modal">閉じる</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(detailModal);

  function showQuakeDetail(q) {
    const [lon, lat, depth] = q.geometry.coordinates;
    const prop = q.properties;

    const set = (id, value) => {
      detailModal.querySelector("#detail-" + id).textContent = value;
    };

    set("mag", "M " + Number(prop.mag).toFixed(1));
    set("place", prop.place || "観測地点不明");
    set("depth", depth.toFixed(1) + " km");
    set("category",
      depth < 70 ? "浅発地震" :
      depth < 300 ? "中深発地震" : "深発地震"
    );
    set("time", new Date(prop.time).toLocaleString("ja-JP"));
    set("lat", lat.toFixed(4) + "°");
    set("lon", lon.toFixed(4) + "°");
    set("id", q.id);

    detailModal.querySelector("#detail-link").href =
      "https://earthquake.usgs.gov/earthquakes/eventpage/" +
      encodeURIComponent(q.id);

    bootstrap.Modal.getOrCreateInstance(detailModal).show();
  }


  camera.far = Math.max(camera.far, 100);
  camera.updateProjectionMatrix();

  const earth = new THREE.Group();
  scene.add(earth);

  // 半透明の地球
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS, 64, 48),
    new THREE.MeshBasicMaterial({
      color: 0x164e78,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );

  
earth.add(sphere);

const atmosphere = new THREE.Mesh(
  new THREE.SphereGeometry(RADIUS * 1.035, 64, 48),
  new THREE.ShaderMaterial({
    uniforms: {
      glowColor: {
        value: new THREE.Color(0x38bdf8)
      }
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 glowColor;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float rim = pow(
          1.0 - abs(dot(normalize(vNormal), normalize(vView))),
          3.0
        );
        gl_FragColor = vec4(glowColor, rim * 0.65);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide
  })
);

earth.add(atmosphere);


  // 緯度・経度から3D座標に変換
  function position(lat, lon, radius) {
    const phi = THREE.MathUtils.degToRad(90 - lat);
    const theta = THREE.MathUtils.degToRad(lon);

    return new THREE.Vector3(
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.cos(phi),
      -radius * Math.sin(phi) * Math.sin(theta)
    );
  }

  // 緯線・経線
  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.32,
    depthWrite: false
  });

  function addLine(points) {
    const geometry =
      new THREE.BufferGeometry().setFromPoints(points);

    earth.add(new THREE.Line(geometry, lineMaterial));
  }

  for (let lat = -75; lat <= 75; lat += 15) {
    const points = [];

    for (let lon = 0; lon <= 360; lon += 3) {
      points.push(position(lat, lon, RADIUS));
    }

    addLine(points);
  }

  for (let lon = 0; lon < 360; lon += 15) {
    const points = [];

    for (let lat = -90; lat <= 90; lat += 3) {
      points.push(position(lat, lon, RADIUS));
    }

    addLine(points);
  }

  // 地球内部の深度目安
  for (const depth of [70, 300, 700]) {
    const radius =
      RADIUS * (1 - depth / EARTH_RADIUS_KM);

    const ring = [];

    for (let lon = 0; lon <= 360; lon += 3) {
      ring.push(position(0, lon, radius));
    }

    addLine(ring);
  }

  
  // 大陸・海岸線レイヤー
  const landGroup = new THREE.Group();
  earth.add(landGroup);

  
  const landCanvas = document.createElement("canvas");
  landCanvas.width = 2048;
  landCanvas.height = 1024;

  const landCtx = landCanvas.getContext("2d");

  const landTexture = new THREE.CanvasTexture(landCanvas);
  landTexture.colorSpace = THREE.SRGBColorSpace;

  const landFill = new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS * 1.001, 96, 64),
    new THREE.MeshBasicMaterial({
      map: landTexture,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.FrontSide
    })
  );

  landFill.rotation.y = 0;
  landGroup.add(landFill);

  function paintPolygon(polygon) {
    landCtx.beginPath();

    for (const ring of polygon) {
      ring.forEach(([lon, lat], i) => {
        const x = (lon + 180) / 360 * landCanvas.width;
        const y = (90 - lat) / 180 * landCanvas.height;

        if (i === 0) {
          landCtx.moveTo(x, y);
        } else {
          landCtx.lineTo(x, y);
        }
      });

      landCtx.closePath();
    }

    landCtx.fillStyle = "#176080";
    landCtx.fill("evenodd");
  }

  const landMaterial = new THREE.LineBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.75,
    depthWrite: false
  });

  const landButton = document.createElement("button");
  landButton.className = "btn btn-outline-info btn-sm";
  landButton.textContent = "大陸表示：ON";

  landButton.addEventListener("click", () => {
    landGroup.visible = !landGroup.visible;
    landButton.textContent =
      "大陸表示：" + (landGroup.visible ? "ON" : "OFF");
  });

  function drawCoastline(ring) {
    const points = [];

    for (const [lon, lat] of ring) {
      points.push(position(lat, lon, RADIUS * 1.002));
    }

    const geometry =
      new THREE.BufferGeometry().setFromPoints(points);

    landGroup.add(new THREE.Line(geometry, landMaterial));
  }

  fetch("./data/land.geojson")
    .then(response => {
      if (!response.ok) {
        throw new Error("地理データ取得失敗");
      }

      return response.json();
    })
    .then(data => {
      for (const feature of data.features) {
        const geometry = feature.geometry;

        if (geometry.type === "Polygon") {
          paintPolygon(geometry.coordinates);
          geometry.coordinates.forEach(drawCoastline);
        }

        if (geometry.type === "MultiPolygon") {
          geometry.coordinates.forEach(polygon => {
            paintPolygon(polygon);
            polygon.forEach(drawCoastline);
          });
        }
      }
    })

    .then(() => {
      landTexture.needsUpdate = true;
    })
    .catch(error => {
      console.error(error);
      landButton.textContent = "大陸データ取得失敗";
      landButton.disabled = true;
    });

  const quakeGroup = new THREE.Group();
  earth.add(quakeGroup);

  const toolbar = document.createElement("div");

  toolbar.className =
    "d-flex flex-wrap gap-2 p-3 border-top";

  const rotateButton = document.createElement("button");

  rotateButton.className = "btn btn-outline-info btn-sm";
  rotateButton.textContent = "自動回転：ON";

  rotateButton.addEventListener("click", () => {
    controls.autoRotate = !controls.autoRotate;

    rotateButton.textContent =
      "自動回転：" +
      (controls.autoRotate ? "ON" : "OFF");
  });

  const resetButton = document.createElement("button");

  resetButton.className = "btn btn-outline-light btn-sm";
  resetButton.textContent = "視点リセット";

  resetButton.addEventListener("click", () => {
    camera.position.set(8, 5, 12);
    controls.target.set(0, 0, 0);
    controls.update();
  });

  const depthButton = document.createElement("button");

  depthButton.className = "btn btn-outline-warning btn-sm";

  
  let exaggerated = false;
  let surfaceMode = true;

  const modeButton = document.createElement("button");
  modeButton.className = "btn btn-info btn-sm";
  modeButton.textContent = "地表観測モード";

  function updateMode() {
    sphere.material.opacity = surfaceMode ? 1 : 0.08;
    sphere.material.transparent = !surfaceMode;
    sphere.material.depthWrite = surfaceMode;
    sphere.material.side = surfaceMode
      ? THREE.FrontSide
      : THREE.DoubleSide;

    sphere.material.color.setHex(
      surfaceMode ? 0x071e32 : 0x164e78
    );

    sphere.material.needsUpdate = true;

    landFill.material.opacity = surfaceMode ? 0.85 : 0.12;


    modeButton.textContent = surfaceMode
      ? "地表観測モード"
      : "内部観測モード";

    depthButton.disabled = surfaceMode;

    renderQuakes();
  }

  modeButton.addEventListener("click", () => {
    surfaceMode = !surfaceMode;
    updateMode();
  });


  depthButton.textContent = "深度強調：OFF";

  
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = 64;
  glowCanvas.height = 64;

  const ctx = glowCanvas.getContext("2d");

  const gradient = ctx.createRadialGradient(
    32, 32, 0, 32, 32, 32
  );

  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.2, "rgba(255,255,255,0.6)");
  gradient.addColorStop(0.5, "rgba(255,255,255,0.15)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);

  const glowTexture = new THREE.CanvasTexture(glowCanvas);

  
  // 観測ダッシュボード
  const dashboard = document.createElement("div");
  dashboard.className = "globe-dashboard";

  const leftPanel = document.createElement("aside");
  leftPanel.className = "globe-panel globe-panel-left";

  leftPanel.innerHTML = `
    <div class="panel-heading">OBSERVATION DATA</div>
    <div class="panel-label">総観測件数</div>
    <div class="panel-value" id="g-total">---</div>
    <div class="panel-label">最大マグニチュード</div>
    <div class="panel-value text-warning" id="g-mag">---</div>
    <div class="panel-label">最大震源深度</div>
    <div class="panel-value" id="g-depth">---</div>
    <div class="panel-heading mt-4">SYSTEM STATUS</div>
    <div class="small text-success">● 観測システム稼働中</div>
    <div class="small text-secondary mt-2">SOURCE: USGS</div>
  `;

  const rightPanel = document.createElement("aside");
  rightPanel.className = "globe-panel globe-panel-right";

  rightPanel.innerHTML = `
    <div class="panel-heading">DEPTH FILTER</div>

    <label class="filter-item">
      <input type="checkbox" id="g-shallow" checked>
      <span style="color:#ffad42">浅発地震</span>
      <strong id="g-shallow-count">0</strong>
    </label>
    <div class="panel-track">
      <div id="g-shallow-bar" style="background:#ffad42"></div>
    </div>

    <label class="filter-item">
      <input type="checkbox" id="g-middle" checked>
      <span style="color:#38bdf8">中深発地震</span>
      <strong id="g-middle-count">0</strong>
    </label>
    <div class="panel-track">
      <div id="g-middle-bar" style="background:#38bdf8"></div>
    </div>

    <label class="filter-item">
      <input type="checkbox" id="g-deep" checked>
      <span style="color:#a78bfa">深発地震</span>
      <strong id="g-deep-count">0</strong>
    </label>
    <div class="panel-track">
      <div id="g-deep-bar" style="background:#a78bfa"></div>
    </div>

    <div class="panel-heading mt-4">MAGNITUDE FILTER</div>

    <label for="g-mag-filter" class="small">
      M <strong id="g-mag-value">4.5</strong> 以上
    </label>

    <input type="range" class="form-range"
      id="g-mag-filter" min="4.5" max="9"
      step="0.1" value="4.5">

    <div class="panel-label">表示中の震源</div>
    <div class="panel-value" id="g-visible">---</div>
  `;

  dashboard.append(leftPanel, rightPanel);
  container.appendChild(dashboard);

  const g = id => document.getElementById(id);

  function updateDashboard() {
    const depths = earthquakes.map(
      q => q.geometry.coordinates[2]
    );

    const mags = earthquakes.map(
      q => q.properties.mag
    );

    g("g-total").textContent = earthquakes.length;

    g("g-mag").textContent = mags.length
      ? "M" + Math.max(...mags).toFixed(1)
      : "---";

    g("g-depth").textContent = depths.length
      ? Math.max(...depths).toFixed(1) + " km"
      : "---";

    const groups = {
      shallow: depths.filter(d => d < 70).length,
      middle: depths.filter(d => d >= 70 && d < 300).length,
      deep: depths.filter(d => d >= 300).length
    };

    for (const [key, count] of Object.entries(groups)) {
      g("g-" + key + "-count").textContent = count;

      g("g-" + key + "-bar").style.width =
        (depths.length ? count / depths.length * 100 : 0) + "%";
    }

    g("g-visible").textContent = quakeGroup.children.length;
  }

  function matchesFilter(q) {
    const depth = q.geometry.coordinates[2];

    const category =
      depth < 70 ? "shallow" :
      depth < 300 ? "middle" : "deep";

    return g("g-" + category).checked &&
      q.properties.mag >= Number(g("g-mag-filter").value);
  }

  rightPanel.addEventListener("input", () => {
    g("g-mag-value").textContent =
      Number(g("g-mag-filter").value).toFixed(1);

    renderQuakes();
  });

  function renderQuakes() {
    while (quakeGroup.children.length) {
      const mesh = quakeGroup.children[0];

      quakeGroup.remove(mesh);
      
      mesh.geometry.dispose();

      for (const child of mesh.children) {
        child.material.dispose();
      }

      mesh.material.dispose();
    }

    for (const q of earthquakes) {
      if (!matchesFilter(q)) continue;

      const [lon, lat, depth] = q.geometry.coordinates;
      const mag = q.properties.mag;

      const color =
        depth < 70 ? 0xffad42 :
        depth < 300 ? 0x38bdf8 :
        0xa78bfa;

      const factor = exaggerated ? 6 : 1;

      const radius = Math.max(
        0.1,
        RADIUS * (
          1 - Math.max(0, depth) * factor / EARTH_RADIUS_KM
        )
      );

      const point = new THREE.Mesh(
        new THREE.SphereGeometry(
          0.035 + Math.max(0, mag - 4.5) * 0.025,
          10, 8
        ),
        new THREE.MeshBasicMaterial({ color })
      );

      point.position.copy(
        position(lat, lon, surfaceMode ? RADIUS + 0.025 : radius)
      );

      
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: color,
          transparent: true,
          opacity: mag >= 6 ? 0.9 : 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );

      const glowSize =
        0.15 + Math.max(0, mag - 4.5) * 0.12;

      glow.scale.set(glowSize, glowSize, 1);

      point.add(glow);

      glow.userData.baseSize = glowSize;
      glow.userData.pulse = mag >= 6;

      quakeGroup.add(point);
      point.userData.quake = q;


    }
  
    updateDashboard();
  }


  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerStart = null;

  renderer.domElement.addEventListener("pointerdown", event => {
    pointerStart = [event.clientX, event.clientY];
  });

  renderer.domElement.addEventListener("pointerup", event => {
    if (!pointerStart) return;

    const movement = Math.hypot(
      event.clientX - pointerStart[0],
      event.clientY - pointerStart[1]
    );

    pointerStart = null;

    if (movement > 5) return;

    const rect = renderer.domElement.getBoundingClientRect();

    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(
      quakeGroup.children, false
    );

    if (!hits.length) return;

    if (surfaceMode) {
      const earthHits = raycaster.intersectObject(sphere, false);

      if (earthHits.length &&
          hits[0].distance > earthHits[0].distance) return;
    }

    const q = hits[0].object.userData.quake;

    if (q) showQuakeDetail(q);
  });

  depthButton.addEventListener("click", () => {
    exaggerated = !exaggerated;

    depthButton.textContent =
      "深度強調：" + (exaggerated ? "6倍" : "OFF");

    renderQuakes();
  });

  toolbar.append(
    modeButton,
    rotateButton,
    resetButton,
    depthButton,
    landButton
  );

  container.appendChild(toolbar);

  const legend = document.createElement("div");

  legend.className = "globe-legend";

  legend.innerHTML = `
    <span style="color:#ffad42">● 浅発地震</span>
    <span style="color:#38bdf8">● 中深発地震</span>
    <span style="color:#a78bfa">● 深発地震</span>
  `;

  container.appendChild(legend);

  function resize() {
    const width = container.clientWidth;

    if (!width) return;

    const height = Math.min(
      620, Math.max(320, width * 0.65)
    );

    renderer.setSize(width, height);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  const observer = new ResizeObserver(resize);

  observer.observe(container);

  updateMode();
  resize();

  let lastData = earthquakes;

  renderer.setAnimationLoop(() => {
    if (lastData !== earthquakes) {
      lastData = earthquakes;
      renderQuakes();
    }

    if (!container.clientWidth) return;

    
    const time = performance.now() * 0.001;

    for (const point of quakeGroup.children) {
      const glow = point.children[0];

      if (!glow || !glow.userData.pulse) continue;

      const pulse = 1 + 0.25 * Math.sin(time * 2.5);
      const size = glow.userData.baseSize * pulse;

      glow.scale.set(size, size, 1);
      glow.material.opacity =
        0.65 + 0.2 * Math.sin(time * 2.5);
    }

    controls.update();
    renderer.render(scene, camera);
  });
}

document.querySelector(
  '[data-bs-target="#globe-panel"]'
).addEventListener("shown.bs.tab", () => {
  try {
    initializeGlobe();
  } catch (error) {
    container.textContent =
      "3D地球を初期化できませんでした。";

    console.error(error);
  }
});
