const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
const hint = document.getElementById("hint");

let width = 0;
let height = 0;
let dpr = 1;
let gravity = 9.8 * 42;
let paused = false;
let showGrid = true;
let showBounds = true;
let tool = "circle";
let particles = [];
let solids = [];
let particlesEnabled = true;

const palette = ["#6fa6f4", "#5797ed", "#82b8f8", "#4b8be4"];
const particleRadius = 5;
const spacing = 10.5;

function resize() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = rect.width;
  height = rect.height;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener("resize", resize);
resize();

function makePool() {
  particles = [];
  solids = [];
  const cols = Math.floor(Math.min(22, width * 0.28 / spacing));
  const rows = 18;
  const startX = width * 0.47 - cols * spacing * 0.5;
  const startY = height - rows * spacing - 30;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      particles.push({
        x: startX + x * spacing,
        y: startY + y * spacing,
        vx: 0,
        vy: 0,
        px: startX + x * spacing,
        py: startY + y * spacing,
        color: palette[(x + y) % palette.length]
      });
    }
  }
  particlesEnabled = true;
}

function makeWave() {
  makePool();
  particles.forEach((p, i) => {
    p.vx = 25 + (i % 7) * 3;
  });
}

function makeFountain() {
  particles = [];
  solids = [];
  particlesEnabled = true;
}

function resetScenario(name = document.querySelector(".scenario-card.active")?.dataset.scenario || "pool") {
  if (name === "wave") makeWave();
  else if (name === "fountain") makeFountain();
  else makePool();
}

document.querySelectorAll(".scenario-card").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".scenario-card").forEach(b => b.classList.remove("active"));
    button.classList.add("active");
    resetScenario(button.dataset.scenario);
  });
});

document.querySelectorAll(".object-button").forEach(button => {
  button.addEventListener("click", () => setTool(button.dataset.tool));
});

function setTool(nextTool) {
  tool = nextTool;
  document.querySelectorAll(".object-button").forEach(b => b.classList.toggle("active", b.dataset.tool === tool));
  hint.style.opacity = "1";
  const text = tool === "water" ? "Кликните и перетащите, чтобы добавить воду" : "Кликните по сцене, чтобы добавить объект";
  hint.lastChild.textContent = " " + text;
}

window.addEventListener("keydown", event => {
  if (event.key.toLowerCase() === "c") setTool("circle");
  if (event.key.toLowerCase() === "b") setTool("box");
  if (event.key.toLowerCase() === "w") setTool("water");
  if (event.code === "Space") togglePause();
});

const gravityInput = document.getElementById("gravity");
const gravityValue = document.getElementById("gravityValue");
gravityInput.addEventListener("input", () => {
  const value = Number(gravityInput.value);
  gravity = value * 42;
  gravityValue.textContent = `${value > 0 ? "" : ""}${value.toFixed(1)} m/s²`;
});

document.getElementById("gridToggle").addEventListener("change", event => showGrid = event.target.checked);
document.getElementById("boundsToggle").addEventListener("change", event => showBounds = event.target.checked);

function togglePause() {
  paused = !paused;
  const icon = document.getElementById("pauseIcon");
  icon.innerHTML = paused ? '<path d="m8 5 11 7-11 7Z"/>' : '<path d="M8 5v14M16 5v14"/>';
}
document.getElementById("pauseBtn").addEventListener("click", togglePause);
document.getElementById("resetBtn").addEventListener("click", () => resetScenario());

let draggingWater = false;
canvas.addEventListener("pointerdown", event => {
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  hint.style.opacity = "0";

  if (tool === "circle") {
    solids.push({ type: "circle", x, y, vx: 0, vy: 0, r: 24, angle: 0, mass: 1 });
  } else if (tool === "box") {
    solids.push({ type: "box", x, y, vx: 0, vy: 0, w: 44, h: 44, angle: 0, mass: 1.5 });
  } else if (tool === "water") {
    draggingWater = true;
    canvas.setPointerCapture(event.pointerId);
    addWater(x, y);
  }
});

canvas.addEventListener("pointermove", event => {
  if (!draggingWater) return;
  const rect = canvas.getBoundingClientRect();
  addWater(event.clientX - rect.left, event.clientY - rect.top);
});

canvas.addEventListener("pointerup", () => draggingWater = false);
canvas.addEventListener("pointercancel", () => draggingWater = false);

function addWater(x, y) {
  if (particles.length > 900) return;
  for (let yy = -1; yy <= 1; yy++) {
    for (let xx = -1; xx <= 1; xx++) {
      particles.push({
        x: x + xx * spacing * 0.8,
        y: y + yy * spacing * 0.8,
        vx: (Math.random() - 0.5) * 20,
        vy: (Math.random() - 0.5) * 20,
        px: x + xx * spacing,
        py: y + yy * spacing,
        color: palette[(xx + yy + 6) % palette.length]
      });
    }
  }
}

function update(dt) {
  if (paused) return;
  dt = Math.min(dt, 1 / 30);

  if (document.querySelector(".scenario-card.active")?.dataset.scenario === "fountain") {
    if (particles.length < 700) {
      const cx = width * 0.5;
      const cy = height - 38;
      for (let i = 0; i < 3; i++) {
        particles.push({
          x: cx + (Math.random() - 0.5) * 12,
          y: cy,
          vx: (Math.random() - 0.5) * 85,
          vy: -520 - Math.random() * 110,
          px: cx,
          py: cy,
          color: palette[Math.floor(Math.random() * palette.length)]
        });
      }
    }
  }

  const cellSize = 16;
  const grid = new Map();
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.vx += 0;
    p.vy += gravity * dt;
    p.px = p.x;
    p.py = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const cx = Math.floor(p.x / cellSize);
    const cy = Math.floor(p.y / cellSize);
    const key = cx + "," + cy;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(i);
  }

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const cx = Math.floor(p.x / cellSize);
    const cy = Math.floor(p.y / cellSize);
    let neighbors = 0;
    let ax = 0;
    let ay = 0;
    let vx = 0;
    let vy = 0;
    for (let gy = -1; gy <= 1; gy++) {
      for (let gx = -1; gx <= 1; gx++) {
        const bucket = grid.get((cx + gx) + "," + (cy + gy));
        if (!bucket) continue;
        for (const j of bucket) {
          if (i === j) continue;
          const q = particles[j];
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const dist2 = dx * dx + dy * dy;
          if (dist2 > 0 && dist2 < 225) {
            const dist = Math.sqrt(dist2);
            const overlap = 15 - dist;
            const nx = dx / dist;
            const ny = dy / dist;
            if (overlap > 0) {
              ax -= nx * overlap * 0.09;
              ay -= ny * overlap * 0.09;
              vx += q.vx - p.vx;
              vy += q.vy - p.vy;
              neighbors++;
            }
          }
        }
      }
    }
    if (neighbors) {
      p.vx += ax * 0.7 + vx * 0.025;
      p.vy += ay * 0.7 + vy * 0.025;
    }
  }

  for (const p of particles) {
    p.vx *= 0.995;
    p.vy *= 0.995;
    if (showBounds) {
      if (p.x < particleRadius) { p.x = particleRadius; p.vx *= -0.25; }
      if (p.x > width - particleRadius) { p.x = width - particleRadius; p.vx *= -0.25; }
      if (p.y < particleRadius) { p.y = particleRadius; p.vy *= -0.25; }
      if (p.y > height - particleRadius) { p.y = height - particleRadius; p.vy *= -0.18; p.vx *= 0.96; }
    }
  }

  for (const s of solids) {
    s.vy += gravity * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 0.995;
    s.vy *= 0.995;
    s.angle += s.vx * dt * 0.003;

    if (showBounds) {
      const half = s.type === "circle" ? s.r : s.w * 0.5;
      if (s.x - half < 0) { s.x = half; s.vx *= -0.45; }
      if (s.x + half > width) { s.x = width - half; s.vx *= -0.45; }
      if (s.y - half < 0) { s.y = half; s.vy *= -0.45; }
      if (s.y + half > height) { s.y = height - half; s.vy *= -0.28; s.vx *= 0.94; }
    }

    for (const p of particles) {
      let dx, dy, dist, radius;
      if (s.type === "circle") {
        dx = p.x - s.x; dy = p.y - s.y;
        dist = Math.sqrt(dx * dx + dy * dy) || 0.1;
        radius = s.r + particleRadius;
        if (dist < radius) {
          const nx = dx / dist, ny = dy / dist;
          p.x = s.x + nx * radius;
          p.y = s.y + ny * radius;
          const dot = p.vx * nx + p.vy * ny;
          if (dot < 0) {
            p.vx -= 1.5 * dot * nx;
            p.vy -= 1.5 * dot * ny;
          }
        }
      } else {
        const halfW = s.w * 0.5 + particleRadius;
        const halfH = s.h * 0.5 + particleRadius;
        const dx = p.x - s.x;
        const dy = p.y - s.y;
        if (Math.abs(dx) < halfW && Math.abs(dy) < halfH) {
          if (halfW - Math.abs(dx) < halfH - Math.abs(dy)) {
            p.x = s.x + Math.sign(dx || 1) * halfW;
            p.vx *= -0.35;
          } else {
            p.y = s.y + Math.sign(dy || 1) * halfH;
            p.vy *= -0.35;
          }
        }
      }
    }
  }

  if (document.querySelector(".scenario-card.active")?.dataset.scenario === "fountain") {
    particles = particles.filter(p => p.y < height + 60 && p.x > -60 && p.x < width + 60);
  }
}

function drawGrid() {
  ctx.fillStyle = "#edf2f7";
  ctx.fillRect(0, 0, width, height);
  if (!showGrid) return;
  ctx.strokeStyle = "#dde5ef";
  ctx.lineWidth = 1;
  const gap = 32;
  ctx.beginPath();
  for (let x = 0.5; x < width; x += gap) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
  for (let y = 0.5; y < height; y += gap) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
  ctx.stroke();
}

function draw() {
  drawGrid();

  if (document.querySelector(".scenario-card.active")?.dataset.scenario === "fountain") {
    ctx.fillStyle = "#7c8798";
    ctx.fillRect(width * 0.5 - 34, height - 24, 68, 24);
  }

  for (const p of particles) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, particleRadius, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
  }

  for (const s of solids) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.shadowColor = "rgba(60,74,96,.16)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = s.type === "circle" ? "#7d8ba0" : "#6f7e94";
    ctx.strokeStyle = "#5d6c82";
    ctx.lineWidth = 1.5;
    if (s.type === "circle") {
      ctx.beginPath();
      ctx.arc(0, 0, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(-s.w / 2, -s.h / 2, s.w, s.h, 5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

let lastTime = performance.now();
function animate(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(animate);
}

resize();
resetScenario("pool");
requestAnimationFrame(animate);
