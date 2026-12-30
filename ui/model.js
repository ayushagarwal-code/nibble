'use strict';
// The same pure state transitions run in the browser demo and in Electron.
const NibbleState = (() => {
  const pets = [
    ['Mochi', 'Cat', 'Ginger', 'Bell', 'Collects warm spots on keyboards.'],
    ['Clover', 'Bunny', 'Snow', 'Sprout', 'Loves clover fields and crunchy spreadsheets.'],
    ['Maple', 'Bear', 'Cocoa', 'Scarf', 'Sleeps through almost every meeting.'],
  ];
  const wears = ['None', 'Bell', 'Bow', 'Scarf', 'Sprout', 'Crown'];
  const stages = [
    { title: 'Baby', files: 0, minutes: 0 },
    { title: 'Junior', files: 3, minutes: 0 },
    { title: 'Teen', files: 10, minutes: 15 },
    { title: 'Grown', files: 25, minutes: 60 },
  ];
  const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
  function tidyName(text) {
    return typeof text === 'string'
      ? Array.from(text.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim())
          .slice(0, 16)
          .join('')
      : '';
  }
  function read(raw, coats) {
    const number = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0);
    const herd = pets.map(([name, species, coat, wear, story], i) => {
      const prev = raw?.herd?.[i];
      return {
        name: tidyName(prev?.name) || name,
        species,
        story,
        wear: wears.includes(prev?.wear) ? prev.wear : wear,
        coat: coats.includes(prev?.coat) ? prev.coat : coat,
        files: number(prev?.files),
        seconds: number(prev?.seconds),
        belly: Math.min(2, number(prev?.belly)),
      };
    });
    return {
      herd,
      active: number(raw?.active) < herd.length ? number(raw?.active) : 0,
      dark: raw?.dark === true,
      sunset: raw?.sunset === true,
      sound: raw?.sound === true,
      confirmFileMoves: raw?.confirmFileMoves === true,
      pin: raw?.pin !== false,
      checkOnLaunch: raw?.checkOnLaunch === true,
      corner: corners.includes(raw?.corner) ? raw.corner : corners[3],
    };
  }
  function stage(pet) {
    return stages.findLastIndex((s) => pet.seconds >= s.minutes * 60 && pet.files >= s.files);
  }
  function feed(pet, count) {
    if (!Number.isSafeInteger(count) || count <= 0) return;
    pet.files = Math.min(Number.MAX_SAFE_INTEGER, pet.files + count);
    pet.belly = Math.min(2, pet.belly + count);
  }
  return { read, tidyName, stage, feed, stages, corners, wears };
})();
if (typeof module !== 'undefined') module.exports = NibbleState;
