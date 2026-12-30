// Original Nibble sprites. Coordinates are in 64×64 pixel cells.
// The tail sits on its own layer so it can move independently of the body.
'use strict';
const Sprites = (() => {
  const ink = '#412832',
    cream = '#fff7e5',
    blush = '#ff968b',
    charcoal = '#56516a',
    gold = '#ffae39';
  const coats = {
    Ginger: ['#ffac55', '#e87a38', '#bc5731', '#ffd487'],
    Snow: ['#fff8ef', '#f3d6c6', '#c6937d', '#ffffff'],
    Cocoa: ['#bc7a59', '#935644', '#713e37', '#e7a670'],
    Storm: ['#7b839e', '#555871', '#404254', '#adb9cc'],
    Honey: ['#f6cc68', '#dba449', '#a26337', '#ffe692'],
    Lilac: ['#c1a3f3', '#a57dd7', '#8257ab', '#e7caff'],
    Mint: ['#88d995', '#49b58a', '#27827a', '#c3f694'],
    Rose: ['#ff9daf', '#e86788', '#af4467', '#ffcfcc'],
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
    const { disc, rows, box } = pixels(canvas);
    const [fur, shade, mark] = coats[pet.coat];
    if (pet.species === 'Frog') return;
    if (pet.species === 'Penguin') {
      // A waving flipper takes the place of a wagging tail.
      disc(47, 47, 7, 6, ink);
      disc(47, 46, 5, 4, shade);
      return;
    }
    if (pet.species === 'Fox') {
      // A brush with a white tip and stepped edges.
      disc(48, 47, 12, 10, ink);
      rows(54, 26, [[2, 2], [4, 2], [6, 4], [7, 6], [8, 8], [6, 4], [4, 3]], ink);
      disc(48, 47, 10, 8, shade);
      rows(54, 32, [[4, 2], [5, 4], [6, 8], [4, 4], [2, 2]], fur);
      rows(54, 28, [[2, 2], [4, 4], [5, 4]], cream);
      box(55, 38, 5, 2, cream);
      box(58, 40, 2, 2, cream);
      return;
    }
    if (pet.species === 'Puppy') {
      disc(48, 47, 11, 10, ink);
      disc(48, 47, 9, 8, fur);
      disc(49, 44, 6, 5, cream);
      disc(47, 46, 5, 4, mark);
      disc(47, 47, 3, 2, fur);
      return;
    }
    if (pet.species === 'Panda') {
      disc(47, 50, 6, 6, ink);
      disc(47, 50, 4, 4, charcoal);
      return;
    }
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
  function torso({ disc, box }, species, [fur, shade, mark], belly) {
    const panda = species === 'Panda';
    const penguin = species === 'Penguin';
    const frog = species === 'Frog';
    if (penguin) {
      disc(13, 47, 7, 6, ink);
      disc(13, 46, 5, 4, shade);
    }
    if (frog) {
      for (const x of [13, 47]) {
        disc(x, 49, 7, 7, ink);
        disc(x, 49, 5, 5, shade);
      }
    }
    // Round belly with tucked paws.
    disc(30, 45, 17 + belly, 13, ink);
    disc(30, 45, 15 + belly, 11, panda ? ink : shade);
    disc(30, 44, 15 + belly, 10, panda ? charcoal : fur);
    disc(30, 48, 10 + belly, 7, cream);
    let toes = cream, crease = '#ebc6b1';
    if (penguin) {
      toes = gold;
      crease = '#e17536';
    } else if (frog) {
      toes = fur;
      crease = mark;
    } else if (panda || species === 'Fox') {
      toes = charcoal;
      crease = ink;
    }
    for (const s of [-1, 1]) {
      const x = 30 + s * 9;
      disc(x, 55, penguin ? 7 : 6, 4, ink);
      disc(x, 55, penguin ? 5 : 4, 2, toes);
      box(x + s * 2 - 1, 55, 1, 3, crease);
      const arm = 30 + s * (12 + belly);
      box(arm - 1, 46, 2, 5, panda ? ink : shade);
    }
  }
  function ears({ disc, box, rows }, species, [fur, shade, mark]) {
    if (species === 'Penguin' || species === 'Frog' || species === 'Puppy') return;
    for (const s of [-1, 1]) {
      const ear = 30 + 13 * s;
      if (species === 'Cat') {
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
      } else if (species === 'Bunny') {
        disc(ear - s * 3, 14, 6, 13, ink);
        disc(ear - s * 3, 14, 4, 11, fur);
        disc(ear - s * 3, 15, 2, 8, blush);
      } else if (species === 'Fox') {
        const tip = ear + s * 4;
        rows(tip, 5, [[2, 2], [3, 2], [4, 2], [5, 4], [6, 12]], ink);
        rows(tip - s * 3, 11, [[4, 2], [6, 3], [8, 11]], ink);
        rows(tip - s * 2, 10, [[2, 2], [4, 3], [6, 9]], mark);
        rows(tip - s * 2, 13, [[2, 3], [4, 7]], cream);
      } else if (species === 'Panda') {
        disc(ear + s * 2, 17, 8, 8, ink);
        disc(ear + s * 2, 17, 6, 6, charcoal);
        disc(ear + s * 2, 18, 3, 3, '#ba8290');
      } else {
        disc(ear + s, 19, 8, 8, ink);
        disc(ear + s, 19, 6, 6, fur);
        disc(ear + s, 19, 4, 4, shade);
      }
    }
  }
  function faceShape({ rows }, [fur, shade], belly) {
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
  }
  function markings({ box, disc, rows }, species, [fur, shade, mark, light], belly) {
    if (species === 'Cat') {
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
    } else if (species === 'Puppy') {
      // Long floppy ears frame the face. A single patch sits under one eye.
      for (const s of [-1, 1]) {
        const x = 30 + s * 20;
        disc(x, 21, 7, 8, ink);
        disc(x + s * 2, 28, 6, 10, ink);
        disc(x, 21, 5, 6, mark);
        disc(x + s * 2, 28, 4, 8, mark);
        box(x - 1, 17, 4, 2, shade);
        box(x - 2 + 3 * s, 19, 2, 3, shade);
      }
      disc(21, 29, 6, 7, shade);
      box(37, 24, 4, 2, cream);
    } else if (species === 'Fox') {
      for (const s of [-1, 1]) {
        const x = 30 + s * (22 + belly);
        rows(x, 28, [[4, 3], [3, 2], [2, 1], [3, 3], [1, 2]], ink);
        rows(x - 3 * s, 30, [[5, 1], [4, 2], [3, 2], [4, 2], [2, 2]], cream);
        disc(30 + 12 * s, 37, 7, 3, cream);
        box(28 + s * 9, 23, 4, 2, cream);
      }
    } else if (species === 'Panda') {
      for (const s of [-1, 1]) {
        disc(30 + 9 * s, 29, 6, 5, '#696079');
        disc(30 + 11 * s, 32, 6, 5, '#696079');
      }
    } else if (species === 'Penguin') {
      for (const x of [22, 38]) disc(x, 32, 10, 10, cream);
      box(26, 36, 9, 5, cream);
      box(26, 19, 8, 2, light);
    } else if (species === 'Frog') {
      for (const s of [-1, 1]) {
        const x = 30 + s * 13;
        disc(x, 22, 10, 10, ink);
        disc(x, 22, 8, 8, fur);
        box(x - 7, 24, 15, 9, fur);
        disc(x, 23, 6, 6, cream);
        box(29 + 3 * s, 30, 2, 2, mark);
      }
    } else if (species === 'Bear') {
      box(19, 24, 4, 2, light);
      box(38, 24, 4, 2, light);
    } else {
      disc(30, 23, 3, 3, light);
    }
  }
  function muzzle({ rows }) {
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
  }
  function eyes({ box }, species, face, belly) {
    for (const s of [-1, 1]) {
      if (species === 'Cat') {
        box(28 + s * (23 + belly), 34, 7, 1, ink);
        box(28 + s * (23 + belly), 38, 5, 1, ink);
        box(29 + s * (26 + belly), 39, 3, 1, ink);
      }
      const frog = species === 'Frog';
      const eye = 30 + s * (frog ? 13 : 9);
      const y = frog ? 23 : 31;
      const cheek = 30 + s * (14 + belly);
      box(cheek - 3, 34, 7, 2, blush);
      box(cheek - 2, 36, 5, 1, blush);
      if (face === 'happy' || face === 'chew') {
        box(eye - 2, y - 1, 5, 2, ink);
        box(eye - 3, y, 2, 2, ink);
        box(eye + 2, y, 2, 2, ink);
      } else if (face === 'sleep' || face === 'blink') {
        box(eye - 2, y + 1, 5, 2, ink);
        box(eye - 3, y, 2, 2, ink);
        box(eye + 2, y, 2, 2, ink);
      } else {
        box(eye - 2, y - 3, 5, 6, ink);
        box(eye - 1, y - 4, 3, 8, ink);
        box(eye - 1, y - 3, 2, 2, '#fff');
        box(eye, y + 1, 1, 1, '#bc8278');
      }
    }
  }
  function mouth({ box, disc, rows }, species, face) {
    const penguin = species === 'Penguin';
    if (penguin) {
      rows(30, 32, [[3, 1], [5, 5], [3, 2], [1, 1]], ink);
      rows(30, 34, [[3, 3], [1, 1]], gold);
    } else if (species === 'Cat' || species === 'Bunny') {
      box(29, 33, 3, 1, ink);
      box(30, 34, 1, 2, ink);
    } else if (species !== 'Frog') {
      box(28, 33, 5, 2, ink);
      box(29, 35, 3, 1, ink);
    }
    if (face === 'hungry' || face === 'chew') {
      disc(30, 38, 4, face === 'hungry' ? 4 : 2, ink);
      box(28, face === 'hungry' ? 39 : 38, 5, 2, '#ff8891');
    } else if (penguin) {
      box(27, 36, 7, 1, '#d56a30');
    } else if (face === 'sleep') {
      box(29, 37, 3, 2, ink);
    } else if (species === 'Frog') {
      box(23, 37, 15, 2, ink);
      box(21, 35, 3, 2, ink);
      box(37, 35, 3, 2, ink);
    } else if (species === 'Puppy') {
      rows(30, 36, [[4, 2], [3, 4], [2, 1]], ink);
      rows(30, 38, [[2, 3], [1, 1]], '#ff7885');
      box(30, 38, 1, 2, '#c14c6a');
    } else {
      box(29, 35, 3, 2, ink);
      box(26, 37, 3, 1, ink);
      box(32, 37, 3, 1, ink);
      box(25, 36, 1, 1, ink);
      box(35, 36, 1, 1, ink);
    }
  }
  function accessory({ box, disc, rows }, pet) {
    const raised = pet.species === 'Frog';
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
      case 'Bow': {
        const y = raised ? 12 : 20;
        for (const x of [36, 45]) {
          disc(x, y, 5, 5, ink);
          disc(x, y, 4, 4, '#ff7393');
          box(x - 2, y - 3, 3, 2, '#ffb0af');
        }
        disc(40, y, 3, 3, ink);
        disc(40, y, 2, 2, '#ffc4bf');
        break;
      }
      case 'Flower': {
        const y = raised ? 10 : 19;
        const petals = [[0, -5], [5, -1], [3, 4], [-3, 4], [-5, -1]];
        for (const [dx, dy] of petals) disc(42 + dx, y + dy, 3, 3, ink);
        for (const [dx, dy] of petals) disc(42 + dx, y + dy, 2, 2, '#ffb9ca');
        disc(42, y, 3, 3, '#ee6592');
        disc(42, y, 2, 2, '#ffca42');
        box(41, y - 1, 2, 2, '#fff497');
        break;
      }
      case 'Beanie': {
        const y = raised ? 5 : 9;
        disc(30, y - 2, 4, 3, ink);
        disc(30, y - 2, 2, 2, cream);
        rows(30, y, [[7, 2], [10, 2], [12, 3], [14, 6]], ink);
        rows(30, y + 2, [[7, 2], [10, 3]], '#da4766');
        box(25, y + 3, 4, 2, '#ff9f94');
        box(18, y + 8, 25, 3, '#ff7a73');
        for (let x = 21; x < 42; x += 4) box(x, y + 8, 1, 3, '#cd4158');
        box(34, y + 8, 5, 3, cream);
        break;
      }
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
  function body(canvas, pet, face = 'idle', belly = 0) {
    const p = pixels(canvas);
    const palette = coats[pet.coat];
    const species = pet.species;
    torso(p, species, palette, belly);
    ears(p, species, palette);
    faceShape(p, palette, belly);
    markings(p, species, palette, belly);
    if (species !== 'Frog') muzzle(p);
    eyes(p, species, face, belly);
    mouth(p, species, face);
    accessory(p, pet);
  }
  return { body, tail, coats };
})();
