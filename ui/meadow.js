// Paint the static world only when the canvas changes size or the sky changes.
// One integer unit is a landscape pixel. Clouds and butterflies live in the DOM.
'use strict';
const Meadow = (() => {
  function paint(canvas, sunset) {
    const height = 250;
    const width = Math.round((height * canvas.clientWidth) / canvas.clientHeight);
    if (!Number.isFinite(width) || width < 1) return;
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext('2d');
    let seed = 186;
    const random = (n) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 4294967296) * n);
    };
    function box(x, y, w, h, color) {
      c.fillStyle = color;
      c.fillRect(Math.round(x), Math.round(y), w, h);
    }
    function oval(x, y, rx, ry, color) {
      for (let i = -ry; i <= ry; i++) {
        const dx = Math.round(rx * Math.sqrt(1 - (i / (ry + 0.25)) ** 2));
        box(x - dx, y + i, dx * 2 + 1, 1, color);
      }
    }
    function gradient(y, h, a, b) {
      const g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      box(0, y, width, h, g);
    }
    gradient(0, 130, sunset ? '#ff9f8c' : '#7ac7fa', sunset ? '#fff1ad' : '#e3faff');
    const sun = width * 0.813;
    oval(sun, 43, 32, 32, '#fffece20');
    oval(sun, 43, 26, 26, '#ffffd442');
    oval(sun, 43, 19, 19, '#fffcc9');
    oval(sun, 44, 17, 17, '#ffdf74');
    oval(sun, 42, 17, 16, '#fff297');

    function cloud(x, y, s) {
      const base = sunset ? '#ffe5c6' : '#e5f8ff';
      const top = sunset ? '#fff6d9' : '#fffef3';
      for (const [dx, r] of [
        [-30, 6],
        [-21, 10],
        [-5, 19],
        [13, 13],
        [24, 8],
        [34, 4],
      ]) {
        const radius = Math.max(2, Math.round(r * s));
        oval(x + dx * s, y - radius * 0.7, radius, radius, base);
        oval(x + dx * s, y - radius * 0.7 - 2, radius, radius, top);
      }
      box(x - 40 * s, y - 2, Math.floor(82 * s), 3, top);
      box(x - 43 * s, y + 1, Math.floor(88 * s), 2, base);
      box(x + 48 * s, y + 1, Math.floor(8 * s), 2, top);
      box(x - 17 * s, y + 7, Math.floor(52 * s), 1, top);
    }
    cloud(width * 0.03, 52, 1.65);
    cloud(width * 0.32, 33, 0.56);
    cloud(width * 0.63, 74, 1);
    cloud(width * 0.97, 60, 1.25);
    for (let x = -15; x < width + 15; x += 22 + random(34))
      cloud(x, 111 + random(19), 0.56 + random(6) / 10);

    // Layered hills and a hazy, uneven tree line.
    function ridge(base, amp, freq, color, front) {
      for (let x = 0; x < width; x++) {
        const y = Math.round(base + amp * Math.sin(x / freq) + 3 * Math.cos(x / 14));
        box(x, y, 1, 155 - y, color);
        if (x % 4 === 0 && front) {
          const h = random(14) + 3;
          for (let t = 0; t < h; t++)
            box(x - Math.floor(t / 5), y - h + t, Math.floor(t / 5) * 2 + 1, 2, color);
        }
      }
    }
    ridge(110, 12, 44, sunset ? '#d6a7ae' : '#93cedf', false);
    ridge(124, 10, 38, sunset ? '#bb96a0' : '#77beaf', true);
    ridge(138, 7, 29, sunset ? '#848b87' : '#60ab92', true);
    const grass = sunset ? ['#ffdc79', '#dbb660', '#bf9f58'] : ['#cbec76', '#abdf69', '#88cb61'];
    gradient(149, 101, grass[0], grass[2]);
    for (let i = 0; i < 160; i++) {
      box(
        random(width),
        150 + random(62),
        random(25) + 2,
        random(2) + 1,
        random(2) ? '#fffc9f5c' : '#7cbe5033',
      );
    }
    const leaves = sunset
      ? ['#60756b', '#85935c', '#bcab59', '#edc45b']
      : ['#438775', '#69b85b', '#9cda59', '#c7eb65'];
    function shrub(x, y, size) {
      oval(x, y, size, size, leaves[0]);
      oval(x, y - size * 0.18, size - 1, size - 1, leaves[1]);
      for (let i = 0; i < 10; i++) {
        const r = random(4) + 3;
        const dx = random(size * 2) - size;
        const dy = Math.sqrt(Math.max(0, size * size - dx * dx));
        oval(x + dx * 0.8, y - dy * 0.84, r, r, leaves[2]);
        box(x + dx * 0.8 - 2, y - dy * 0.84 - r, 3, 2, leaves[3]);
      }
      for (let i = 0; i < size; i++) {
        box(
          x + random(size * 2) - size,
          y + random(size) - size,
          random(3) + 1,
          2,
          random(2) ? leaves[1] : leaves[2],
        );
      }
    }
    for (let x = -6; x < width + 24; x += 10 + random(13)) {
      const size = Math.floor(7 + random(6) + 22 * Math.abs(x / width - 0.5) ** 1.3);
      shrub(x, 154 - size * 0.56, size);
    }
    // Split-rail fence on the far side of the clearing.
    function fence(x, posts) {
      for (const y of [140, 151]) {
        box(x, y, posts * 26, 6, '#956044');
        box(x, y, posts * 26, 4, '#de925b');
        box(x, y, posts * 26, 1, '#ffcb7d');
      }
      for (let i = x; i <= x + posts * 26; i += 26) {
        box(i - 4, 135, 9, 27, '#8c583f');
        box(i - 3, 133, 7, 26, '#bd774a');
        box(i - 3, 134, 5, 25, '#efab69');
        box(i - 2, 133, 5, 2, '#ffde91');
        for (const y of [141, 152]) box(i - 1, y, 2, 2, '#945e4a');
        box(i - 6, 161, 14, 2, '#7fbb52');
      }
    }
    fence(-8, Math.floor((width * 0.27) / 26));
    fence(width - 26 * Math.floor((width * 0.26) / 26), Math.floor((width * 0.26) / 26) + 1);
    for (const x of [0, width]) {
      shrub(x, 140, 38);
      shrub(x + (x ? -1 : 1) * 20, 161, 19);
      shrub(x + (x ? -1 : 1) * 44, 164, 10);
    }
    for (let i = 0; i < width * 1.23; i++) {
      const x = random(width),
        y = 160 + random(91);
      const color = random(3) ? '#639e444d' : '#fff49f87';
      box(x, y, random(5) + 1, 1, color);
      if (i % 3 === 0) {
        box(x + 1, y - 2, 1, 2, color);
        box(x + 3, y - 1, 1, 1, color);
      }
    }
    function flower(x, y, s, hue) {
      box(x, y, 1, s * 4, '#4b9e52');
      box(x - 2 * s, y + 2 * s, s * 2, s, '#5da64e');
      box(x + 1, y + s, 2 * s, s, '#5da64e');
      box(x - 2 * s, y - s, s * 4 + 1, s * 2 + 1, hue);
      box(x - s, y - 2 * s, s * 2 + 1, s * 4 + 1, hue);
      box(x - s + 1, y - s + 1, 2 * s - 1, 2 * s - 1, '#ffab29');
    }
    for (let i = 0; i < Math.floor(width / 6); i++) {
      const x = random(width),
        y = random(80) + 166;
      if (Math.abs(x - width / 2) < width * 0.2 && y < 225) continue;
      const tone = ['#fff8df', '#fffde8', '#ff9269', '#ffdb4e'][random(4)];
      if (i % 3 === 0) flower(x, y, 1, tone);
      else box(x, y, 2, 2, tone);
    }
    for (const [x, y] of [
      [0.025, 224],
      [0.188, 204],
      [0.26, 235],
      [0.72, 211],
      [0.88, 229],
      [0.956, 187],
    ]) {
      flower(width * x, y, 2, '#fffbe1');
      flower(width * x + 9, y + 6, 1, '#fffef5');
      flower(width * x - 8, y + 9, 1, '#ffb457');
    }
    for (const x of [0, width]) {
      for (let i = 0; i < 6; i++) shrub(x + (x ? -1 : 1) * i * 13, 241 + i * 5, 20 - random(8));
    }
  }
  return { paint };
})();
