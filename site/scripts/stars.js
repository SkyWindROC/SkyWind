export function createStarfield(canvas, getPreferences, darkMedia, motionMedia) {
  const context = canvas.getContext('2d', {alpha: true});
  if (!context) return () => {};

  let stars = [];
  let viewportWidth = 0;
  let viewportHeight = 0;
  let scale = 1;
  let frame = 0;
  let last = 0;
  let lastTick = 0;
  let nextDraw = 0;
  let moving = false;
  let phase = 0;
  let meteor = null;
  let meteorAt = 0;
  let energy = 0;
  let dark = true;
  let stride = 0;
  let warmup = 0;

  function draw(now = performance.now(), delta = 0) {
    const prefs = getPreferences();
    phase += delta * prefs.speed * .01;
    context.clearRect(0, 0, viewportWidth, viewportHeight);
    context.fillStyle = dark ? '#c6d9ff' : '#304e9c';
    for (let bucket = 0; bucket < 3; bucket++) {
      context.globalAlpha = (dark ? .29 : .23) + bucket * .19;
      context.beginPath();
      for (let i = bucket; i < stars.length; i += 3) {
        const star = stars[i];
        const x = (star.x * viewportWidth + phase * star.drift) % viewportWidth;
        const y = (star.y * viewportHeight + phase * star.drift * .26) % viewportHeight;
        context.rect(x, y, star.size, star.size);
      }
      context.fill();
    }
    context.globalAlpha = 1;

    if (!prefs.meteors || !moving) return;
    if (!meteor && now >= meteorAt) {
      meteor = {x: viewportWidth * (.45 + Math.random() * .5), y: viewportHeight * Math.random() * .4, start: now};
      meteorAt = now + 6500 + Math.random() * 6500;
    }
    if (!meteor) return;
    const lifetime = now - meteor.start;
    if (lifetime > 850) {
      meteor = null;
      return;
    }
    const x = meteor.x - lifetime * .37;
    const y = meteor.y + lifetime * .18;
    const trail = context.createLinearGradient(x + 95, y - 46, x, y);
    trail.addColorStop(0, dark ? '#a7d6ff00' : '#3655a200');
    trail.addColorStop(1, dark ? '#d9edff' : '#3655a2');
    context.strokeStyle = trail;
    context.globalAlpha = Math.sin(Math.PI * lifetime / 850) * .75;
    context.lineWidth = 1.1;
    context.beginPath();
    context.moveTo(x + 95, y - 46);
    context.lineTo(x, y);
    context.stroke();
    context.globalAlpha = 1;
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const tickElapsed = now - lastTick;
    lastTick = now;
    const mode = getPreferences().performance;
    if (mode === 'auto' && ++warmup > 8) {
      energy = energy * .96 + Math.min(tickElapsed, 60) * .04;
      if (warmup === 75) stride = energy > 23 ? 1000 / 30 : 0;
    }
    const interval = {smooth: 1000 / 60, balanced: 1000 / 30, low: 50, auto: stride || 1000 / 60}[mode];
    if (now + 1 < nextDraw) return;
    nextDraw = Math.max(nextDraw + interval, now);
    const elapsed = now - last;
    last = now;
    draw(now, Math.min(elapsed, 80));
  }

  function refresh() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (document.hidden) return;

    const prefs = getPreferences();
    const quality = {auto: 1.5, smooth: 2, balanced: 1.25, low: 1}[prefs.performance];
    const nextScale = Math.min(devicePixelRatio || 1, quality);
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (width !== viewportWidth || height !== viewportHeight || scale !== nextScale) {
      viewportWidth = width;
      viewportHeight = height;
      scale = nextScale;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
    }
    if (stars.length !== prefs.particles) {
      stars = Array.from({length: prefs.particles}, () => ({
        x: Math.random(), y: Math.random(), size: .6 + Math.random() * 1.15,
        drift: .012 + Math.random() * .036,
      }));
    }
    dark = prefs.theme === 'midnight' || (prefs.theme === 'system' && darkMedia.matches);
    moving = prefs.animation && prefs.motion !== 'reduced' && !motionMedia.matches;
    canvas.hidden = !prefs.animation;
    meteor = null;
    meteorAt = performance.now() + 6500;
    draw();
    last = performance.now();
    lastTick = nextDraw = last;
    if (moving && (prefs.particles > 0 || prefs.meteors)) frame = requestAnimationFrame(tick);
  }

  window.addEventListener('resize', refresh, {passive: true});
  document.addEventListener('visibilitychange', refresh);
  return refresh;
}

