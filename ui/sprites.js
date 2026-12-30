// Original Nibble sprites. Coordinates are in 64×64 pixel cells.
// The tail sits on its own layer so it can move independently of the body.
'use strict';
const Sprites = (() => {
  const ink = '#412832',
    cream = '#fff7e5',
    blush = '#ff968b';
  const coats = {
    Ginger: ['#ffac55', '#e87a38', '#bc5731', '#ffd487'],
    Snow: ['#fff8ef', '#f3d6c6', '#c6937d', '#ffffff'],
    Cocoa: ['#bc7a59', '#935644', '#713e37', '#e7a670'],
    Storm: ['#7b839e', '#555871', '#404254', '#adb9cc'],
    Honey: ['#f6cc68', '#dba449', '#a26337', '#ffe692'],
    Lilac: ['#c1a3f3', '#a57dd7', '#8257ab', '#e7caff'],
  };
  function pixels(canvas) {
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, canvas.width, canvas.height);
    function box(x, y, w, h, color) {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    }
    function disc(x, y, w, h, color) {
      for (let i = -h; i <= h; i++) {
        const dx = Math.round(w * Math.sqrt(1 - (i / (h + 0.2)) ** 2));
        box(x - dx, y + i, dx * 2 + 1, 1, color);
      }
    }
    // Run-length rows, mirrored around the middle of the face.
    function rows(x, y, runs, color) {
      for (const [w, h] of runs) {
        box(x - w, y, 2 * w + 1, h, color);
        y += h;
      }
    }
    return { box, disc, rows };
  }
  function tail(canvas, pet) {
    const { disc } = pixels(canvas);
    const [fur, shade] = coats[pet.coat];
    const spine =
      pet.species !== 'Cat'
        ? [[49, 49]]
        : [
            [45, 51],
            [51, 50],
            [54, 48],
            [55, 45],
            [55, 41],
            [53, 38],
            [51, 37],
          ];
    const r = pet.species !== 'Cat' ? 6 : 4;
    for (const [x, y] of spine) disc(x, y, r + 2, r + 2, ink);
    spine.forEach(([x, y], i) =>
      disc(x, y, r, r, i === 6 || pet.species === 'Bunny' ? cream : i === 4 || i === 2 ? shade : fur),
    );
  }
  function body(canvas, pet, face = 'idle', belly = 0) {
    const { disc, box, rows } = pixels(canvas);
    const [fur, shade, mark, light] = coats[pet.coat];
    const cat = pet.species === 'Cat',
      bunny = pet.species === 'Bunny';
    // Round belly with tucked paws.
    disc(30, 45, 17 + belly, 13, ink);
    disc(30, 45, 15 + belly, 11, shade);
    disc(30, 44, 15 + belly, 10, fur);
    disc(30, 48, 10 + belly, 7, cream);
    for (const s of [-1, 1]) {
      const x = 30 + s * 9;
      disc(x, 55, 6, 4, ink);
      disc(x, 55, 4, 2, cream);
      box(x + s * 2 - 1, 55, 1, 3, '#ebc6b1');
      const arm = 30 + s * (12 + belly);
      box(arm - 1, 46, 2, 5, shade);
    }

    for (const s of [-1, 1]) {
      const ear = 30 + 13 * s;
      if (cat) {
        rows(
          ear,
          10,
          [
            [3, 1],
            [4, 1],
            [5, 1],
            [6, 2],
            [7, 3],
            [8, 12],
          ],
          ink,
        );
        rows(
          ear,
          12,
          [
            [3, 1],
            [4, 1],
            [5, 2],
            [6, 3],
            [7, 9],
          ],
          fur,
        );
        rows(
          ear,
          15,
          [
            [1, 2],
            [2, 2],
            [3, 2],
            [4, 7],
          ],
          '#e87a72',
        );
        box(ear - 1, 18, 3, 5, '#ffafa0');
      } else if (bunny) {
        disc(ear - s * 3, 14, 6, 13, ink);
        disc(ear - s * 3, 14, 4, 11, fur);
        disc(ear - s * 3, 15, 2, 8, blush);
      } else {
        disc(ear + s, 19, 8, 8, ink);
        disc(ear + s, 19, 6, 6, fur);
        disc(ear + s, 19, 4, 4, shade);
      }
    }
    // The cheeks puff out after a snack.
    rows(
      30,
      16,
      [
        [10, 2],
        [14, 2],
        [17, 2],
        [19, 2],
        [21, 3],
        [22 + belly, 3],
        [23 + belly, 7],
        [22 + belly, 3],
        [20, 2],
        [18, 2],
        [14, 2],
        [9, 1],
      ],
      ink,
    );
    rows(
      30,
      18,
      [
        [10, 1],
        [14, 2],
        [16, 2],
        [18, 2],
        [20, 3],
        [21 + belly, 3],
        [21 + belly, 5],
        [20 + belly, 3],
        [18, 2],
        [16, 2],
        [12, 1],
        [9, 1],
      ],
      shade,
    );
    rows(
      30,
      18,
      [
        [10, 1],
        [14, 2],
        [16, 2],
        [18, 2],
        [20, 3],
        [21 + belly, 3],
        [21 + belly, 5],
        [19 + belly, 2],
        [17, 2],
        [14, 2],
        [10, 1],
      ],
      fur,
    );
    if (cat) {
      // Join the ear bases and paint tabby markings.
      for (const s of [-1, 1]) {
        box(30 + s * 14 - 4, 21, 9, 6, fur);
        box(30 + s * 18 - 1, 21, 2, 4, blush);
        box(30 + s * 19 - 2, 29, 5, 2, shade);
        box(30 + s * 19 - 1, 31, 3, 1, shade);
        box(30 + s * 19 - 2, 34, 4, 2, shade);
        box(30 + s * 6 - 1, 18, 3, 4, shade);
        box(30 + s * 6 - 1, 22, 2, 1, shade);
      }
      box(28, 18, 5, 5, shade);
      box(29, 23, 3, 2, shade);
    } else if (!bunny) {
      box(19, 24, 4, 2, light);
      box(38, 24, 4, 2, light);
    } else {
      disc(30, 23, 3, 3, light);
    }
    rows(
      30,
      31,
      [
        [3, 1],
        [5, 2],
        [7, 2],
        [10, 2],
        [14, 1],
        [17, 2],
        [15, 2],
        [12, 2],
        [9, 1],
      ],
      cream,
    );
    for (const s of [-1, 1]) {
      if (cat) {
        box(28 + s * (23 + belly), 34, 7, 1, ink);
        box(28 + s * (23 + belly), 38, 5, 1, ink);
        box(29 + s * (26 + belly), 39, 3, 1, ink);
      }
      const eye = 30 + s * 9;
      const cheek = 30 + s * (14 + belly);
      box(cheek - 3, 34, 7, 2, blush);
      box(cheek - 2, 36, 5, 1, blush);
      if (face === 'happy' || face === 'chew') {
        box(eye - 2, 30, 5, 2, ink);
        box(eye - 3, 31, 2, 2, ink);
        box(eye + 2, 31, 2, 2, ink);
      } else if (face === 'sleep' || face === 'blink') {
        box(eye - 2, 32, 5, 2, ink);
        box(eye - 3, 31, 2, 2, ink);
        box(eye + 2, 31, 2, 2, ink);
      } else {
        box(eye - 2, 28, 5, 6, ink);
        box(eye - 1, 27, 3, 8, ink);
        box(eye - 1, 28, 2, 2, '#fff');
        box(eye, 32, 1, 1, '#bc8278');
      }
    }
    if (cat || bunny) {
      box(29, 33, 3, 1, ink);
      box(30, 34, 1, 2, ink);
    } else {
      box(28, 33, 5, 2, ink);
      box(29, 35, 3, 1, ink);
    }
    if (face === 'hungry' || face === 'chew') {
      disc(30, 38, 4, face === 'hungry' ? 4 : 2, ink);
      box(28, face === 'hungry' ? 39 : 38, 5, 2, '#ff8891');
    } else if (face === 'sleep') {
      box(29, 37, 3, 2, ink);
    } else {
      box(29, 35, 3, 2, ink);
      box(26, 37, 3, 1, ink);
      box(32, 37, 3, 1, ink);
      box(25, 36, 1, 1, ink);
      box(35, 36, 1, 1, ink);
    }
    switch (pet.wear) {
      case 'Bell':
        box(19, 45, 23, 3, ink);
        box(21, 45, 19, 2, '#ed5351');
        disc(30, 49, 4, 4, ink);
        disc(30, 49, 3, 3, '#ffbc28');
        box(28, 47, 3, 2, '#ffea81');
        box(30, 50, 1, 3, ink);
        break;
      case 'Scarf':
        box(35, 46, 7, 10, ink);
        box(36, 46, 5, 9, '#488bcc');
        box(36, 52, 5, 2, '#8de2f7');
        box(17, 44, 27, 5, ink);
        box(19, 45, 23, 3, '#5fbbeb');
        break;
      case 'Bow':
        for (const x of [36, 45]) {
          disc(x, 20, 5, 5, ink);
          disc(x, 20, 4, 4, '#ff7393');
          box(x - 2, 17, 3, 2, '#ffb0af');
        }
        disc(40, 20, 3, 3, ink);
        disc(40, 20, 2, 2, '#ffc4bf');
        break;
      case 'Sprout':
        box(29, 11, 3, 7, ink);
        disc(25, 10, 6, 4, ink);
        disc(25, 10, 4, 2, '#a4dc52');
        disc(35, 7, 6, 5, ink);
        disc(35, 7, 4, 3, '#7fd64e');
        break;
      case 'Crown':
        box(20, 10, 21, 9, ink);
        for (const x of [20, 28, 36]) box(x, 6, 5, 7, ink);
        for (const x of [22, 30, 38]) box(x - 1, 8, 3, 5, '#ffd356');
        box(22, 12, 17, 5, '#ffe97d');
        box(22, 15, 17, 2, '#ffad39');
        box(29, 13, 3, 3, '#f75c67');
        break;
    }
  }
  return { body, tail, coats };
})();
