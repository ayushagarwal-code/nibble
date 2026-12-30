'use strict';
(() => {
  const $ = (selector) => document.querySelector(selector);
  const api = window.nibble;
  const floating = Boolean(api) && new URLSearchParams(location.search).get('mode') === 'pet';
  const model = NibbleState;
  const key = 'nibble.v1';
  const colors = Object.keys(Sprites.coats);
  const buddy = $('#buddy'),
    character = $('.character'),
    bubble = $('#bubble');
  const modal = $('#modal'),
    content = $('#contents'),
    scene = $('.scene');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const trash = /Windows/.test(navigator.userAgent) ? 'Recycle Bin' : 'Trash';
  const pet = () => state.herd[state.active];
  const stateFor = (raw) => model.read(raw, colors);
  let storageError = false,
    readOnly = false,
    production = false,
    supportsMedia = false,
    releaseInfo,
    releaseUI;
  let state = load(),
    channel;
  let lastTouch = Date.now(),
    face = 'idle',
    lastStroke = 0;
  let restTimer, nudgeTimer, messageTimer, mealTimer, dragTimer;
  let pending = false,
    eating = false,
    hovering = false,
    mealOwner;
  let audio,
    petAnimation,
    tick = Date.now();
  if (api) {
    try {
      channel = new BroadcastChannel('nibble');
    } catch {
      console.warn('Live pet reactions are unavailable.');
    }
  }
  function load() {
    if (api) {
      try {
        const result = api.loadProfile();
        if (!result.ok) throw new Error('Unreadable profile');
        production = result.production;
        supportsMedia = result.supportsMedia;
        releaseInfo = result.releases;
        if (result.data) return stateFor(result.data);
      } catch {
        readOnly = true;
        storageError = true;
        return stateFor(null);
      }
    }
    try {
      return stateFor(JSON.parse(localStorage.getItem(key)));
    } catch {
      storageError = true;
      return stateFor(null);
    }
  }
  function save() {
    if (floating || readOnly) return;
    if (api) {
      channel?.postMessage({ state });
      return api
        .saveProfile(state)
        .catch(() => false)
        .then((ok) => {
          if (!ok) {
            storageError = true;
            notice('Progress could not be saved. Check your storage.');
          }
          return ok;
        });
    }
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      if (!storageError) notice('Storage unavailable. Changes will last this session.');
      storageError = true;
    }
  }
  function iconButton(el, icon, label) {
    el.innerHTML = Icons.icon(icon);
    el.title = label;
    el.setAttribute('aria-label', label);
  }
  function time(seconds) {
    const mins = Math.floor(seconds / 60);
    return (mins >= 60 ? Math.floor(mins / 60) + 'h ' : '') + (mins % 60) + 'm';
  }
  function paintPet() {
    Sprites.tail($('#tail'), pet());
    Sprites.body($('#petCanvas'), pet(), face, pet().belly);
    character.style.setProperty('--growth', 1 + model.stage(pet()) * 0.045);
    buddy.setAttribute('aria-label', floating ? 'Open Nibble' : 'Pet ' + pet().name);
  }
  function updateInfo() {
    $('#rename span').textContent = pet().name;
    $('#stage').textContent = model.stages[model.stage(pet())].title;
    $('#meals').textContent = pet().files + (pet().files === 1 ? ' meal' : ' meals');
    $('#age').textContent = time(pet().seconds) + ' together';
    iconButton(
      $('#sound'),
      state.sound ? 'sound' : 'silent',
      'Turn ' + (state.sound ? 'off' : 'on') + ' sounds',
    );
    const nextSky = state.sunset ? (state.dark ? 'moonlight' : 'daylight') : 'sunset';
    iconButton($('#sky'), state.sunset === state.dark ? 'moon' : 'sun', 'Switch to ' + nextSky);
  }
  function paintWorld() {
    if (!floating) Meadow.paint($('#world'), state.sunset, state.dark);
  }
  function applyTheme() {
    document.body.classList.toggle('dark', state.dark);
  }
  function render() {
    paintPet();
    if (!floating) updateInfo();
  }
  function expression(value) {
    if (face === value) return;
    face = value;
    Sprites.body($('#petCanvas'), pet(), face, pet().belly);
  }
  function say(text, heart = false) {
    bubble.textContent = text;
    if (heart) bubble.insertAdjacentHTML('beforeend', Icons.heart);
    character.classList.toggle('speaking', !!text && text !== 'Drag a file to me!');
  }
  function idle() {
    if (hovering || eating) return;
    if (Date.now() - lastTouch >= 60000) {
      expression('sleep');
      say('Zzz…');
    } else {
      expression('idle');
      say('Drag a file to me!', true);
    }
  }
  function wake() {
    lastTouch = Date.now();
    clearTimeout(restTimer);
    restTimer = setTimeout(idle, 60050);
  }
  function blink() {
    if (face === 'idle' && !document.hidden && !reduced.matches) {
      expression('blink');
      setTimeout(() => {
        if (face === 'blink') expression('idle');
      }, 130);
    }
    setTimeout(blink, 3100 + Math.random() * 3600);
  }
  // A short synthesized pop for each action. There are no recordings or songs.
  function pop(frequency = 480) {
    if (!state.sound) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      const osc = audio.createOscillator(),
        gain = audio.createGain(),
        t = audio.currentTime;
      osc.frequency.setValueAtTime(frequency, t);
      osc.frequency.exponentialRampToValueAtTime(frequency * 1.65, t + 0.085);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.075, t + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(gain).connect(audio.destination);
      osc.start();
      osc.stop(t + 0.15);
    } catch {
      console.warn('Sound unavailable.');
    }
  }
  function animate(node, keys, ms) {
    if (reduced.matches || !node.animate) return;
    return node.animate(keys, { duration: ms, easing: 'ease-in-out' });
  }
  function motion(keys, duration) {
    petAnimation?.cancel();
    petAnimation = animate(
      $('.motion'),
      keys.map((transform) => ({ transform })),
      duration,
    );
  }
  function hearts() {
    if (reduced.matches) return;
    for (let i = 0; i < 3; i++) {
      const h = document.createElement('span');
      h.innerHTML = Icons.heart;
      const svg = h.firstChild;
      $('#particles').append(svg);
      Object.assign(svg.style, { width: 7 + i + '%', top: '31%', left: 22 + 21 * i + '%' });
      const dx = (i - 1) * 32;
      const a = animate(
        svg,
        [
          { transform: 'scale(.2)', opacity: 0 },
          { transform: 'translate(' + dx / 2 + 'px,-28px) scale(1)', opacity: 1, offset: 0.32 },
          { transform: 'translate(' + dx + 'px,-68px) scale(.8)', opacity: 0 },
        ],
        830 + i * 90,
      );
      if (a) a.onfinish = () => svg.remove();
      else svg.remove();
    }
  }
  function stroke() {
    if (eating || hovering || Date.now() - lastStroke < 1250) return;
    wake();
    lastStroke = Date.now();
    clearTimeout(nudgeTimer);
    expression('happy');
    say('Hehe!', true);
    motion(['none', 'translateY(3%) rotate(-5deg)', 'translateY(-4%) rotate(5deg)', 'none'], 650);
    hearts();
    pop(590);
    nudgeTimer = setTimeout(idle, 1450);
  }
  function notice(text, duration = 3200, undo = false) {
    if (pending && !undo && duration) return;
    clearTimeout(messageTimer);
    $('#message').hidden = false;
    if ($('#message span').textContent !== text) $('#message span').textContent = text;
    $('#undo').hidden = !undo;
    if (duration)
      messageTimer = setTimeout(() => {
        $('#message').hidden = true;
      }, duration);
  }
  function react(food, level = false) {
    wake();
    eating = true;
    clearTimeout(nudgeTimer);
    expression('hungry');
    say('Chomp!');
    motion(
      [
        'none',
        'translateY(-7%) scale(.96,1.08)',
        'scale(1.1,.87)',
        'scale(.96,1.05)',
        'scale(1.06,.93)',
        'none',
      ],
      850,
    );
    const morsel = $('.morsel');
    morsel.innerHTML = food === 'apple' ? Icons.icon('apple') : Icons.file(food);
    if (food === 'apple') {
      morsel.firstChild.setAttribute('fill', '#fd6a58');
      morsel.firstChild.setAttribute('stroke-width', '1.5');
      morsel.firstChild.setAttribute('height', '100%');
    }
    morsel.hidden = reduced.matches;
    animate(
      morsel,
      [
        { transform: 'translate(85%,-140%) rotate(34deg) scale(1.1)' },
        { transform: 'translate(15%,-40%) rotate(-14deg) scale(.95)', offset: 0.55 },
        { transform: 'translateY(10%) scale(0)' },
      ],
      365,
    );
    setTimeout(() => {
      morsel.hidden = true;
      expression('chew');
      pop(310);
    }, 360);
    setTimeout(() => {
      expression('happy');
      say(level ? 'Growing up!' : 'Yum!', true);
      hearts();
    }, 740);
    nudgeTimer = setTimeout(() => {
      eating = false;
      idle();
    }, 1650);
  }
  function feed(count, food = 'notes.txt', owner = state.active) {
    if (floating || !count) return;
    const target = state.herd[owner];
    const before = model.stage(target);
    model.feed(target, count);
    save();
    render();
    if (owner === state.active) {
      const level = model.stage(target) > before;
      react(food, level);
      channel?.postMessage({ food, level });
    }
  }
  function sample(file) {
    if (!pending && !eating) feed(1, file);
  }
  function hover(on) {
    if (hovering === on) return;
    hovering = on;
    document.body.classList.toggle('dragging', on);
    if (eating) return;
    wake();
    if (on) {
      expression('hungry');
      say('Let go!');
    } else idle();
  }
  function lockControls(lock) {
    if (lock && modal.open) modal.close();
    for (const control of document.querySelectorAll('header button, .panel button, #about, .sample')) {
      control.disabled = lock;
    }
  }
  function mealEvent(event) {
    clearInterval(mealTimer);
    pending = ['pending', 'working'].includes(event.type);
    hover(false);
    scene.toggleAttribute('data-meal', !pending);
    lockControls(pending);
    switch (event.type) {
      case 'pending': {
        mealOwner = state.active;
        const label = floating
          ? event.count + ' → ' + trash + ' · '
          : event.count + ' to ' + trash + ' in ';
        const show = () => {
          const seconds = Math.max(0, Math.ceil((event.deadline - Date.now()) / 1000));
          notice(label + seconds + 's', 0, true);
        };
        show();
        if (!document.hidden) $('#undo').focus({ preventScroll: true });
        mealTimer = setInterval(show, 250);
        break;
      }
      case 'working':
        notice('Moving to ' + trash + '…', 0);
        break;
      case 'done':
        feed(event.count, 'notes.txt', mealOwner);
        notice(
          event.count + ' moved to ' + trash + (event.failed ? ' · ' + event.failed + ' skipped' : ''),
        );
        break;
      case 'undone':
        notice('Nothing moved.');
        break;
      case 'error':
        notice(event.message, 5200);
        break;
    }
  }
  function handleDrops() {
    // Browser mode only counts items. Never read any dropped file's contents.
    window.addEventListener('dragover', (e) => {
      e.preventDefault();
      const allowed = !pending && scene.contains(e.target) && e.dataTransfer.types.includes('Files');
      e.dataTransfer.dropEffect = allowed ? 'copy' : 'none';
      hover(allowed);
      clearTimeout(dragTimer);
      dragTimer = setTimeout(() => hover(false), 450);
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      hover(false);
      if (api || !scene.contains(e.target)) return;
      const n = e.dataTransfer.files.length;
      if (n > 20) return notice('Try up to 20 files.');
      if (n) {
        feed(n);
        notice('Practice meal · No files moved');
      }
    });
    if (api) {
      api.onMeal(mealEvent);
      $('#undo').onclick = () => api.undo();
    }
  }
  function practiceFile(name) {
    const el = document.createElement('button');
    el.className = 'sample';
    el.title = 'Drag to your pet or tap to feed';
    el.innerHTML = Icons.file(name) + '<span>' + name + '</span>';
    $('.sample-files').append(el);
    let start, ghost;
    el.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || pending || eating) return;
      el.setPointerCapture(e.pointerId);
      start = [e.clientX, e.clientY];
    };
    el.onpointermove = (e) => {
      if (!start || !e.isPrimary) return;
      const x = e.clientX,
        y = e.clientY;
      if (!ghost && Math.hypot(x - start[0], y - start[1]) > 5) {
        ghost = document.createElement('div');
        ghost.className = 'ghost';
        ghost.innerHTML = Icons.file(name);
        document.body.append(ghost);
        el.classList.add('moving');
      }
      if (ghost) {
        ghost.style.transform = 'translate(' + (x - 30) + 'px,' + (y - 32) + 'px) rotate(-9deg)';
        const r = buddy.getBoundingClientRect();
        hover(x > r.left && x < r.right && y > r.top && y < r.bottom);
      }
    };
    function finish(e) {
      if (!start || !e.isPrimary) return;
      const eat = e.type === 'pointerup' && (!ghost || hovering);
      ghost?.remove();
      ghost = null;
      start = null;
      el.classList.remove('moving');
      hover(false);
      if (eat) sample(name);
    }
    el.onpointerup = el.onpointercancel = el.onlostpointercapture = finish;
    el.onclick = (e) => {
      if (!e.detail) sample(name);
    };
  }

  // Only application constants go into markup. Names and user text use textContent.
  function dialog(title, markup = '') {
    $('#heading').textContent = title;
    content.innerHTML = markup;
    if (!modal.open) modal.showModal();
  }
  function portrait(node, p) {
    node.innerHTML = '<canvas width="64" height="64"></canvas><canvas width="64" height="64"></canvas>';
    Sprites.tail(node.firstChild, p);
    Sprites.body(node.lastChild, p, 'idle', p.belly);
  }
  function pets() {
    dialog(
      'My pets',
      '<small id="petHint">Pick a pet. Tap a pencil to rename.</small>' +
        '<div class="pet-grid"></div>',
    );
    const gallery = $('.pet-grid');
    state.herd.forEach((p, i) => {
      const tile = document.createElement('div');
      tile.className = 'pet-tile';
      tile.innerHTML =
        '<button class="choice"><span class="portrait"></span><strong dir="auto"></strong>' +
        '<small></small></button><button class="edit-pet">' +
        Icons.icon('pencil') +
        '</button>';
      const el = tile.querySelector('.choice');
      el.setAttribute('aria-pressed', i === state.active);
      if (i === state.active) el.insertAdjacentHTML('beforeend', Icons.icon('check'));
      el.title = p.name + ' · ' + p.story;
      el.querySelector('strong').textContent = p.name;
      el.querySelector('small').textContent = p.species + ' · ' + model.stages[model.stage(p)].title;
      portrait(el.firstChild, p);
      el.onclick = () => {
        creditTime();
        state.active = i;
        save();
        render();
        modal.close();
        wake();
        stroke();
      };
      const edit = tile.querySelector('.edit-pet');
      edit.title = 'Rename ' + p.name + ' (' + p.species + ')';
      edit.setAttribute('aria-label', edit.title);
      edit.onclick = () => editName(i, true);
      gallery.append(tile);
    });
  }
  function wardrobe() {
    const draft = { ...pet() };
    dialog(
      'Dress up',
      '<div class="portrait large"></div>' +
        '<div><h3>Coat</h3><div class="wrap" id="coats"></div></div>' +
        '<div><h3>Accessory</h3><div class="wrap" id="wear"></div></div>' +
        '<div class="pair look-actions"><button class="btn" id="shuffle">' +
        Icons.icon('shuffle') +
        'Shuffle</button><button class="btn orange" id="saveLook">Save look</button></div>',
    );
    function preview() {
      portrait($('.large'), draft);
      for (const el of content.querySelectorAll('[data-item]')) {
        el.setAttribute('aria-pressed', draft[el.dataset.item] === el.title);
      }
    }
    function choice(value, prop) {
      const el = document.createElement('button');
      el.dataset.item = prop;
      el.title = value;
      el.setAttribute('aria-label', value);
      if (prop === 'coat') {
        el.className = 'swatch';
        el.style.background = Sprites.coats[value][0];
        $('#coats').append(el);
      } else {
        el.className = 'pill';
        el.textContent = value;
        $('#wear').append(el);
      }
      el.onclick = () => {
        draft[prop] = value;
        preview();
      };
    }
    colors.forEach((c) => choice(c, 'coat'));
    model.wears.forEach((w) => choice(w, 'wear'));
    $('#shuffle').onclick = () => {
      const next = (items, value) =>
        items[
          (items.indexOf(value) + 1 + Math.floor(Math.random() * (items.length - 1))) % items.length
        ];
      draft.coat = next(colors, draft.coat);
      draft.wear = next(model.wears, draft.wear);
      preview();
    };
    $('#saveLook').onclick = () => {
      pet().coat = draft.coat;
      pet().wear = draft.wear;
      save();
      render();
      modal.close();
      hearts();
    };
    preview();
  }
  function rename() {
    editName(state.active, false);
  }
  function editName(index, fromGallery) {
    const target = state.herd[index];
    dialog(
      'Name your pet',
      '<div class="name-preview"><span class="portrait"></span><div><h3></h3><small></small></div></div>' +
        '<div class="pair"><label for="nickname">Name</label><small id="nameLimit"></small></div>' +
        '<input type="text" id="nickname" dir="auto" maxlength="512" autocomplete="off" aria-describedby="nameLimit">' +
        '<div class="name-ideas"><button class="pill" id="suggestName">' +
        Icons.icon('shuffle') +
        'Surprise me</button><button class="pill" id="defaultName"></button></div>' +
        '<div class="pair name-actions"><button class="btn" id="backToPets">Back</button>' +
        '<button class="btn orange" id="saveName">Save name</button></div>',
    );
    portrait($('.name-preview .portrait'), target);
    $('.name-preview h3').textContent = target.species;
    $('.name-preview small').textContent = target.story;
    modal.scrollTop = 0;
    const name = $('#nickname');
    const submit = $('#saveName');
    const hint = $('#nameLimit');
    const preset = model.defaultName(index);
    function validate() {
      const clean = model.tidyName(name.value);
      const invalid = clean !== name.value.trim();
      hint.textContent = invalid ? 'Check length and symbols' : 'Up to ' + model.nameLimit + ' characters';
      name.setAttribute('aria-invalid', invalid);
      submit.disabled = !clean || invalid;
    }
    function fill(value) {
      name.value = value;
      validate();
    }
    name.oninput = validate;
    name.onkeydown = (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      // Returning focus to the gallery pencil must not activate it again.
      e.preventDefault();
      submit.click();
    };
    $('#defaultName').textContent = 'Use ' + preset;
    $('#defaultName').onclick = () => fill(preset);
    $('#suggestName').onclick = () => {
      const ideas = [
        'Nori', 'Boba', 'Peach', 'Miso', 'Waffles', 'Juniper', 'Pickle', 'Basil',
        'Cookie', 'Bubbles', 'Tofu', 'Sprinkle', 'Chai', 'Marbles', 'Poppy', 'Tater',
      ];
      const used = new Set(state.herd.map((p) => p.name));
      used.add(name.value.trim());
      const choices = ideas.filter((idea) => !used.has(idea));
      if (choices.length) fill(choices[Math.floor(Math.random() * choices.length)]);
    };
    function back() {
      pets();
      content.querySelectorAll('.edit-pet')[index].focus();
    }
    $('#backToPets').hidden = !fromGallery;
    $('#backToPets').onclick = back;
    submit.onclick = () => {
      validate();
      if (submit.disabled) return;
      state.herd[index].name = model.tidyName(name.value);
      save();
      render();
      if (fromGallery) back();
      else modal.close();
    };
    fill(target.name);
    name.focus();
    name.select();
  }
  function growth() {
    const current = model.stage(pet());
    dialog(
      'Growing up',
      '<p>Meals and time together help your pet grow. Practice files and snacks count too.</p>',
    );
    model.stages.forEach(({ title, files, minutes }, i) => {
      const fraction = Math.min(
        files ? pet().files / files : 1,
        minutes ? pet().seconds / (minutes * 60) : 1,
        1,
      );
      content.insertAdjacentHTML(
        'beforeend',
        '<div><h3 class="pair">' +
          title +
          (i <= current ? Icons.icon('check') : '') +
          '</h3>' +
          '<div class="progress"><div style="width:' +
          Math.round(fraction * 100) +
          '%"></div></div>' +
          '<small>' +
          (files
            ? files + ' meals' + (minutes ? ' + ' + time(minutes * 60) + ' together' : '')
            : 'From day one') +
          '</small></div>',
      );
    });
  }
  async function startupSetting() {
    const row = $('#startupRow');
    const control = $('#startup');
    const error = $('#startupError');
    const current = await api.getStartup().catch(() => null);
    if (current === null || !row.isConnected) return;
    row.hidden = false;
    control.checked = current;
    control.onchange = async () => {
      const requested = control.checked;
      control.disabled = true;
      const actual = await api.setStartup(requested).catch(() => null);
      control.checked = actual ?? !requested;
      control.disabled = false;
      error.hidden = requested === actual;
    };
  }
  function settings() {
    dialog(
      'Settings',
      '<label class="pair">Dark mode<input id="dark" type="checkbox"></label>' +
        '<label class="pair">Sound effects<input id="audio" type="checkbox"></label>' +
        '<label class="pair">Sunset meadow<input id="night" type="checkbox"></label>' +
        '<button class="btn" id="slim">Reset belly size</button><small>Your pet keeps all its growth and meals.</small>' +
        (api
          ? '<label class="pair" id="startupRow" hidden>Start with Windows<input type="checkbox" id="startup"></label>' +
            '<small id="startupError" role="status" hidden>Couldn’t change startup. Check Startup Apps in Windows Settings.</small>' +
            '<label class="pair">Always on top<input type="checkbox" id="pin"></label><label for="corner">Desktop corner</label><select id="corner"></select><button class="btn" id="quit">Quit Nibble</button>'
          : '<small>Desktop pinning and the real ' +
            trash +
            ' are available in the desktop app.</small>'),
    );
    function toggle(id, prop, after) {
      const node = $(id);
      node.checked = state[prop];
      node.onchange = () => {
        state[prop] = node.checked;
        save();
        updateInfo();
        after(node.checked);
      };
    }
    toggle('#dark', 'dark', () => {
      applyTheme();
      paintWorld();
    });
    toggle('#audio', 'sound', () => pop());
    toggle('#night', 'sunset', paintWorld);
    $('#slim').disabled = !pet().belly;
    $('#slim').onclick = () => {
      pet().belly = 0;
      save();
      render();
      modal.close();
      motion(['none', 'rotate(7deg)', 'rotate(-7deg)', 'rotate(5deg)', 'none'], 540);
    };
    if (api) {
      if (supportsMedia) {
        $('#startupRow').insertAdjacentHTML(
          'afterend',
          '<label class="pair">Hide during videos and full screen<input type="checkbox" id="autoHideVideo"></label>',
        );
        toggle('#autoHideVideo', 'autoHideVideo', () => {});
      }
      void startupSetting();
      toggle('#pin', 'pin', api.pin);
      for (const value of model.corners) {
        $('#corner').add(new Option(value[0].toUpperCase() + value.slice(1).replace('-', ' '), value));
      }
      $('#corner').value = state.corner;
      $('#corner').onchange = (e) => {
        state.corner = e.target.value;
        save();
        api.position(state.corner);
      };
      $('#quit').onclick = () => api.quit();
      releaseUI?.settings();
      if (production) {
        $('#quit').insertAdjacentHTML(
          'beforebegin',
          '<label class="pair">Check GitHub for updates on launch<input type="checkbox" id="checkOnLaunch"></label>',
        );
        toggle('#checkOnLaunch', 'checkOnLaunch', () => {});
        const button = document.createElement('button');
        button.className = 'btn';
        button.textContent = 'Check for updates';
        $('#quit').before(button);
        button.onclick = async () => {
          button.disabled = true;
          button.textContent = 'Checking…';
          const messages = {
            current: 'Up to date',
            cancelled: 'Check for updates',
            busy: 'Finish your meal first',
            disabled: 'Updates unavailable',
            restarting: 'Restarting…',
            error: 'Update failed. Try again',
          };
          const status = (await save()) ? await api.checkUpdates().catch(() => 'error') : 'error';
          button.disabled = false;
          button.textContent = messages[status] || messages.error;
        };
      }
    }
  }
  function about() {
    dialog(
      'How it works',
      '<p><b>Try a meal.</b> Drag a sample file to your pet or tap it. Give snacks to help your pet grow. Tap the growth badge to check progress.</p>' +
        (api
          ? '<p><b>Real files.</b> Drop up to 20 local files in the meadow or on the floating pet. You have 10 seconds to choose <b>Undo</b> before the files move to the ' +
            trash +
            '.</p>' +
            '<p><b>On your desktop.</b> Close this window to float your pet. Click the pet to come back. Right-click for more options.</p>'
          : '<p><b>Browser demo.</b> Dragging a real file here counts a practice meal. Its contents are never opened or uploaded. Only the desktop app can move files to the ' +
            trash +
            '.</p>') +
        '<p><b>Say hello.</b> Stroke your pet or let it nap. A round belly can be reset in Settings. Progress stays on this device.</p>',
    );
  }

  function creditTime() {
    const now = Date.now();
    const before = model.stage(pet());
    const elapsed = Math.max(0, Math.min(30, Math.round((now - tick) / 1000)));
    tick = now;
    pet().seconds = Math.min(Number.MAX_SAFE_INTEGER, pet().seconds + elapsed);
    if (before !== model.stage(pet())) {
      hearts();
      paintPet();
    }
  }
  function setupHome() {
    Icons.files.forEach(practiceFile);
    $('#dress').onclick = wardrobe;
    $('#progress').onclick = $('#stage').onclick = growth;
    $('#pets').onclick = pets;
    $('#rename').onclick = rename;
    $('#snack').onclick = () => sample('apple');
    $('#settings').onclick = settings;
    $('#sound').onclick = () => {
      state.sound = !state.sound;
      save();
      updateInfo();
      pop();
    };
    $('#sky').onclick = () => {
      state.sunset = !state.sunset;
      save();
      updateInfo();
      paintWorld();
    };
    $('#about').onclick = about;
    $('#close').onclick = () => modal.close();
    modal.onclick = (e) => {
      if (e.target !== modal) return;
      const r = modal.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        modal.close();
    };
    if (api) {
      $('#safety').textContent = readOnly
        ? 'Profile unavailable · Changes won’t be saved'
        : 'Files move to the ' + trash + ' in 10 seconds';
      if (!readOnly && !storageError) {
        save().then((ok) => {
          if (ok && production && state.checkOnLaunch) {
            api.checkUpdates().catch(() => console.warn('Could not check for updates.'));
          }
        });
      }
      $('#minimize').hidden = false;
      $('#minimize').onclick = () => api.hideHome();
      api.pin(state.pin);
      api.position(state.corner);
    }
    new ResizeObserver(paintWorld).observe(scene);
    if (!api) {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          creditTime();
          save();
        } else tick = Date.now();
      });
      window.addEventListener('storage', (e) => {
        if (e.key !== key) return;
        const old = state;
        state = load();
        if (modal.open && old.active !== state.active) modal.close();
        if (modal.open && $('#dark')) $('#dark').checked = state.dark;
        render();
        applyTheme();
        if (old.sunset !== state.sunset || old.dark !== state.dark) paintWorld();
      });
    }
    setInterval(() => {
      if (!api && document.hidden) return;
      creditTime();
      save();
      updateInfo();
    }, 15000);
  }

  document.querySelectorAll('[data-icon]').forEach((i) => {
    i.innerHTML = Icons.icon(i.dataset.icon);
  });
  document.body.classList.toggle('pet-mode', floating);
  applyTheme();
  if (releaseInfo) {
    releaseUI = ReleaseNotice({
      api, floating, info: releaseInfo, state, save, dialog, portrait, pet, modal,
      busy: () => pending || readOnly,
    });
  }
  if (floating) {
    if (channel)
      channel.onmessage = (e) => {
        if (e.data.state) {
          state = stateFor(e.data.state);
          applyTheme();
          paintPet();
        }
        if (e.data.food) react(e.data.food, e.data.level);
      };
  } else setupHome();
  buddy.onclick = floating ? () => api.showHome() : stroke;
  buddy.onpointermove = (e) => {
    if (e.pointerType === 'mouse' && !e.buttons) stroke();
  };
  handleDrops();
  render();
  idle();
  wake();
  blink();
  if (storageError && !floating) notice('Could not load saved progress. Using defaults.');
})();
