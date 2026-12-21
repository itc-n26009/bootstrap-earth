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
          geometry.coordinates.forEach(drawCoastline);
        }

        if (geometry.type === "MultiPolygon") {
          geometry.coordinates.forEach(polygon => {
            polygon.forEach(drawCoastline);
          });
        }
      }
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
      quakeGroup.add(point);

    }
  }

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
