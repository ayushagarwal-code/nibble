'use strict';
// The same pure state transitions run in the browser demo and in Electron.
const NibbleState = (() => {
  const pets = [
    ['Mochi', 'Cat', 'Ginger', 'Bell', 'Collects warm spots on keyboards.'],
    ['Clover', 'Bunny', 'Snow', 'Sprout', 'Loves clover fields and crunchy spreadsheets.'],
    ['Maple', 'Bear', 'Cocoa', 'Scarf', 'Sleeps through almost every meeting.'],
    ['Biscuit', 'Puppy', 'Honey', 'Beanie', 'Wags a little faster when you get home.'],
    ['Ember', 'Fox', 'Ginger', 'Scarf', 'Hides autumn leaves between your folders.'],
    ['Bao', 'Panda', 'Snow', 'Bow', 'Packs bamboo snacks for every picnic.'],
    ['Pebble', 'Penguin', 'Storm', 'Crown', 'Slides across the ice to bring you a stone.'],
    ['Pip', 'Frog', 'Mint', 'Flower', 'Sings a tiny duet with the rain.'],
  ];
  const wears = ['None', 'Bell', 'Bow', 'Scarf', 'Sprout', 'Crown', 'Flower', 'Beanie'];
  const stages = [
    { title: 'Baby', files: 0, minutes: 0 },
    { title: 'Junior', files: 3, minutes: 0 },
    { title: 'Teen', files: 10, minutes: 15 },
    { title: 'Grown', files: 25, minutes: 60 },
  ];
  const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
  const nameLimit = 20;
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  function defaultName(index) {
    return Number.isInteger(index) ? pets[index]?.[0] ?? '' : '';
  }
  function tidyName(text) {
    if (typeof text !== 'string') return '';
    // Keep joiners and accents in real names while excluding line breaks and
    // direction overrides. Never trim in the middle of a combined emoji.
    const clean = text.replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}\p{Zl}\p{Zp}\u200b\ufeff]/gu, '').trim();
    let result = '';
    let count = 0;
    for (const { segment } of graphemes.segment(clean)) {
      // A single cluster can contain a practically unlimited number of marks.
      if (count === nameLimit || result.length + segment.length > 512) break;
      result += segment;
      count++;
    }
    return /[^\s\p{Default_Ignorable_Code_Point}\p{Mark}]/u.test(result) ? result.trimEnd() : '';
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
      pin: raw?.pin !== false,
      autoHideVideo: raw?.autoHideVideo !== false,
      checkOnLaunch: raw?.checkOnLaunch === true,
      updateNotices: raw?.updateNotices !== false,
      remindAfter: number(raw?.remindAfter),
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
  return { read, tidyName, defaultName, nameLimit, stage, feed, stages, corners, wears };
})();
if (typeof module !== 'undefined') module.exports = NibbleState;
