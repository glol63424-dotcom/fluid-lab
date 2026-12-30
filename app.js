const canvas = document.getElementById("worldCanvas");
const ctx = canvas.getContext("2d", { alpha: false });

let width = 0;
let height = 0;
let dpr = 1;
let microbes = [];
let nutrients = [];
let paused = false;
let simSpeed = 1;
let foodRate = 0.48;
let generation = 1;
let nextId = 0;
let lastFrame = performance.now();
let statsClock = 0;
let lastPopulation = 0;

const MAX_MICROBES = 220;
const MAX_NUTRIENTS = 260;
const speciesColors = [
  { hue: 151, name: "mint" },
  { hue: 190, name: "cyan" },
  { hue: 43, name: "gold" },
  { hue: 275, name: "lilac" }
];

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function createMicrobe(x, y, species = Math.floor(Math.random() * speciesColors.length), energy = randomBetween(0.55, 1.15), age = 0, cellGeneration = 1) {
  return {
    id: nextId++,
    x,
    y,
    vx: randomBetween(-12, 12),
    vy: randomBetween(-12, 12),
    angle: randomBetween(0, Math.PI * 2),
    phase: randomBetween(0, Math.PI * 2),
    radius: randomBetween(4.1, 6.7),
    energy,
    age,
    generation: cellGeneration,
    species
  };
}

function createNutrient(x = randomBetween(0, width), y = randomBetween(0, height), value = randomBetween(0.25, 0.55)) {
  nutrients.push({ x, y, value, radius: randomBetween(1.7, 3.1), phase: randomBetween(0, Math.PI * 2) });
}

function seedWorld() {
  microbes = [];
  nutrients = [];
  generation = 1;
  nextId = 0;

  const count = Math.max(28, Math.min(58, Math.round(width * height / 14500)));
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.sqrt(Math.random()) * Math.min(width, height) * 0.32;
    microbes.push(createMicrobe(
      width * 0.5 + Math.cos(angle) * distance,
      height * 0.55 + Math.sin(angle) * distance
    ));
  }
  for (let i = 0; i < Math.min(100, Math.round(width * height / 7500)); i++) createNutrient();
  lastPopulation = microbes.length;
  updateStats();
  drawBackground();
}

function resize() {
  const oldWidth = width;
  const oldHeight = height;
  const rect = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = Math.max(1, rect.width);
  height = Math.max(1, rect.height);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (oldWidth > 0 && oldHeight > 0) {
    for (const entity of [...microbes, ...nutrients]) {
      entity.x *= width / oldWidth;
      entity.y *= height / oldHeight;
    }
    drawBackground();
  } else {
    seedWorld();
  }
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, "#0b2723");
  gradient.addColorStop(0.48, "#0a201f");
  gradient.addColorStop(1, "#071917");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * 0.53, height * 0.56, 10, width * 0.53, height * 0.56, Math.max(width, height) * 0.65);
  glow.addColorStop(0, "rgba(35, 101, 81, .14)");
  glow.addColorStop(1, "rgba(2, 13, 12, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function nearestNutrient(microbe) {
  let closest = null;
  let closestDistance = Infinity;
  for (const food of nutrients) {
    const dx = food.x - microbe.x;
    const dy = food.y - microbe.y;
    const distance = dx * dx + dy * dy;
    if (distance < closestDistance) {
      closestDistance = distance;
      closest = food;
    }
  }
  return closest;
}

function spawnGroup(x = width * 0.5, y = height * 0.52, count = 8) {
  for (let i = 0; i < count && microbes.length < MAX_MICROBES; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = randomBetween(4, 36);
    microbes.push(createMicrobe(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, undefined, randomBetween(0.9, 1.4)));
  }
  for (let i = 0; i < 10; i++) createNutrient(x + randomBetween(-60, 60), y + randomBetween(-60, 60), randomBetween(0.3, 0.65));
  updateStats();
}

function update(dt) {
  if (paused) return;
  const step = Math.min(dt, 0.04) * simSpeed;
  const spawnChance = foodRate * step * 16;
  if (nutrients.length < MAX_NUTRIENTS && Math.random() < spawnChance) createNutrient();

  for (let i = nutrients.length - 1; i >= 0; i--) {
    nutrients[i].phase += step * 1.5;
    if (nutrients[i].value <= 0.03) nutrients.splice(i, 1);
  }

  const newborns = [];
  for (const microbe of microbes) {
    microbe.age += step;
    microbe.energy -= step * (0.024 + microbe.radius * 0.0015);
    microbe.phase += step * (2.5 + microbe.radius * 0.14);

    const food = nearestNutrient(microbe);
    let ax = Math.cos(microbe.phase * 0.7 + microbe.id) * 12;
    let ay = Math.sin(microbe.phase * 0.9 + microbe.id * 0.2) * 12;
    if (food) {
      const dx = food.x - microbe.x;
      const dy = food.y - microbe.y;
      const distance = Math.hypot(dx, dy) || 1;
      ax += dx / distance * 27;
      ay += dy / distance * 27;
      if (distance < microbe.radius + food.radius + 3) {
        microbe.energy += food.value;
        food.value = 0;
      }
    }

    microbe.vx += ax * step;
    microbe.vy += ay * step;
    const maxSpeed = 34 + microbe.radius * 2;
    const speed = Math.hypot(microbe.vx, microbe.vy);
    if (speed > maxSpeed) {
      microbe.vx = microbe.vx / speed * maxSpeed;
      microbe.vy = microbe.vy / speed * maxSpeed;
    }
    microbe.vx *= Math.pow(0.982, step * 60);
    microbe.vy *= Math.pow(0.982, step * 60);
    microbe.x += microbe.vx * step;
    microbe.y += microbe.vy * step;
    microbe.angle = Math.atan2(microbe.vy, microbe.vx);

    if (microbe.x < microbe.radius) { microbe.x = microbe.radius; microbe.vx = Math.abs(microbe.vx); }
    if (microbe.x > width - microbe.radius) { microbe.x = width - microbe.radius; microbe.vx = -Math.abs(microbe.vx); }
    if (microbe.y < microbe.radius) { microbe.y = microbe.radius; microbe.vy = Math.abs(microbe.vy); }
    if (microbe.y > height - microbe.radius) { microbe.y = height - microbe.radius; microbe.vy = -Math.abs(microbe.vy); }

    if (microbe.energy > 2.3 && microbes.length + newborns.length < MAX_MICROBES) {
      microbe.energy *= 0.45;
      const child = createMicrobe(
        microbe.x + randomBetween(-8, 8),
        microbe.y + randomBetween(-8, 8),
        Math.random() < 0.08 ? Math.floor(Math.random() * speciesColors.length) : microbe.species,
        microbe.energy,
        0,
        microbe.generation + 1
      );
      child.radius = microbe.radius * randomBetween(0.88, 1.08);
      newborns.push(child);
      generation = Math.max(generation, child.generation);
    }
  }

  microbes.push(...newborns);
  microbes = microbes.filter(microbe => microbe.energy > 0 && microbe.age < 175);
  if (microbes.length === 0) {
    for (let i = 0; i < 6; i++) microbes.push(createMicrobe(randomBetween(width * 0.3, width * 0.7), randomBetween(height * 0.3, height * 0.7), undefined, 1.2));
  }
}

function drawNutrient(food, now) {
  const pulse = 0.65 + Math.sin(food.phase + now * 2) * 0.25;
  const radius = food.radius * pulse;
  ctx.beginPath();
  ctx.arc(food.x, food.y, radius * 2.8, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(246, 202, 111, .055)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(food.x, food.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 220, 143, .94)";
  ctx.shadowColor = "#f4ce81";
  ctx.shadowBlur = 10;
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawMicrobe(microbe, now) {
  const species = speciesColors[microbe.species];
  const hue = species.hue;
  const pulse = 1 + Math.sin(microbe.phase + now * 2) * 0.07;
  const radius = microbe.radius * pulse;

  ctx.save();
  ctx.translate(microbe.x, microbe.y);
  ctx.rotate(microbe.angle);

  ctx.beginPath();
  ctx.moveTo(-radius * 0.55, radius * 0.1);
  ctx.bezierCurveTo(-radius * 1.3, -radius * 0.2 + Math.sin(microbe.phase) * 3, -radius * 1.7, radius * 0.7, -radius * 2.3, radius * 0.25);
  ctx.strokeStyle = `hsla(${hue}, 80%, 75%, .43)`;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.24, radius * 0.82, Math.sin(microbe.phase * 0.35) * 0.15, 0, Math.PI * 2);
  ctx.fillStyle = `hsla(${hue}, 58%, 57%, .19)`;
  ctx.strokeStyle = `hsla(${hue}, 75%, 72%, .8)`;
  ctx.lineWidth = 1;
  ctx.shadowColor = `hsla(${hue}, 90%, 65%, .35)`;
  ctx.shadowBlur = 13;
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.beginPath();
  ctx.ellipse(radius * 0.08, 0, radius * 0.43, radius * 0.31, 0.25, 0, Math.PI * 2);
  ctx.fillStyle = `hsla(${hue}, 80%, 79%, .75)`;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(radius * 0.5, -radius * 0.1, Math.max(0.8, radius * 0.09), 0, Math.PI * 2);
  ctx.fillStyle = "rgba(238,255,245,.85)";
  ctx.fill();
  ctx.restore();
}

function render() {
  const now = performance.now() / 1000;
  ctx.fillStyle = "rgba(5, 17, 15, .16)";
  ctx.fillRect(0, 0, width, height);

  for (const food of nutrients) drawNutrient(food, now);
  for (const microbe of microbes) drawMicrobe(microbe, now);
}

function updateStats() {
  document.getElementById("populationValue").textContent = microbes.length;
  document.getElementById("generationValue").textContent = generation;
  document.getElementById("foodValue").textContent = nutrients.length;
  const trend = document.getElementById("populationTrend");
  const delta = microbes.length - lastPopulation;
  trend.textContent = delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : "живут";
  trend.classList.toggle("growing", delta > 0);
  trend.classList.toggle("shrinking", delta < 0);
  lastPopulation = microbes.length;
}

function animate(now) {
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;
  update(dt);
  render();
  statsClock += dt;
  if (statsClock > 0.25) {
    updateStats();
    statsClock = 0;
  }
  requestAnimationFrame(animate);
}

document.getElementById("pauseBtn").addEventListener("click", () => {
  paused = !paused;
  document.getElementById("statusText").textContent = paused ? "симуляция на паузе" : "экосистема активна";
  document.querySelector(".live-status").classList.toggle("paused", paused);
  document.getElementById("pauseBtn").setAttribute("aria-label", paused ? "Продолжить симуляцию" : "Поставить на паузу");
  document.getElementById("pauseIcon").innerHTML = paused
    ? '<path d="m8 5 11 7-11 7Z"/>'
    : '<path d="M8 5v14M16 5v14"/>';
});

document.getElementById("resetBtn").addEventListener("click", () => {
  paused = false;
  document.getElementById("statusText").textContent = "экосистема активна";
  document.querySelector(".live-status").classList.remove("paused");
  document.getElementById("pauseBtn").setAttribute("aria-label", "Поставить на паузу");
  document.getElementById("pauseIcon").innerHTML = '<path d="M8 5v14M16 5v14"/>';
  seedWorld();
});

const foodRateInput = document.getElementById("foodRate");
const foodRateValue = document.getElementById("foodRateValue");
foodRateInput.addEventListener("input", () => {
  foodRate = Number(foodRateInput.value) / 100;
  foodRateValue.textContent = foodRate < 0.25 ? "скудно" : foodRate > 0.75 ? "обильное" : "сбалансировано";
});

const speedInput = document.getElementById("simSpeed");
const speedValue = document.getElementById("simSpeedValue");
speedInput.addEventListener("input", () => {
  simSpeed = Number(speedInput.value);
  speedValue.textContent = `${simSpeed.toFixed(2).replace(/0$/, "").replace(/\.$/, "")}×`;
});

document.getElementById("addMicrobeBtn").addEventListener("click", () => {
  spawnGroup(width * randomBetween(0.36, 0.64), height * randomBetween(0.35, 0.67), 12);
});

canvas.addEventListener("pointerdown", event => {
  const rect = canvas.getBoundingClientRect();
  for (let i = 0; i < 9; i++) {
    createNutrient(event.clientX - rect.left + randomBetween(-24, 24), event.clientY - rect.top + randomBetween(-24, 24), randomBetween(0.35, 0.7));
  }
  if (nutrients.length > MAX_NUTRIENTS) nutrients.splice(0, nutrients.length - MAX_NUTRIENTS);
  document.getElementById("worldHint").style.opacity = "0";
  updateStats();
});

window.addEventListener("resize", resize);
resize();
requestAnimationFrame(animate);
