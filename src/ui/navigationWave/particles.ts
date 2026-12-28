export function particleCount(width: number, height: number) {
  // 100% — один фрагмент на 120 CSS-пикселей площади.
  const density = width < 768 ? 0.6 : 1;
  return Math.min(6_000, Math.round((width * height * density) / 120));
}

export function createParticles(width: number, height: number, ox: number, oy: number) {
  const radius = Math.hypot(Math.max(ox, width - ox), Math.max(oy, height - oy));
  const particles = [];
  const count = particleCount(width, height);
  for (let i = 0; i < count; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const distance = Math.hypot(x - ox, y - oy) / radius;
    // Середина фронта CSS-маски проходит расстояние 0…1 за 11…73% времени.
    const born = 0.025 + 0.62 * distance + 0.09 * Math.random();
    const angle = Math.atan2(y - oy, x - ox) + Math.random() - 0.5;
    const travel = 24 + Math.random() * 84;
    const chip = Math.random() < 0.28;
    particles.push({
      x, y, born, chip,
      life: Math.min(1 - born, 0.16 + Math.random() * 0.29),
      size: chip ? 4 + Math.random() * 9 : 0.75 + Math.random() ** 2 * 3.6,
      dx: Math.cos(angle) * travel,
      dy: Math.sin(angle) * travel - 15,
      curl: (Math.random() - 0.5) * 22,
    });
  }
  return particles;
}

// Текстура крупных осколков — только уже загруженные обложки в окне.
// Не копируем DOM, не запрашиваем картинки повторно и не читаем пиксели с чужих доменов.
function coverTexture(width: number, height: number) {
  const texture = document.createElement("canvas");
  texture.width = Math.ceil(width / 2);
  texture.height = Math.ceil(height / 2);
  const ctx = texture.getContext("2d");
  if (!ctx) return null;
  for (const image of document.querySelectorAll<HTMLImageElement>("main img")) {
    if (!image.complete || !image.naturalWidth || image.closest("header, nav")) continue;
    const rect = image.getBoundingClientRect();
    if (rect.width < 36 || rect.height < 36 || rect.bottom <= 0 || rect.top >= height ||
        rect.right <= 0 || rect.left >= width) continue;
    ctx.drawImage(image, rect.x / 2, rect.y / 2, rect.width / 2, rect.height / 2);
  }
  return texture;
}

export function prepareDust(canvas: HTMLCanvasElement, ox: number, oy: number) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const scale = Math.min(window.devicePixelRatio || 1, 2, 1600 / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const texture = coverTexture(width, height);
  const particles = createParticles(width, height, ox, oy);
  const theme = getComputedStyle(document.documentElement);
  const colors = [
    theme.getPropertyValue("--theme-text").trim() || "#ffffff",
    theme.getPropertyValue("--theme-text-muted").trim() || "#94a3b8",
    theme.getPropertyValue("--theme-accent-primary").trim() || "#c1fffe",
  ];
  return (t: number) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const age = (t - p.born) / p.life;
      if (age <= 0 || age >= 1) continue;
      const distance = age * (2 - age);
      const x = (p.x + p.dx * distance + p.curl * Math.sin(5 * age)) * scale;
      const y = (p.y + p.dy * distance) * scale;
      const size = p.size * (1 - 0.77 * age) * scale;
      ctx.globalAlpha = Math.min(1, age * 9) * (1 - age * age) * 0.8;
      if (p.chip && texture) {
        ctx.drawImage(texture, p.x / 2, p.y / 2, p.size / 2, p.size / 2,
          x, y, size, size * (1 - age * 0.6));
      } else {
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(x, y, size, size * 0.75);
      }
    }
  };
}
