const deadline = new Date("2026-09-26T14:00:00+02:00").getTime();
const rainCanvas = document.querySelector("#blood-rain");
const rainContext = rainCanvas.getContext("2d");
const condensationCanvas = document.querySelector("#window-condensation");
const condensationContext = condensationCanvas.getContext("2d");
const sunHaze = document.querySelector("#sun-haze");
const stormHaze = document.querySelector("#storm-haze");
const fogLayer = document.querySelector("#fog");
const aftermathDawn = document.querySelector("#aftermath-dawn");
const aftermathSun = document.querySelector("#aftermath-sun");
const lightningFlash = document.querySelector("#lightning-flash");
const rootStyle = document.documentElement.style;
const reflectionElements = ["days", "hours", "minutes", "seconds"]
  .map((id) => document.querySelector(`#${id}`));
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const forcedWeather = new URLSearchParams(location.search).get("weather");
const pageStartedAt = Date.now();
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
let drops = [];
let splashes = [];
let condensationDrops = [];
let weather = {
  rain: 0.45,
  storm: 0,
  electricity: 0,
  sun: 0,
  fog: 0,
  flood: 0,
  extreme: 0,
  extremeFlood: 0,
  extremeStrikeTime: 0,
  extremeId: 0,
  aftermath: 0,
  wind: -2.5,
};
let lastWeatherUpdate = 0;
let previousFrame = 0;

function clamp(value, minimum = 0, maximum = 1) {
  return Math.min(maximum, Math.max(minimum, value));
}

function smoothstep(edge0, edge1, value) {
  const amount = clamp((value - edge0) / (edge1 - edge0));
  return amount * amount * (3 - 2 * amount);
}

function hashFloat(index, seed) {
  let value = (index | 0) ^ seed;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value ^= value >>> 16;
  return (value >>> 0) / 4294967295;
}

// Smooth deterministic noise makes the weather stable across reloads. The
// shortest period is eight hours, so fronts arrive and leave gradually.
function slowNoise(time, period, seed) {
  const position = time / period;
  const index = Math.floor(position);
  const fraction = position - index;
  const eased = fraction * fraction * fraction * (fraction * (fraction * 6 - 15) + 10);
  const start = hashFloat(index, seed);
  const end = hashFloat(index + 1, seed);
  return start + (end - start) * eased;
}

function rawWeatherAt(time) {
  const broadFront = slowNoise(time, 22 * HOUR, 0x51a7);
  const rainFront = slowNoise(time, 9 * HOUR, 0x713f);
  const stormFront = slowNoise(time, 13 * HOUR, 0x29bd);
  const clearingFront = slowNoise(time, 17 * HOUR, 0x4ac3);
  const fogFront = slowNoise(time, 15 * HOUR, 0x38e1);
  const daysRemaining = Math.max(0, (deadline - time) / DAY);
  const deadlinePressure = smoothstep(0, 1, 1 - clamp(daysRemaining / 100));
  const insideFinalWeek = daysRemaining <= 7 ? 1 : 0;
  const finalWeekOnset = smoothstep(0, 1, 1 - clamp(daysRemaining - 7));
  const finalWeekLinear = 1 - clamp(daysRemaining / 7);
  const finalWeekPressure = smoothstep(0, 1, 1 - clamp(daysRemaining / 7));
  const finalTwoDaysOnset = smoothstep(
    0,
    1,
    1 - clamp(daysRemaining - 2),
  );
  const finalTwoDaysPressure = smoothstep(0, 1, 1 - clamp(daysRemaining / 2));
  const finalSixHoursPressure = smoothstep(
    0,
    1,
    1 - clamp((deadline - time) / (6 * HOUR)),
  );
  const moisture = broadFront * 0.52 + rainFront * 0.48;
  const sustainedRain = smoothstep(0.3, 0.72, moisture);
  const stormSignal = stormFront * 0.56 + moisture * 0.44 + deadlinePressure * 0.065;
  const downpour = smoothstep(0.58, 0.91, stormSignal);
  const brutalRain = finalWeekOnset * 0.22
    + finalWeekLinear * 0.28
    + finalWeekPressure * 0.12
    + finalTwoDaysOnset * 0.24
    + finalTwoDaysPressure * 0.24
    + finalSixHoursPressure * 0.2;
  const rain = clamp(
    sustainedRain * (0.56 + downpour * 0.52 + deadlinePressure * 0.025) + brutalRain,
  );
  const naturalStorm = smoothstep(
    0.62,
    0.9,
    stormFront * 0.6 + rain * 0.4 + deadlinePressure * 0.055,
  ) * rain;
  const storm = clamp(
    naturalStorm
      + finalWeekOnset * 0.04
      + finalWeekLinear * 0.08
      + finalWeekPressure * 0.08
      + finalTwoDaysOnset * 0.16
      + finalTwoDaysPressure * 0.24
      + finalSixHoursPressure * 0.28,
  );

  // The countdown ends before the 2026 DST change, so Paris remains UTC+2
  // throughout its timeline. Using UTC keeps the sky identical worldwide.
  const parisDate = new Date(time);
  const parisHour = (
    parisDate.getUTCHours() + 2 + parisDate.getUTCMinutes() / 60
  ) % 24;
  const daylight = Math.max(0, Math.sin(((parisHour - 6) / 12) * Math.PI));
  const sun = daylight
    * smoothstep(0.53, 0.84, clearingFront)
    * Math.pow(1 - rain, 1.8)
    * 0.72
    * (1 - finalWeekPressure * 0.88);
  const fog = smoothstep(0.44, 0.8, moisture * 0.55 + fogFront * 0.45)
    * (1 - storm * 0.78)
    * (0.12 + (1 - rain) * 0.18);
  const finalSeconds = deadline - time;
  const finalePressure = finalSeconds > 0 && finalSeconds <= 10_000
    ? smoothstep(0, 1, 1 - finalSeconds / 10_000)
    : 0;

  return {
    rain: clamp(rain + finalePressure * 0.22),
    storm: clamp(storm + finalePressure * 0.34),
    sun,
    fog,
    deadlinePressure,
    insideFinalWeek,
    finalWeekOnset,
    finalWeekLinear,
    finalWeekPressure,
    finalTwoDaysOnset,
    finalTwoDaysPressure,
    finalSixHoursPressure,
    finalePressure,
    wind: -1.2 - slowNoise(time, 8 * HOUR, 0x67d1) * 4.6 - storm * 2.5,
  };
}

// Roughly once every four to six days a larger front crosses the page. Its
// timing, duration, strike, and flood buildup are stable across reloads.
function extremeEventAt(time) {
  const period = 84 * HOUR;
  const currentBlock = Math.floor(time / period);
  let active = {
    level: 0,
    flood: 0,
    strikeTime: 0,
    id: 0,
  };

  for (let block = currentBlock - 1; block <= currentBlock; block += 1) {
    if (hashFloat(block, 0x7ea1) > 0.72) continue;

    const start = block * period + (0.12 + hashFloat(block, 0x26bf) * 0.68) * period;
    const duration = (3 + hashFloat(block, 0x4d83) * 3.5) * HOUR;
    const end = start + duration;
    const ramp = Math.min(1.1 * HOUR, duration * 0.24);
    const level = smoothstep(start, start + ramp, time)
      * (1 - smoothstep(end - ramp, end, time));

    if (level <= active.level) continue;
    active = {
      level,
      flood: level * smoothstep(start + 0.8 * HOUR, start + 2.2 * HOUR, time),
      strikeTime: start + duration * (0.34 + hashFloat(block, 0x6c29) * 0.3),
      id: block,
    };
  }

  return active;
}

function weatherAt(time) {
  const current = rawWeatherAt(time);
  const extreme = extremeEventAt(time);
  current.rain = clamp(current.rain + extreme.level * 0.45);
  current.storm = clamp(current.storm + extreme.level * 0.62);
  current.electricity = clamp(
    current.storm * (0.5 + slowNoise(time, 2.8 * HOUR, 0x58c7) * 0.72)
      + extreme.level * 0.34
      + current.finalWeekPressure * 0.1
      + current.finalTwoDaysOnset * 0.16
      + current.finalTwoDaysPressure * 0.2
      + current.finalSixHoursPressure * 0.28,
  );
  current.sun *= 1 - extreme.level;
  current.fog *= 1 - extreme.level * 0.68;
  current.extreme = extreme.level;
  current.extremeFlood = extreme.flood;
  current.extremeStrikeTime = extreme.strikeTime;
  current.extremeId = extreme.id;

  // Flooding depends on accumulated rain over the previous four hours. It
  // therefore rises after a long downpour and drains away instead of popping.
  let accumulatedRain = 0;
  const samples = 16;
  for (let index = 0; index < samples; index += 1) {
    const sampleTime = time - (index * 4 * HOUR) / samples;
    const sampleWeather = rawWeatherAt(sampleTime);
    const sampleExtreme = extremeEventAt(sampleTime);
    accumulatedRain += clamp(sampleWeather.rain + sampleExtreme.level * 0.45);
  }
  const saturation = accumulatedRain / samples;
  const accumulatedFlood = smoothstep(0.69, 0.91, saturation) * (0.35 + current.rain * 0.65);
  current.flood = clamp(accumulatedFlood + extreme.flood * 0.72);

  if (time >= deadline) {
    const elapsed = time - deadline;
    const quiet = smoothstep(1800, 26_000, elapsed);
    const dawn = smoothstep(1800, 90_000, elapsed);
    const drained = smoothstep(12_000, 15 * 60_000, elapsed);
    current.rain *= 1 - quiet;
    current.storm *= 1 - smoothstep(1800, 12_000, elapsed);
    current.electricity *= 1 - smoothstep(1800, 10_000, elapsed);
    current.fog *= 1 - dawn;
    current.flood *= 1 - drained;
    current.extreme *= 1 - quiet;
    current.extremeFlood *= 1 - drained;
    current.sun = dawn;
    current.wind *= 1 - quiet;
    current.aftermath = dawn;
  }

  if (forcedWeather === "calm") return { ...current, rain: 0, storm: 0, electricity: 0, sun: 0.12, fog: 0.03, flood: 0, extreme: 0 };
  if (forcedWeather === "sun") return { ...current, rain: 0.04, storm: 0, electricity: 0, sun: 0.72, fog: 0.02, flood: 0, extreme: 0 };
  if (forcedWeather === "rain") return { ...current, rain: 0.58, storm: 0.12, electricity: 0.08, sun: 0, fog: 0.15, flood: 0, extreme: 0 };
  if (forcedWeather === "storm") return { ...current, rain: 0.94, storm: 0.9, electricity: 0.88, sun: 0, fog: 0.08, flood: 0.12, extreme: 0 };
  if (forcedWeather === "flood") return { ...current, rain: 1, storm: 1, electricity: 1, sun: 0, fog: 0.06, flood: 1, extreme: 0 };
  if (forcedWeather === "sunrise") {
    const elapsed = Math.max(0, time - pageStartedAt);
    const quiet = smoothstep(0, 16_000, elapsed);
    const dawn = smoothstep(0, 90_000, elapsed);
    const drained = smoothstep(8000, 90_000, elapsed);
    return {
      ...current,
      rain: 0.52 * (1 - quiet),
      storm: 0.24 * (1 - quiet),
      electricity: 0,
      sun: dawn,
      fog: 0.1 * (1 - dawn),
      flood: 0.32 * (1 - drained),
      extreme: 0,
      extremeFlood: 0,
      aftermath: dawn,
    };
  }
  if (forcedWeather === "extreme") {
    return {
      ...current,
      rain: 1,
      storm: 1,
      electricity: 1,
      sun: 0,
      fog: 0.05,
      flood: 1,
      extreme: 1,
      extremeFlood: 1,
      extremeStrikeTime: time + 2500,
      extremeId: Math.floor(time / 10_000),
    };
  }
  return current;
}

function createDrop(randomY = false) {
  const depth = 0.35 + Math.random() * 0.65;
  return {
    x: Math.random() * (innerWidth + 300),
    y: randomY ? Math.random() * innerHeight : -100 - Math.random() * innerHeight * 0.3,
    length: 12 + depth * 30,
    speed: 10 + depth * 18,
    wind: -2.2 - depth * 2.2,
    width: 0.45 + depth * 0.85,
    alpha: 0.25 + depth * 0.48,
  };
}

function createCondensationDrop(randomY = false) {
  const radius = 2.2 + Math.random() * 5.8;
  return {
    x: 18 + Math.random() * Math.max(1, innerWidth - 36),
    y: randomY ? Math.random() * innerHeight : -radius * 4,
    radius,
    speed: 0.0015 + Math.random() * 0.005,
    phase: Math.random() * Math.PI * 2,
    wait: randomY ? Math.random() * 18_000 : 35_000 + Math.random() * 140_000,
  };
}

function resizeRain() {
  const pixelRatio = Math.min(devicePixelRatio || 1, 2);
  rainCanvas.width = innerWidth * pixelRatio;
  rainCanvas.height = innerHeight * pixelRatio;
  rainContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  condensationCanvas.width = innerWidth * pixelRatio;
  condensationCanvas.height = innerHeight * pixelRatio;
  condensationContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  setRainPopulation(true);
  setCondensationPopulation(true);
}

function setRainPopulation(fillViewport = false) {
  const target = weather.rain < 0.025
    ? 0
    : Math.floor(innerWidth * (0.025 + weather.rain * 0.43));

  if (drops.length < target) {
    const additions = target - drops.length;
    for (let index = 0; index < additions; index += 1) {
      drops.push(createDrop(fillViewport));
    }
  } else if (drops.length > target) {
    drops.length = target;
  }
}

function setCondensationPopulation(fillViewport = false) {
  const humidity = clamp(weather.rain * 0.82 + weather.fog * 1.8);
  const target = humidity < 0.23
    ? 0
    : Math.max(2, Math.floor((innerWidth / 105) * smoothstep(0.2, 0.92, humidity)));

  if (condensationDrops.length < target) {
    const additions = target - condensationDrops.length;
    for (let index = 0; index < additions; index += 1) {
      condensationDrops.push(createCondensationDrop(fillViewport));
    }
  } else if (condensationDrops.length > target) {
    condensationDrops.length = target;
  }
}

function drawCondensation(time, elapsed) {
  condensationContext.clearRect(0, 0, innerWidth, innerHeight);
  if (condensationDrops.length === 0) return;

  const humidity = clamp(weather.rain * 0.82 + weather.fog * 1.8);
  for (const drop of condensationDrops) {
    if (drop.wait > 0) {
      drop.wait -= elapsed;
      continue;
    }

    drop.y += drop.speed * elapsed * (0.65 + humidity * 0.8);
    drop.x += Math.sin(time / 1800 + drop.phase) * 0.0025 * elapsed;

    const trailLength = drop.radius * (2.4 + drop.speed * 250);
    condensationContext.beginPath();
    condensationContext.moveTo(drop.x, drop.y - drop.radius * 0.4);
    condensationContext.lineTo(drop.x, drop.y - trailLength);
    condensationContext.strokeStyle = `rgba(205, 188, 184, ${0.025 + humidity * 0.045})`;
    condensationContext.lineWidth = Math.max(0.6, drop.radius * 0.24);
    condensationContext.stroke();

    const lens = condensationContext.createRadialGradient(
      drop.x - drop.radius * 0.28,
      drop.y - drop.radius * 0.36,
      drop.radius * 0.12,
      drop.x,
      drop.y,
      drop.radius,
    );
    lens.addColorStop(0, `rgba(255, 235, 225, ${0.18 + humidity * 0.14})`);
    lens.addColorStop(0.34, `rgba(175, 145, 143, ${0.06 + humidity * 0.08})`);
    lens.addColorStop(0.78, "rgba(20, 0, 3, 0.09)");
    lens.addColorStop(1, `rgba(232, 209, 202, ${0.08 + humidity * 0.08})`);
    condensationContext.beginPath();
    condensationContext.ellipse(
      drop.x,
      drop.y,
      drop.radius * 0.72,
      drop.radius,
      0,
      0,
      Math.PI * 2,
    );
    condensationContext.fillStyle = lens;
    condensationContext.fill();

    if (drop.y - trailLength > innerHeight) {
      Object.assign(drop, createCondensationDrop());
    }
  }
}

function createSplash(drop) {
  if (Math.random() > 0.08 + weather.rain * 0.34) return;
  splashes.push({
    x: drop.x,
    y: innerHeight - Math.random() * 18,
    life: 1,
    size: 2 + Math.random() * 4,
  });
}

function lightningAt(time) {
  if (reducedMotion) {
    return { intensity: 0, seed: 0, proximity: 0, aggression: 0, extreme: false };
  }

  const deadlineElapsed = time - deadline;
  if (deadlineElapsed >= 0 && deadlineElapsed <= 2400) {
    const firstPulse = Math.exp(-deadlineElapsed / 210);
    const secondPulse = deadlineElapsed > 480
      ? Math.exp(-(deadlineElapsed - 480) / 300) * 0.94
      : 0;
    const finalPulse = deadlineElapsed > 1250
      ? Math.exp(-(deadlineElapsed - 1250) / 430) * 0.64
      : 0;
    return {
      intensity: Math.max(firstPulse, secondPulse, finalPulse),
      seed: 20270926,
      proximity: 1,
      aggression: 1,
      extreme: true,
    };
  }

  const extremeElapsed = time - weather.extremeStrikeTime;
  if (weather.extreme > 0.18 && extremeElapsed >= 0 && extremeElapsed <= 2100) {
    const firstPulse = Math.exp(-extremeElapsed / 190);
    const secondPulse = extremeElapsed > 410
      ? Math.exp(-(extremeElapsed - 410) / 260) * 0.88
      : 0;
    const finalPulse = extremeElapsed > 980
      ? Math.exp(-(extremeElapsed - 980) / 380) * 0.58
      : 0;
    return {
      intensity: Math.max(firstPulse, secondPulse, finalPulse),
      seed: weather.extremeId,
      proximity: 1,
      aggression: 1,
      extreme: true,
    };
  }

  if (weather.storm < 0.22 || weather.electricity < 0.12) {
    return { intensity: 0, seed: 0, proximity: 0, aggression: 0, extreme: false };
  }

  const previewStorm = ["storm", "flood", "extreme"].includes(forcedWeather);
  const slotLength = previewStorm
    ? 8000
    : 38_000 - weather.electricity * 14_000;
  const currentSlot = Math.floor(time / slotLength);
  let strongest = {
    intensity: 0,
    seed: 0,
    proximity: 0,
    aggression: 0,
    extreme: false,
  };

  for (let slot = currentSlot - 1; slot <= currentSlot; slot += 1) {
    const chance = hashFloat(slot, 0x1f31);
    const aggression = clamp(
      weather.electricity * 0.62 + hashFloat(slot, 0x6be3) * 0.58,
    );
    const strikeChance = 0.14 + weather.electricity * 0.42 + (aggression > 0.86 ? 0.07 : 0);
    if (chance > strikeChance) continue;

    const duration = 850 + Math.pow(aggression, 3) * 3600;
    const availableStart = Math.max(1200, slotLength - duration - 1800);
    const start = slot * slotLength + 900 + hashFloat(slot, 0x72a9) * availableStart;
    const elapsed = time - start;
    if (elapsed < 0 || elapsed > duration) continue;

    let pulseStrength = Math.exp(-elapsed / (105 + aggression * 90));
    const pulseCount = 2 + Math.floor(aggression * 5);
    for (let pulse = 1; pulse <= pulseCount; pulse += 1) {
      const pulseStart = 170
        + pulse * (235 + hashFloat(slot * 13 + pulse, 0x42d7) * 290);
      if (pulseStart > duration - 180 || elapsed < pulseStart) continue;
      const decay = 125 + aggression * 175;
      const strength = Math.exp(-(elapsed - pulseStart) / decay)
        * Math.max(0.34, 0.82 - pulse * 0.055 + aggression * 0.12);
      pulseStrength = Math.max(pulseStrength, strength);
    }

    const intensity = clamp(
      pulseStrength * weather.storm * (0.72 + aggression * 0.42),
    );
    const proximity = 0.25 + hashFloat(slot, 0x3e87) * 0.75;
    if (intensity > strongest.intensity) {
      strongest = { intensity, seed: slot, proximity, aggression, extreme: false };
    }
  }

  return strongest;
}

function drawLightning(seed, intensity, extreme = false, aggression = 0) {
  if (intensity < 0.16) return;

  const violent = extreme || aggression > 0.82;
  const originX = innerWidth * (0.18 + hashFloat(seed, 0x5c17) * 0.66);
  const endY = innerHeight * (
    extreme
      ? 0.72 + hashFloat(seed, 0x3b41) * 0.18
      : (violent ? 0.5 : 0.32) + hashFloat(seed, 0x3b41) * (violent ? 0.3 : 0.32)
  );
  let x = originX;
  let y = -20;
  const points = [{ x, y }];
  rainContext.beginPath();
  rainContext.moveTo(x, y);

  const segments = extreme ? 12 : violent ? 10 : 8;
  for (let segment = 1; segment <= segments; segment += 1) {
    x += (hashFloat(seed * 11 + segment, 0x163d) - 0.5) * (violent ? 72 : 50);
    y = (endY / segments) * segment;
    points.push({ x, y });
    rainContext.lineTo(x, y);
  }

  rainContext.strokeStyle = `rgba(255, 232, 218, ${intensity * (extreme ? 0.98 : 0.8)})`;
  rainContext.shadowColor = "rgba(221, 39, 52, 0.9)";
  rainContext.shadowBlur = violent ? 24 + aggression * 8 : 14;
  rainContext.lineWidth = (extreme ? 2.4 : 1.1 + aggression * 0.8)
    + intensity * (violent ? 3 : 1.5);
  rainContext.stroke();

  if (violent) {
    for (const branchIndex of [5, 8]) {
      const branch = points[branchIndex];
      rainContext.beginPath();
      rainContext.moveTo(branch.x, branch.y);
      for (let segment = 1; segment <= 4; segment += 1) {
        const direction = branchIndex === 5 ? -1 : 1;
        const branchX = branch.x + direction * segment * (18 + hashFloat(seed + segment, branchIndex) * 20);
        const branchY = branch.y + segment * 26;
        rainContext.lineTo(branchX, branchY);
      }
      rainContext.lineWidth = 1.2 + intensity;
      rainContext.stroke();
    }
  }

  rainContext.shadowBlur = 0;
}

function updatePowerFlicker(lightning, time) {
  let power = 1;
  let brightness = 1;
  let shift = 0;

  if (
    lightning.intensity > 0.055
    && (lightning.proximity > 0.62 || lightning.aggression > 0.9 || lightning.extreme)
  ) {
    const tick = Math.floor(time / 46);
    const jitter = hashFloat(tick + lightning.seed * 97, 0x5ab1);
    const severity = clamp(
      lightning.intensity
        * (0.35 + lightning.proximity * 0.65)
        * (0.78 + lightning.aggression * 0.34)
        * (lightning.extreme ? 1.25 : 1),
    );
    if (jitter > 0.24) {
      power = clamp(1 - severity * (0.3 + jitter * 0.66), 0.08, 1);
      brightness = clamp(1 - severity * (0.12 + jitter * 0.3), 0.55, 1);
      shift = (jitter > 0.82 ? (jitter - 0.82) * 18 : 0) * (lightning.extreme ? 1.8 : 1);
    }
  }

  rootStyle.setProperty("--power", power.toFixed(3));
  rootStyle.setProperty("--power-brightness", brightness.toFixed(3));
  rootStyle.setProperty("--power-shift", `${shift.toFixed(2)}px`);
}

function drawPuddleReflections(time, surfaceY) {
  if (
    weather.flood < 0.08
    || typeof getComputedStyle !== "function"
    || typeof reflectionElements[0].getBoundingClientRect !== "function"
  ) return;

  const visibility = smoothstep(0.08, 0.5, weather.flood) * 0.27;
  rainContext.save();
  rainContext.beginPath();
  rainContext.rect(0, surfaceY, innerWidth, innerHeight - surfaceY);
  rainContext.clip();
  rainContext.globalCompositeOperation = "screen";
  rainContext.textBaseline = "top";
  rainContext.filter = `blur(${1.2 + weather.flood * 1.5}px)`;

  for (let index = 0; index < reflectionElements.length; index += 1) {
    const element = reflectionElements[index];
    const bounds = element.getBoundingClientRect();
    if (bounds.bottom >= surfaceY - 5) continue;

    const style = getComputedStyle(element);
    const ripple = Math.sin(time / 850 + index * 1.7) * (1.5 + weather.flood * 4);
    rainContext.save();
    rainContext.translate(0, surfaceY * 2);
    rainContext.scale(1, -1);
    rainContext.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    rainContext.fillStyle = index === 0
      ? `rgba(210, 16, 28, ${visibility})`
      : `rgba(216, 199, 190, ${visibility * 0.65})`;
    rainContext.fillText(element.textContent, bounds.left + ripple, bounds.top);
    rainContext.fillStyle = `rgba(111, 0, 10, ${visibility * 0.42})`;
    rainContext.fillText(element.textContent, bounds.left - ripple * 0.65, bounds.top + 3);
    rainContext.restore();
  }

  rainContext.restore();
}

function drawFlood(time) {
  if (weather.flood < 0.008) return;

  const maximumDepth = innerHeight * (0.34 + weather.extremeFlood * 0.2);
  const waterDepth = maximumDepth * weather.flood;
  const surfaceY = innerHeight - waterDepth;
  const wave = reducedMotion ? 0 : Math.sin(time / 1700) * (1.5 + weather.storm * 2.5);
  const floodGradient = rainContext.createLinearGradient(0, surfaceY, 0, innerHeight);
  floodGradient.addColorStop(0, `rgba(145, 0, 12, ${0.2 + weather.flood * 0.34})`);
  floodGradient.addColorStop(0.28, `rgba(73, 0, 7, ${0.5 + weather.flood * 0.24})`);
  floodGradient.addColorStop(1, `rgba(12, 0, 2, ${0.78 + weather.flood * 0.18})`);

  rainContext.beginPath();
  rainContext.moveTo(0, innerHeight);
  rainContext.lineTo(0, surfaceY);
  for (let x = 0; x <= innerWidth + 24; x += 24) {
    const ripple = Math.sin(x * 0.024 + time / 1450) * (2 + weather.flood * 4);
    rainContext.lineTo(x, surfaceY + ripple + wave);
  }
  rainContext.lineTo(innerWidth, innerHeight);
  rainContext.closePath();
  rainContext.fillStyle = floodGradient;
  rainContext.fill();

  drawPuddleReflections(time, surfaceY);

  rainContext.beginPath();
  rainContext.moveTo(0, surfaceY + wave);
  for (let x = 0; x <= innerWidth + 18; x += 18) {
    rainContext.lineTo(x, surfaceY + Math.sin(x * 0.024 + time / 1450) * (2 + weather.flood * 4) + wave);
  }
  rainContext.strokeStyle = `rgba(225, 25, 35, ${0.15 + weather.flood * 0.38})`;
  rainContext.lineWidth = 1.2;
  rainContext.stroke();
}

function updateWeather(time) {
  weather = weatherAt(Date.now());
  setRainPopulation(drops.length === 0);
  setCondensationPopulation(condensationDrops.length === 0);
  sunHaze.style.opacity = weather.sun.toFixed(3);
  fogLayer.style.opacity = weather.fog.toFixed(3);
  stormHaze.style.opacity = clamp(
    weather.rain * 0.2
      + weather.storm * 0.42
      + weather.extreme * 0.34
      + weather.finalWeekPressure * 0.1
      + weather.finalTwoDaysPressure * 0.08,
  ).toFixed(3);
  const drift = -8 + slowNoise(Date.now(), 8 * HOUR, 0x19ab) * 16;
  stormHaze.style.transform = `translate3d(${drift.toFixed(2)}%, 0, 0)`;
  lastWeatherUpdate = time;
}

function updateAftermathVisual(time) {
  const previewingSunrise = forcedWeather === "sunrise";
  if (time < deadline && !previewingSunrise) return;

  const elapsed = previewingSunrise ? time - pageStartedAt : time - deadline;
  const dawn = smoothstep(1800, 90_000, elapsed);
  const visibleSun = smoothstep(7000, 78_000, elapsed);
  document.body.classList.add("aftermath");
  aftermathDawn.style.opacity = dawn.toFixed(3);
  aftermathSun.style.opacity = visibleSun.toFixed(3);
  aftermathSun.style.transform = `translate(-50%, ${(-62 * dawn).toFixed(2)}vh)`;
}

function drawRain(time = 0) {
  const clockTime = Date.now();
  const nearDeadline = Math.abs(clockTime - deadline) < 2 * 60_000;
  const weatherRefreshRate = nearDeadline ? 500 : 10_000;
  if (time - lastWeatherUpdate > weatherRefreshRate) updateWeather(time);
  const elapsed = previousFrame ? Math.min(50, time - previousFrame) : 16.7;
  previousFrame = time;
  rainContext.clearRect(0, 0, innerWidth, innerHeight);
  rainContext.lineCap = "round";

  for (const drop of drops) {
    const gradient = rainContext.createLinearGradient(
      drop.x,
      drop.y,
      drop.x + drop.wind,
      drop.y + drop.length,
    );
    gradient.addColorStop(0, "rgba(120, 0, 8, 0)");
    gradient.addColorStop(1, `rgba(225, 8, 22, ${drop.alpha * (0.42 + weather.rain * 0.68)})`);

    rainContext.beginPath();
    rainContext.moveTo(drop.x, drop.y);
    rainContext.lineTo(drop.x + drop.wind, drop.y + drop.length);
    rainContext.strokeStyle = gradient;
    rainContext.lineWidth = drop.width;
    rainContext.stroke();

    drop.x += weather.wind * (0.45 + drop.width * 0.55);
    drop.y += drop.speed * (0.72 + weather.rain * 0.46);

    if (drop.y > innerHeight) {
      createSplash(drop);
      Object.assign(drop, createDrop());
    }
  }

  splashes = splashes.filter((splash) => splash.life > 0);
  for (const splash of splashes) {
    rainContext.beginPath();
    rainContext.ellipse(
      splash.x,
      splash.y,
      splash.size * (1.4 - splash.life),
      splash.size * 0.24,
      0,
      0,
      Math.PI * 2,
    );
    rainContext.strokeStyle = `rgba(210, 5, 18, ${splash.life * 0.55})`;
    rainContext.lineWidth = 1;
    rainContext.stroke();
    splash.life -= 0.08;
  }

  drawFlood(time);
  const lightning = lightningAt(clockTime);
  drawLightning(
    lightning.seed,
    lightning.intensity,
    lightning.extreme,
    lightning.aggression,
  );
  updatePowerFlicker(lightning, time);
  lightningFlash.style.opacity = (
    lightning.intensity * (
      lightning.extreme ? 0.92 : 0.64 + lightning.aggression * 0.18
    )
  ).toFixed(3);
  drawCondensation(time, reducedMotion ? 0 : elapsed);
  updateAftermathVisual(clockTime);

  requestAnimationFrame(drawRain);
}

addEventListener("resize", resizeRain);
updateWeather(0);
resizeRain();
drawRain();

const display = {
  days: document.querySelector("#days"),
  hours: document.querySelector("#hours"),
  minutes: document.querySelector("#minutes"),
  seconds: document.querySelector("#seconds"),
  status: document.querySelector("#deadline-status"),
};

const pad = (value) => String(value).padStart(2, "0");

function updateCountdown() {
  const remaining = Math.max(0, deadline - Date.now());
  const totalSeconds = Math.floor(remaining / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);

  display.days.textContent = pad(days);
  display.hours.textContent = pad(hours);
  display.minutes.textContent = pad(Math.floor((totalSeconds % 3_600) / 60));
  display.seconds.textContent = pad(totalSeconds % 60);

  if (remaining === 0) {
    display.status.textContent = "Deadline reached";
    display.status.classList.add("reached");
    document.title = "Deadline reached — ICLR 2027";
  } else {
    document.title = `T-${days}d ${pad(hours)}h — ICLR 2027`;
  }
}

updateCountdown();
setInterval(updateCountdown, 1000);
