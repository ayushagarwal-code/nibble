'use strict';

// The main process checks GitHub and owns the download destination. The pet
// and meadow only receive a version number and show a quiet, clickable badge.
function ReleaseNotice({ api, floating, info, state, save, dialog, portrait, pet, modal, busy }) {
  const $ = (selector) => document.querySelector(selector);
  const badge = document.createElement('button');
  badge.id = 'releaseNotice';
  badge.className = 'btn orange';
  badge.innerHTML = Icons.icon('paw') + 'Update';
  badge.hidden = true;
  if (floating) $('.scene').append(badge);
  else $('nav').before(badge);

  let available;
  function notice(version) {
    available = version;
    badge.hidden = !version;
    badge.title = version ? 'Nibble ' + version + ' is available' : '';
    badge.setAttribute('aria-label', badge.title);
  }

  function show(version) {
    if (!version || busy()) return;
    dialog(
      'A little upgrade',
      '<div class="release-card"><div class="portrait large"></div>' +
        '<h3 id="releaseVersion"></h3><p>I’ve picked up a few new tricks.</p></div>' +
        '<p>Download from GitHub, quit Nibble and run the installer over your current version. ' +
        'Your pets and their progress stay on this PC.</p>' +
        '<small>Windows may show Unknown Publisher.</small>' +
        '<button class="btn orange" id="getRelease">Download for Windows</button>' +
        '<button class="btn" id="later">Remind me tomorrow</button>' +
        '<small role="status" id="releaseResult" hidden></small>',
    );
    modal.scrollTop = 0;
    portrait($('.release-card .portrait'), pet());
    $('#releaseVersion').textContent = 'Nibble ' + version + ' is ready!';
    const download = $('#getRelease');
    const later = $('#later');
    const result = $('#releaseResult');
    later.hidden = !state.updateNotices;
    later.onclick = async () => {
      const previous = state.remindAfter;
      state.remindAfter = Date.now() + 86_400_000;
      if (await save()) {
        if (later.isConnected) modal.close();
      } else {
        state.remindAfter = previous;
        result.hidden = false;
        result.textContent = 'Couldn’t save your reminder.';
      }
    };
    download.onclick = async () => {
      download.disabled = true;
      const saved = await save();
      if (!download.isConnected || busy()) return;
      const opened = saved && await api.downloadRelease(version).catch(() => false);
      if (opened) {
        download.textContent = 'Opened in your browser';
        later.hidden = true;
        if (state.updateNotices) {
          state.remindAfter = Date.now() + 86_400_000;
          save();
        }
        return;
      }
      download.disabled = false;
      result.hidden = false;
      result.textContent = saved
        ? 'Couldn’t open the installer link. Check for updates again.'
        : 'Couldn’t save your progress. Check your storage and try again.';
    };
  }

  function settings() {
    $('#quit').insertAdjacentHTML(
      'beforebegin',
      '<section class="release-settings"><label class="pair">Check for updates automatically' +
        '<input type="checkbox" id="updateNotices"></label>' +
        '<small>Checks GitHub at startup and daily. You choose when to download.</small>' +
        '<div class="pair"><small id="installedVersion"></small>' +
        '<button class="pill" id="checkRelease">Check now</button></div>' +
        '<small id="checkResult" role="status" hidden></small></section>',
    );
    $('#installedVersion').textContent = 'Nibble ' + info.version;
    const toggle = $('#updateNotices');
    const check = $('#checkRelease');
    const result = $('#checkResult');
    toggle.checked = state.updateNotices;
    toggle.onchange = async () => {
      const previous = state.remindAfter;
      toggle.disabled = true;
      state.updateNotices = toggle.checked;
      state.remindAfter = 0;
      if (!(await save())) {
        state.updateNotices = toggle.checked = !toggle.checked;
        state.remindAfter = previous;
        result.hidden = false;
        result.textContent = 'Couldn’t save your update preference.';
      }
      toggle.disabled = false;
    };
    check.onclick = async () => {
      check.disabled = true;
      check.textContent = 'Checking…';
      result.hidden = true;
      const release = await api.checkRelease().catch(() => ({ status: 'error' }));
      if (!check.isConnected || !modal.open || busy()) return;
      check.disabled = false;
      check.textContent = 'Check now';
      if (release.status === 'available') return show(release.version);
      result.hidden = false;
      result.textContent = release.status === 'current'
        ? 'You’re up to date!'
        : 'Couldn’t reach a Windows release. Try again later.';
    };
  }

  badge.onclick = () => {
    if (busy()) return;
    if (floating) api.showRelease();
    else show(available);
  };
  api.onRelease(notice);
  notice(info.available);
  if (!floating) api.onShowRelease(() => show(available));
  return { settings };
}
