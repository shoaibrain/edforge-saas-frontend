/* EdForge shell kit (N-14), drawn from the Shell review screens. One call draws the approved chrome for a device:
   desktop sidebar with the N-12 fold and the top bar with its search field; iPad header and floating glass dock;
   phone bar (glass once the title passes under it, DK-11) and dock (condenses on scroll, DK-4); the account circle
   (always you, with your photo, A-1) and its menu (N-3). No screen draws a device status bar.

     EdShell.mount({ device, theme, lang, persona, size, area, place, title, ... }, contentHtml)   // into #app
     EdShell.frame(opts, contentHtml) -> html                                                      // or place it yourself
     EdShell.fromURL() -> { device, theme, lang, persona, size, state }                            // the review address contract

   opts: device 'phone' | 'ipad' | 'desktop'; lang 'en' | 'ne'; persona an id ('admin', 'principal', 'teacher',
   'accountant', 'nurse', 'parent') or { en, ne, role, roleNe, kind }; size 'one' | 'few' | 'many' (SC rules);
   area 'academics' | 'people' | 'finance' (omit on root places); place: the area's place id ('students', 'invoices', ...)
   or a root place ('today', 'calendar', 'students' for a teacher ...); title; sub (line under the title);
   action (desktop and iPad title-row buttons); phoneAction (a .pact button in the phone bar); ipadAction; back (words of
   the back button, phone and iPad); crumb; rail (desktop sidebar folded); menu (account menu open); condensed (dock);
   pushed + dockActions (a pushed page on touch: the dock becomes its actions); task (no dock); overlay (a panel or
   sheet html: it owns the screen's one filled button, P-2); search false (no search field); searchHint; wide; noTitle; all
   (the All schools group page head, SC-9); trial (the account menu's trial note); readOnly;
   school { en, ne, mk, mkNe, district, districtNe } (the school the screen is in; default Scoggins Middle School).
   A persona object may carry places (its root places, [{ id, en, ne, icon, badge }], for roles with no built-in list such as
   warden, driver or staff, D-13) and rights (an array of right names for can(): seeFees, decideLeave, admit, takePayment, settings).
   A module's places are its dock (four at most); its more list (finance: plans, reports, setup) shows only as sidebar sub-places,
   and on touch the dock lights the place that owns it (plans under Accounts, reports under Overview; Fee setup is reached from Settings).
   EdShell.wireScroll() wires the scroll edge, the title moving into the bar, the dock's look over light or dark surfaces
   and dock condensing, after EdShell.frame(); mount() does it itself.
   EdShell.table(o) draws the approved data table (DT-1..DT-5, N-13); its API is above the table code at the end of this file.
   Needs tokens.css, bundle.css and bundle.js loaded first. */
(function () {
  var ICONS = {"check": ["<path d=\"M20 6 9 17l-5-5\"/>"], "house": ["<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\"/>", "<path d=\"M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>"], "graduation-cap": ["<path d=\"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z\"/>", "<path d=\"M22 10v6\"/>", "<path d=\"M6 12.5V16a6 3 0 0 0 12 0v-3.5\"/>"], "users": ["<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/>", "<path d=\"M16 3.128a4 4 0 0 1 0 7.744\"/>", "<path d=\"M22 21v-2a4 4 0 0 0-3-3.87\"/>", "<circle cx=\"9\" cy=\"7\" r=\"4\"/>"], "wallet": ["<path d=\"M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1\"/>", "<path d=\"M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4\"/>"], "presentation": ["<path d=\"M2 3h20\"/>", "<path d=\"M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3\"/>", "<path d=\"m7 21 5-5 5 5\"/>"], "calendar-days": ["<path d=\"M8 2v4\"/>", "<path d=\"M16 2v4\"/>", "<rect width=\"18\" height=\"18\" x=\"3\" y=\"4\" rx=\"2\"/>", "<path d=\"M3 10h18\"/>", "<path d=\"M8 14h.01\"/>", "<path d=\"M12 14h.01\"/>", "<path d=\"M16 14h.01\"/>", "<path d=\"M8 18h.01\"/>", "<path d=\"M12 18h.01\"/>", "<path d=\"M16 18h.01\"/>"], "banknote": ["<rect width=\"20\" height=\"12\" x=\"2\" y=\"6\" rx=\"2\"/>", "<circle cx=\"12\" cy=\"12\" r=\"2\"/>", "<path d=\"M6 12h.01M18 12h.01\"/>"], "file-text": ["<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\"/>", "<path d=\"M14 2v4a2 2 0 0 0 2 2h4\"/>", "<path d=\"M10 9H8\"/>", "<path d=\"M16 13H8\"/>", "<path d=\"M16 17H8\"/>"], "heart-pulse": ["<path d=\"M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z\"/>", "<path d=\"M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27\"/>"], "message": ["<path d=\"M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z\"/>"], "layout-grid": ["<rect width=\"7\" height=\"7\" x=\"3\" y=\"3\" rx=\"1\"/>", "<rect width=\"7\" height=\"7\" x=\"14\" y=\"3\" rx=\"1\"/>", "<rect width=\"7\" height=\"7\" x=\"14\" y=\"14\" rx=\"1\"/>", "<rect width=\"7\" height=\"7\" x=\"3\" y=\"14\" rx=\"1\"/>"], "calendar": ["<path d=\"M8 2v4\"/>", "<path d=\"M16 2v4\"/>", "<rect width=\"18\" height=\"18\" x=\"3\" y=\"4\" rx=\"2\"/>", "<path d=\"M3 10h18\"/>"], "clock": ["<circle cx=\"12\" cy=\"12\" r=\"10\"/>", "<polyline points=\"12 6 12 12 16 14\"/>"], "settings": ["<path d=\"M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z\"/>", "<circle cx=\"12\" cy=\"12\" r=\"3\"/>"], "panel-left": ["<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/>", "<path d=\"M9 3v18\"/>"], "search": ["<path d=\"m21 21-4.34-4.34\"/>", "<circle cx=\"11\" cy=\"11\" r=\"8\"/>"], "chevron-left": ["<path d=\"m15 18-6-6 6-6\"/>"], "chevron-right": ["<path d=\"m9 18 6-6-6-6\"/>"], "chevron-down": ["<path d=\"m6 9 6 6 6-6\"/>"], "chevrons-up-down": ["<path d=\"m7 15 5 5 5-5\"/>", "<path d=\"m7 9 5-5 5 5\"/>"], "log-out": ["<path d=\"m16 17 5-5-5-5\"/>", "<path d=\"M21 12H9\"/>", "<path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\"/>"], "languages": ["<path d=\"m5 8 6 6\"/>", "<path d=\"m4 14 6-6 2-3\"/>", "<path d=\"M2 5h12\"/>", "<path d=\"M7 2h1\"/>", "<path d=\"m22 22-5-10-5 10\"/>", "<path d=\"M14 18h6\"/>"], "sun": ["<circle cx=\"12\" cy=\"12\" r=\"4\"/>", "<path d=\"M12 2v2\"/>", "<path d=\"M12 20v2\"/>", "<path d=\"m4.93 4.93 1.41 1.41\"/>", "<path d=\"m17.66 17.66 1.41 1.41\"/>", "<path d=\"M2 12h2\"/>", "<path d=\"M20 12h2\"/>", "<path d=\"m6.34 17.66-1.41 1.41\"/>", "<path d=\"m19.07 4.93-1.41 1.41\"/>"], "contrast": ["<circle cx=\"12\" cy=\"12\" r=\"10\"/>", "<path d=\"M12 18a6 6 0 0 0 0-12v12z\"/>"], "moon": ["<path d=\"M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z\"/>"], "school": ["<path d=\"M14 22v-4a2 2 0 1 0-4 0v4\"/>", "<path d=\"m18 10 3.447 1.724a1 1 0 0 1 .553.894V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7.382a1 1 0 0 1 .553-.894L6 10\"/>", "<path d=\"M18 5v17\"/>", "<path d=\"m4 6 7.106-3.553a2 2 0 0 1 1.788 0L20 6\"/>", "<path d=\"M6 5v17\"/>", "<circle cx=\"12\" cy=\"9\" r=\"2\"/>"], "x": ["<path d=\"M18 6 6 18\"/>", "<path d=\"m6 6 12 12\"/>"]};
  var DEV = { phone: [390, 844], ipad: [1180, 820], desktop: [1440, 900] };
  var ctx = { device: 'desktop', theme: 'light', lang: 'en', persona: 'admin', size: 'one' };
  var root = document.documentElement;
  function use(o) {
    o = o || {};
    if (DEV[o.device]) ctx.device = o.device;
    ctx.phone = ctx.device === 'phone'; ctx.ipad = ctx.device === 'ipad'; ctx.desktop = ctx.device === 'desktop'; ctx.touch = !ctx.desktop;
    if (o.lang) ctx.lang = o.lang === 'ne' ? 'ne' : 'en';
    ctx.ne = ctx.lang === 'ne';
    if (o.theme) ctx.theme = o.theme;
    if (o.size) ctx.size = ({ one: 1, few: 1, many: 1 })[o.size] ? o.size : 'one';
    if (o.school && o.school.en) { SCHOOL = { en: o.school.en, ne: o.school.ne || o.school.en, mk: o.school.mk || initials(o.school.en), mkNe: o.school.mkNe || o.school.mk || initials(o.school.en), district: o.school.district || '', districtNe: o.school.districtNe || o.school.district || '' }; FEW[0] = SCHOOL; }
    if (o.persona && typeof o.persona === 'object') { PERSONAS.custom = o.persona; ctx.persona = 'custom'; }
    else if (o.persona) ctx.persona = PERSONAS[o.persona] ? o.persona : 'admin';
  }
  function ic(name, cls) {
    var p = ICONS[name];
    if (!p) return window.EdForge ? EdForge.icon(name, cls) : '';
    return '<svg class="ef-ico ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + p.join('') + '</svg>';
  }
  /* Place glyphs (DK-14): EdForge's own drawings for the places in the dock and the sidebar, each a thing from a
     Nepali school's day: the school house, the exercise book, a grown-up with a child, the fee receipt with its stamp,
     the class board, the ID card, the hanging wall calendar, the thaili (the cloth money pouch), the first-aid box, the note home,
     the day's spine, the register. 24 grid, 1.7 line, round ends. Where you are, the glyph fills with ink and its
     details are cut out of the fill; elsewhere it is drawn in line. b = body (fills), i = details cut from the body,
     o = open lines, k = a shape behind the body, f = a shape in front with fi cut from it. */
  var GLY = {
    today: { b: '<path d="M5 9.6 12 4.3l7 5.3V20H5Z"/>', i: '<path d="M10 20v-3.2a2 2 0 0 1 4 0V20"/>', o: '<path d="M2.8 11.3 12 4.3l9.2 7"/>' },
    academics: { b: '<rect x="5" y="3" width="14" height="18" rx="2"/>', i: '<path d="M8.6 3v18"/><rect x="11.4" y="7" width="5" height="3.4" rx=".8"/>' },
    people: { b: '<circle cx="9" cy="7.4" r="3.1"/><path d="M3.4 20v-1.1a5.6 5.6 0 0 1 11.2 0V20Z"/>', k: '<circle cx="17.5" cy="10.8" r="2.3"/><path d="M14.4 20v-.9a3.6 3.6 0 0 1 7.2 0V20Z"/>' },
    finance: { b: '<path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21Z"/>', i: '<path d="M9 7.4h6M9 10.8h3.4"/><circle cx="14" cy="15.1" r="2"/>' },
    classes: { b: '<rect x="3" y="4" width="18" height="11.4" rx="1.6"/>', i: '<path d="M6.8 8.3h6.4M6.8 11.5h3.6"/>', o: '<path d="M8 15.4 6.2 21M16 15.4l1.8 5.6"/>' },
    students: { b: '<rect x="5" y="5" width="14" height="16" rx="2.2"/>', i: '<path d="M10.4 8.3h3.2M8.6 17.6h6.8"/><circle cx="12" cy="12.6" r="2.1"/>', o: '<path d="M12 2.2V5"/>' },
    calendar: { b: '<rect x="4" y="5.6" width="16" height="15.4" rx="2"/>', i: '<path d="M4 9.9h16M8.2 13.7h.01M12 13.7h.01M8.2 17.3h.01M12 17.3h.01"/><circle cx="15.8" cy="15.5" r="1.9"/>', o: '<path d="M9.4 5.6 12 3l2.6 2.6"/>' },
    payments: { b: '<rect x="3" y="8" width="15" height="10" rx="1.4"/>', i: '<circle cx="10.5" cy="13" r="2.1"/>', o: '<path d="M7 6.2V5.2A1.2 1.2 0 0 1 8.2 4h11.6A1.2 1.2 0 0 1 21 5.2v7.6a1.2 1.2 0 0 1-1.2 1.2h-.6"/>' },
    invoices: { b: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/>', i: '<path d="M14 3v5h5M8.4 11.6h5.4M8.4 15h2.6"/>', f: '<circle cx="17" cy="17.3" r="3.7"/>', fi: '<path d="M17 15.5v2.1h1.6"/>' },
    accounts: { b: '<path d="M9.3 9C6.1 10.6 4 13.4 4 16.1 4 19.2 7.6 21 12 21s8-1.8 8-4.9c0-2.7-2.1-5.5-5.3-7.1Z"/>', i: '<path d="M10 13.6h4"/>', o: '<path d="M9.3 9 7.7 4.9c2.8-1 5.8-1 8.6 0L14.7 9M8.8 9h6.4"/>' },
    visits: { b: '<rect x="3" y="7" width="18" height="13" rx="2.2"/>', i: '<path d="M12 10.6v6M9 13.6h6"/>', o: '<path d="M9 7V5.6A1.6 1.6 0 0 1 10.6 4h2.8A1.6 1.6 0 0 1 15 5.6V7"/>' },
    messages: { b: '<path d="M6 3h9l4 4v9.5a2 2 0 0 1-2 2h-5.2L7.6 21.5v-3H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/>', i: '<path d="M15 3v4h4M7.6 9.6h6.6M7.6 13h4.4"/>' },
    overview: { b: '<circle cx="6" cy="6.5" r="1.9"/><circle cx="6" cy="12" r="1.9"/><circle cx="6" cy="17.5" r="1.9"/>', o: '<path d="M6 8.4v1.7M6 13.9v1.7M10.5 6.5h9M10.5 12h6M10.5 17.5h7.5"/>' },
    staff: { b: '<circle cx="8.6" cy="8" r="3"/><path d="M3.2 20v-1.2a5.4 5.4 0 0 1 10.8 0V20Z"/>', k: '<circle cx="15.6" cy="7.4" r="2.8"/><path d="M10.6 20v-1.4a5 5 0 0 1 10 0V20Z"/>' },
    leave: { b: '<rect x="3" y="5" width="18" height="16" rx="2"/>', i: '<path d="M3 10h18"/><rect x="6.2" y="13.4" width="11.6" height="3.6" rx="1.8"/>', o: '<path d="M8 3v3.4M16 3v3.4"/>' },
    attendance: { b: '<rect x="4" y="3" width="16" height="18" rx="2"/>', i: '<path d="m7.4 8 1.3 1.3L11 7M13.2 8.2h3.6m-9.4 4.6 1.3 1.3 2.3-2.3M13.2 13h3.6M9.2 17.6h.01M13.2 17.6h3.6"/>' },
    exams: { b: '<rect x="4" y="3" width="12" height="17" rx="1.6"/>', i: '<path d="M7 7.4h6M7 10.8h6M7 14.2h2.6"/>', f: '<path d="m19.2 8.6 1.9 1.9-7.2 7.2-2.7.8.8-2.7Z"/>' },
    settings: { b: '<circle cx="8" cy="7" r="2.3"/><circle cx="15.5" cy="12" r="2.3"/><circle cx="9.5" cy="17" r="2.3"/>', o: '<path d="M3.5 7h2.2M10.3 7h10.2M3.5 12h9.7M17.8 12h2.7M3.5 17h3.7M11.8 17h8.7"/>' }
  };
  GLY.fees = GLY.finance;
  var gid = 0;
  function glyph(id, cls) {
    var s = GLY[id]; if (!s) return '';
    var u = 'efg' + (++gid), M = function (n, inner) { return '<mask id="' + u + n + '" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#fff"/>' + inner + '</mask>'; };
    var cut = function (x, w) { return x ? '<g fill="#000" stroke="#000" stroke-width="' + w + '" stroke-linejoin="round">' + x + '</g>' : ''; }, line = function (x) { return x ? '<g fill="none" stroke="#000" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + x + '</g>' : ''; };
    var defs = '<defs>' + M('k', cut(s.b, 4.4)) + M('r', cut(s.f, 4.4)) + M('o', line(s.i) + cut(s.f, 4.4)) + M('f', line(s.fi)) + '</defs>';
    var m = function (n, x, st) { return x ? '<g mask="url(#' + u + n + ')"' + (st ? ' class="dg-l"' : ' class="dg-f"') + '>' + x + '</g>' : ''; };
    var rest = '<g class="dg-r">' + m('k', s.k, 1) + m('r', s.b + (s.i || ''), 1) + (s.f ? '<g class="dg-l">' + s.f + (s.fi || '') + '</g>' : '') + (s.o ? '<g class="dg-l">' + s.o + '</g>' : '') + '</g>';
    var on = '<g class="dg-o">' + m('k', s.k) + m('o', s.b) + m('f', s.f) + (s.o ? '<g class="dg-l">' + s.o + '</g>' : '') + '</g>';
    return '<svg class="ef-ico dg ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + defs + rest + on + '</svg>';
  }
  function placeIcon(pl) { return glyph(pl.id) || ic(pl.icon); }
  function chev() { return ic('chevron-right', 'sm ef-chev'); }
  function PL(id, en, ne, icon, badge) { return { id: id, en: en, ne: ne, icon: icon, badge: badge || 0 }; }
  var DEVA = '०१२३४५६७८९';
  var SCHOOL = { en: 'Scoggins Middle School', ne: 'स्कगिन्स मिडल स्कूल', mk: 'SM', mkNe: 'स', district: 'Kathmandu', districtNe: 'काठमाडौं' };
  var FEW = [SCHOOL,
    { en: 'Janata Secondary School', ne: 'जनता माध्यमिक विद्यालय', mk: 'JS', mkNe: 'ज', district: 'Dhading', districtNe: 'धादिङ' },
    { en: 'Saraswati Secondary School', ne: 'सरस्वती माध्यमिक विद्यालय', mk: 'SS', mkNe: 'स', district: 'Lalitpur', districtNe: 'ललितपुर' }];
  function schoolCount() { return ctx.size === 'many' ? 300 : ctx.size === 'few' ? 3 : 1; }
  function multi() { return ctx.size !== 'one'; }

  /* ---------- people (seeded roles; ABAC matrix in packages/abac) ---------- */
  function initials(en, ne) {
    var w = (ctx.ne && ne ? ne : en).split(/\s+/).filter(Boolean);
    if (ctx.ne && ne) return Array.from(w[0])[0] + (w.length > 1 ? Array.from(w[w.length - 1])[0] : '');
    return (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase();
  }
  var STUDENTS = { 'Aarav Sharma': 1, 'Anu Sharma': 1, 'Aarati Tamang': 1, 'Bipin Thapa': 1, 'Ishan Lama': 1, 'Rohan Magar': 1, 'Anu Shrestha': 1, 'Aasha Gurung': 1, 'Prakriti Karki': 1 };
  var NOPHOTO = { 'Bipin Thapa': 1 };
  var LONG = ' Anu Bipana Prakriti Kritika Nisha Sneha Aarati Aasha Sarita Asha Sunita Pooja Gita Mina Sita Kamala Laxmi Nirmala Bina Rekha Anita Bimala Sushila Rita Deepa Sabina Maya Aarohi Anju Srijana Sabita Manisha Rojina Prabha Sarala Sapana Puja Asmita Riya Samikshya Ritika ';
  var PERSONAS = {
    admin: { en: 'Asha Thapa', ne: 'आशा थापा', role: 'Organization admin', roleNe: 'संस्था प्रशासक', kind: 'lead' },
    principal: { en: 'Bishnu Prasad Gautam', ne: 'बिष्णु प्रसाद गौतम', role: 'Principal', roleNe: 'प्रधानाध्यापक', kind: 'lead' },
    teacher: { en: 'Ramesh Adhikari', ne: 'रमेश अधिकारी', role: 'Teacher · Maths', roleNe: 'शिक्षक · गणित', kind: 'teacher' },
    accountant: { en: 'Kishor KC', ne: 'किशोर केसी', role: 'Accountant', roleNe: 'लेखापाल', kind: 'accountant' },
    nurse: { en: 'Gita Bhandari', ne: 'गीता भण्डारी', role: 'School nurse', roleNe: 'विद्यालय नर्स', kind: 'nurse' },
    parent: { en: 'Sarita Sharma', ne: 'सरिता शर्मा', role: 'Parent', roleNe: 'अभिभावक', kind: 'parent' }
  };
  var RIGHTS = { seeFees: ['admin', 'accountant', 'parent'], decideLeave: ['admin', 'principal'], admit: ['admin', 'principal'], takePayment: ['admin', 'accountant'], settings: ['admin'], setupFees: ['admin', 'principal', 'accountant'] };
  var ROOT = {
    lead: [PL('today', 'Today', 'आज', 'house'), PL('academics', 'Academics', 'शैक्षिक', 'graduation-cap'), PL('people', 'People', 'मानिस', 'users', 3), PL('finance', 'Finance', 'वित्त', 'wallet')],
    teacher: [PL('today', 'Today', 'आज', 'house'), PL('classes', 'Classes', 'कक्षा', 'presentation', 1), PL('students', 'Students', 'विद्यार्थी', 'graduation-cap'), PL('calendar', 'Calendar', 'पात्रो', 'calendar-days')],
    accountant: [PL('today', 'Today', 'आज', 'house'), PL('payments', 'Payments', 'भुक्तानी', 'banknote'), PL('invoices', 'Invoices', 'बिल', 'file-text', 2), PL('accounts', 'Accounts', 'खाता', 'wallet')],
    nurse: [PL('today', 'Today', 'आज', 'house'), PL('visits', 'Visits', 'भेट', 'heart-pulse', 2), PL('students', 'Students', 'विद्यार्थी', 'graduation-cap'), PL('calendar', 'Calendar', 'पात्रो', 'calendar-days')],
    parent: [PL('today', 'Today', 'आज', 'house'), PL('fees', 'Fees', 'शुल्क', 'wallet', 1), PL('messages', 'Messages', 'सन्देश', 'message'), PL('calendar', 'Calendar', 'पात्रो', 'calendar-days')]
  };
  var MODULES = {
    academics: { en: 'Academics', ne: 'शैक्षिक', places: [PL('overview', 'Overview', 'सारांश', 'layout-grid'), PL('students', 'Students', 'विद्यार्थी', 'graduation-cap'), PL('classes', 'Classes', 'कक्षा', 'presentation'), PL('exams', 'Exams', 'परीक्षा', 'file-text')] },
    finance: { en: 'Finance', ne: 'वित्त', places: [PL('overview', 'Overview', 'सारांश', 'layout-grid'), PL('payments', 'Payments', 'भुक्तानी', 'banknote'), PL('invoices', 'Invoices', 'बिल', 'file-text', 4), PL('accounts', 'Accounts', 'खाता', 'wallet')],
      more: [{ id: 'plans', en: 'Payment plans', ne: 'किस्ता योजना', icon: 'calendar-clock', parent: 'accounts' }, { id: 'reports', en: 'Reports', ne: 'प्रतिवेदन', icon: 'chart', parent: 'overview' }, { id: 'setup', en: 'Fee setup', ne: 'शुल्क सेटअप', icon: 'receipt', parent: '', right: 'setupFees' }] },
    people: { en: 'People', ne: 'मानिस', places: [PL('overview', 'Overview', 'सारांश', 'layout-grid'), PL('staff', 'Staff', 'कर्मचारी', 'users'), PL('leave', 'Leave', 'बिदा', 'calendar', 3), PL('attendance', 'Attendance', 'हाजिरी', 'clock')] }
  };
  function digits(s) { return ctx.ne ? String(s).replace(/[0-9]/g, function (d) { return DEVA[d]; }) : String(s); }
  function num(n) { return digits(Number(n).toLocaleString('en-IN')); }
  function T(en, ne) { return ctx.ne && ne != null ? ne : en; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function tm(s) {
    if (!ctx.ne) return s;
    var m = /^(\d{1,2}:\d{2}) (AM|PM)$/.exec(s);
    return m ? (m[2] === 'AM' ? 'बिहान ' : 'दिउँसो ') + digits(m[1]) : digits(s);
  }
  function multi() { return ctx.size !== 'one'; }
  function initials(en, ne) {
    var w = (ctx.ne && ne ? ne : en).split(/\s+/).filter(Boolean);
    if (ctx.ne && ne) return Array.from(w[0])[0] + (w.length > 1 ? Array.from(w[w.length - 1])[0] : '');
    return (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase();
  }
  function hairOf(en) { return LONG.indexOf(' ' + String(en).split(' ')[0] + ' ') >= 0 ? 'long' : 'short'; }
  function faceSrc(en, kind) { return kind !== 'none' && !NOPHOTO[en] && window.EdForge && EdForge.face ? EdForge.face(en, kind || (STUDENTS[en] ? 'student' : 'staff'), hairOf(en)) : ''; }
  function av(en, ne, cls, style, kind) {
    var src = faceSrc(en, kind);
    if (src) return '<img class="ef-av ' + (cls || '') + '" alt=""' + (style ? ' style="' + style + '"' : '') + ' src="' + src + '" aria-hidden="true" data-clarity-mask="true">';
    return '<span class="ef-av ' + (cls || '') + '"' + (style ? ' style="' + style + '"' : '') + ' aria-hidden="true" data-clarity-mask="true">' + esc(initials(en, ne)) + '</span>';
  }
  function me() { return PERSONAS[ctx.persona] || PERSONAS.admin; }
  function kind() { return me().kind; }
  function meAv(cls, style) { var m = me(); return av(m.en, m.ne, cls, style); }
  function can(r) { var m = me(); if (m.rights) return m.rights.indexOf(r) >= 0; return (RIGHTS[r] || []).indexOf(ctx.persona) >= 0; }
  function financeMore() { return (MODULES.finance.more || []).filter(function (s) { return !s.right || can(s.right); }); }
  function rootPlaces() {
    var m = me();
    if (m.places && m.places.length) return m.places.map(function (p) { return PL(p.id, p.en, p.ne || p.en, p.icon || 'house', p.badge); });
    return ROOT[kind()] || ROOT.lead;
  }
  function schoolHead(o) {
    var m = me(), inner = '<span class="mk" aria-hidden="true">' + (ctx.ne ? SCHOOL.mkNe : SCHOOL.mk) + '</span><span class="sh-tx"><b>' + T(SCHOOL.en, SCHOOL.ne) + '</b><small>' + T(m.role, m.roleNe) + '</small></span>';
    /* SC-9: on the group pages the head names the group, never one school. */
    if (o && o.all) { var n = ctx.size === 'many' ? 300 : FEW.length; inner = '<span class="mk" aria-hidden="true">' + ic('layout-grid', 'sm') + '</span><span class="sh-tx"><b>' + T('All schools · ' + num(n), 'सबै विद्यालय · ' + num(n)) + '</b><small>' + T(m.role, m.roleNe) + '</small></span>'; }
    if (!multi()) return '<div class="school-h" title="' + SCHOOL.en + '">' + inner + '</div>';
    return '<button type="button" class="school-h" aria-haspopup="menu" aria-label="' + SCHOOL.en + ', switch school" title="' + SCHOOL.en + '">' + inner + ic('chevrons-up-down', 'sm sh-chev') + '</button>';
  }
  function sb(pl, on, extra) {
    var badge = pl.badge && (pl.id !== 'people' || can('decideLeave'));
    return '<a class="sb' + (on ? ' on' : '') + (extra || '') + '" href="#"' + (on ? ' aria-current="page"' : '') + ' title="' + pl.en + '"' + (badge ? ' aria-label="' + pl.en + ', ' + pl.badge + ' need you"' : '') + '>' + placeIcon(pl) + '<span class="sb-l">' + T(pl.en, pl.ne) + '</span>' + (badge ? '<span class="sbcount">' + num(pl.badge) + '</span>' : '') + '</a>';
  }
  function sidebar(o) {
    var h = '<aside class="side" aria-label="Navigation" data-clarity-unmask="true">' + schoolHead(o) + '<nav aria-label="Main" class="sbnav">';
    rootPlaces().forEach(function (pl) {
      var open = o.module && pl.id === o.module;
      h += sb(pl, !o.module && (o.place || 'today') === pl.id, open ? ' open' : '');
      if (open) {
        h += '<div class="subs">';
        MODULES[o.module].places.concat((MODULES[o.module].more || []).filter(function (s) { return !s.right || can(s.right); })).forEach(function (s) { var son = o.place === s.id; h += '<a class="sb sub2' + (son ? ' on' : '') + '" href="#"' + (son ? ' aria-current="page"' : '') + '>' + T(s.en, s.ne) + '</a>'; });
        h += '</div>';
      }
    });
    /* An accountant's root places are Finance's own, so Finance's other pages sit under them in the sidebar. */
    if (!o.module && kind() === 'accountant') financeMore().forEach(function (s) { h += sb(PL(s.id, s.en, s.ne, s.icon), o.place === s.id); });
    h += '</nav><div class="sep"></div>';
    if (kind() === 'lead' || kind() === 'accountant') h += sb(PL('calendar', 'Calendar', 'पात्रो', 'calendar-days'), o.place === 'calendar');
    h += sb(PL('settings', 'Settings', 'सेटिङ', 'settings'), false) + '<span class="grow"></span>';
    var m = me();
    h += '<div class="acct-wrap"><button type="button" class="sb acct" aria-haspopup="menu" aria-expanded="' + !!o.menu + '" aria-label="Your account, ' + m.en + '" title="' + m.en + '">' + meAv('', 'width:34px;height:34px;font-size:12px') + '<span class="acct-tx"><b>' + T(m.en, m.ne) + '</b><small>' + T(m.role, m.roleNe) + '</small></span></button>' + (o.menu ? accountMenu(o) : '') + '</div></aside>';
    return h;
  }
  /* Account settings are one line each (Shoaib, 17 Dec: the switches were bulky on every device): the setting, its value in
     words, and behind it a pop-up menu (Appearance, Contrast) or a page (Language). The language list is built for many
     languages: each is named in its own script with the name in the reading language beneath, the device's and the school's
     languages come first, and a search field finds the rest. LANGS is a review fixture of the size to design for, not a
     promise of what ships. */
  var LANGS = [
    { id: 'en', self: 'English', en: 'English', ne: 'अंग्रेजी' },
    { id: 'ne', self: 'नेपाली', en: 'Nepali', ne: 'नेपाली' },
    { id: 'hi', self: 'हिन्दी', en: 'Hindi', ne: 'हिन्दी', part: 1 },
    { id: 'mai', self: 'मैथिली', en: 'Maithili', ne: 'मैथिली', part: 1 },
    { id: 'bho', self: 'भोजपुरी', en: 'Bhojpuri', ne: 'भोजपुरी' },
    { id: 'new', self: 'नेपाल भाषा', en: 'Newar', ne: 'नेवारी', part: 1 },
    { id: 'taj', self: 'तामाङ', en: 'Tamang', ne: 'तामाङ' },
    { id: 'thl', self: 'थारू', en: 'Tharu', ne: 'थारू' },
    { id: 'bn', self: 'বাংলা', en: 'Bengali', ne: 'बंगाली' },
    { id: 'ur', self: 'اردو', en: 'Urdu', ne: 'उर्दू', rtl: 1, part: 1 },
    { id: 'bo', self: 'བོད་སྐད།', en: 'Tibetan', ne: 'तिब्बती' },
    { id: 'zh', self: '中文', en: 'Chinese', ne: 'चिनियाँ' }
  ];
  var LANG_HERE = ['en', 'ne'];
  /* Each name is drawn in its own script from one tiny subset per script, fetched once when the list opens. */
  function langFonts() {
    if (typeof document === 'undefined' || document.getElementById('ef-lang-fonts')) return;
    var txt = LANGS.map(function (l) { return l.self; }).join('');
    var ln = document.createElement('link'); ln.id = 'ef-lang-fonts'; ln.rel = 'stylesheet';
    ln.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali&family=Noto+Nastaliq+Urdu&family=Noto+Serif+Tibetan&family=Noto+Sans+SC&display=swap&text=' + encodeURIComponent(txt);
    document.head.appendChild(ln);
  }
  function langName(l) { return ctx.ne ? l.ne : l.en; }
  function acctView(o) { return (o && o.acct && o.acct.view) || ''; }
  function pickRow(id, icon, label, value, open, items, foot, up) {
    var h = '<div class="am-pw' + (up ? ' up' : '') + '"><button type="button" class="am-row am-pick" aria-haspopup="menu" aria-expanded="' + !!open + '">' + ic(icon) + '<span class="am-l">' + label + '</span><span class="am-v">' + value + '</span>' + ic('chevrons-up-down', 'sm am-go') + '</button>';
    if (open) {
      h += '<div class="am-pop" role="menu" aria-label="' + label + '">';
      items.forEach(function (it) {
        h += '<button type="button" role="menuitemradio" aria-checked="' + !!it.on + '" class="am-opt"><span class="am-ck">' + (it.on ? ic('check', 'sm') : '') + '</span><span class="am-ot"><b>' + it.l + '</b>' + (it.sub ? '<small>' + it.sub + '</small>' : '') + '</span></button>';
      });
      h += '<p class="am-pf">' + foot + '</p></div>';
    }
    return h + '</div>';
  }
  function accountBody(o) {
    if (acctView(o).indexOf('language') === 0) return languageBody(o);
    var m = me(), h = '', v = acctView(o);
    h += '<a class="am-me" href="#" role="menuitem">' + meAv('', 'width:44px;height:44px;font-size:15px') + '<span class="am-tx"><b>' + T(m.en, m.ne) + '</b><small>' + T(m.role, m.roleNe) + '</small></span>' + ic('chevron-right', 'sm am-go') + '</a>';
    if (o.trial) h += '<a class="am-trial" href="#" role="menuitem"><b>' + T('43 days left in your trial', 'परीक्षणका ४३ दिन बाँकी') + '</b>' + T('Everything stays open until 14 Magh. ', '१४ माघसम्म सबै खुला रहन्छ। ') + '<span class="go">' + T('See plans', 'योजनाहरू हेर्नुहोस्') + '</span></a>';
    h += '<div class="am-rows">';
    if (multi()) h += '<a class="am-row" href="#" role="menuitem">' + ic('school') + '<span class="am-l">' + T('School', 'विद्यालय') + '</span><span class="am-v">' + T(SCHOOL.en, SCHOOL.ne) + '</span>' + ic('chevron-right', 'sm am-go') + '</a>';
    var th = ctx.theme.indexOf('dark') === 0, mc = ctx.theme.indexOf('more-contrast') > 0;
    var saved = T('Saved on this device.', 'यही उपकरणमा सुरक्षित हुन्छ।');
    h += pickRow('appearance', th ? 'moon' : 'sun', T('Appearance', 'रूप'), th ? T('Dark', 'अँध्यारो') : T('Light', 'उज्यालो'), v === 'appearance', [
      { l: T('Automatic', 'स्वतः'), sub: T('Follows this device', 'यो उपकरण अनुसार') },
      { l: T('Light', 'उज्यालो'), on: !th },
      { l: T('Dark', 'अँध्यारो'), on: th }
    ], saved);
    /* Contrast is the person's own choice, kept on this device with Appearance (A-2). Automatic follows the device's
       Increase Contrast setting (prefers-contrast: more). */
    h += pickRow('contrast', 'contrast', T('Contrast', 'कन्ट्रास्ट'), mc ? T('More', 'बढी') : T('Standard', 'सामान्य'), v === 'contrast', [
      { l: T('Automatic', 'स्वतः'), sub: T('Follows this device', 'यो उपकरण अनुसार') },
      { l: T('Standard', 'सामान्य'), on: !mc },
      { l: T('More', 'बढी'), sub: T('Stronger lines and solid bars', 'गाढा रेखा र ठोस पट्टी'), on: mc }
    ], saved, true);
    var cur = ctx.ne ? LANGS[1] : LANGS[0];
    h += '<a class="am-row" href="#" role="menuitem">' + ic('languages') + '<span class="am-l">' + T('Language', 'भाषा') + '</span><span class="am-v lg-self" lang="' + cur.id + '">' + cur.self + '</span>' + ic('chevron-right', 'sm am-go') + '</a>';
    h += '<a class="am-row" href="#" role="menuitem">' + ic('settings') + '<span class="am-l">' + T('Settings', 'सेटिङ') + '</span>' + ic('chevron-right', 'sm am-go') + '</a>';
    h += '<a class="am-row out" href="#" role="menuitem">' + ic('log-out') + '<span class="am-l">' + T('Sign out', 'साइन आउट') + '</span></a></div>';
    return h;
  }
  function langRow(l, cur) {
    var on = l.id === cur, sub = l.self === langName(l) ? '' : langName(l);
    if (l.part) sub += (sub ? ' · ' : '') + T('Some screens in English', 'केही पृष्ठ अझै अंग्रेजीमा');
    return '<button type="button" role="menuitemradio" aria-checked="' + on + '" class="am-lang"><span class="am-ot"><b class="lg-self" lang="' + l.id + '"' + (l.rtl ? ' dir="rtl"' : '') + '>' + l.self + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><span class="am-ck">' + (on ? ic('check', 'sm') : '') + '</span></button>';
  }
  function languageBody(o) {
    langFonts();
    var cur = ctx.ne ? 'ne' : 'en', q = (o.acct.q || '').toLowerCase(), h = '';
    if (!ctx.phone && !(o.acct.sheet)) h += '<div class="am-subh"><button type="button" class="am-back">' + ic('chevron-left', 'sm') + T('Account', 'खाता') + '</button><b>' + T('Language', 'भाषा') + '</b><span></span></div>';
    h += '<label class="am-find">' + ic('search', 'sm') + '<input type="search" aria-label="' + T('Search languages', 'भाषा खोज्नुहोस्') + '" placeholder="' + T('Search languages', 'भाषा खोज्नुहोस्') + '" value="' + esc(o.acct.q || '') + '"></label>';
    h += '<div class="am-list" role="menu" aria-label="' + T('Language', 'भाषा') + '">';
    if (q) {
      var hits = LANGS.filter(function (l) { return [l.self, l.en, l.ne, l.id].join(' ').toLowerCase().indexOf(q) >= 0; });
      if (hits.length) { h += '<p class="am-gh">' + T('Results', 'नतिजा') + '</p>'; hits.forEach(function (l) { h += langRow(l, cur); }); }
      else h += '<p class="am-none">' + T('No language matches “' + esc(o.acct.q) + '”.', '“' + esc(o.acct.q) + '” सँग मिल्ने भाषा भेटिएन।') + '</p>';
    } else {
      h += '<p class="am-gh">' + T('On this device and at your school', 'यो उपकरण र विद्यालयका भाषा') + '</p>';
      LANG_HERE.forEach(function (id) { h += langRow(LANGS.filter(function (l) { return l.id === id; })[0], cur); });
      h += '<p class="am-gh">' + T('All languages', 'सबै भाषा') + '</p>';
      LANGS.filter(function (l) { return LANG_HERE.indexOf(l.id) < 0; }).sort(function (a, b) { return langName(a).localeCompare(langName(b), ctx.ne ? 'ne' : 'en'); }).forEach(function (l) { h += langRow(l, cur); });
    }
    h += '</div><p class="am-lf">' + T('Dates, numbers and money follow the language you choose.', 'मिति, अङ्क र रकम तपाईंले छान्नुभएको भाषामा देखिन्छन्।') + '</p>';
    return h;
  }
  function accountMenu(o) { return '<div class="am ef-glass' + (acctView(o).indexOf('language') === 0 ? ' am-langs' : '') + '" role="menu" aria-label="Your account">' + accountBody(o) + '</div>'; }
  function accountSheet(o) {
    var lang = acctView(o).indexOf('language') === 0;
    if (lang) o.acct.sheet = true;
    var head = lang
      ? '<button type="button" class="am-back sh" aria-label="' + T('Back to your account', 'तपाईंको खातामा फर्कनुहोस्') + '">' + ic('chevron-left') + '</button><div style="flex:1"><h2>' + T('Language', 'भाषा') + '</h2></div>'
      : '<div style="flex:1"><h2>' + T('Your account', 'तपाईंको खाता') + '</h2></div>';
    return '<div class="scrim"></div><div class="panel am-sheet' + (lang ? ' am-langs' : '') + '" role="dialog" aria-modal="true" aria-label="' + (lang ? T('Language', 'भाषा') : T('Your account', 'तपाईंको खाता')) + '">' + (ctx.phone ? '<div class="grab"></div>' : '') + '<div class="panel-h">' + head + '<button class="xbtn" type="button" aria-label="Close">' + ic('x') + '</button></div><div class="panel-b">' + accountBody(o) + '</div></div>';
  }
  function kTrig(hint) {
    return '<button type="button" class="k-trig" aria-label="Search for a student, parent, teacher, class or invoice" aria-keyshortcuts="Meta+K /">' + ic('search', 'sm') + '<span class="k-th" aria-hidden="true">' + T('Search for ' + (hint || 'a name'), 'नाम, कक्षा वा फोन खोज्नुहोस्') + '</span><kbd class="ef-kbd" aria-hidden="true">⌘K</kbd></button>';
  }
  function topbar(o) {
    var lab = o.rail ? 'Show sidebar' : 'Hide sidebar';
    var h = '<header class="topbar" data-clarity-unmask="true"><button class="tbt" type="button" aria-label="' + lab + '" aria-expanded="' + !o.rail + '" aria-keyshortcuts="Meta+Backslash" title="' + lab + '  ⌘\\">' + ic('panel-left') + '</button>';
    if (o.crumb) h += '<nav class="crumb" aria-label="Breadcrumb">' + o.crumb + '</nav>';
    if (o.title && !o.crumb) h += '<span class="tinl" aria-hidden="true">' + esc(o.title) + '</span>';
    h += '<span style="flex:1"></span>';
    if (o.readOnly) h += '<a class="ro-pill" href="#"><b>' + T('Read-only since 5 Poush.', '५ पुसदेखि हेर्न मात्र।') + '</b> ' + T('Pay NPR 65,700 to make changes', 'परिवर्तन गर्न रु ६५,७०० तिर्नुहोस्') + '</a>';
    if (o.search !== false) h += kTrig(o.searchHint);
    return h + '</header>';
  }
  function dockPlaces(list, sel, label) {
    var h = '<div class="cap ef-glass" role="tablist" aria-label="' + label + '">';
    list.forEach(function (pl) {
      var on = pl.id === sel;
      var badge = pl.badge && (pl.id !== 'people' || can('decideLeave'));
      h += '<button type="button" role="tab" class="tab' + (on ? ' on' : '') + '" aria-selected="' + on + '"' + (badge ? ' aria-label="' + pl.en + ', ' + pl.badge + ' need you"' : '') + '>' + placeIcon(pl) + '<span class="nm">' + T(pl.en, pl.ne) + '</span>' + (badge ? '<span class="dbadge">' + num(pl.badge) + '</span>' : '') + '</button>';
    });
    return h + '</div>';
  }
  function searchCirc() { return '<button type="button" class="circ ef-glass dk-search" aria-label="' + T('Search', 'खोज्नुहोस्') + '" aria-keyshortcuts="Meta+K /">' + ic('search') + '</button>'; }
  function meCirc() { return '<button type="button" class="circ ef-glass dk-me" aria-label="Your account, ' + me().en + '" aria-haspopup="dialog">' + meAv() + '</button>'; }
  /* DK-13: one glass row. Search always sits in the dock, at the trailing end beside you (the iPad order on every device
     with a dock). Phone, top of a place: your places, search, you. Phone inside a module: Today, the module's places,
     search; four words, three circles and you do not fit in 370px without cutting a word, so you stay at the end of
     the bar (DK-10). A pushed screen trades the places for its own actions (N-8), so search is one Back away. */
  function dock(o) {
    if (ctx.desktop || o.task || o.nodock) return '';
    var srch = o.search !== false ? searchCirc() : '';
    if (o.pushed) return o.dockActions ? '<div class="dock pinned"><div class="dock-act ef-glass">' + o.dockActions + '</div></div>' : '';
    var h = '<div class="dock' + (o.condensed ? ' condensed pinned' : '') + '" data-clarity-unmask="true">';
    if (o.module) {
      h += '<button type="button" class="circ ef-glass dk-home" aria-label="Today" aria-description="Press and hold, or press the up arrow, to go to another area">' + glyph('today') + '</button>';
      var mo = (MODULES[o.module].more || []).filter(function (s) { return s.id === o.place; })[0];
      h += dockPlaces(MODULES[o.module].places, mo ? mo.parent : o.place, MODULES[o.module].en) + srch;
      if (ctx.ipad) h += meCirc();
    } else {
      var rmo = kind() === 'accountant' && financeMore().filter(function (s) { return s.id === o.place; })[0];
      h += dockPlaces(rootPlaces(), rmo ? rmo.parent : (o.place || 'today'), 'Main') + srch + meCirc();
    }
    return h + '</div>';
  }
  function phoneBar(o) {
    var h = '<header class="pbar' + (o.glassy ? ' glassy' : '') + (o.phoneAction ? ' hasact' : '') + '" id="pbar" data-clarity-unmask="true">';
    if (o.back) h += '<button type="button" class="pback">' + ic('chevron-left') + '<span>' + esc(o.back) + '</span></button>';
    h += '<span class="inl">' + esc(o.title) + '</span><span class="sp"></span>';
    if (o.phoneAction) h += o.phoneAction;
    if (o.module && !o.task) h += '<button type="button" class="pcirc pav" aria-label="Your account, ' + me().en + '" style="padding:0;background:transparent">' + meAv('', 'width:36px;height:36px;font-size:12px') + '</button>';
    return h + '</header>';
  }
  function ipadHead(o) {
    /* At rest an empty header takes no room (.empty); once the title scrolls under it, the header carries the title in
       the middle and the page's actions on the right (inert until then), so it is never an empty band. */
    var h = '<header class="ihead' + (!o.back && !o.ipadAction ? ' empty' : '') + '" data-clarity-unmask="true">';
    if (o.back) h += '<button type="button" class="pback">' + ic('chevron-left') + '<span>' + esc(o.back) + '</span></button>';
    if (o.title) h += '<span class="iinl" aria-hidden="true"><b>' + esc(o.title) + '</b>' + (multi() ? '<i>' + T(SCHOOL.en, SCHOOL.ne) + '</i>' : '') + '</span>';
    h += o.ipadAction ? '<span style="flex:1"></span>' + o.ipadAction : o.action ? '<span class="ih-act" inert>' + o.action + '</span>' : '';
    return h + '</header>';
  }
  function schoolLine(o) {
    if (!multi() || ctx.desktop) return '';
    if (o && o.all) { var n = ctx.size === 'many' ? 300 : FEW.length; return '<button type="button" class="sline" aria-haspopup="menu">' + T(num(n) + ' schools', num(n) + ' विद्यालय') + ic('chevron-down', 'sm') + '</button>'; }
    return '<button type="button" class="sline" aria-haspopup="menu">' + T(SCHOOL.en, SCHOOL.ne) + ic('chevron-down', 'sm') + '</button>';
  }
  function frame(o, content) {
    /* P-2: one filled button per screen. An open panel or a state card owns it; the page's own steps down. */
    var ov = o.overlay || '';
    if (/ef-btn filled/.test(ov)) { o.action = (o.action || '').replace(/ef-btn filled/g, 'ef-btn gray'); content = content.replace(/ef-btn filled/g, 'ef-btn gray'); o.phoneAction = (o.phoneAction || '').replace('class="pact"', 'class="pact plainact"'); }
    else if (/class="errcard[\s\S]*ef-btn filled/.test(content)) o.action = (o.action || '').replace(/ef-btn filled/g, 'ef-btn gray');
    var cls = 'pp d-' + ctx.device + (ctx.touch ? ' touch' : '') + (o.task ? ' task' : '') + (o.nodock ? ' nodock' : '') + (o.rail ? ' rail' : '') + (/class="panel/.test(ov) ? ' haspanel' : '');
    var h = '<div class="' + cls + '">';
    if (ctx.desktop && !o.fullTask) h += sidebar(o);
    h += '<main id="main-content" tabindex="-1">';
    if (ctx.desktop) h += o.taskBar || topbar(o);
    else if (ctx.phone) h += o.taskBar || phoneBar(o);
    else h += o.taskBar || ipadHead(o);
    h += '<div class="page' + (o.wide ? ' wide' : '') + '">';
    if (ctx.phone && !o.noTitle) h += '<h1 class="ltitle" data-clarity-unmask="true">' + esc(o.title) + '</h1>' + schoolLine(o) + (o.sub ? '<p class="lsub">' + o.sub + '</p>' : '');
    else if (!ctx.phone && !o.noTitle) h += '<div class="ph" data-clarity-unmask="true"><div class="ph-tx"><h1>' + esc(o.title) + '</h1>' + (ctx.ipad ? schoolLine(o) : '') + (o.sub ? '<p>' + o.sub + '</p>' : '') + '</div>' + (o.action ? '<div class="ph-act">' + o.action + '</div>' : '') + '</div>';
    h += content + '</div></main>' + dock(o) + ov + '</div>';
    return h.replace(/(\d) (AM|PM)\b/g, '$1\u00a0$2');
  }
  /* Scroll: the bar's edge effect rises with the scroll (--edge), the title moves into the bar once the large title is
     under it, and the dock condenses going down and opens going up. One frame per scroll, passive. */
  function wireScroll() {
    var main = document.getElementById('main-content'), dk = document.querySelector('.dock');
    if (!main) return;
    if (main._efScroll) { main.removeEventListener('scroll', main._efScroll); window.removeEventListener('resize', main._efFit); }
    var bar = main.querySelector('.topbar, .pbar, .ihead'), h1 = main.querySelector('.ph h1, .ltitle') || main.querySelector('h1');
    var act = bar && bar.querySelector('.ih-act'), ttl = bar && bar.querySelector('.inl, .iinl');
    var last = main.scrollTop, ticking = false, wasTitled = null, band = null;
    var pr = document.createElement('i'); pr.style.cssText = 'position:absolute;width:0;height:0;background:var(--background-primary)';
    main.appendChild(pr); var ground = getComputedStyle(pr).backgroundColor; pr.remove();
    var barZ = bar ? (+getComputedStyle(bar).zIndex || 5) : 5;

    /* The title sits in the middle of the bar when it fits between the controls, at the leading edge when only that fits,
       and is left out when neither does (HIG: the title never collides with bar items). */
    function fit() {
      if (!bar || !ttl) return;
      bar.classList.remove('t-lead', 't-none'); bar.style.setProperty('--fit', '1');
      var br = bar.getBoundingClientRect(), cs = getComputedStyle(bar), L = br.left + parseFloat(cs.paddingLeft), R = br.right - parseFloat(cs.paddingRight), before = true;
      for (var i = 0; i < bar.children.length; i++) {
        var c = bar.children[i];
        if (c === ttl) { before = false; continue; }
        if (!c.childElementCount && !c.textContent.trim()) continue;
        var r = c.getBoundingClientRect(); if (!r.width) continue;
        if (before) L = Math.max(L, r.right); else R = Math.min(R, r.left);
      }
      var rg = document.createRange(); rg.selectNodeContents(ttl);
      var tw = rg.getBoundingClientRect().width, mid = (br.left + br.right) / 2, g = 12, half = Math.min(mid - L, R - mid) - g;
      if (tw / 2 <= half) { bar.style.setProperty('--tp', Math.max(0, br.width / 2 - half) + 'px'); return; }
      bar.style.setProperty('--tl', (L + g - br.left) + 'px'); bar.style.setProperty('--tr', (br.right - R + g) + 'px');
      bar.classList.add(R - L - 2 * g >= Math.min(tw, 96) ? 't-lead' : 't-none');
    }
    /* A sticky band stuck right under the bar (a toolbar on the page ground) joins the bar: it drops its fill and carries
       the scroll edge for both. Anything else stuck there (a table's column heads) stops the edge from fading over it. */
    function stuckAt(yv, x) {
      var mt = main.getBoundingClientRect().top;
      for (var el = document.elementFromPoint(x, yv), n = 0; el && el !== main && n < 12; el = el.parentElement, n++) {
        var cs = getComputedStyle(el); if (cs.position !== 'sticky') continue;
        var r = el.getBoundingClientRect(), t = parseFloat(cs.top);
        return isNaN(t) || Math.abs(r.top - mt - t) > 1 ? null : { el: el, cs: cs, r: r, t: t };
      }
      return null;
    }
    function bands(y) {
      var nb = null, flat = false;
      if (bar && y > 0) {
        var mr = main.getBoundingClientRect(), x = mr.left + Math.min(160, mr.width / 4), bb = bar.getBoundingClientRect().bottom, s = stuckAt(bb + 6, x);
        if (s && s.r.top <= bb + 8) {
          var bg = s.cs.backgroundColor;
          if (s.r.width >= mr.width * 0.5 && (+s.cs.zIndex || 0) < barZ && (bg === ground || bg === 'rgba(0, 0, 0, 0)')) {
            nb = s.el; nb.style.setProperty('--band-top', s.t + 'px');
            var f = stuckAt(s.r.bottom + 4, x); flat = !!(f && f.r.top <= s.r.bottom + 2);
          } else flat = true;
        }
      }
      if (band && band !== nb) { band.classList.remove('ef-band', 'ef-band-flat'); band.style.removeProperty('--edge'); }
      band = nb; main.classList.toggle('banded', !!nb); main.classList.toggle('edge-flat', !nb && flat);
      if (nb) { nb.classList.add('ef-band'); nb.classList.toggle('ef-band-flat', flat); }
    }
    /* Like iOS glass, the dock takes the look of what is under it: over a white paper preview in dark, or a near-black
       surface in light, it turns to the other look (ef-look-light / ef-look-dark) so its names and glyphs stay readable
       (DK-7). Two of three points under the dock decide, so a passing row does not flicker it. Light and dark themes only. */
    var theme = document.documentElement.getAttribute('data-theme') || 'light';
    /* A paper whose colour belongs to someone else (a school's brand band, an ID card) marks itself data-surface="dark" or
       "light"; the mark decides, for the dock and for the bar, and over a marked paper, or where a paper of the other brightness passes under part of it, the glass frosts
       (ef-frost, 86% ground) because a paper is never as quiet as our own ground. Unmarked surfaces are measured: the dock turns only over
       near-white paper in dark or near-black in light, so a passing tint or face does not flip it. */
    function surfaceL(el) {
      for (; el && el !== document.documentElement; el = el.parentElement) {
        var mk = el.getAttribute('data-surface');
        if (mk === 'dark' || mk === 'light') return { L: mk === 'dark' ? 0 : 1, marked: true };
        var bg = getComputedStyle(el).backgroundColor, m = bg.match(/[\d.]+(e-?\d+)?/g), unit = /^color\(/.test(bg) ? 1 : 255;
        if (!m || (m.length > 3 && +m[3] < 0.5)) continue;
        var c = m.slice(0, 3).map(function (v) { v /= unit; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
        return { L: 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], marked: false };
      }
      return { L: -1, marked: false };
    }
    var looks = new WeakMap();
    function lookOf(el, markedOnly) {
      if (!el || (theme !== 'light' && theme !== 'dark')) return;
      var r = el.getBoundingClientRect(), yv = r.top + r.height / 2, lt = 0, dn = 0, mk = 0;
      if (!r.width) return;
      [0.2, 0.5, 0.8, 0.95].forEach(function (f) {
        var st = document.elementsFromPoint(r.left + r.width * f, yv);
        for (var i = 0; i < st.length; i++) {
          if (el.contains(st[i])) continue;
          var s = surfaceL(st[i]);
          if (s.marked) { mk++; if (s.L) lt++; else dn++; }
          else if (!markedOnly) { if (s.L > 0.6) lt++; else if (s.L >= 0 && s.L < 0.03) dn++; }
          break;
        }
      });
      var nl = theme === 'dark' && lt >= 2 ? 'light' : theme === 'light' && dn >= 2 ? 'dark' : '';
      el.classList.toggle('ef-frost', mk > 0 || (theme === 'dark' ? lt : dn) > 0);
      if (nl !== (looks.get(el) || '')) { el.classList.toggle('ef-look-light', nl === 'light'); el.classList.toggle('ef-look-dark', nl === 'dark'); looks.set(el, nl); }
    }
    /* The bar has no glass at rest; once content is under it (glassy) it takes the look of the paper beneath it, as the dock does. */
    function lookUnder() { lookOf(dk, false); if (bar) { if (wasTitled) lookOf(bar, false); else if (looks.get(bar) || bar.classList.contains('ef-frost')) { bar.classList.remove('ef-look-light', 'ef-look-dark', 'ef-frost'); looks.set(bar, ''); } } }
    /* Scroll: the edge effect rises with the scroll (--edge, 0 to 1), the title moves into the bar once the large title is
       under it, and the dock condenses going down and opens going up. One frame per scroll, passive. */
    function update() {
      ticking = false;
      if (!dk || !dk.isConnected) { dk = document.querySelector('.dock'); }
      var y = main.scrollTop, bh = bar ? bar.offsetHeight : 0, e = Math.min(1, Math.max(0, y / 28)).toFixed(3);
      var titled = y > Math.max(16, h1 ? h1.offsetTop + h1.offsetHeight - bh : 30);
      if (bar && titled !== wasTitled) { bar.classList.toggle('glassy', titled); if (act) act.inert = !titled; if (titled) fit(); wasTitled = titled; }
      bands(y);
      /* On the bar and its band only, so a scroll frame restyles two elements, not the page. */
      if (bar) bar.style.setProperty('--edge', e);
      if (band) band.style.setProperty('--edge', e);
      lookUnder();
      if (dk && !dk.classList.contains('pinned')) { if (y > 24 && y - last > 3) dk.classList.add('condensed'); else if (y < last - 3 || y < 24) dk.classList.remove('condensed'); }
      last = y;
    }
    main._efScroll = function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    function fitDock() {
      var cap = dk && ctx.phone && dk.querySelector('.cap'); if (!cap) return;
      dk.classList.add('dk-measure'); dk.classList.remove('dk-tight', 'dk-fold');
      function over() { var r = dk.getBoundingClientRect(); return cap.scrollWidth > cap.clientWidth + 1 || dk.firstElementChild.getBoundingClientRect().left < r.left - 1 || dk.lastElementChild.getBoundingClientRect().right > r.right + 1; }
      if (over()) { dk.classList.add('dk-tight'); if (over()) dk.classList.add('dk-fold'); }
      void dk.offsetWidth; dk.classList.remove('dk-measure');
    }
    main._efFit = function () { fitDock(); if (wasTitled) fit(); main._efScroll(); };
    main.addEventListener('scroll', main._efScroll, { passive: true });
    window.addEventListener('resize', main._efFit);
    fitDock();
    update();
  }


  function frameFor(o, content) { o = o || {}; use(o); var f = {}; for (var k in o) f[k] = o[k]; f.module = o.area || o.module || ''; return frame(f, content || ''); }
  function fromURL() {
    var q = new URLSearchParams(location.search);
    return { device: DEV[q.get('device')] ? q.get('device') : 'desktop', theme: q.get('theme') || 'light', lang: q.get('lang') === 'ne' ? 'ne' : 'en',
      persona: q.get('persona') || '', size: q.get('size') || 'one', state: q.get('state') || 'default' };
  }
  function mount(o, content, el) {
    o = o || {}; use(o);
    root.setAttribute('data-theme', ctx.theme); root.setAttribute('lang', ctx.lang);
    root.style.setProperty('--w', DEV[ctx.device][0] + 'px'); root.style.setProperty('--h', DEV[ctx.device][1] + 'px');
    el = el || document.getElementById('app') || document.body;
    el.innerHTML = frameFor(o, content);
    wireScroll();
    return el;
  }
  window.EdShell = { mount: mount, frame: frameFor, fromURL: fromURL, use: use, ctx: ctx, DEVICES: DEV, personas: PERSONAS, areas: MODULES, rootPlaces: function () { return rootPlaces(); },
    me: function () { return me(); }, can: function (r) { return can(r); }, av: av, icon: ic, T: T, num: num, digits: digits, tm: tm, sidebar: sidebar, topbar: topbar, dock: dock, phoneBar: phoneBar, accountSheet: accountSheet, ipadHead: ipadHead, wireScroll: wireScroll };
})();

/* EdShell.table: the approved data table (DT-1..DT-5, N-13) as one kit piece, pulled out of Shell's Students screen (17 Dec).
   Land it inside ds/shell.js (or keep it as a file loaded after shell.js); it only uses EdShell's public helpers.

   EdShell.table({
     label:    'Students',                               names the toolbar, the grid and the selection
     search:   { placeholder: 'Name, student ID or guardian', value: '' }   or false for none
     pills:    [EdShell.table.pill('Grade', 'All')]      dropdown filters (grade, class, month): never presets (D-17)
     presets:  [{ label: 'All', count: 438, on: true }, { label: 'In', count: 404 }, ...]   status only, counts add up (DT-1)
     extra:    html                                      after a divider, e.g. an alert preset
     view:     'list' | 'cards'                          shows the List/Cards switch on iPad and desktop; leave out for none
     select:   { n: '3 selected', note: html, actions: html }   iPad and desktop: the toolbar becomes the bulk bar (DT-4)
     columns:  [{ label: 'Student' }, { label: 'Class' }, ...]
     rows:     [{ cells: [html, ...], label: 'Select Aarav Sharma', cur: false, picked: false }]
     selectable: true                                    a checkbox column first (DT-4); false for none
     allState: false | 'mixed' | true                    the head checkbox
     cards:    [{ who: html, foot: html, label }]        the Cards view (view: 'cards')
     list:     [html, ...]                               phone rows (.ef-rowitem); phones never get the grid
     groups:   [{ at: 0, label: 'Grade 4', sub: '2 sections · 53 students' }]   row groups: a head before rows[at] (and cards[at],
               list[at]); sticks under the column heads on iPad and desktop. Grade then sections, departments, fee groups.
     count:    html                                      a count line under the toolbar (filtered lists)
     foot:     'text under the list'
     quick:    html                                      quick-look card beside the grid (row click, DT-3; desktop and iPad)
     pane:     html, paneLabel: 'Record'                 the record pane beside the grid (N-13)
   }) -> html

   The toolbar sticks under the bar on every device; EdShell.wireScroll() turns it into one glass band with the bar (.ef-band),
   and the column heads stop the scroll edge from fading over them (.edge-flat). On a phone the pills join the presets row,
   which scrolls sideways, so search and filters stay on screen in two rows. */
(function () {
  var S = window.EdShell; if (!S || S.table) return;
  var T = S.T, num = S.num, ctx = S.ctx;
  /* three glyphs the shell kit doesn't carry yet (lucide) */
  var TI = {"check": ["<path d=\"M20 6 9 17l-5-5\"/>"], "minus": ["<path d=\"M5 12h14\"/>"], "list": ["<path d=\"M3 12h.01\"/>", "<path d=\"M3 18h.01\"/>", "<path d=\"M3 6h.01\"/>", "<path d=\"M8 12h13\"/>", "<path d=\"M8 18h13\"/>", "<path d=\"M8 6h13\"/>"]};
  function ic(n, cls) { var p = TI[n]; return p ? '<svg class="ef-ico ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (Array.isArray(p) ? p.join('') : p) + '</svg>' : S.icon(n, cls); }
  function cb(on, mixed, label) {
    return '<span class="cb' + (on ? ' on' : '') + (mixed ? ' mixed' : '') + '" role="checkbox" tabindex="0" aria-checked="' + (mixed ? 'mixed' : !!on) + '" aria-label="' + label + '">' + (on ? ic('check') : mixed ? ic('minus') : '') + '</span>';
  }
  function pill(label, value) { return '<button class="ef-pill on-page" type="button" aria-haspopup="listbox">' + label + ' <b>' + value + '</b>' + ic('chevron-down', 'sm') + '</button>'; }
  function who(avatar, name, sub) { return '<div class="who" data-clarity-mask="true">' + avatar + '<span><b>' + name + '</b>' + (sub ? '<small class="tnum">' + sub + '</small>' : '') + '</span></div>'; }
  function presets(o, lead) {
    var h = (o.presets || []).map(function (p) { return '<button class="ef-preset' + (p.count === 0 ? ' zero' : '') + '" type="button" aria-pressed="' + !!p.on + '">' + p.label + (p.count != null ? ' <b>' + num(p.count) + '</b>' : '') + '</button>'; }).join('');
    if (o.extra) h += '<span class="vdiv"></span>' + o.extra;
    return '<div class="presets" role="group" aria-label="' + T('Show', 'देखाउनुहोस्') + '">' + (lead || '') + h + '</div>';
  }
  function toolbar(o) {
    if (!o._env) { env(o); o._env = 1; }
    var lab = o.label || T('List', 'सूची');
    if (o.select && !ctx.phone) {
      var s = o.select;
      return '<div class="toolbar bulkbar" role="toolbar" aria-label="' + s.n + '"><button class="xbtn" type="button" aria-label="' + T('Clear selection', 'छनोट हटाउनुहोस्') + '">' + ic('x') + '</button><b class="bk-n" aria-live="polite">' + s.n + '</b>' + (s.note || '') + '<span style="flex:1"></span>' + (s.actions || '') + '</div>';
    }
    var search = o.search === false ? '' : '<label class="ef-search">' + ic('search', 'sm') + '<input placeholder="' + ((o.search && o.search.placeholder) || T('Search', 'खोज्नुहोस्')) + '" aria-label="' + T('Search ', 'खोज्नुहोस् ') + lab + '"' + (o.search && o.search.value ? ' value="' + o.search.value + '"' : '') + '></label>';
    var pills = (o.pills || []).join('');
    var view = !o.view || ctx.phone ? '' : '<span class="right ef-seg" role="radiogroup" aria-label="' + T('View', 'दृश्य') + '"><button role="radio" aria-checked="' + (o.view !== 'cards') + '" aria-label="' + T('List', 'सूची') + '">' + ic('list') + '</button><button role="radio" aria-checked="' + (o.view === 'cards') + '" aria-label="' + T('Cards', 'कार्ड') + '">' + ic('layout-grid') + '</button></span>';
    /* phone: search on its own row, then pills and presets in one sideways row */
    var body = ctx.phone ? search + presets(o, pills ? pills + (o.presets && o.presets.length ? '<span class="vdiv"></span>' : '') : '') : search + pills + presets(o) + view;
    return '<div class="toolbar" role="toolbar" aria-label="' + lab + '">' + body + '</div>';
  }
  function grid(o) {
    var sel = o.selectable !== false, side = o.quick || o.pane;
    var head = (sel ? '<th class="cbcol" scope="col">' + cb(o.allState === true, o.allState === 'mixed', T('Select all shown', 'देखिएका सबै छान्नुहोस्')) + '</th>' : '') +
      (o.columns || []).map(function (c) { return '<th scope="col"' + (c.cls ? ' class="' + c.cls + '"' : '') + '>' + c.label + '</th>'; }).join('');
    var ncol = (o.columns || []).length + (sel ? 1 : 0);
    var body = (o.rows || []).map(function (r, i) {
      return gh(o, i, function (g) { return '<tr class="tgrp"><th colspan="' + ncol + '" scope="rowgroup">' + g.label + (g.sub ? '<span>' + g.sub + '</span>' : '') + '</th></tr>'; }) + '<tr class="' + (r.cur ? 'cur' : '') + (r.picked ? ' picked' : '') + '"' + (r.picked ? ' aria-selected="true"' : '') + '>' + (sel ? '<td class="cbcol">' + cb(r.picked, false, r.label || T('Select row', 'छान्नुहोस्')) + '</td>' : '') +
        r.cells.map(function (c) { return typeof c === 'string' ? '<td>' + c + '</td>' : '<td' + (c.cls ? ' class="' + c.cls + '"' : '') + '>' + c.html + '</td>'; }).join('') + '</tr>';
    }).join('');
    var t = '<table class="tbl" role="grid"' + (sel ? ' aria-multiselectable="true"' : '') + ' aria-label="' + (o.label || '') + '"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table>' + (o.foot ? '<p class="gf">' + o.foot + '</p>' : '');
    if (o.pane) return '<div class="splitv"><div class="splitv-l">' + t + '</div><aside class="splitv-r" aria-label="' + (o.paneLabel || T('Record', 'अभिलेख')) + '">' + o.pane + '</aside></div>';
    if (o.quick) return '<div class="tbl-ql"><div>' + t + '</div>' + o.quick + '</div>';
    return t;
  }
  function cards(o) {
    return '<div class="scards">' + (o.cards || []).map(function (c, i) {
      return gh(o, i, ghead) + '<a class="scard" href="#">' + cb(false, false, c.label || T('Select', 'छान्नुहोस्')) + '<span class="sc-who">' + c.who + '</span><span class="sc-f">' + (c.foot || '') + '</span></a>';
    }).join('') + '</div>' + (o.foot ? '<p class="gf">' + o.foot + '</p>' : '');
  }
  /* Row groups (Academics, 17 Dec: classes as grade then section) */
  function gh(o, i, f) { return (o.groups || []).filter(function (g) { return g.at === i; }).map(f).join(''); }
  function ghead(g) { return '<h3 class="tgrp-h">' + g.label + (g.sub ? '<span>' + g.sub + '</span>' : '') + '</h3>'; }
  function list(o) {
    var L = o.list || [], G = (o.groups || []).slice().sort(function (a, b) { return a.at - b.at; });
    if (!G.length) return '<div class="ef-group">' + L.join('') + '</div>' + (o.foot ? '<p class="gf">' + o.foot + '</p>' : '');
    var h = G[0].at > 0 ? '<div class="ef-group">' + L.slice(0, G[0].at).join('') + '</div>' : '';
    G.forEach(function (g, k) { h += ghead(g) + '<div class="ef-group">' + L.slice(g.at, k + 1 < G.length ? G[k + 1].at : L.length).join('') + '</div>'; });
    return h + (o.foot ? '<p class="gf">' + o.foot + '</p>' : '');
  }
  /* Screens build their content before EdShell.mount() sets the device and language, so the table sets them itself:
     from o.device and o.lang, or else from the review address (EdShell.fromURL). */
  function env(o) { var u = S.fromURL ? S.fromURL() : {}; S.use({ device: o.device || u.device, lang: o.lang || u.lang }); }
  function table(o) {
    env(o); o._env = 1;
    var h = toolbar(o) + (o.count || '');
    if (ctx.phone) return h + list(o);
    return h + (o.view === 'cards' ? cards(o) : grid(o));
  }
  table.toolbar = toolbar; table.grid = grid; table.cards = cards; table.list = list; table.cb = cb; table.pill = pill; table.who = who;
  S.table = table;
})();
