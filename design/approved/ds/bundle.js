/* @ds-bundle: {"format":4,"namespace":"EdForge","components":[]} */
/* EdForge preview helpers: Lucide icon paths (outline, 1.75 stroke) and the motion switch.
   Product code uses lucide-react and framer-motion; this file only serves the previews. */
(function () {
  var P = {
    'calendar-days': ['<path d="M8 2v4"/>', '<path d="M16 2v4"/>', '<rect width="18" height="18" x="3" y="4" rx="2"/>', '<path d="M3 10h18"/>', '<path d="M8 14h.01"/>', '<path d="M12 14h.01"/>', '<path d="M16 14h.01"/>', '<path d="M8 18h.01"/>', '<path d="M12 18h.01"/>', '<path d="M16 18h.01"/>'],
    'file-text': ['<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/>', '<path d="M14 2v4a2 2 0 0 0 2 2h4"/>', '<path d="M10 9H8"/>', '<path d="M16 13H8"/>', '<path d="M16 17H8"/>'],
    'heart-pulse': ['<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>', '<path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>'],
    'layout-grid': ['<rect width="7" height="7" x="3" y="3" rx="1"/>', '<rect width="7" height="7" x="14" y="3" rx="1"/>', '<rect width="7" height="7" x="14" y="14" rx="1"/>', '<rect width="7" height="7" x="3" y="14" rx="1"/>'],
    'chevrons-up-down': ['<path d="m7 15 5 5 5-5"/>', '<path d="m7 9 5-5 5 5"/>'],
    'log-out': ['<path d="m16 17 5-5-5-5"/>', '<path d="M21 12H9"/>', '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>'],
    'languages': ['<path d="m5 8 6 6"/>', '<path d="m4 14 6-6 2-3"/>', '<path d="M2 5h12"/>', '<path d="M7 2h1"/>', '<path d="m22 22-5-10-5 10"/>', '<path d="M14 18h6"/>'],
    'sun': ['<circle cx="12" cy="12" r="4"/>', '<path d="M12 2v2"/>', '<path d="M12 20v2"/>', '<path d="m4.93 4.93 1.41 1.41"/>', '<path d="m17.66 17.66 1.41 1.41"/>', '<path d="M2 12h2"/>', '<path d="M20 12h2"/>', '<path d="m6.34 17.66-1.41 1.41"/>', '<path d="m19.07 4.93-1.41 1.41"/>'],
    'moon': ['<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'],
    'list-checks': ['<path d="m3 17 2 2 4-4"/>', '<path d="m3 7 2 2 4-4"/>', '<path d="M13 6h8"/>', '<path d="M13 12h8"/>', '<path d="M13 18h8"/>'],
    'bed-double': ['<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/>', '<path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/>', '<path d="M12 4v6"/>', '<path d="M2 18h20"/>'],
    'door-open': ['<path d="M11 20H2"/>', '<path d="M11 4.562v16.157a1 1 0 0 0 1.242.97L19 20V5.562a2 2 0 0 0-1.515-1.94l-4-1A2 2 0 0 0 11 4.561z"/>', '<path d="M11 4H8a2 2 0 0 0-2 2v14"/>', '<path d="M14 12h.01"/>', '<path d="M22 20h-3"/>'],
    'navigation': ['<polygon points="3 11 22 2 13 21 11 13 3 11"/>'],
    'route': ['<circle cx="6" cy="19" r="3"/>', '<path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/>', '<circle cx="18" cy="5" r="3"/>'],
    'bus': ['<path d="M8 6v6"/>', '<path d="M15 6v6"/>', '<path d="M2 12h19.6"/>', '<path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/>', '<circle cx="7" cy="18" r="2"/>', '<path d="M9 18h5"/>', '<circle cx="16" cy="18" r="2"/>'],
    'graduation-cap': ['<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/>', '<path d="M22 10v6"/>', '<path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>'],
    'school': ['<path d="M14 22v-4a2 2 0 1 0-4 0v4"/>', '<path d="m18 10 3.447 1.724a1 1 0 0 1 .553.894V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7.382a1 1 0 0 1 .553-.894L6 10"/>', '<path d="M18 5v17"/>', '<path d="m4 6 7.106-3.553a2 2 0 0 1 1.788 0L20 6"/>', '<path d="M6 5v17"/>', '<circle cx="12" cy="9" r="2"/>'],
    'house': ['<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/>', '<path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'],
    search: ['<circle cx="11" cy="11" r="8"/>', '<path d="m21 21-4.3-4.3"/>'],
    'chevron-right': ['<path d="m9 18 6-6-6-6"/>'],
    'chevron-left': ['<path d="m15 18-6-6 6-6"/>'],
    'chevron-down': ['<path d="m6 9 6 6 6-6"/>'],
    x: ['<path d="M18 6 6 18"/>', '<path d="m6 6 12 12"/>'],
    check: ['<path d="M20 6 9 17l-5-5"/>'],
    more: ['<circle cx="12" cy="12" r="1"/>', '<circle cx="19" cy="12" r="1"/>', '<circle cx="5" cy="12" r="1"/>'],
    plus: ['<path d="M5 12h14"/>', '<path d="M12 5v14"/>'],
    minus: ['<path d="M5 12h14"/>'],
    home: ['<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/>', '<path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'],
    users: ['<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>', '<circle cx="9" cy="7" r="4"/>', '<path d="M22 21v-2a4 4 0 0 0-3-3.87"/>', '<path d="M16 3.13a4 4 0 0 1 0 7.75"/>'],
    cap: ['<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/>', '<path d="M22 10v6"/>', '<path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>'],
    wallet: ['<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/>', '<path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>'],
    calendar: ['<rect x="3" y="4" width="18" height="18" rx="2"/>', '<path d="M16 2v4"/>', '<path d="M8 2v4"/>', '<path d="M3 10h18"/>'],
    alert: ['<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/>', '<path d="M12 9v4"/>', '<path d="M12 17h.01"/>'],
    clock: ['<circle cx="12" cy="12" r="10"/>', '<path d="M12 6v6l4 2"/>'],
    receipt: ['<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/>', '<path d="M14 8H8"/>', '<path d="M16 12H8"/>', '<path d="M13 16H8"/>'],
    clipboard: ['<rect x="8" y="2" width="8" height="4" rx="1"/>', '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>', '<path d="m9 14 2 2 4-4"/>'],
    upload: ['<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>', '<path d="m17 8-5-5-5 5"/>', '<path d="M12 3v12"/>'],
    inbox: ['<path d="M22 12h-6l-2 3h-4l-2-3H2"/>', '<path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>'],
    undo: ['<path d="M3 7v6h6"/>', '<path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>'],
    arrow: ['<path d="M5 12h14"/>', '<path d="m12 5 7 7-7 7"/>'],
    trash: ['<path d="M3 6h18"/>', '<path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>', '<path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>'],
    filter: ['<path d="M21 4h-7"/>', '<path d="M10 4H3"/>', '<path d="M21 12h-9"/>', '<path d="M8 12H3"/>', '<path d="M21 20h-5"/>', '<path d="M12 20H3"/>', '<path d="M14 2v4"/>', '<path d="M8 10v4"/>', '<path d="M16 18v4"/>'],
    file: ['<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/>', '<path d="M14 2v4a2 2 0 0 0 2 2h4"/>'],
    grid: ['<rect width="7" height="7" x="3" y="3" rx="1"/>', '<rect width="7" height="7" x="14" y="3" rx="1"/>', '<rect width="7" height="7" x="14" y="14" rx="1"/>', '<rect width="7" height="7" x="3" y="14" rx="1"/>'],
    presentation: ['<path d="M2 3h20"/>', '<path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/>', '<path d="m7 21 5-5 5 5"/>'],
    message: ['<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>'],
    pencil: ['<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>', '<path d="m15 5 4 4"/>'],
    'panel-left': ['<rect width="18" height="18" x="3" y="3" rx="2"/>', '<path d="M9 3v18"/>'],
    printer: ['<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />', '<path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6" />', '<rect x="6" y="14" width="12" height="8" rx="1" />'],
    share: ['<path d="M12 2v13" />', '<path d="m16 6-4-4-4 4" />', '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />'],
    'wifi-off': ['<path d="M12 20h.01" />', '<path d="M8.5 16.429a5 5 0 0 1 7 0" />', '<path d="M5 12.859a10 10 0 0 1 5.17-2.69" />', '<path d="M19 12.859a10 10 0 0 0-2.007-1.523" />', '<path d="M2 8.82a15 15 0 0 1 4.177-2.643" />', '<path d="M22 8.82a15 15 0 0 0-11.288-3.764" />', '<path d="m2 2 20 20" />'],
    refresh: ['<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />', '<path d="M21 3v5h-5" />', '<path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />', '<path d="M8 16H3v5" />'],
    percent: ['<line x1="19" x2="5" y1="5" y2="19" />', '<circle cx="6.5" cy="6.5" r="2.5" />', '<circle cx="17.5" cy="17.5" r="2.5" />'],
    'file-signature': ['<path d="M14.364 13.634a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506l4.013-4.009a1 1 0 0 0-3.004-3.004z" />', '<path d="M14.487 7.858A1 1 0 0 1 14 7V2" />', '<path d="M20 19.645V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l2.516 2.516" />', '<path d="M8 18h1" />'],
    chart: ['<path d="M3 3v16a2 2 0 0 0 2 2h16" />', '<path d="M18 17V9" />', '<path d="M13 17V5" />', '<path d="M8 17v-3" />'],
    smartphone: ['<rect x="6" y="2" width="12" height="20" rx="2" ry="2" />', '<path d="M12 18h.01" />'],
    landmark: ['<path d="M10 18v-7" />', '<path d="M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z" />', '<path d="M14 18v-7" />', '<path d="M18 18v-7" />', '<path d="M3 22h18" />', '<path d="M6 18v-7" />'],
    'qr-code': ['<rect width="5" height="5" x="3" y="3" rx="1" />', '<rect width="5" height="5" x="16" y="3" rx="1" />', '<rect width="5" height="5" x="3" y="16" rx="1" />', '<path d="M21 16h-3a2 2 0 0 0-2 2v3" />', '<path d="M21 21v.01" />', '<path d="M12 7v3a2 2 0 0 1-2 2H7" />', '<path d="M3 12h.01" />', '<path d="M12 3h.01" />', '<path d="M12 16v.01" />', '<path d="M16 12h1" />', '<path d="M21 12v.01" />', '<path d="M12 21v-1" />'],
    settings: ['<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />', '<circle cx="12" cy="12" r="3" />'],
    'calendar-clock': ['<path d="M16 2v3" />', '<path d="M17 15.5v1.7l1 .625" />', '<path d="M21 8.936V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.935" />', '<path d="M3 9h9.873" />', '<path d="M8 2v3" />', '<circle cx="17" cy="17" r="5" />'],
    phone: ['<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>'],
    menu: ['<path d="M4 12h16"/>', '<path d="M4 6h16"/>', '<path d="M4 18h16"/>'],
    banknote: ['<rect width="20" height="12" x="2" y="6" rx="2"/>', '<circle cx="12" cy="12" r="2"/>', '<path d="M6 12h.01M18 12h.01"/>'],
    send: ['<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/>', '<path d="m21.854 2.147-10.94 10.939"/>'],
    download: ['<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>', '<path d="m7 10 5 5 5-5"/>', '<path d="M12 15V3"/>'],
    switch: ['<path d="M8 3 4 7l4 4"/>', '<path d="M4 7h16"/>', '<path d="m16 21 4-4-4-4"/>', '<path d="M20 17H4"/>']
  };
  function icon(name, cls) {
    return '<svg class="ef-ico ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[name] || []).join('') + '</svg>';
  }
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  function reduced() { return mq.matches; }
  function onMotionChange(fn) { if (mq.addEventListener) mq.addEventListener('change', fn); }
  /* Token-driven Web Animations helper: element.animate with the system's curves. */
  var EASE = {
    out: 'cubic-bezier(0.16, 1, 0.3, 1)', inOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
    in: 'cubic-bezier(0.4, 0, 1, 1)', sheet: 'cubic-bezier(0.32, 0.72, 0, 1)', spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)'
  };
  var DUR = { instant: 80, fast: 150, base: 220, slow: 320, data: 600 };
  function play(el, frames, dur, ease) {
    if (reduced()) { var last = frames[frames.length - 1]; for (var k in last) el.style[k] = last[k]; return { finished: Promise.resolve() }; }
    return el.animate(frames, { duration: DUR[dur] || dur, easing: EASE[ease] || ease, fill: 'both' });
  }
  function countTo(el, from, to, fmt) {
    fmt = fmt || function (v) { return Math.round(v).toLocaleString('en-IN'); };
    if (reduced()) { el.textContent = fmt(to); return; }
    var t0 = performance.now(), d = DUR.data;
    function step(t) {
      var p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 4);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  // Photo stand-ins for review screens (A-1): a flat, grey head-and-shoulders placeholder that says "a photo goes here",
  // different for each person so rosters still read as people. No skin tones, features or shading. The app uses real photos.
  function hashOf(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  var SKIN = ['#a9b0b3', '#9da5a8', '#b3b9bb', '#959da0', '#a3abae'];
  var HAIR = ['#5d6568', '#535b5e', '#676f72', '#4b5255'];
  var WALL = ['#e3e6e7', '#dfe3e4', '#e6e8e8'], ID = ['#dfe5ea', '#e2e7eb'];
  var UNIFORM = ['#7f888c', '#868f93', '#798286'];
  var CLOTHES = ['#8a9396', '#7d8689', '#939b9e', '#858d90'];
  function face(name, kind, hair) {
    var h = hashOf(String(name || '') + (kind || '')), p = function (a, k) { return a[(h >>> k) % a.length]; };
    var skin = p(SKIN, 0), hc = p(HAIR, 3), wall = kind === 'student' ? p(ID, 6) : p(WALL, 6);
    var cloth = kind === 'student' ? p(UNIFORM, 9) : p(CLOTHES, 9);
    var long = hair ? hair === 'long' : ((h >>> 12) % 3) === 0, tilt = ((h >>> 15) % 7) - 3, hx = 50 + ((h >>> 18) % 7) - 3;
    var hairBack = long ? '<path d="M' + (hx - 21) + ' 40 Q' + (hx - 24) + ' 78 ' + (hx - 14) + ' 92 L' + (hx + 14) + ' 92 Q' + (hx + 24) + ' 78 ' + (hx + 21) + ' 40 Z" fill="' + hc + '"/>' : '';
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
      '<rect width="100" height="100" fill="' + wall + '"/>' +
      '<g transform="rotate(' + tilt + ' 50 60) translate(50 46) scale(1.42) translate(-50 -46)">' + hairBack +
      '<path d="M8 104 Q12 74 ' + (hx - 6) + ' 70 L' + (hx + 6) + ' 70 Q88 74 92 104 Z" fill="' + cloth + '"/>' +
      '<rect x="' + (hx - 7) + '" y="56" width="14" height="16" rx="6" fill="' + skin + '"/>' +
      '<ellipse cx="' + hx + '" cy="44" rx="16" ry="19.5" fill="' + skin + '"/>' +
      '<path d="M' + (hx - 17) + ' 44 Q' + (hx - 18) + ' 22 ' + hx + ' 22 Q' + (hx + 18) + ' 22 ' + (hx + 17) + ' 44 Q' + (hx + 12) + ' 31 ' + hx + ' 31 Q' + (hx - 12) + ' 31 ' + (hx - 17) + ' 44 Z" fill="' + hc + '"/>' +
      '</g></svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  /* Move a face from its seat (an element or a rect taken before re-rendering) to the tray (RC-7): the tray copy starts where the seat is and settles. */
  function fly(fromEl, toEl) {
    if (!fromEl || !toEl || reduced()) return;
    var a = fromEl.getBoundingClientRect ? fromEl.getBoundingClientRect() : fromEl, b = toEl.getBoundingClientRect();
    if (!b.width) return;
    toEl.animate([{ transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + (a.width / b.width) + ')', opacity: .6 }, { transform: 'none', opacity: 1 }],
      { duration: DUR.slow, easing: EASE.spring, fill: 'both' });
  }
  /* School paper (SP-1..SP-6): what a school hands out (ID cards now; report cards, receipts and certificates follow) wears the
     school's brand, never EdForge's. A brand is the school's own data: logo, colour, names, motto, address. Review screens use
     these fictional brands; the app reads Settings > School > Brand and documents. */
  var BRANDS = {
    scoggins: { en: 'Scoggins Middle School', ne: 'स्कगिन्स माध्यमिक विद्यालय', mono: 'SMS', color: '#1d3a6e', crest: 'shield', est: '2041', motto: { en: 'Learning with purpose', ne: 'उद्देश्यसहितको सिकाइ' }, addr: { en: 'Lazimpat, Kathmandu · 01-4412345', ne: 'लाजिम्पाट, काठमाडौं · ०१-४४१२३४५' }, template: 'band' },
    janata: { en: 'Janata Secondary School', ne: 'जनता माध्यमिक विद्यालय', mono: 'ज', color: '#1f6b45', crest: 'seal', est: '2028', motto: { en: 'Education for all', ne: 'सबैका लागि शिक्षा' }, addr: { en: 'Bharatpur-10, Chitwan · 056-520411', ne: 'भरतपुर-१०, चितवन · ०५६-५२०४११' }, template: 'band' },
    hillside: { en: 'Hillside Boarding School', ne: 'हिलसाइड बोर्डिङ स्कुल', mono: 'HBS', color: '#7a2331', crest: 'wordmark', est: '2052', motto: { en: 'Stand tall, serve well', ne: 'उभिऊ, सेवा गर' }, addr: { en: 'Pokhara-17, Kaski · 061-430210', ne: 'पोखरा-१७, कास्की · ०६१-४३०२१०' }, template: 'tall', accent: '#c9a227' }
  };
  function hexRgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  function relLum(h) { return hexRgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0); }
  function ratio(a, b) { var x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function shade(h, f) { return '#' + hexRgb(h).map(function (v) { return ('0' + Math.round(v * f).toString(16)).slice(-2); }).join(''); }
  /* SP-3: the school picks any colour; EdForge keeps it legible. Words in the brand colour on paper darken until 4.5:1, and words
     on a brand fill are white or near-black, whichever reads. */
  function brandOf(key) {
    var b = typeof key === 'object' && key ? key : (BRANDS[key] || BRANDS.scoggins), ink = b.color, n = 0;
    while (ratio(ink, '#ffffff') < 4.5 && n++ < 20) ink = shade(ink, 0.9);
    var on = ratio('#ffffff', b.color) >= 4.5 ? '#ffffff' : '#1a1814';
    return { b: b, ink: ink, on: on };
  }
  function crest(B, size, ne) {
    var c = B.b.color, on = B.on, m = B.b.mono, s = size || 40, fs = m.length > 2 ? 0.3 : m.length > 1 ? 0.36 : 0.46;
    var t = '<text x="50" y="' + (B.b.crest === 'shield' ? 56 : 58) + '" text-anchor="middle" font-family="Anek Latin, Anek Devanagari, Inter, sans-serif" font-weight="650" font-size="' + Math.round(100 * fs) + '" fill="' + (B.b.crest === 'seal' ? c : on) + '">' + m + '</text>';
    var shape = B.b.crest === 'shield' ? '<path d="M50 4 L90 16 V48 C90 74 72 90 50 97 C28 90 10 74 10 48 V16 Z" fill="' + c + '"/><path d="M50 12 L83 22 V48 C83 69 68 82 50 89 C32 82 17 69 17 48 V22 Z" fill="none" stroke="' + on + '" stroke-opacity=".55" stroke-width="2"/>'
      : B.b.crest === 'seal' ? '<circle cx="50" cy="50" r="46" fill="#fff" stroke="' + c + '" stroke-width="6"/><circle cx="50" cy="50" r="36" fill="none" stroke="' + c + '" stroke-width="1.5"/>'
      : '<rect x="4" y="4" width="92" height="92" rx="18" fill="' + c + '"/>' + (B.b.accent ? '<rect x="18" y="74" width="64" height="5" rx="2.5" fill="' + B.b.accent + '"/>' : '');
    return '<span class="sp-plate" style="width:' + (s + 8) + 'px;height:' + (s + 8) + 'px"><svg class="sp-crest" viewBox="0 0 100 100" width="' + s + '" height="' + s + '" role="img" aria-label="' + (ne ? B.b.ne + 'को लोगो' : B.b.en + ' logo') + '">' + shape + t + '</svg></span>';
  }
  /* EdForge.idCard(o): o = { school: key|brand, lang: 'en'|'ne', kind: 'student'|'staff', name, nameAlt, photo, fields: [{l, v}],
     back: [{l, v}], valid, side: 'front'|'back'|'both', template: 'band'|'tall', width } -> HTML of a printed ID-1 card (85.6 x 54 mm). */
  function idCard(o) {
    var B = brandOf(o.school), b = B.b, ne = o.lang === 'ne', tpl = o.template || b.template || 'band', tall = tpl === 'tall';
    var w = o.width || (tall ? 244 : 360), h = Math.round(tall ? w * 1.585 : w / 1.585);
    var vars = '--sp-brand:' + b.color + ';--sp-on:' + B.on + ';--sp-ink:' + B.ink + ';--sp-accent:' + (b.accent || B.on) + ';width:' + w + 'px;height:' + h + 'px';
    var title = ne ? b.ne : b.en, kindW = o.kind === 'staff' ? (ne ? 'कर्मचारी परिचयपत्र' : 'Staff identity card') : (ne ? 'विद्यार्थी परिचयपत्र' : 'Student identity card');
    var head = '<div class="sp-head">' + crest(B, tall ? 38 : 34, ne) + '<div class="sp-sch"><b>' + title + '</b><small>' + (ne ? b.motto.ne : b.motto.en) + '</small></div></div>';
    var fields = (o.fields || []).map(function (f) { return '<div class="sp-f"><span>' + f.l + '</span><b>' + f.v + '</b></div>'; }).join('');
    var front = '<div class="sp-card sp-' + tpl + '" style="' + vars + '" role="img" aria-label="' + kindW + ', ' + o.name + '">' + head +
      '<div class="sp-body"><img class="sp-photo" alt="" src="' + (o.photo || '') + '"><div class="sp-who"><b class="sp-name">' + o.name + '</b>' + (o.nameAlt ? '<span class="sp-alt">' + o.nameAlt + '</span>' : '') + '<div class="sp-fs">' + fields + '</div></div></div>' +
      '<div class="sp-foot"><span>' + kindW + '</span>' + (o.valid ? '<span>' + o.valid + '</span>' : '') + '</div></div>';
    if (o.side === 'front') return front;
    var back = '<div class="sp-card sp-back sp-' + tpl + '" style="' + vars + '" role="img" aria-label="' + kindW + (ne ? ', पछाडि' : ', back') + '">' +
      '<div class="sp-bf">' + (o.back || []).map(function (f) { return '<div class="sp-f"><span>' + f.l + '</span><b>' + f.v + '</b></div>'; }).join('') + '</div>' +
      '<p class="sp-ret">' + (ne ? 'भेटिएमा कृपया विद्यालयमा फर्काउनुहोस्:' : 'If found, please return to') + '<br><b>' + title + '</b><br>' + (ne ? b.addr.ne : b.addr.en) + '</p>' +
      '<div class="sp-sign"><i></i><span>' + (ne ? 'प्रधानाध्यापक' : 'Principal') + '</span></div></div>';
    return o.side === 'back' ? back : '<div class="sp-pair">' + front + back + '</div>';
  }
  window.EdForge = { icon: icon, reduced: reduced, onMotionChange: onMotionChange, play: play, countTo: countTo, face: face, fly: fly, idCard: idCard, brand: brandOf, brands: BRANDS, crest: crest, EASE: EASE, DUR: DUR };
})();
