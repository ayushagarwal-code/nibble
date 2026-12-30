'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const test = require('node:test');
const { createMediaMonitor } = require('../desktop/media.cjs');

function setup(t, executable = 'NibbleMedia.exe') {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  const probes = [];
  const monitor = createMediaMonitor({
    executable,
    onChange: (active) => events.push(active),
    launch(file, args, options) {
      const child = new EventEmitter();
      child.stdin = new PassThrough();
      child.stdout = new PassThrough();
      child.kill = () => { child.killed = true; };
      probes.push({ file, args, options, child });
      return child;
    },
  });
  monitor.setEnabled(true);
  t.after(() => monitor.stop());
  return { events, probes, monitor, tick: (ms) => t.mock.timers.tick(ms) };
}

test('hide immediately, ignore short gaps and restore once playback and full screen end', (t) => {
  const { events, probes, monitor, tick } = setup(t);
  monitor.setEnabled(true);
  assert.equal(probes.length, 1);
  const { child, file, args, options } = probes[0];
  assert.equal(file, 'NibbleMedia.exe');
  assert.deepEqual(args, []);
  assert.equal(options.windowsHide, true);
  child.stdout.write('idle\r\nplay');
  assert.deepEqual(events, []);
  child.stdout.write('ing\r\nplaying\nidle\n');
  assert.deepEqual(events, [true]);
  tick(1000);
  child.stdout.write('fullscreen\n');
  tick(2000);
  assert.deepEqual(events, [true]);
  child.stdout.write('idle\n');
  tick(1000);
  child.stdout.write('idle\n');
  tick(100);
  assert.deepEqual(events, [true, false]);
});

test('disabling restores immediately and ignores stale signals after enabling again', (t) => {
  const { events, probes, monitor, tick } = setup(t);
  const first = probes[0].child;
  first.stdout.write('playing\nidle\n');
  monitor.setEnabled(false);
  assert.equal(first.killed, true);
  assert.deepEqual(events, [true, false]);
  monitor.setEnabled(true);
  first.stdout.write('playing\n');
  first.emit('exit', 1);
  assert.deepEqual(events, [true, false]);
  probes[1].child.stdout.write('fullscreen\n');
  tick(1200);
  assert.deepEqual(events, [true, false, true]);
  monitor.stop();
  tick(60000);
  assert.deepEqual(events, [true, false, true, false]);
  assert.equal(probes.length, 2);
});

test('unresponsive or failed helpers restore the pet and retry only while enabled', (t) => {
  const { events, probes, monitor, tick } = setup(t);
  const first = probes[0].child;
  first.stdout.write('playing\n');
  tick(7000);
  first.stdout.write('playing\n');
  tick(7000);
  first.stdout.write('unknown\n');
  assert.deepEqual(events, [true]);
  tick(1000);
  assert.equal(first.killed, true);
  assert.deepEqual(events, [true, false]);
  tick(30000);
  assert.equal(probes.length, 2);
  probes[1].child.stdout.write('playing\n');
  probes[1].child.stdout.emit('error', new Error('failed read'));
  assert.deepEqual(events, [true, false, true, false]);
  monitor.stop();
  tick(30000);
  assert.equal(probes.length, 2);
});

test('unpackaged and unsupported systems never start the helper', (t) => {
  const { events, probes, tick } = setup(t, null);
  tick(60000);
  assert.deepEqual(probes, []);
  assert.deepEqual(events, []);
});
