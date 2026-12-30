'use strict';
const Icons = (() => {
  const line = {
    paw: 'M8 13c1-2 2-2 4-2s3 0 4 2l3 4c1.5 3-1 5-4 4a10 10 0 0 0-6 0c-3 1-5.5-1-4-4ZM6 10a2 2.5 -20 1 1-4 1 2 2.5 -20 0 1 4-1Zm16 1a2 2.5 20 1 1-4-1 2 2.5 20 0 1 4 1ZM10.5 5.5a2 2.8 -5 1 1-4 .5 2 2.8 -5 1 1 4-.5Zm7 .5a2 2.8 5 1 1-4-.5 2 2.8 5 1 1 4 .5Z',
    settings:
      'M9.8 2h4.4l.7 2.6 2.1 1.2 2.6-.7 2.2 3.8-1.9 1.9v2.4l1.9 1.9-2.2 3.8-2.6-.7-2.1 1.2-.7 2.6H9.8l-.7-2.6L7 18.2l-2.6.7-2.2-3.8 1.9-1.9v-2.4L2.2 8.9l2.2-3.8 2.6.7 2.1-1.2ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
    silent: 'M3 9h4l5-5v16l-5-5H3ZM17 10l5 5m-5 0 5-5',
    sound: 'M2 9h4l5-5v16l-5-5H2ZM15 8q4 4 0 8m3-11q7 7 0 14',
    shirt: 'M8 3a4 4 0 0 0 8 0l6 3-2 6-3-1v10H7V11l-3 1-2-6Z',
    apple: 'M12 9C2 2 0 15 7 21c2 2 4 0 5 0s3 2 5 0c7-6 5-19-5-12ZM12 8q1-5 5-6m-6 5q-4 0-5-5 5 0 5 5Z',
    pencil: 'M14 6l4 4M3 21l5-1L21 7q1-1-1-3t-3-1L4 16Z',
    file: 'M5 2h9l5 5v15H5ZM14 2v6h5M9 13h6m-6 4h4',
    clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
    shield: 'M12 2Q9 5 4 5v6q0 7 8 11 8-4 8-11V5q-5 0-8-3ZM9 12l2 2 4-5',
    help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3l-1 1v1m0 3v.2',
    close: 'M5 5l14 14M5 19 19 5',
    sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
    moon: 'M20.5 15A9.5 9.5 0 0 1 9 3.5 9.4 9.4 0 1 0 20.5 15ZM17 3v5m-2.5-2.5h5',
    minimize: 'M4 10h6V4m4 16v-6h6M4 4l6 6m4 4 6 6',
    check: 'M4 12l5 5L20 6',
    shuffle: 'M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3',
  };
  function icon(name) {
    return (
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
      line[name] +
      '"/></svg>'
    );
  }
  const samples = {
    'notes.txt':
      '<path fill="#fffdf3" d="M5 1h12v2h2v2h2v2h2v18H5Z"/><path fill="#9acdef" d="M16 2v6h6v16H6v-2h14V10h-6V2Z"/><path d="M16 1v7h7" stroke="#382937" stroke-width="2" fill="none"/><path fill="#539fc7" d="M9 12h10v2H9zm0 4h10v2H9zm0 4h6v2H9Z"/>',
    'photo.png':
      '<path fill="#fff" d="M2 4h24v19H2Z"/><path fill="#8cd6ff" d="M4 6h20v14H4Z"/><path fill="#ffeb75" d="M7 8h4v4H7Z"/><path fill="#55ac76" d="M4 17h3v-2h3v-2h3v2h4v2h3v3H4Z"/><path fill="#8dd958" d="M12 19h2v-3h3v-3h2v-2h2v2h3v7H12Z"/>',
    'old.zip':
      '<path fill="#e3c4ff" d="M5 1h12v2h2v2h2v2h2v18H5Z"/><path fill="#b88deb" d="M16 2v7h6v15H6v-2h14V10h-6V2Z"/><path fill="#574071" d="M10 2h2v3h-2zm-2 3h2v3H8zm2 3h2v3h-2zm-2 3h2v3H8zm0 3h5v6H8Z"/><path fill="#ffe46a" d="M9 15h3v3H9Z"/>',
  };
  function file(name) {
    return (
      '<svg aria-hidden="true" viewBox="0 0 28 27" shape-rendering="crispEdges">' +
      '<g fill="none" stroke-width="3" stroke="#362635">' +
      samples[name].split('/>')[0] +
      '/></g>' +
      samples[name] +
      '</svg>'
    );
  }
  const heart =
    '<svg viewBox="0 0 13 12" aria-hidden="true" shape-rendering="crispEdges"><path fill="#652c38" d="M2 0h3v1h3V0h3v1h1v1h1v4h-1v1h-1v1h-1v1H9v1H8v1H7v1H6v-1H5v-1H4V9H3V8H2V7H1V6H0V2h1V1h1Z"/><path fill="#ff6669" d="M2 1h3v1h1v1h1V2h1V1h3v1h1v4h-2v1H9v1H8v1H7v1H6V9H5V8H4V7H3V6H2V5H1V2h1Z"/><path fill="#fff" d="M2 2h2v1H3v1H2Z"/></svg>';
  return { icon, file, heart, files: Object.keys(samples) };
})();
