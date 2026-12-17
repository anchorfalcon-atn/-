import * as THREE from "three";
import "./style.css";

const canvas = document.querySelector("#game");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x09091a);
scene.fog = new THREE.FogExp2(0x09091a, 0.018);

const camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.1, 180);
camera.position.set(0, 5.8, 13);
camera.lookAt(0, 0, -18);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

scene.add(new THREE.HemisphereLight(0x768cff, 0x080512, 1.5));

const keyLight = new THREE.DirectionalLight(0xccecff, 2.5);
keyLight.position.set(-5, 10, 8);
scene.add(keyLight);

const lanes = [-3.2, 0, 3.2];
const clock = new THREE.Clock();
const keys = {};
let lane = 1;
let targetX = 0;
let speed = 16;
let baseSpeed = 16;
let score = 0;
let chain = 1;
let hull = 3;
let playing = false;
let invulnerable = 0;
let coreTimer = 0;
let obstacleTimer = 0;
let elapsed = 0;

const objects = [];
const particles = [];

// Road
const road = new THREE.Group();
scene.add(road);

const roadMaterial = new THREE.MeshStandardMaterial({
  color: 0x11132a,
  roughness: 0.72,
  metalness: 0.35,
});
const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 120), roadMaterial);
roadMesh.rotation.x = -Math.PI / 2;
roadMesh.position.z = -48;
road.add(roadMesh);

for (let i = 0; i < 15; i++) {
  const segment = new THREE.Mesh(
    new THREE.PlaneGeometry(10.2, 0.055),
    new THREE.MeshBasicMaterial({ color: i % 2 ? 0x30365d : 0x55e7ff, transparent: true, opacity: i % 2 ? 0.28 : 0.55 })
  );
  segment.rotation.x = -Math.PI / 2;
  segment.position.set(0, 0.012, 12 - i * 8);
  segment.userData.track = true;
  road.add(segment);
}

for (const x of [-5.15, 5.15]) {
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.16, 120),
    new THREE.MeshStandardMaterial({
      color: 0x55e7ff,
      emissive: 0x176a8a,
      emissiveIntensity: 2,
    })
  );
  rail.position.set(x, 0.12, -48);
  road.add(rail);
}

// Side structures create the sense of a deep neon city.
const city = new THREE.Group();
scene.add(city);
const buildingGeometry = new THREE.BoxGeometry(1, 1, 1);
const buildingMaterial = new THREE.MeshStandardMaterial({ color: 0x111128, roughness: 0.55, metalness: 0.5 });
for (let i = 0; i < 50; i++) {
  const side = i % 2 ? 1 : -1;
  const width = 1.2 + Math.random() * 2.8;
  const height = 2 + Math.random() * 9;
  const depth = 1.5 + Math.random() * 4;
  const building = new THREE.Mesh(buildingGeometry, buildingMaterial);
  building.scale.set(width, height, depth);
  building.position.set(side * (7 + Math.random() * 8), height / 2 - 0.2, 8 - i * 3);
  city.add(building);

  if (i % 3 === 0) {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 0.75, 0.06),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff3dc8 : 0x55e7ff })
    );
    strip.position.set(building.position.x - side * (width / 2 + 0.01), height * 0.72, building.position.z + depth * 0.51);
    strip.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    city.add(strip);
  }
}

// Star field
const starPositions = [];
for (let i = 0; i < 700; i++) {
  starPositions.push((Math.random() - 0.5) * 100, 3 + Math.random() * 45, -Math.random() * 160);
}
const starGeometry = new THREE.BufferGeometry();
starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3));
const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({
  color: 0x9fbaff,
  size: 0.07,
  transparent: true,
  opacity: 0.75,
}));
scene.add(stars);

// Player hovercraft
const player = new THREE.Group();
const body = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.58, 1.7, 5, 10),
  new THREE.MeshStandardMaterial({
    color: 0xbec7df,
    roughness: 0.22,
    metalness: 0.82,
  })
);
body.rotation.x = Math.PI / 2;
body.scale.set(1, 0.72, 1);
player.add(body);

const canopy = new THREE.Mesh(
  new THREE.SphereGeometry(0.48, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
  new THREE.MeshStandardMaterial({
    color: 0x122c64,
    emissive: 0x116bff,
    emissiveIntensity: 0.9,
    roughness: 0.12,
    metalness: 0.6,
  })
);
canopy.position.set(0, 0.42, -0.15);
player.add(canopy);

for (const x of [-0.78, 0.78]) {
  const wing = new THREE.Mesh(
    new THREE.ConeGeometry(0.38, 1.7, 3),
    new THREE.MeshStandardMaterial({ color: 0x292c51, metalness: 0.7, roughness: 0.3 })
  );
  wing.rotation.z = Math.PI / 2;
  wing.rotation.y = x > 0 ? Math.PI : 0;
  wing.position.set(x, -0.05, 0.1);
  wing.scale.set(1, 0.38, 1);
  player.add(wing);

  const engine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.26, 0.7, 12),
    new THREE.MeshBasicMaterial({ color: 0x55e7ff })
  );
  engine.rotation.x = Math.PI / 2;
  engine.position.set(x * 0.78, -0.05, 1.15);
  player.add(engine);
}

player.position.set(0, 0.72, 5);
scene.add(player);

function createCore(x, z) {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.42, 1),
    new THREE.MeshStandardMaterial({
      color: 0xaaffff,
      emissive: 0x34e4ff,
      emissiveIntensity: 3,
      roughness: 0.18,
      metalness: 0.25,
    })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.025, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x55e7ff, transparent: true, opacity: 0.85 })
  );
  ring.rotation.x = Math.PI / 2;
  group.add(core, ring);
  group.position.set(x, 1.15, z);
  group.userData.type = "core";
  scene.add(group);
  objects.push(group);
}

function createObstacle(x, z) {
  const group = new THREE.Group();
  const frame = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.82, 0),
    new THREE.MeshStandardMaterial({
      color: 0x2a1832,
      emissive: 0xff4f25,
      emissiveIntensity: 1.2,
      roughness: 0.32,
      metalness: 0.72,
    })
  );
  frame.scale.set(1.15, 0.75, 1.15);
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.98, 0.055, 6, 20),
    new THREE.MeshBasicMaterial({ color: 0xff7a36 })
  );
  band.rotation.x = Math.PI / 2;
  group.add(frame, band);
  group.position.set(x, 0.9, z);
  group.userData.type = "obstacle";
  group.userData.hit = false;
  scene.add(group);
  objects.push(group);
}

function spawnBurst(position, color) {
  for (let i = 0; i < 12; i++) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.06),
      new THREE.MeshBasicMaterial({ color, transparent: true })
    );
    mesh.position.copy(position);
    mesh.userData.velocity = new THREE.Vector3(
      (Math.random() - 0.5) * 5,
      Math.random() * 4,
      (Math.random() - 0.5) * 5
    );
    mesh.userData.life = 0.7;
    scene.add(mesh);
    particles.push(mesh);
  }
}

function showMessage(text) {
  const element = document.querySelector("#message");
  element.textContent = text;
  element.classList.add("show");
  clearTimeout(showMessage.timeout);
  showMessage.timeout = setTimeout(() => element.classList.remove("show"), 850);
}

function updateShield() {
  document.querySelectorAll("#shieldBars i").forEach((bar, i) => {
    bar.classList.toggle("empty", i >= hull);
  });
}

function resetGame() {
  lane = 1;
  targetX = 0;
  speed = 16;
  baseSpeed = 16;
  score = 0;
  chain = 1;
  hull = 3;
  elapsed = 0;
  coreTimer = 0;
  obstacleTimer = 0;
  invulnerable = 0;
  updateShield();
  document.querySelector("#score").textContent = "000000";
  document.querySelector("#chain").textContent = "x1";

  for (const object of objects) scene.remove(object);
  objects.length = 0;
  player.position.set(0, 0.72, 5);
  player.visible = true;
  document.querySelector("#gameOver").classList.remove("visible");
  document.querySelector("#menu").classList.add("hidden");
  playing = true;
  showMessage("GO");
}

function endGame() {
  playing = false;
  document.querySelector("#finalScore").textContent = Math.floor(score).toLocaleString();
  document.querySelector("#gameOver").classList.add("visible");
}

function moveLane(direction) {
  lane = THREE.MathUtils.clamp(lane + direction, 0, 2);
  targetX = lanes[lane];
}

document.querySelector("#startButton").addEventListener("click", resetGame);
document.querySelector("#restartButton").addEventListener("click", resetGame);
document.querySelector("#leftButton").addEventListener("pointerdown", () => moveLane(-1));
document.querySelector("#rightButton").addEventListener("pointerdown", () => moveLane(1));

window.addEventListener("keydown", (event) => {
  if (!keys[event.code]) {
    if (event.code === "ArrowLeft" || event.code === "KeyA") moveLane(-1);
    if (event.code === "ArrowRight" || event.code === "KeyD") moveLane(1);
  }
  keys[event.code] = true;
  if (event.code === "Enter" && !playing) resetGame();
  if (event.code === "KeyR" && !playing) resetGame();
});
window.addEventListener("keyup", (event) => { keys[event.code] = false; });

window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.033);
  const time = clock.elapsedTime;

  if (playing) {
    elapsed += dt;
    baseSpeed = 16 + Math.min(elapsed * 0.34, 15);
    const boost = keys.KeyW || keys.ArrowUp ? 6 : 0;
    const brake = keys.KeyS || keys.ArrowDown ? 5 : 0;
    speed = THREE.MathUtils.lerp(speed, baseSpeed + boost - brake, 0.08);

    score += speed * dt * chain * 0.55;
    document.querySelector("#score").textContent = Math.floor(score).toString().padStart(6, "0");

    invulnerable = Math.max(0, invulnerable - dt);

    coreTimer -= dt;
    if (coreTimer <= 0) {
      const count = Math.random() > 0.72 ? 2 : 1;
      const laneIndex = Math.floor(Math.random() * 3);
      createCore(lanes[laneIndex], -62);
      if (count === 2) createCore(lanes[(laneIndex + 1) % 3], -66);
      coreTimer = 0.55 + Math.random() * 0.45;
    }

    obstacleTimer -= dt;
    if (obstacleTimer <= 0) {
      const blocked = Math.floor(Math.random() * 3);
      createObstacle(lanes[blocked], -65);
      if (elapsed > 25 && Math.random() > 0.62) {
        const second = (blocked + 1 + Math.floor(Math.random() * 2)) % 3;
        createObstacle(lanes[second], -70);
      }
      obstacleTimer = Math.max(0.72, 1.35 - elapsed * 0.008) + Math.random() * 0.55;
    }

    for (let i = objects.length - 1; i >= 0; i--) {
      const object = objects[i];
      object.position.z += speed * dt;
      object.rotation.y += dt * 2.4;
      if (object.userData.type === "core") object.children[1].rotation.z += dt * 2;

      const dx = object.position.x - player.position.x;
      const dz = object.position.z - player.position.z;
      if (Math.abs(dx) < 0.85 && Math.abs(dz) < 1.05) {
        if (object.userData.type === "core") {
          chain = Math.min(9, chain + 1);
          score += 250 * chain;
          document.querySelector("#chain").textContent = `x${chain}`;
          spawnBurst(object.position, 0x55e7ff);
          showMessage(`CHAIN x${chain}`);
        } else if (!object.userData.hit && invulnerable <= 0) {
          object.userData.hit = true;
          hull -= 1;
          chain = 1;
          invulnerable = 1.25;
          document.querySelector("#chain").textContent = "x1";
          updateShield();
          spawnBurst(player.position, 0xff643d);
          showMessage(hull > 0 ? "HULL DAMAGE" : "SYSTEM FAIL");
          if (hull <= 0) {
            player.visible = false;
            endGame();
          }
        }
        scene.remove(object);
        objects.splice(i, 1);
      } else if (object.position.z > 18) {
        if (object.userData.type === "core") chain = 1;
        scene.remove(object);
        objects.splice(i, 1);
      }
    }
  }

  player.position.x = THREE.MathUtils.damp(player.position.x, targetX, 10, dt);
  player.rotation.z = THREE.MathUtils.damp(player.rotation.z, (targetX - player.position.x) * -0.13, 8, dt);
  player.position.y = 0.72 + Math.sin(time * 5) * 0.055;
  if (invulnerable > 0 && playing) player.visible = Math.floor(time * 18) % 2 === 0;
  if (playing && hull > 0) player.visible = true;

  road.children.forEach((child) => {
    if (child.userData.track) {
      child.position.z += playing ? speed * dt : dt * 2;
      if (child.position.z > 12) child.position.z -= 120;
    }
  });
  city.position.z += playing ? speed * dt : dt * 2;
  if (city.position.z > 150) city.position.z = 0;

  stars.rotation.z = time * 0.003;
  camera.position.x = THREE.MathUtils.damp(camera.position.x, player.position.x * 0.14, 3, dt);

  for (let i = particles.length - 1; i >= 0; i--) {
    const particle = particles[i];
    particle.userData.life -= dt;
    particle.userData.velocity.y -= 5 * dt;
    particle.position.addScaledVector(particle.userData.velocity, dt);
    particle.material.opacity = Math.max(0, particle.userData.life);
    if (particle.userData.life <= 0) {
      scene.remove(particle);
      particles.splice(i, 1);
    }
  }

  renderer.render(scene, camera);
}

updateShield();
animate();
