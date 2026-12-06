// Wave-5 prototype kit: tokens, icons, chrome and primitives shared by every
// prototype. Design tooling only (not product code). Each screen renders to
// static HTML for one device: 'ph' (375 × 812), 'tb' (820 × 1180) or
// 'dt' (1280 × 800). Links are written as go('screen') and resolved per output:
// a canvas artboard link, or a hash in the standalone page.

export const DEVICES = {
  ph: { w: 375, h: 812, label: 'Phone 375' },
  tb: { w: 820, h: 1180, label: 'Tablet 820' },
  dt: { w: 1280, h: 800, label: 'Desktop 1280' },
  // Landscape tablet: 1180 wide is desktop by width, so it gets the sidebar (as today).
  tl: { w: 1180, h: 820, label: 'Tablet landscape 1180 · desktop shell, as today', as: 'dt' },
}

// Render `fn` with the layout of DEVICES[dev].as but the frame size of dev.
let SIZE = null
export function asDevice(dev, fn) {
  const d = DEVICES[dev]
  if (!d.as) return fn(dev)
  SIZE = dev
  try { return fn(d.as) } finally { SIZE = null }
}

export const go = (id) => `@@GO:${id}@@`

// Tokens are the round-1 board tokens (edforge-phone-experience.md §3.1).
export const CSS = `
.ef{font-family:Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;color:var(--tx);font-size:15px;line-height:1.35;font-variant-numeric:tabular-nums}
.ef *{box-sizing:border-box}
.lt{--bg:#f3faef;--card:#ffffff;--tert:#ecf5ec;--tx:#1d3533;--tx2:#4e6663;--tx3:#5b6f6c;--hair:#d6e6da;--tint:#2b6f7a;--tsoft:#d9ece6;--tink:#214946;--focus:#418f95;--glass:rgba(255,255,255,.66);--glassb:rgba(29,53,51,.12);--shadow:0 10px 30px rgba(29,53,51,.18),0 1px 3px rgba(29,53,51,.08);--badge:#b4443f;--teal-s:#d9ece6;--teal:#2f7d84;--teal-i:#214946;--orange-s:#f5dcca;--orange:#e5844d;--orange-i:#804224;--violet-s:#e8ddfc;--violet:#754fc5;--violet-i:#482e82;--gold-s:#fbeab0;--gold:#ce9133;--gold-i:#745420;--blue-s:#dbe5fd;--blue:#486ad9;--blue-i:#243976;--red-s:#f9d9d8;--red:#c2514c;--red-i:#702623;--ok-bg:#d9ece6;--ok-fg:#214946;--warn-bg:#fbeab0;--warn-fg:#745420;--bad-bg:#fbe3e1;--bad-fg:#8d2a25;--info-bg:#dbe5fd;--info-fg:#243976}
.ef a{color:inherit;text-decoration:none}
.ef a[data-ext]{cursor:default}
.ef button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer}
.ef a:focus-visible,.ef button:focus-visible,.ef input:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
:where(.ef h1,.ef h2,.ef h3,.ef p){margin:0}
.ic{fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;flex:none}
.fr{position:relative;overflow:hidden;background:var(--bg)}
.sc{position:absolute;inset:0;overflow:auto;scrollbar-width:none}
.sc::-webkit-scrollbar{display:none}
.ph .sc{padding:54px 0 128px}
.dt .sc,.tb .sc{top:56px;left:240px;right:12px;bottom:12px;padding:18px 0 40px;scrollbar-width:thin;background:var(--card);border-radius:16px;box-shadow:0 2px 6px rgba(29,53,51,.06),0 0 0 .5px rgba(29,53,51,.06)}
.tb .sc{left:68px;padding:16px 0 40px}
.dt .sc .gl,.dt .sc .tile,.dt .sc .stat,.dt .sc .empty,.dt .sc .more-btn,.dt .sc .tl,.tb .sc .gl,.tb .sc .tile,.tb .sc .stat,.tb .sc .empty,.tb .sc .more-btn,.tb .sc .tl{background:var(--bg)}
.dt .back,.tb .back,.dt .back2,.tb .back2{display:none}
.pg{padding:0 16px}
.tb .pg{padding:0 24px}
.dt .pg{padding:0 28px}
.hd{display:flex;align-items:flex-end;gap:12px;padding-bottom:12px}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.hd.bare{justify-content:flex-end}
.hd h1{flex:1;font-size:28px;line-height:34px;font-weight:700;letter-spacing:-.02em}
.hd .sub{display:block;font-size:13px;font-weight:600;color:var(--tx2);margin-bottom:2px;letter-spacing:0}
.back{display:inline-flex;align-items:center;gap:2px;height:44px;color:var(--tint);font-size:17px;margin-left:-6px}
.ef .sh{font-size:20px;font-weight:700;letter-spacing:-.01em;margin:24px 0 8px;display:flex;align-items:baseline;gap:8px}
.ef .sh small{font-size:13px;font-weight:500;color:var(--tx2);letter-spacing:0}
.ef .sh .more{margin-left:auto;font-size:15px;font-weight:500;color:var(--tint)}
.ef .lh{font-size:13px;font-weight:600;color:var(--tx2);margin:18px 16px 6px}
.gl{background:var(--card);border-radius:16px;overflow:hidden}
.row{display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 14px;border-top:.5px solid var(--hair)}
.row:first-child{border-top:0}
a.row:hover,a.tr:hover{background:var(--tert)}
.row .rt{flex:1;min-width:0;display:flex;flex-direction:column}
.row .rt b{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row .rt small{font-size:13px;color:var(--tx2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row .val{color:var(--tx2);white-space:nowrap}
.row .amt{font-weight:600;white-space:nowrap}
.chev{color:var(--tx3)}
.cc{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;color:#fff;flex:none}
.av{width:36px;height:36px;border-radius:50%;background:var(--tert);display:grid;place-items:center;font-size:13px;font-weight:700;color:var(--tx2);flex:none}
.pill{display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap}
.ok{background:var(--ok-bg);color:var(--ok-fg)}.warn{background:var(--warn-bg);color:var(--warn-fg)}.bad{background:var(--bad-bg);color:var(--bad-fg)}.info{background:var(--info-bg);color:var(--info-fg)}.neu{background:var(--tert);color:var(--tx2)}
.t-ok{color:var(--ok-fg)}.t-warn{color:var(--warn-fg)}.t-bad{color:var(--bad-fg)}.t-info{color:var(--info-fg)}.t-2{color:var(--tx2)}.t-3{color:var(--tx3)}.t-tint{color:var(--tint)}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;align-items:start}
.cols.w{grid-template-columns:minmax(0,3fr) minmax(0,2fr)}
.stat{background:var(--card);border-radius:20px;padding:14px;display:flex;flex-direction:column;gap:2px}
.stat .k{font-size:13px;font-weight:600;color:var(--tx2)}
.stat .v{font-size:22px;line-height:28px;font-weight:700;letter-spacing:-.01em}
.stat .d{font-size:13px;color:var(--tx2)}
.tile{background:var(--card);border-radius:20px;padding:14px;min-height:128px;display:flex;flex-direction:column;gap:2px}
.tile .cc{margin-bottom:10px;width:32px;height:32px}
.tile .k{font-size:13px;font-weight:600;color:var(--tx2)}
.tile .v{font-size:26px;line-height:30px;font-weight:700;letter-spacing:-.02em}
.tile .d{font-size:13px;color:var(--tx2)}
/* ---- Overview grammar (round 4, owner: "brick wall"): one picture of the module's state,
   then action cards that lead with the number, then quiet link rows. ---- */
.ov{display:flex;flex-direction:column;gap:18px}
.hero{position:relative;border-radius:22px;padding:20px 22px 18px;background:radial-gradient(120% 140% at 0% 0%,var(--teal-s) 0%,var(--card) 58%);box-shadow:inset 0 0 0 1px var(--hair);display:grid;gap:16px;overflow:hidden}
.ph .hero{padding:16px;border-radius:20px}
.hero.money{background:radial-gradient(120% 160% at 0% 0%,var(--gold-s) 0%,var(--card) 55%)}
.hero.staff{background:radial-gradient(120% 160% at 0% 0%,var(--blue-s) 0%,var(--card) 55%)}
.hero .ey{font-size:12px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--tx2)}
.hero .big{font-size:40px;line-height:44px;font-weight:750;letter-spacing:-.03em;color:var(--tx)}
.ph .hero .big{font-size:32px;line-height:38px}
.hero .big small{font-size:18px;font-weight:600;color:var(--tx2);letter-spacing:0}
.hero .sub{font-size:14px;color:var(--tx2);line-height:20px}
.hero .two{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:24px;align-items:center}
.ph .hero .two,.tb .hero .two{grid-template-columns:1fr;gap:14px}
/* money bar: billed this year, as one strip */
.mb{display:grid;gap:6px}
.mb .bar3{display:flex;height:30px;gap:3px}
.mb .bar3 i{display:block;border-radius:6px;min-width:6px}
.mb .brk{display:flex;gap:3px;font-size:12.5px;color:var(--tx2)}
.mb .brk span{border-top:2px solid var(--hair);padding-top:4px;white-space:nowrap;overflow:visible}
.mb .brk span.on{border-color:var(--tx);color:var(--tx);font-weight:600}
.mb .brk span.bad{border-color:var(--red);color:var(--red-i);font-weight:600;display:flex;justify-content:flex-end}
.ph .mb .brk:last-child,.tb .mb .brk:last-child{display:none}
.hero>*,.mb{min-width:0}
.lg .pd{margin-left:auto;display:inline}
.ph .lg .pd{margin-left:0}
.lg{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:var(--tx2)}
.lg span{display:inline-flex;align-items:center;gap:6px}
.lg i{width:10px;height:10px;border-radius:3px;display:block}
.lg b{color:var(--tx);font-weight:650}
/* overview bands: the list band's T shape (owner's baseline) */
.ovb{margin:0}
.pband .bx{display:grid;gap:12px;padding:14px 20px;border-bottom:.5px solid var(--hair);min-width:0}
.pband.ovb>.bx:last-child{border-bottom:0}
.pband .bh .more{margin-left:auto;color:var(--tint);font-weight:600}
.rooms.r10{grid-template-columns:repeat(10,minmax(0,1fr))}
.tb .rooms.r10,.ph .rooms.r10{grid-template-columns:repeat(5,minmax(0,1fr))}
.ph .pband .bs{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}
.ph .pband .sec+.sec{border-left:0}
.ph .pband .sec:nth-child(n+3){border-top:.5px solid var(--hair)}
.ph .pband .sec:nth-child(even){border-left:.5px solid var(--hair)}
.ph .pband .sec{padding:12px 14px}
.ph .pband .bx{padding:12px 14px}
.ph .pband .bh{padding:9px 14px}
/* month columns */
.mcol{display:flex;align-items:flex-end;gap:6px;height:96px}
.mcol a,.mcol span{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;font-size:11px;color:var(--tx3);height:100%}
.mcol i{display:block;width:100%;border-radius:5px 5px 2px 2px;background:var(--gold-s)}
.mcol .on i{background:var(--gold)}
.mcol .on{color:var(--tx);font-weight:700}
.mcol .fut i{background:repeating-linear-gradient(90deg,var(--tert) 0 4px,transparent 4px 7px);height:4px}
/* action cards */
.acts{display:grid;grid-template-columns:repeat(var(--n,4),minmax(0,1fr));gap:12px}
.ph .acts{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.ac{position:relative;display:flex;flex-direction:column;gap:4px;padding:14px 14px 12px;border-radius:18px;background:var(--card);box-shadow:inset 0 0 0 1px var(--hair);min-height:132px;overflow:hidden}
.ac::before{content:'';position:absolute;left:0;top:0;right:0;height:4px;background:var(--h)}
.ac .t{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--tx2)}
.ac .t .cc{width:26px;height:26px;border-radius:8px}
.ac .n{font-size:30px;line-height:34px;font-weight:750;letter-spacing:-.02em;color:var(--hi);margin-top:6px}
.ac .n small{font-size:14px;font-weight:600;color:var(--tx2);letter-spacing:0}
.ac .c{font-size:13px;line-height:18px;color:var(--tx2)}
.ac .go{margin-top:auto;padding-top:8px;font-size:13.5px;font-weight:650;color:var(--hi)}
/* link rows */
.lrow{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.lrow .lh2{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--tx3);margin-right:4px}
.lrow a,.lrow .lk{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 14px 0 10px;border-radius:18px;background:var(--card);box-shadow:inset 0 0 0 1px var(--hair);font-size:14px;font-weight:600;color:var(--tx)}
.lrow a em,.lrow .lk em{font-style:normal;font-weight:600;color:var(--tx3)}
.lrow .sep{width:1px;height:22px;background:var(--hair);margin:0 6px}
/* classroom map and staff room */
.rooms{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.rooms a{display:flex;flex-direction:column;gap:2px;padding:9px 10px;border-radius:12px;font-size:12px;color:var(--tx2);background:var(--teal-s)}
.rooms a b{font-size:17px;line-height:20px;color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rooms a{min-width:0}
.rgrid{display:grid;gap:4px}
.dt .rgrid{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-flow:column;grid-template-rows:repeat(var(--rows),auto);column-gap:28px}
.rgrid .sf{display:none}.ph .rgrid .lf,.tb .rgrid .gl .lf{display:none}.ph .rgrid .sf,.tb .rgrid .gl .sf{display:inline}
.rgrid .rg{display:grid;grid-template-columns:minmax(0,150px) minmax(0,1fr) 92px;align-items:center;gap:12px;min-height:22px}
.rgrid .gl{font-size:12.5px;color:var(--tx);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rgrid .ds{display:flex;flex-wrap:wrap;gap:4px}
.rgrid .ds a{width:16px;height:16px;border-radius:5px;background:var(--teal);display:block}
.rgrid .ds a.nm{background:var(--card);box-shadow:inset 0 0 0 1.5px var(--gold)}
.rgrid .ds a.lo{background:var(--teal);box-shadow:inset 0 -5px 0 var(--red)}
.rgrid .ct{font-size:12px;color:var(--tx2);text-align:right;white-space:nowrap}.rgrid .ct b{color:var(--tx)}
.rgrid .rg.done .gl{color:var(--tx2);font-weight:500}
.ph .rgrid .rg{grid-template-columns:72px minmax(0,1fr) 34px;gap:8px}.ph .rgrid .ds a{width:13px;height:13px;border-radius:4px}
.tb .rgrid .rg{grid-template-columns:84px minmax(0,1fr) 80px}
.rkey{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12px;color:var(--tx2);align-items:center}
.rkey i{display:inline-block;width:12px;height:12px;border-radius:4px;vertical-align:-2px;margin-right:5px}
.ph .rooms{gap:6px}.ph .rooms a{padding:8px;font-size:11px}
.rooms a.nm{background:var(--card);box-shadow:inset 0 0 0 1.5px var(--gold);color:var(--gold-i)}
.rooms a .mini{height:4px;border-radius:2px;background:rgba(255,255,255,.7);margin-top:4px;overflow:hidden}
.rooms a .mini i{display:block;height:100%;background:var(--teal)}
.crowd{display:flex;flex-wrap:wrap;gap:6px}
.crowd span{position:relative;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-size:11.5px;font-weight:700;background:var(--teal-s);color:var(--teal-i)}
.crowd span.away{background:var(--card);box-shadow:inset 0 0 0 1.5px var(--orange);color:var(--orange-i)}
.crowd span.key::after{content:'';position:absolute;right:-1px;top:-1px;width:11px;height:11px;border-radius:50%;background:var(--red);box-shadow:0 0 0 2px var(--card)}
.sbx{display:grid;gap:12px}.sbg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.sbc{background:var(--tert);border-radius:12px;padding:9px 10px 6px}.sbg.on .sbc{background:var(--teal-s)}
.sbh{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:6px}.sbh b{font-size:14px}.sbh span{font-size:12px;color:var(--tx2)}
.sbc ul{list-style:none;margin:0;padding:0;display:grid;gap:1px}.sbc li{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;line-height:16px;padding:2px 6px;border-radius:6px;color:var(--tx)}
.sbc li.g{font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--tx3);padding-top:5px}
.sbc li em{font-style:normal;font-size:11.5px;color:var(--tx2);text-align:right}
.sbc li.out span{text-decoration:line-through;text-decoration-color:var(--red);color:var(--tx2)}.sbc li.out{box-shadow:inset 3px 0 0 var(--red)}
.sbc li.mv{box-shadow:inset 3px 0 0 var(--gold)}
.tline{display:grid;grid-template-columns:repeat(var(--n,4),minmax(0,1fr));gap:0;position:relative}
.tline::before{content:'';position:absolute;left:8px;right:8px;top:7px;height:2px;background:var(--hair)}
.tline a,.tline div{position:relative;display:flex;flex-direction:column;gap:2px;padding:22px 10px 0 0;font-size:13px;color:var(--tx2)}
.tline a::before,.tline div::before{content:'';position:absolute;left:2px;top:1px;width:14px;height:14px;border-radius:50%;background:var(--card);box-shadow:inset 0 0 0 3px var(--tint)}
.tline b{font-size:14px;color:var(--tx)}
.tline .d{font-size:12px;font-weight:700;color:var(--tint);text-transform:uppercase;letter-spacing:.04em}
.tline a.now::before{background:var(--gold);box-shadow:none}.tline a.now{color:var(--gold-i);font-weight:600}
.ph .tline{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:14px}
.card2{border-radius:20px;background:var(--card);box-shadow:inset 0 0 0 1px var(--hair);padding:16px 18px;display:flex;flex-direction:column;gap:12px}
.card2 h2{font-size:15px;font-weight:700;margin:0;display:flex;align-items:baseline;gap:8px}
.card2 h2{flex-wrap:wrap;row-gap:2px}
.card2 h2 small{font-size:13px;font-weight:500;color:var(--tx2);order:3;flex-basis:100%}
.card2 h2 .more{margin-left:auto;font-size:13px;font-weight:600;color:var(--tint)}
.duo{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:16px;align-items:start}
.ph .duo,.tb .duo{grid-template-columns:1fr}
.cards{display:flex;gap:12px;overflow:hidden;margin:0 -16px;padding:0 16px}
.tb .cards{margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.dt .cards{margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.tc{flex:none;width:280px;height:212px;border-radius:26px;padding:16px 16px 14px;display:flex;flex-direction:column;gap:12px}
.dt .tc,.tb .tc{width:auto}
.tc .top{display:flex;align-items:center;gap:10px;font-size:15px;font-weight:600}
.tc .cc{width:32px;height:32px;border-radius:10px}
.tc .fig{font-size:32px;line-height:38px;font-weight:700;letter-spacing:-.02em;white-space:nowrap}
.tc .fig small{font-size:20px;letter-spacing:-.01em}
.tc .cap{font-size:14px;line-height:19px;height:38px;overflow:hidden}
.tc .btn{margin-top:auto;align-self:flex-start;height:44px;border-radius:22px;padding:0 16px;display:inline-flex;align-items:center;font-size:15px;font-weight:600}
.tc.brand{background:linear-gradient(140deg,#24626c 0%,#2b6f7a 45%,#3f8e94 100%);color:#fff}
.tc.brand .cc{background:rgba(255,255,255,.18)}
.tc.brand .btn{background:#fff;color:var(--tink)}
.tc.brand .cap{color:rgba(255,255,255,.88)}
.dots{display:flex;gap:6px;justify-content:center;margin:12px 0 0}
.dots i{width:7px;height:7px;border-radius:4px;background:var(--hair)}
.dots i.on{width:18px;background:var(--tint)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 18px;border-radius:22px;font-weight:600;font-size:15px;white-space:nowrap}
.btn.pri{background:var(--tint);color:#fff}
.btn.sec{background:var(--card);color:var(--tink);box-shadow:inset 0 0 0 .5px var(--hair)}
.btn.soft{background:var(--tsoft);color:var(--tink)}
.btn.dan{background:var(--card);color:var(--bad-fg);box-shadow:inset 0 0 0 .5px var(--hair)}
.btn.sm{height:36px;padding:0 14px;font-size:14px}
.btn.dis{opacity:.45}
.tbar{position:sticky;top:-1px;z-index:5;margin:0 -16px;padding:6px 16px 8px;background:var(--bg)}
.tb .tbar{margin:0 -24px;padding:6px 24px 8px;top:-18px;background:var(--card)}
.dt .tbar{margin:0 -28px;padding:8px 28px 10px;top:-22px;background:var(--card)}
.tbar.stuck{background:var(--glass);backdrop-filter:blur(22px) saturate(180%);border-bottom:.5px solid var(--glassb)}
.tbar .tr1{display:flex;gap:10px;align-items:center}
.search{flex:1;height:44px;border-radius:12px;background:var(--tert);display:flex;align-items:center;gap:8px;padding:0 12px;color:var(--tx3);font-size:16px;min-width:0}
.search span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.search.val{color:var(--tx)}
/* Search hints (owner comment, round 4): an empty search box cycles through real examples of
   what it can find, each shown for 3 s. Reduced motion shows the first, static. */
.rot{position:relative;display:block;flex:1;min-width:0;height:1.35em;overflow:hidden}
.rot>i{position:absolute;inset:0;font-style:normal;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;animation:rot 12s linear infinite}
.rot>i:nth-child(2){animation-delay:-9s}.rot>i:nth-child(3){animation-delay:-6s}.rot>i:nth-child(4){animation-delay:-3s}
.rot>i b{font-weight:600;color:var(--tx2)}
@keyframes rot{0%,22%{opacity:1;transform:none}25%,96%{opacity:0;transform:translateY(-70%)}96.1%{transform:translateY(70%)}100%{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.rot>i{animation:none;opacity:0}.rot>i:first-child{opacity:1}}
.dt .search{max-width:420px}
.fbtn{position:relative;width:44px;height:44px;border-radius:12px;background:var(--tert);display:grid;place-items:center;color:var(--tx);flex:none}
.fbtn.on{background:var(--tsoft);color:var(--tink)}
.fbtn em{position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;border-radius:9px;background:var(--tint);color:#fff;font-size:11px;font-weight:700;font-style:normal;display:grid;place-items:center;padding:0 5px}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.chip{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:16px;background:var(--tsoft);color:var(--tink);font-size:14px;font-weight:600}
.sum{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:15px;color:var(--tx2);margin:6px 0 10px}
.sum b{color:var(--tx);font-weight:600}
.sum .disc{margin-left:auto;display:inline-flex;align-items:center;gap:4px;color:var(--tint);font-weight:500;min-height:44px}
.tbl{background:var(--card);border-radius:16px;overflow:hidden}
.th,.tr{display:grid;align-items:center;gap:16px;padding:0 18px}
.th{height:40px;font-size:13px;font-weight:600;color:var(--tx2);border-bottom:.5px solid var(--hair);position:sticky;top:0}
.tr{min-height:56px;border-top:.5px solid var(--hair)}
.th+.tr{border-top:0}
.tr .nm{display:flex;align-items:center;gap:12px;min-width:0;font-weight:500}
.tr .nm span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tr .r,.th .r{text-align:right;justify-content:flex-end}
.tr .c2{color:var(--tx2)}
.pager{display:flex;align-items:center;gap:8px;justify-content:space-between;margin-top:12px;color:var(--tx2);font-size:14px}
.pager .pb{display:flex;gap:8px}
.pager .pbtn{width:44px;height:44px;border-radius:12px;background:var(--card);display:grid;place-items:center;color:var(--tx);box-shadow:inset 0 0 0 .5px var(--hair)}
.pager .pbtn.dis{color:var(--tx3);opacity:.5}
.more-btn{display:flex;align-items:center;justify-content:center;height:48px;margin-top:12px;border-radius:14px;background:var(--card);color:var(--tint);font-weight:600}
.tert{display:flex;align-items:center;gap:12px;background:var(--tert);border-radius:16px;padding:12px 14px;margin-top:24px;color:var(--tx2);font-size:15px}
.tert .rt{flex:1}
.scrim{position:absolute;inset:0;background:rgba(10,20,18,.38);z-index:20}
.sheet{position:absolute;left:0;right:0;bottom:0;background:var(--card);border-radius:28px 28px 0 0;z-index:21;padding:8px 16px 28px;max-height:86%;overflow:hidden;display:flex;flex-direction:column}
.tb .sheet{left:50%;width:600px;margin-left:-300px}
.sheet .grab{width:36px;height:5px;border-radius:3px;background:var(--hair);margin:0 auto 6px}
.sheet .shd{display:flex;align-items:center;height:48px;font-weight:600}
.sheet .shd .t{flex:1;text-align:center;font-size:17px}
.sheet .shd .l,.sheet .shd .r{min-width:64px;color:var(--tint);font-weight:500}
.sheet .shd .r{text-align:right;font-weight:600}
.sheet .body{overflow:auto;flex:1;scrollbar-width:none}
.panel{position:absolute;top:0;right:0;bottom:0;width:420px;background:var(--card);z-index:21;box-shadow:-12px 0 40px rgba(29,53,51,.16);display:flex;flex-direction:column}
.panel .phd{display:flex;align-items:center;gap:8px;height:64px;padding:0 20px;border-bottom:.5px solid var(--hair)}
.panel .phd .t{flex:1;font-size:17px;font-weight:700}
.panel .pbody{flex:1;overflow:auto;padding:16px 20px}
.panel .pft{display:flex;gap:10px;padding:14px 20px;border-top:.5px solid var(--hair)}
.fg{display:flex;flex-direction:column;gap:6px;margin-bottom:16px}
.fg label{font-size:13px;font-weight:600;color:var(--tx2)}
.inp{height:44px;border-radius:12px;background:var(--tert);display:flex;align-items:center;padding:0 12px;font-size:16px;gap:8px;color:var(--tx);border:0;width:100%;font-family:inherit}
.inp{white-space:nowrap;overflow:hidden}
.inp .hint{margin-left:auto;font-size:13px;color:var(--tx2);padding-left:8px}
.ph .fgrid,.panel .fgrid,.ph .modal .fgrid{grid-template-columns:1fr}
.fgrid.two{grid-template-columns:repeat(2,minmax(0,1fr))!important}
.fgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}
.help{font-size:13px;color:var(--tx2);margin:-8px 0 16px}
.seg{display:flex;background:var(--tert);border-radius:10px;padding:2px;gap:2px}
.seg span{flex:1;height:32px;border-radius:8px;display:grid;place-items:center;font-size:14px;font-weight:500;color:var(--tx2);padding:0 10px;white-space:nowrap}
.seg span.on{background:var(--card);color:var(--tx);box-shadow:0 1px 3px rgba(29,53,51,.12);font-weight:600}
.sel{display:inline-flex;align-items:center;gap:6px;height:44px;padding:0 12px;border-radius:12px;background:var(--card);box-shadow:inset 0 0 0 .5px var(--hair);font-weight:500}
.fchip{display:inline-flex;align-items:center;gap:6px;height:44px;padding:0 16px;border-radius:22px;background:var(--card);box-shadow:inset 0 0 0 .5px var(--hair);font-weight:500}
.fchip.on{background:var(--tsoft);color:var(--tink);box-shadow:inset 0 0 0 1.5px var(--tint)}
.dock{position:absolute;left:0;right:0;bottom:0;padding:0 10px max(28px,0px);display:flex;align-items:center;gap:10px;z-index:10}
.tb .dock{justify-content:center;gap:14px}
.capsule{display:flex;align-items:center;padding:4px;gap:2px;border-radius:30px;background:var(--glass);backdrop-filter:blur(22px) saturate(180%);border:.5px solid var(--glassb);box-shadow:var(--shadow)}
.tab{position:relative;display:flex;align-items:center;justify-content:center;gap:6px;min-width:46px;height:50px;padding:0 11px;color:var(--tx2);border-radius:26px}
.tab.on{background:var(--tsoft);color:var(--tink);padding:0 12px;font-weight:600}
.tab .bd{position:absolute;top:2px;left:26px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--badge);color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center;box-shadow:0 0 0 2px var(--card)}
.circ{width:54px;height:54px;border-radius:50%;background:var(--glass);backdrop-filter:blur(22px) saturate(180%);border:.5px solid var(--glassb);box-shadow:var(--shadow);display:grid;place-items:center;flex:none}
.circ.acct{margin-left:auto}
.circ.acct.on{box-shadow:0 0 0 3px var(--tint),var(--shadow)}
.tb .circ.acct{margin-left:0}
.circ .me{width:40px;height:40px;border-radius:50%;background:var(--tsoft);color:var(--tink);display:grid;place-items:center;font-size:14px;font-weight:700}
.dpill{flex:1;height:56px;border-radius:28px;background:var(--tint);color:#fff;display:flex;align-items:center;justify-content:center;gap:10px;font-size:17px;font-weight:600;box-shadow:var(--shadow)}
.ef .dpill{color:#fff}
.tb .dpill{flex:none;width:360px}
.side{position:absolute;top:56px;left:0;bottom:0;width:240px;display:flex;flex-direction:column;padding:4px 12px 14px;gap:2px;z-index:8}
.side .grp{font-size:11px;font-weight:600;color:var(--tx3);padding:16px 14px 6px;letter-spacing:.06em;text-transform:uppercase}
.side .it{position:relative;display:flex;align-items:center;gap:12px;height:40px;padding:0 14px;border-radius:20px;color:var(--tx2);font-weight:500;font-size:14px}
.side .it .ic{color:var(--tx3)}
.side .it.on{background:var(--tsoft);color:var(--tink);font-weight:600}
.side .it.on .ic{color:var(--tink)}
.side .it .bd{margin-left:auto;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:var(--badge);color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center}
.side .it.on .bd{display:none}
.side .bk{display:flex;align-items:center;gap:8px;height:40px;padding:0 14px;color:var(--tx2);font-size:14px;font-weight:500;margin-bottom:4px}
.side .mt{font-size:17px;font-weight:700;padding:2px 14px 10px;letter-spacing:-.01em}
.side .rule{height:1px;background:rgba(29,53,51,.08);margin:10px 14px}
.topbar{position:absolute;top:0;left:0;right:0;height:56px;display:flex;align-items:center;z-index:9}
.topbar .sw{width:240px;flex:none;display:flex;align-items:center;gap:8px;padding:0 8px 0 12px;min-width:0;height:44px;border-radius:14px}
.topbar a.sw:hover{background:rgba(29,53,51,.06)}
.topbar .sw.on{background:var(--tsoft);color:var(--tink)}
.topbar .mono{width:32px;height:32px;border-radius:10px;background:var(--gold);color:#fff;display:grid;place-items:center;font-size:12px;font-weight:700;flex:none}
.topbar .sw .rt{flex:1;display:flex;flex-direction:column;line-height:1.2;min-width:0}
.topbar .sw b{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.topbar .sw small{font-size:12px;color:var(--tx3);white-space:nowrap}
.topbar .crumbs{flex:1;display:flex;align-items:center;gap:6px;padding:0 16px;font-size:14px;color:var(--tx2);min-width:0;white-space:nowrap}
.topbar .crumbs .cur{color:var(--tx);font-weight:600}
.topbar .crumbs .sepr{color:var(--tx3);display:inline-flex}
.topbar .crumbs .greet{color:var(--tx);font-weight:500}
.topbar .crumbs .date{font-size:12.5px;color:var(--tx3);border-left:1px solid var(--hair);padding-left:10px;margin-left:4px}
.topbar .av2{width:36px;height:36px;border-radius:50%;background:var(--tsoft);color:var(--tink);display:grid;place-items:center;font-size:13px;font-weight:700;margin-right:16px;flex:none}
.topbar .av2.on{box-shadow:0 0 0 3px var(--tint)}
.tb .topbar .lz{width:68px;flex:none}
.tb .topbar .crumbs{padding:0 12px 0 0}
.topbar .swc{display:inline-flex;align-items:center;gap:4px;height:40px;padding:0 6px 0 4px;border-radius:12px;margin-right:6px;flex:none;color:var(--tx2)}
.topbar .swc.on{background:var(--tsoft);color:var(--tink)}
.topbar .swc .mono{width:30px;height:30px}
.rail{position:absolute;top:56px;left:0;bottom:0;width:68px;display:flex;flex-direction:column;align-items:center;gap:6px;padding:4px 0 14px;z-index:8}
.rail .ri{position:relative;width:48px;height:48px;border-radius:12px;display:grid;place-items:center;color:var(--tx2)}
.rail .ri.on{background:var(--tsoft);color:var(--tink)}
.rail .ri .bd{position:absolute;top:2px;right:0;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--badge);color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center;box-shadow:0 0 0 2px var(--bg)}
.rail .ri.on .bd{display:none}
.rail .rule{width:32px;height:1px;background:rgba(29,53,51,.1);margin:4px 0}
.tb .pchip{height:44px;border-radius:22px;padding:0 14px}
.tb .psel,.tb .spill,.tb .obtn,.tb .act{height:44px}
.tb .vseg span{height:36px}
.tb .flag{height:44px}
.tb .fpager .pp>*{min-width:44px;height:44px}
.tb .fpager .sz b{height:44px;border-radius:22px}
.tb .dtbl .tr{min-height:56px}
.tb .pband .cap .go{display:inline-flex;align-items:center;min-height:44px}
.ef .sh .more{display:inline-flex;align-items:center;min-height:44px}
.pop{position:absolute;left:16px;bottom:76px;width:340px;background:var(--card);border-radius:20px;box-shadow:0 18px 50px rgba(29,53,51,.24),0 0 0 .5px var(--glassb);z-index:30;padding:14px;max-height:700px;overflow:hidden}
.bar{height:8px;border-radius:4px;background:var(--tert);overflow:hidden;flex:1}
.bar i{display:block;height:100%;border-radius:4px;background:var(--teal)}
.bar i.g{background:var(--gold)}
.note{border:1.5px dashed var(--hair);border-radius:14px;padding:10px 12px;font-size:13px;color:var(--tx2)}
.kbd{font-size:12px;color:var(--tx3)}
.save{position:absolute;left:0;right:0;bottom:0;z-index:12;background:var(--glass);backdrop-filter:blur(22px) saturate(180%);border-top:.5px solid var(--glassb);padding:12px 16px 30px;display:flex;align-items:center;gap:12px}
.dt .save,.tb .save{left:240px;right:12px;bottom:12px;border-radius:0 0 16px 16px;padding:14px 28px}
.tb .save{left:68px;padding:14px 24px}
.save .rt{flex:1;display:flex;flex-direction:column;font-size:13px;color:var(--tx2)}
.save .rt b{font-size:15px;color:var(--tx);font-weight:600}
.pa{display:flex;gap:6px}
.pa span{width:44px;height:40px;border-radius:12px;display:grid;place-items:center;font-weight:700;font-size:14px;background:var(--tert);color:var(--tx2)}
.pa span.p{background:var(--ok-bg);color:var(--ok-fg);box-shadow:inset 0 0 0 1.5px var(--teal)}
.pa span.a{background:var(--bad-bg);color:var(--bad-fg);box-shadow:inset 0 0 0 1.5px var(--red)}
.pa span.l{background:var(--warn-bg);color:var(--warn-fg);box-shadow:inset 0 0 0 1.5px var(--gold)}
.pa span.mo{width:36px;font-size:16px;letter-spacing:.04em}
.pa span.e{background:var(--blue-s);color:var(--blue-i);box-shadow:inset 0 0 0 1.5px var(--blue)}
.pa span.r{background:var(--ok-bg);color:var(--ok-fg);box-shadow:inset 0 0 0 1.5px var(--teal);font-size:14px}
.mk{width:72px;height:40px;border-radius:10px;background:var(--tert);display:flex;align-items:center;justify-content:flex-end;padding:0 10px;font-weight:600}
.mk.e{color:var(--tx3);font-weight:400}
.mk.f{box-shadow:inset 0 0 0 2px var(--tint);background:var(--card)}
.mk.bad{box-shadow:inset 0 0 0 1.5px var(--red);color:var(--bad-fg);background:var(--bad-bg)}
.tl{background:var(--card);border-radius:20px;padding:14px 16px 10px}
.tlg{display:grid;grid-template-columns:96px repeat(12,minmax(0,1fr));align-items:center}
.tlg>div{min-height:38px;display:flex;align-items:center;border-top:.5px solid var(--hair);font-size:13px}
.tlg .lb{font-size:13px;font-weight:600;color:var(--tx2)}
.tlg .mh{flex-direction:column;align-items:flex-start;justify-content:center;border-top:0;font-weight:600}
.tlg .mh small{font-weight:400;color:var(--tx3);font-size:12px}
.band{height:26px;border-radius:8px;display:flex;align-items:center;padding:0 8px;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;margin:0 2px;width:100%}
.mark{width:100%;margin:0 2px;height:22px;border-radius:6px}
.dash{border:1.5px dashed var(--hair);color:var(--tx3);border-radius:8px;height:26px;display:flex;align-items:center;justify-content:center;font-size:12px;width:100%;margin:0 2px}
.chk{display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 14px;border-top:.5px solid var(--hair)}
.chk:first-child{border-top:0}
.tick{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;flex:none}
.tick.y{background:var(--teal);color:#fff}
.tick.n{box-shadow:inset 0 0 0 1.5px var(--hair);color:var(--tx3)}
.ttl{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.daybar{position:relative;height:28px;border-radius:8px;background:var(--tert);overflow:hidden}
.daybar i{position:absolute;top:0;bottom:0;border-radius:4px;background:var(--teal);opacity:.85}
.daybar i.b{background:repeating-linear-gradient(135deg,var(--gold-s) 0 4px,var(--card) 4px 8px);opacity:1}
.modal{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:520px;background:var(--card);border-radius:24px;z-index:31;box-shadow:0 24px 60px rgba(10,20,18,.3);padding:22px 24px}
.ph .modal{width:auto;left:0;right:0;top:auto;bottom:0;transform:none;border-radius:28px 28px 0 0;padding:16px 16px 30px}
.tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.tb .tiles,.dt .tiles{grid-template-columns:repeat(4,minmax(0,1fr))}
a.tile:hover{box-shadow:inset 0 0 0 1px var(--hair)}
.grow{display:flex;align-items:center;gap:12px;min-height:46px;padding:6px 14px;border-top:.5px solid var(--hair)}
.grow:first-child{border-top:0}
.grow .gn{width:84px;font-weight:500;flex:none}
.grow .gv{width:126px;text-align:right;flex:none;font-size:14px;white-space:nowrap}
.split{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border-top:.5px solid var(--hair)}
.split>*{display:flex;flex-direction:column;gap:2px;padding:12px 16px;min-height:44px}
.split>*+*{border-left:.5px solid var(--hair)}
.empty{background:var(--card);border-radius:16px;padding:28px 20px;text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center}
.lhd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding-bottom:10px}
.lhd h1{font-size:24px;line-height:30px;font-weight:700;letter-spacing:-.02em}
.lhd .desc{font-size:14px;color:var(--tx2);white-space:nowrap}
.lhd .sp{flex:1}
.lhd .acts{display:flex;gap:8px;align-items:center}
.lhd .back2{flex-basis:100%;display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:500;color:var(--tx2);margin-bottom:-4px}
.ltabs{display:flex;gap:24px;border-bottom:1px solid var(--hair);margin:-4px 0 16px}
.ltabs>*{display:inline-flex;align-items:center;gap:6px;height:40px;font-size:14px;font-weight:500;color:var(--tx2);border-bottom:2px solid transparent;margin-bottom:-1px}
.ltabs .on{color:var(--tink);border-color:var(--tint);font-weight:600}
.ltabs em{font-style:normal;font-size:12px;font-weight:600;background:var(--tert);color:var(--tx2);border-radius:9px;padding:1px 7px}
.act{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 14px 0 6px;border-radius:12px;font-size:14px;font-weight:600;background:var(--tsoft);color:var(--tink);white-space:nowrap}
.act .ti{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;background:var(--tint);color:#fff}
.act.pri,.ef a.act.pri{background:var(--tint);color:#fff}
.act.pri .ti{background:rgba(255,255,255,.2)}
.act.neu{background:var(--tert);color:var(--tx)}
.act.neu .ti{background:var(--tx2);color:var(--bg)}
.pband{background:var(--card);border-radius:16px;overflow:hidden;margin-bottom:16px}
.dt .pband{background:var(--bg)}
/* Desktop density (round 3): a shorter band so more rows clear the fold. */
.dt .pband .bh{padding:6px 20px}
.dt .pband .sec{padding:10px 20px 9px;gap:6px}
.dt .pband .vl b{font-size:24px;line-height:28px}
.dt .pband .ms{padding:6px 20px}
.dtbl .th .srt{display:inline-flex;align-items:center;gap:4px;color:var(--tx)}
.pband .bh{display:flex;align-items:center;gap:8px;padding:9px 20px;border-bottom:.5px solid var(--hair);font-size:13px;color:var(--tx2);flex-wrap:wrap}
.pband .bh b{color:var(--tx);font-weight:600}
.pband .ms{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:6px;padding:10px 20px;border-bottom:.5px solid var(--hair);align-items:end}
.pband .ms>*{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11.5px;color:var(--tx3)}
.pband .ms>* i{display:block;width:100%;border-radius:4px;background:var(--gold-s)}
.pband .ms>.on{color:var(--tink);font-weight:700}
.pband .ms>.on i{background:var(--tint)}
.pband .ms>.fut i{background:none;border:1px dashed var(--hair)}
.pband .bs{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}
.pband .sec{display:flex;flex-direction:column;gap:8px;padding:14px 20px 13px;min-width:0}
.tb .pband .sec{padding:12px 16px}
.pband .sec+.sec{border-left:.5px solid var(--hair)}
.pband .lb{display:flex;align-items:center;gap:8px;font-size:11.5px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--tx3);white-space:nowrap}
.pband .lb i{width:8px;height:8px;border-radius:50%;flex:none}
.pband .vl{display:flex;align-items:baseline;gap:4px 8px;flex-wrap:wrap}
.pband .vl b{font-size:28px;line-height:32px;font-weight:700;letter-spacing:-.02em;white-space:nowrap}
.tb .pband .vl b{font-size:24px;line-height:28px}
.pband .vl span{font-size:13px;color:var(--tx2)}
.stk{display:flex;gap:2px;height:10px;border-radius:5px;overflow:hidden;background:var(--tert)}
.stk i{display:block;height:100%}
.pband .cap{display:flex;align-items:center;gap:4px 10px;font-size:13px;color:var(--tx2);flex-wrap:wrap}
.pband .cap .go{margin-left:auto;color:var(--tint);font-weight:600;white-space:nowrap}
.flags{display:flex;flex-wrap:wrap;gap:8px}
.flag{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px;border-radius:9px;font-size:13px;font-weight:600;white-space:nowrap}
.flag b{font-size:15px;font-weight:700}
.flag.on{box-shadow:inset 0 0 0 1.5px currentColor}
.ptb{display:flex;align-items:center;gap:8px 10px;flex-wrap:wrap;margin-bottom:10px}
.ptb .sp{flex:1}
.spill{display:flex;align-items:center;gap:8px;height:40px;border-radius:20px;padding:0 16px;background:var(--card);box-shadow:inset 0 0 0 1px var(--hair);font-size:14px;color:var(--tx3);width:300px;min-width:0}
.tb .spill{width:250px}
.spill span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
.spill.val{color:var(--tx)}
.psw{position:relative}
.psel{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 14px 0 16px;border-radius:20px;background:var(--card);box-shadow:inset 0 0 0 1px var(--hair);font-size:14px;color:var(--tx3);white-space:nowrap}
.psel b{color:var(--tx);font-weight:600}
.psel.on{background:var(--gold-s);color:var(--gold-i);box-shadow:none}
.psel.on b{color:inherit}
.psel.open{box-shadow:0 0 0 2px var(--focus)}
.vseg{display:inline-flex;gap:2px;background:var(--tert);border-radius:12px;padding:4px}
.vseg span{height:32px;padding:0 12px;border-radius:9px;display:grid;place-items:center;font-size:13px;font-weight:500;color:var(--tx2);white-space:nowrap}
.vseg span.on{background:var(--card);color:var(--tx);font-weight:600;box-shadow:0 1px 3px rgba(29,53,51,.12)}
.obtn{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 14px;border-radius:12px;background:var(--card);box-shadow:inset 0 0 0 1px var(--hair);font-size:14px;font-weight:600;white-space:nowrap}
.pchips{display:flex;align-items:center;gap:8px 6px;flex-wrap:wrap;margin-bottom:10px}
.pchip{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:16px;background:var(--card);box-shadow:inset 0 0 0 1px var(--hair);font-size:13.5px;color:var(--tx2);white-space:nowrap}
.pchip b{font-weight:600;color:var(--tx)}
.pchip.on{background:var(--gold-s);color:var(--gold-i);box-shadow:none;font-weight:600}
.pchip.on b{color:inherit}
.pchip.alert{color:var(--red-i);box-shadow:inset 0 0 0 1px rgba(194,81,76,.6)}
.pchip.alert i{width:8px;height:8px;border-radius:50%;background:var(--red)}
.pchips .div{width:1px;height:20px;background:var(--hair);margin:0 4px}
.pchips .shw{margin-left:auto;font-size:13px;color:var(--tx2);white-space:nowrap}
.pchips .shw small{color:var(--tx3);font-size:13px}
.pchips .all{color:var(--tint);font-weight:600;font-size:13px;padding:0 4px;white-space:nowrap}
.lkey{display:flex;align-items:center;gap:6px 16px;flex-wrap:wrap;font-size:12px;color:var(--tx3);margin:0 0 10px}
.lkey>span{display:inline-flex;align-items:center;gap:6px}
.lkey .end{margin-left:auto}
.lkey .sw2{width:10px;height:10px;border-radius:3px}
.dtbl{background:var(--card);border-radius:12px;overflow:hidden;box-shadow:inset 0 0 0 1px var(--hair)}
.dtbl .th{height:38px;background:var(--bg);font-size:11.5px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--tx3);border-bottom:1px solid var(--hair);position:static;gap:12px;padding:0 16px}
.tb .dtbl .th{background:var(--tert)}
.dtbl .tr{min-height:52px;font-size:14px;gap:12px;padding:0 16px;border-top:1px solid var(--hair)}
.dtbl .th+.tr,.dtbl .gh+.tr{border-top:0}
.dt .dtbl .tr{min-height:48px}
.dtbl .tr.sel{background:var(--tsoft)}
.dtbl .tr.look{background:var(--tsoft);box-shadow:inset 3px 0 0 var(--tint)}
.selbar{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);z-index:20;display:flex;align-items:center;gap:8px;padding:8px 8px 8px 18px;border-radius:16px;background:var(--tx);color:#fff;font-size:14px;box-shadow:0 12px 32px rgba(10,20,18,.28)}
.selbar b{margin-right:8px}
.selbar .sb{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 14px;border-radius:12px;background:rgba(255,255,255,.12);font-weight:600}
.tb .selbar .sb{height:44px}
.selbar .sb.x{background:none;color:rgba(255,255,255,.75)}
.dtbl .gh{display:flex;align-items:center;gap:6px;height:36px;padding:0 16px;background:rgba(217,236,230,.45);font-size:13.5px;font-weight:600;border-top:1px solid var(--hair)}
.dtbl .th+.gh{border-top:0}
.dtbl .gh span{font-weight:500;color:var(--tx3)}
.dtbl .nm{display:flex;align-items:center;gap:10px;min-width:0}
.dtbl .nm .av{width:32px;height:32px;font-size:12px}
.dtbl .nm .rt{display:flex;flex-direction:column;min-width:0;line-height:1.25}
.dtbl .nm .rt b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dtbl .nm .rt small{font-size:12.5px;color:var(--tx2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dtbl .c2{color:var(--tx2)}
.dtbl .r{text-align:right;justify-content:flex-end}
.dtbl .chv{color:var(--tx3);display:flex;justify-content:flex-end}
.cbx{display:block;width:16px;height:16px;border-radius:4px;box-shadow:inset 0 0 0 1.5px var(--tx3);background:var(--card)}
.cbx.on{background:var(--tint);box-shadow:none}
.rate{display:flex;align-items:center;gap:8px}
.rate .bar{height:6px;max-width:64px}
.fpager{display:flex;align-items:center;gap:12px;margin-top:12px;font-size:13px;color:var(--tx2);flex-wrap:wrap}
.fpager .sz{display:inline-flex;align-items:center;gap:6px}
.fpager .sz b{display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 10px;border-radius:16px;background:var(--card);box-shadow:inset 0 0 0 1px var(--hair);color:var(--tx);font-weight:600}
.fpager .pp{display:flex;gap:4px;margin-left:auto;align-items:center}
.fpager .pp>*{min-width:34px;height:34px;border-radius:10px;display:grid;place-items:center;font-weight:500;color:var(--tx)}
.fpager .pp .on{background:var(--tsoft);color:var(--tink);font-weight:700}
.fpager .pp .dis{color:var(--tx3);opacity:.5}
.menu{position:absolute;top:46px;left:0;z-index:25;background:var(--card);border-radius:12px;box-shadow:0 18px 50px rgba(29,53,51,.24),0 0 0 .5px var(--glassb);padding:4px;min-width:220px;color:var(--tx);font-size:14px}
.menu .mi{display:flex;align-items:center;gap:10px;height:38px;padding:0 10px;border-radius:8px;white-space:nowrap}
.menu .mi.f{background:var(--tert)}
.menu .mi .ck{width:16px;color:var(--tint);display:flex}
.menu .mi em{margin-left:auto;font-style:normal;color:var(--tx3);font-size:13px;padding-left:16px}
.menu .mh{font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--tx3);padding:8px 10px 4px}
.qlrow{display:flex;gap:16px;align-items:flex-start}
.qlrow>.qlmain{flex:1;min-width:0}
.qlstack{display:flex;flex-direction:column;gap:16px}
.qlc{flex:none;background:var(--card);border-radius:16px;box-shadow:0 0 0 1px var(--hair),0 12px 28px rgba(29,53,51,.12);overflow:hidden}
.qlc .qh{display:flex;align-items:flex-start;gap:12px;padding:18px 20px 14px;border-bottom:1px solid var(--hair)}
.qlc .qh.paper{background:var(--bg);flex-direction:column;gap:8px}
.qlc .qh .qt{display:flex;align-items:center;gap:8px;width:100%}
.qlc .qh .qt .rc{font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;flex:1}
.qlc .qh .rt{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.qlc .qh h2{font-size:18px;font-weight:700;margin:0;line-height:1.25}
.qlc .qh small{font-size:13px;color:var(--tx3)}
.qlc .qh .big{font-size:30px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.qlc .qh .chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.qlc .qx{flex:none;width:28px;height:28px;border-radius:8px;display:grid;place-items:center;color:var(--tx2)}
.qlc .qb{padding:14px 20px 16px;display:flex;flex-direction:column;gap:14px}
.qlc .qk h3{display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--tx3);margin:0 0 6px}
.qlc .qk h3 a,.qlc .qk h3 em{font-style:normal;text-transform:none;letter-spacing:0;font-size:13px;font-weight:600;color:var(--tink)}
.qlc .l1{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:14px;padding:3px 0}
.qlc .l1 small{display:block;font-size:12px;color:var(--tx3)}
.qlc .l1 .v{flex:none;font-variant-numeric:tabular-nums;text-align:right}
.qlc .l1.st{font-weight:700;border-top:1px solid var(--hair);margin-top:4px;padding-top:8px}
.qlc .qa{display:flex;gap:8px}
.qlc .qa .btn{flex:1;justify-content:center}
.qlc .qf{display:flex;gap:16px;font-size:14px;font-weight:600;align-items:center}
.qlc .qf .ml{margin-left:auto;display:flex;gap:16px}
.tag{display:inline-flex;align-items:center;height:24px;padding:0 8px;border-radius:6px;font-size:12px;font-weight:600;background:var(--tert);color:var(--tx2)}
.tag.tint{background:var(--tsoft);color:var(--tink)}
.tag.ok{background:var(--ok-bg,var(--tsoft));color:var(--ok-fg,var(--tink))}
.dtbl .rc{font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--tx)}
.dtbl .cst{display:flex;flex-direction:column;gap:3px;align-items:flex-end}
.dtbl .cst.l{align-items:flex-start}
`

// Icons: lucide-style stroke paths (the round-1 set plus a few).
export const IC = {
  home: 'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8 M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  cap: 'M21.4 10.9a1 1 0 0 0 0-1.8L12.8 5.2a2 2 0 0 0-1.7 0L2.6 9.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.7 0z M22 10v6 M6 12.5V16a6 3 0 0 0 12 0v-3.5',
  people: 'M18 21a8 8 0 0 0-16 0 M10 8m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0 M22 20c0-3.4-2-6.5-4-8a5 5 0 0 0-.5-8.3',
  wallet: 'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1 M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4',
  board: 'M2 3h20 M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3 M7 21l5-5 5 5',
  cal: 'M8 2v4 M16 2v4 M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M3 10h18',
  grid: 'M4 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M15 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M15 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z M4 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z',
  clip: 'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2 M9 14l2 2 4-4',
  book: 'M12 7v14 M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z',
  receipt: 'M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8 M12 17.5v-11',
  file: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z M14 2v4a2 2 0 0 0 2 2h4 M16 13H8 M16 17H8',
  coins: 'M8 8m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0 M18.1 10.4A6 6 0 1 1 10.3 18 M7 6h1v4',
  key: 'M2.6 17.4A2 2 0 0 0 2 18.8V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.2a2 2 0 0 0 1.4-.6l.8-.8a6.5 6.5 0 1 0-4-4z M16.5 7.5m-.5 0a.5.5 0 1 0 1 0a.5.5 0 1 0-1 0',
  pencil: 'M12 20h9 M16.4 3.6a1 1 0 0 1 3 3L7.4 18.6a2 2 0 0 1-.9.5l-2.9.8a.5.5 0 0 1-.6-.6l.8-2.9a2 2 0 0 1 .5-.9z',
  userCheck: 'M16 11l2 2 4-4 M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 7m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  away: 'M8 2v4 M16 2v4 M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M3 10h18 M10 14l4 4 M14 14l-4 4',
  clock: 'M12 12m-10 0a10 10 0 1 0 20 0a10 10 0 1 0-20 0 M12 6v6l4 2',
  alert: 'M12 12m-10 0a10 10 0 1 0 20 0a10 10 0 1 0-20 0 M12 8v4 M12 16h.01',
  tag: 'M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z M7.5 7.5h.01',
  sliders: 'M21 4h-7 M10 4H3 M21 12h-9 M8 12H3 M21 20h-5 M12 20H3 M14 2v4 M8 10v4 M16 18v4',
  shield: 'M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.7 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.5 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z',
  user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2 M12 7m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  search: 'M11 11m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M21 21l-4.3-4.3',
  left: 'M15 18l-6-6 6-6',
  right: 'M9 18l6-6-6-6',
  down: 'M6 9l6 6 6-6',
  up: 'M18 15l-6-6-6 6',
  x: 'M18 6 6 18 M6 6l12 12',
  check: 'M20 6 9 17l-5-5',
  plus: 'M5 12h14 M12 5v14',
  moon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z',
  school: 'M14 22v-4a2 2 0 1 0-4 0v4 M18 10l4 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8l4-2 M18 5v17 M4 6l8-4 8 4 M6 5v17',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  bell: 'M10.3 21a1.9 1.9 0 0 0 3.4 0 M3.3 15.3A1 1 0 0 0 4 17h16a1 1 0 0 0 .7-1.7C19.4 14 18 12.6 18 8A6 6 0 0 0 6 8c0 4.6-1.4 6-2.7 7.3',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9',
  globe: 'M12 12m-10 0a10 10 0 1 0 20 0a10 10 0 1 0-20 0 M2 12h20 M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20',
  ext: 'M15 3h6v6 M10 14 21 3 M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3',
  trash: 'M3 6h18 M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6 M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  copy: 'M8 8h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2z M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2',
  flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z M4 22v-7',
  sun: 'M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M6.3 17.7l-1.4 1.4 M19.1 4.9l-1.4 1.4',
  lock: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z M7 11V7a5 5 0 0 1 10 0v4',
  tablet: 'M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z M12 18h.01',
  laptop: 'M4 4h16a1 1 0 0 1 1 1v10H3V5a1 1 0 0 1 1-1z M1 19h22',
  phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z M12 18h.01',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7 M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
}

export function icon(name, size = 20, sw = 2, extra = '') {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" style="stroke-width:${sw}${extra ? ';' + extra : ''}" aria-hidden="true"><path d="${IC[name]}"></path></svg>`
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// A link when `to` is set, else a plain element with the same look.
// EXT marks a real link whose page is not drawn in this prototype: it keeps
// the link's look (and a row's chevron) but goes nowhere.
export const EXT = '@ext'
export function A(to, cls, inner, attrs = '') {
  if (to === EXT) return `<a class="${cls}" data-ext="1"${attrs ? ' ' + attrs : ''}>${inner}</a>`
  return to ? `<a class="${cls}" href="${go(to)}"${attrs ? ' ' + attrs : ''}>${inner}</a>` : `<div class="${cls}"${attrs ? ' ' + attrs : ''}>${inner}</div>`
}

export const cc = (hue, ic, size = 16) => `<span class="cc" style="background:var(--${hue})">${icon(ic, size, 2.2)}</span>`
export const av = (name) => `<span class="av">${name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</span>`

// Row: { to, lead (html), title, sub, val, amt, pill:[tone,text], chev, data }
export function row(r) {
  const right = [
    r.val ? `<span class="val">${r.val}</span>` : '',
    r.amt ? `<span class="amt ${r.amtCls || ''}">${r.amt}</span>` : '',
    r.pill ? `<span class="pill ${r.pill[0]}">${r.pill[1]}</span>` : '',
    r.right || '',
    r.chev !== false && r.to ? `<span class="chev">${icon('right', 18, 2)}</span>` : '',
  ].join('')
  const inner = `${r.lead || ''}<span class="rt"><b>${r.title}</b>${r.sub ? `<small>${r.sub}</small>` : ''}</span>${right}`
  return A(r.to, 'row', inner, r.first ? 'data-row="1"' : '')
}
export const list = (rows, attrs = '') => `<div class="gl"${attrs ? ' ' + attrs : ''}>${rows.map(row).join('')}</div>`

// quiet: the breadcrumb and the sidebar already name the page (wide module overviews), so the
// h1 stays for screen readers only and the row keeps just its actions (owner comment, round 4).
export const header = ({ title, sub, back, backTo, action, actions, quiet = false }) =>
  quiet
    ? `<h1 class="vh">${title}</h1>${actions || action ? `<div class="hd bare">${actions || ''}${action || ''}</div>` : ''}`
    : `${back ? `<div>${A(backTo, 'back', `${icon('left', 22, 2.4)}${back}`)}</div>` : ''}<div class="hd"><h1>${sub ? `<span class="sub">${sub}</span>` : ''}${title}</h1>${actions || ''}${action || ''}</div>`

// ---- chrome ---------------------------------------------------------------

const L1 = {
  admin: [
    ['today', 'Today', 'home'],
    ['academics', 'Academics', 'cap'],
    ['people', 'People', 'people'],
    ['finance', 'Finance', 'wallet'],
  ],
  teacher: [
    ['today', 'Today', 'home'],
    ['classes', 'Classrooms', 'board'],
    ['students', 'Students', 'cap'],
  ],
  accountant: [
    ['today', 'Today', 'home'],
    ['payments', 'Payments', 'receipt'],
    ['accounts', 'Student accounts', 'coins', 'Accounts'],
  ],
}
// A role's Level 1 places; nav.hide drops a module the role has no access to (the principal: Finance).
const places = (nav) => L1[nav.persona || 'admin'].filter(([k]) => !(nav.hide || []).includes(k))
const L2 = {
  academics: [
    ['overview', 'Overview', 'grid'],
    ['students', 'Students', 'cap'],
    ['classes', 'Classrooms', 'board'],
    ['exams', 'Exams', 'clip'],
  ],
  finance: [
    ['overview', 'Overview', 'grid'],
    ['payments', 'Payments', 'receipt'],
    ['invoices', 'Invoices', 'file'],
    ['accounts', 'Student accounts', 'coins', 'Accounts'],
  ],
  people: [
    ['overview', 'Overview', 'grid'],
    ['staff', 'Staff', 'people'],
    ['leave', 'Leave', 'away'],
  ],
}
const MOD_NAME = { academics: 'Academics', finance: 'Finance', people: 'People' }

// nav: { persona, module, place, links:{'academics.overview':id,...}, badges:{...},
//        pushed:{ back, backTo, action:[icon,label,to], second:[icon,to] }, task:true, initials, account:id }
function dock(nav) {
  const L = nav.links || {}
  const B = nav.badges || {}
  if (nav.task) return ''
  if (nav.pushed) {
    const p = nav.pushed
    return `<div class="dock">${A(p.backTo, 'circ', icon('left', 24, 2.2), 'aria-label="Back"')}${p.action ? A(p.action[2], 'dpill', `${icon(p.action[0], 22, 2.4)}${p.action[1]}`) : '<span style="flex:1"></span>'}${p.second ? A(p.second[1], 'circ', icon(p.second[0], 24, 2.2), 'aria-label="More"') : ''}</div>`
  }
  const tabs = (items, prefix) =>
    items
      .map(([k, full, ic, short]) => {
        const label = short || full
        const key = prefix ? `${prefix}.${k}` : k
        const on = (prefix ? nav.place === k : (nav.module === k || (!nav.module && nav.place === k)))
        const bd = !on && B[key] ? `<span class="bd">${B[key]}</span>` : ''
        return A(L[key], `tab${on ? ' on' : ''}`, `${icon(ic, 24, on ? 2.3 : 1.9)}${on ? `<span>${label}</span>` : ''}${bd}`, `aria-label="${label}"${on ? ' aria-current="page"' : ''}`)
      })
      .join('')
  const inModule = nav.persona === 'admin' && nav.module && nav.module !== 'today' && L2[nav.module]
  if (inModule) {
    return `<div class="dock">${A(L.today, 'circ', icon('left', 24, 2.2), 'aria-label="Today"')}<div class="capsule">${tabs(L2[nav.module], nav.module)}</div></div>`
  }
  return `<div class="dock"><div class="capsule">${tabs(places(nav))}</div>${A(L.account, `circ acct${nav.accountOn ? ' on' : ''}`, `<span class="me">${nav.initials || 'SP'}</span>`, 'aria-label="Your account"')}</div>`
}

// Sidebars after the S1 trim (round 4): today 10 / 8 / 5 entries, now 9 / 6 / 3.
// Curriculum, Agreements, Credit notes and Repeats are links from the module's pages;
// Users & access and Roles moved to Settings (D1); /people/attendance is gone.
const SIDE = {
  academics: [['overview', 'Overview', 'grid'], ['students', 'Students', 'cap'], ['classes', 'Classrooms', 'board'], ['exams', 'Exams', 'clip'], ['calendar', 'Calendar', 'cal']],
  finance: [['overview', 'Overview', 'grid'], ['invoices', 'Invoices', 'file'], ['accounts', 'Student accounts', 'coins'], ['payments', 'Payments', 'receipt']],
  people: [['overview', 'Overview', 'grid'], ['staff', 'Staff', 'people'], ['leave', 'Leave', 'away']],
}
const SETUP = {
  academics: ['Setup', [['School year', 'cal'], ['Periods and bells', 'clock'], ['Grades and classes', 'grid'], ['Rooms', 'school']]],
  finance: ['Setup', [['Fee structures', 'sliders'], ['Discount rules', 'tag']]],
  people: ['', []],
}
// Settings (D1, round 4): You, This school, Organization. Users & access and Roles & permissions
// move here from People; School year is not here (one home: Academics › Setup › School year).
export const SETTINGS_SIDE = [
  ['You', [['Your profile', 'user'], ['Preferences', 'sliders'], ['Sign-in & security', 'lock']]],
  ['This school', [['School profile', 'school'], ['Attendance policy', 'userCheck'], ['Branding', 'sun']]],
  ['Organization', [['Workspace', 'globe'], ['Organization', 'grid'], ['Users & access', 'shield'], ['Roles & permissions', 'key'], ['Activity log', 'file']]],
]
const sideLink = (L, m, k) => L[`${m}.${k}`] ?? (k === 'calendar' ? L.calendar || EXT : undefined)
// The accountant has no Level 2 (Today replaces the Finance overview), so the
// rest of Finance sits in one group under their places.
const ALSO_FINANCE = ['Also in Finance', [['Invoices', 'file'], ['Fee structures', 'sliders']]] // Agreements and Credit notes are links, not places (S1)
const PLACE_NAME = Object.fromEntries([...Object.values(L1).flat(), ...Object.entries(L2).flatMap(([m, xs]) => xs.map(([k, l]) => [`${m}.${k}`, l]))].map((x) => (x.length >= 3 ? [x[0], x[1]] : x)))

// Desktop sidebar: the existing shell's two levels. Level 1 lists the role's
// places (plus Calendar and Settings, kept as they are); inside a module it
// becomes "← Today", the module's Overview plus three places (Q3) and the
// module's setup group (D1).
function sidebar(nav) {
  const L = nav.links || {}
  const B = nav.badges || {}
  const persona = nav.persona || 'admin'
  const it = (key, label, ic, on, to = L[key]) => {
    const bd = B[key] && !on ? `<span class="bd">${B[key]}</span>` : ''
    return A(to, on ? 'it on' : 'it', `${icon(ic, 18, on ? 2.3 : 1.9)}<span>${label}</span>${bd}`, on ? 'aria-current="page"' : '')
  }
  const inModule = persona === 'admin' && nav.module && L2[nav.module]
  let html
  if (nav.module === 'settings') {
    html = A(L.today, 'bk', `${icon('left', 16, 2.2)}Today`) + '<div class="mt">Settings</div>' +
      SETTINGS_SIDE.map(([g, items]) => `<div class="grp">${g}</div>` + items.map(([label, ic]) => it(null, label, ic, nav.place === label, L[`settings.${label}`] || EXT)).join('')).join('')
  } else if (inModule) {
    const [g, items] = SETUP[nav.module]
    html = A(L.today, 'bk', `${icon('left', 16, 2.2)}Today`) +
      `<div class="mt">${MOD_NAME[nav.module]}</div>` +
      SIDE[nav.module].map(([k, label, ic]) => it(`${nav.module}.${k}`, label, ic, nav.place === k, sideLink(L, nav.module, k))).join('') +
      (g ? `<div class="grp">${g}</div>` : '') + items.map(([label, ic]) => it(null, label, ic, nav.setup === label, L[`setup.${label}`] || EXT)).join('')
  } else {
    html = places(nav).map(([k, label, ic]) => {
      const on = persona === 'admin' ? (nav.module || 'today') === k && !nav.none : nav.place === k
      return it(k, label, ic, on)
    }).join('')
    if (persona === 'accountant') html += `<div class="grp">${ALSO_FINANCE[0]}</div>` + ALSO_FINANCE[1].map(([label, ic]) => it(null, label, ic, false, L[`also.${label}`] || EXT)).join('')
    html += `<div class="rule"></div>${persona !== 'accountant' ? it(null, 'Calendar', 'cal', false, L.calendar || EXT) : ''}${it(null, 'Settings', 'sliders', false, L.settings || EXT)}`
  }
  return `<nav class="side" aria-label="Places">${html}</nav>`
}

// Tablet rail (768 to 1023 px), as the existing shell: the same items as the
// sidebar, icons only, 48 px targets; badges stay.
function rail(nav) {
  const L = nav.links || {}
  const B = nav.badges || {}
  const persona = nav.persona || 'admin'
  const ri = (key, label, ic, on, to = L[key]) => A(to, on ? 'ri on' : 'ri', `${icon(ic, 22, on ? 2.3 : 1.9)}${B[key] && !on ? `<span class="bd">${B[key]}</span>` : ''}`, `aria-label="${label}" title="${label}"${on ? ' aria-current="page"' : ''}`)
  const inModule = persona === 'admin' && nav.module && L2[nav.module]
  let html
  if (nav.module === 'settings') {
    html = ri(null, 'Today', 'left', false, L.today) + SETTINGS_SIDE.map(([, items], gi) => (gi ? '<span class="rule"></span>' : '') + items.map(([label, ic]) => ri(null, label, ic, nav.place === label, L[`settings.${label}`] || EXT)).join('')).join('')
  } else if (inModule) {
    const [, items] = SETUP[nav.module]
    html = ri(null, 'Today', 'left', false, L.today) + SIDE[nav.module].map(([k, label, ic]) => ri(`${nav.module}.${k}`, label, ic, nav.place === k, sideLink(L, nav.module, k))).join('') +
      (items.length ? '<span class="rule"></span>' : '') + items.map(([label, ic]) => ri(null, label, ic, nav.setup === label, L[`setup.${label}`] || EXT)).join('')
  } else {
    html = places(nav).map(([k, label, ic]) => ri(k, label, ic, persona === 'admin' ? (nav.module || 'today') === k && !nav.none : nav.place === k)).join('')
    if (persona === 'accountant') html += '<span class="rule"></span>' + ALSO_FINANCE[1].map(([label, ic]) => ri(null, label, ic, false, L[`also.${label}`] || EXT)).join('')
    html += `<span class="rule"></span>${persona !== 'accountant' ? ri(null, 'Calendar', 'cal', false, L.calendar || EXT) : ''}${ri(null, 'Settings', 'sliders', false, L.settings || EXT)}`
  }
  return `<nav class="rail" aria-label="Places">${html}</nav>`
}

// Desktop top bar, as the existing shell: the school (the switcher; for a
// multi-school admin it opens /schools, P-6), the breadcrumb, the avatar menu.
function topbar(nav, compact = false) {
  const L = nav.links || {}
  const sc = nav.school || { name: 'Suryodaya Secondary', sub: nav.role || 'Principal', mono: 'SS' }
  const mono = sc.mono || sc.name.split(' ').map((w) => w[0]).slice(0, 2).join('')
  // The switcher is a menu (search, the schools, "All schools" for an org admin); always a chevron.
  const sw = compact
    ? A(sc.to || null, `swc${sc.on ? ' on' : ''}`, `<span class="mono">${mono}</span>${icon('down', 14, 2.2)}`, `aria-label="School: ${sc.name}" aria-haspopup="menu"`)
    : A(sc.to || null, `sw${sc.on ? ' on' : ''}`, `<span class="mono">${mono}</span><span class="rt"><b>${sc.name}</b><small>${sc.sub}</small></span>${icon('down', 16, 2.2)}`, 'aria-haspopup="menu"')
  let crumbs = nav.crumbs
  if (!crumbs) {
    const persona = nav.persona || 'admin'
    if ((nav.module || nav.place) === 'today' || (!nav.module && nav.place === 'today')) crumbs = null
    else if (persona === 'admin' && nav.module && L2[nav.module]) crumbs = [['Today', L.today], [MOD_NAME[nav.module], L[`${nav.module}.overview`]], ...(nav.setup ? [[nav.setup]] : nav.place && nav.place !== 'overview' ? [[PLACE_NAME[`${nav.module}.${nav.place}`]]] : [])]
    else crumbs = [['Today', L.today], [PLACE_NAME[nav.place] || nav.place]]
  }
  const sep = `<span class="sepr">${icon('right', 14, 2)}</span>`
  const mid = crumbs
    ? crumbs.map(([label, to], i) => (i === crumbs.length - 1 ? `<span class="cur">${label}</span>` : A(to || null, '', label))).join(sep)
    : `<span class="greet">Good morning, ${(nav.who || 'Sarita Pokharel').split(' ')[0]}</span><span class="date">Sunday 21 Mangsir 2083</span>`
  if (compact) return `<header class="topbar"><span class="lz"></span><nav class="crumbs" aria-label="Breadcrumb">${sw}${mid}</nav>${A(L.account, `av2${nav.accountOpen ? ' on' : ''}`, nav.initials || 'SP', 'aria-label="Your account"')}</header>`
  return `<header class="topbar">${sw}<nav class="crumbs" aria-label="Breadcrumb">${mid}</nav>${A(L.account, `av2${nav.accountOpen ? ' on' : ''}`, nav.initials || 'SP', 'aria-label="Your account"')}</header>`
}

// The frame for one device. `overlay` renders above the scroll area (sheets,
// panels, save bars).
export function frame(dev, nav, body, overlay = '', { scroll = 0 } = {}) {
  const real = SIZE || dev
  const { w, h } = DEVICES[real]
  const top = dev === 'dt' ? topbar(nav) + sidebar(nav) : dev === 'tb' ? topbar(nav, true) + rail(nav) : ''
  return `<div class="ef lt fr ${dev}" data-dev="${real}" style="width:${w}px;height:${h}px">${top}<main class="sc"><div class="pg"${scroll ? ` style="margin-top:-${scroll}px"` : ''}>${body}</div></main>${dev === 'ph' ? dock(nav) : ''}${overlay}</div>`
}

// Toolbar of the one list data view (phone spec §6.5).
export function toolbar({ placeholder, value, count, chips = [], stuck, extra = '', filterTo }) {
  return `<div class="tbar${stuck ? ' stuck' : ''}"><div class="tr1"><div class="search${value ? ' val' : ''}">${icon('search', 18, 2)}${value ? `<span>${value}</span>` : hint(placeholder)}</div>${A(filterTo, `fbtn${count ? ' on' : ''}`, `${icon('sliders', 20, 2)}${count ? `<em>${count}</em>` : ''}`, 'aria-label="Filters" aria-haspopup="dialog"')}${extra}</div>${chips.length ? `<div class="chips">${chips.map((c) => `<span class="chip">${c}${icon('x', 14, 2.6)}</span>`).join('')}</div>` : ''}</div>`
}

// Desktop table. cols: [{label, w, r}] ; rows: [{to, cells:[html...]}]
export function table(cols, rows) {
  const tpl = cols.map((c) => c.w || '1fr').join(' ')
  const th = `<div class="th" style="grid-template-columns:${tpl}">${cols.map((c) => `<span class="${c.r ? 'r' : ''}">${c.label}</span>`).join('')}</div>`
  const trs = rows
    .map((r, i) => A(r.to, 'tr', r.cells.map((c, j) => `<span class="${cols[j].r ? 'r' : ''} ${cols[j].cls || ''}">${c}</span>`).join(''), `style="grid-template-columns:${tpl}"${i === 0 ? ' data-row="1"' : ''}`))
    .join('')
  return `<div class="tbl">${th}${trs}</div>`
}

// Tablet and desktop share the existing shell; only the phone has the dock.
export const wide = (dev) => dev !== 'ph'
// Secondary header actions: shown on desktop, behind More on a tablet, left out on a phone (the dock holds the main action).
export const secAct = (dev, html) => (dev === 'dt' ? html : dev === 'tb' ? moreAct() : '')
// Header actions that don't fit a tablet go behind one "More" button.
export const moreAct = () => A(EXT, 'act neu', `<span class="ti">${icon('more', 16, 2.4)}</span>More`, 'aria-haspopup="menu"')

export const money = (n) => {
  const s = String(Math.round(n))
  if (s.length <= 3) return 'NPR ' + s
  const last3 = s.slice(-3)
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')
  return `NPR ${rest},${last3}`
}

// ---- List grammar for tablet and desktop ----------------------------------
// The existing desktop list pages, kept (round-2 review): a header line, the
// pulse band (progress first, flags second), the pill toolbar (search pill,
// filter pills that turn gold while they filter, sort, view switch, Export),
// preset chips with counts and the "Showing" note, the colour key, the table
// with group rows and the pager. Mirrors packages/ui page-kit: PulseBand,
// PulseSection, StackBar, Flag, SearchPill, PillSelect, FilterChips, ListKey,
// Pager. Phone keeps the round-1 list (summary line, filter button, sheet).

const HUE = { blue: 'blue', violet: 'violet', orange: 'orange', teal: 'teal', gold: 'gold', red: 'red' }
const PART = { done: 'var(--teal)', part: 'var(--gold)', rest: 'var(--tert)' }

// A header action as the existing pages draw it: an icon tile and a label.
export const act = (to, label, ic, kind = '') => A(to, `act${kind ? ' ' + kind : ''}`, `<span class="ti">${icon(ic, 16, 2.4)}</span>${label}`)

// { title, desc, actions, back:[label,to], tabs:[[label,count,on,to]] }
export function listHead({ title, desc = '', actions = '', back, tabs }) {
  const b = back ? A(back[1], 'back2', `${icon('left', 16, 2.2)}${back[0]}`) : ''
  const t = tabs ? `<div class="ltabs" role="tablist">${tabs.map(([l, n, on, to]) => A(to || null, on ? 'on' : '', `${l}${n !== undefined && n !== null ? `<em>${n}</em>` : ''}`, `role="tab" aria-selected="${on ? 'true' : 'false'}"`)).join('')}</div>` : ''
  return `<div class="lhd">${b}<h1>${title}</h1>${desc ? `<span class="desc">${desc}</span>` : ''}<span class="sp"></span><span class="acts">${actions}</span></div>${t}`
}

export const stack = (parts, label) => `<span class="stk" role="img" aria-label="${label}">${parts.filter(([v]) => v > 0).map(([v, t]) => `<i style="flex:${v} 0 0;background:${PART[t] || `var(--${t})`}"></i>`).join('')}</span>`
export const flag = (f) => A(f.to || null, `flag${f.on ? ' on' : ''}`, `<b>${f.count}</b>${f.label}`, `style="background:var(--${HUE[f.tone]}-s);color:var(--${HUE[f.tone]}-i)" role="button" aria-pressed="${f.on ? 'true' : 'false'}"`)

// sections: [{ tone, label, value, unit, bar:[[v,tone]], barLabel, caption, go:[label,to], flags:[...] }]
export function pulse({ head = '', strip = '', sections }) {
  const sec = (x) => `<div class="sec"><span class="lb"><i style="background:var(--${HUE[x.tone]})"></i>${x.label}</span>${x.value !== undefined ? `<span class="vl"><b>${x.value}</b>${x.unit ? `<span>${x.unit}</span>` : ''}</span>` : ''}${x.bar ? stack(x.bar, x.barLabel || x.label) : ''}${x.flags ? `<span class="flags" role="group">${x.flags.map(flag).join('')}</span>` : ''}${x.caption || x.go ? `<span class="cap">${x.caption ? `<span>${x.caption}</span>` : ''}${x.go ? A(x.go[1], 'go', `${x.go[0]} →`) : ''}</span>` : ''}</div>`
  return `<section class="pband" aria-label="Summary">${head ? `<div class="bh">${head}</div>` : ''}${strip}<div class="bs"${sections.some((x) => x.w) ? ` style="grid-template-columns:${sections.map((x) => `minmax(0,${x.w || 1}fr)`).join(' ')}"` : ''}>${sections.map(sec).join('')}</div></section>`
}

// Overview grammar (round 4, owner comments on P-3). The owner picked the list band's T shape
// as the baseline for every summary: one surface, a header row across the top, a picture strip
// under it, then figure columns divided by hairlines (label, number, bar, caption, action).
// No cards. Panels below the band use the same surface and header row.
export const oband = ({ head, strip, sections }) => pulse({ head, strip: strip ? `<div class="bx">${strip}</div>` : '', sections }).replace('<section class="pband"', '<section class="pband ovb" data-row="1"')
export const opanel = (title, body, small = '', more = '') => `<section class="pband ovb"><div class="bh"><b>${title}</b>${small ? `<span>· ${small}</span>` : ''}${more}</div><div class="bx">${body}</div></section>`

// Search hints: what each box can actually find (the fields its placeholder names),
// with an example from the sample data. The placeholder itself stays first and is the label.
const HINTS = {
  student: [['a name', 'Bibek Thapa'], ['a classroom', 'Grade 7 A'], ['a guardian', 'Ganga Thapa']],
  take: [['a name', 'Asha Karki'], ['a classroom and roll', 'Grade 6 A, 12'], ['a guardian', 'Ganga Thapa']],
  child: [['a name', 'Manish Basnet'], ['a grade', 'Grade 9'], ['a guardian', 'Sanjay KC']],
  agreement: [['a student', 'Sagar Dahal'], ['a guardian', 'Rajendra Basnet'], ['a student', 'Gita Adhikari']],
  payment: [['a receipt', 'R-2083-4411'], ['a student', 'Bibek Thapa'], ['a guardian', 'Ganga Thapa']],
  staff: [['a name', 'Prem Ojha'], ['a staff ID', 'ST-014'], ['a phone', '9841…']],
  classroom: [['a classroom', 'Grade 7 A'], ['a teacher', 'Nirmala Subedi'], ['a grade', 'Grade 9']],
  course: [['a course', 'Science'], ['a teacher', 'Sita Karki'], ['a grade', 'Grade 7']],
  school: [['a school', 'Suryodaya'], ['a district', 'Lalitpur'], ['a school', 'Himalaya']],
  event: [['an event', 'Parent–teacher meeting'], ['a month', 'Poush'], ['a holiday', 'Tihar']],
}
const HINT_OF = (p) => {
  const s = p.toLowerCase()
  if (s.includes('payment') && s.startsWith('find')) return 'take'
  if (s.includes('receipt') || s.includes('payments')) return 'payment'
  if (s.includes('agreement') || s.includes('student or guardian')) return 'agreement'
  if (s.includes('child')) return 'child'
  if (s.includes('staff')) return 'staff'
  if (s.includes('classroom')) return 'classroom'
  if (s.includes('course')) return 'course'
  if (s.includes('school')) return 'school'
  if (s.includes('event')) return 'event'
  if (s.includes('student') || s.includes('roll')) return 'student'
  return null
}
export const hint = (placeholder) => {
  const k = HINT_OF(placeholder)
  if (!k) return `<span>${placeholder}</span>`
  return `<span class="rot" role="img" aria-label="${placeholder}"><i>${placeholder}</i>${HINTS[k].map(([what, ex]) => `<i>Try ${what}: <b>${ex}</b></i>`).join('')}</span>`
}

// A filter pill: name quiet, value bold, gold while it narrows the list.
export const psel = ({ label, value, on, open, to, menu = '' }) => `<span class="psw">${A(to || null, `psel${on ? ' on' : ''}${open ? ' open' : ''}`, `<span>${label}</span><b>${value}</b>${icon('down', 14, 2.2, 'opacity:.7')}`, `role="button" aria-haspopup="listbox" aria-label="${label}: ${value}"${open ? ' aria-expanded="true"' : ''}`)}${menu}</span>`
export const pmenu = (items, head = '') => `<div class="menu" role="listbox">${head ? `<div class="mh">${head}</div>` : ''}${items.map(([l, n, on, focus, to]) => A(to || null, `mi${focus ? ' f' : ''}`, `<span class="ck">${on ? icon('check', 16, 2.6) : ''}</span>${l}${n !== undefined && n !== null ? `<em>${n}</em>` : ''}`, `role="option" aria-selected="${on ? 'true' : 'false'}"`)).join('')}</div>`
export const spill = (placeholder, value) => `<label class="spill${value ? ' val' : ''}">${icon('search', 16, 2.2)}${value ? `<span>${value}</span>` : hint(placeholder)}${value ? icon('x', 14, 2.4, 'color:var(--tx3)') : ''}</label>`
export const vseg = (opts) => `<span class="vseg" role="group">${opts.map(([l, on]) => `<span class="${on ? 'on' : ''}" aria-pressed="${on ? 'true' : 'false'}">${l}</span>`).join('')}</span>`
export const obtn = (label, ic = 'download') => `<span class="obtn">${icon(ic, 16, 2.2)}${label}</span>`

// left: html (search + filter pills), right: html (sort, view, export)
export const pillbar = (left, right = '') => `<div class="ptb">${left}<span class="sp"></span>${right}</div>`

// chips: [[label,count,on,to,alert]] ; showing: text ; all: to (Show all)
export function presets(chips, { showing = '', note = '', all } = {}) {
  const c = chips.map((x) => (x === '|' ? '<span class="div"></span>' : A(x[3] || null, `pchip${x[2] ? ' on' : ''}${x[4] ? ' alert' : ''}`, `${x[4] ? '<i></i>' : ''}${x[0]}${x[1] !== undefined && x[1] !== null ? ` <b>${x[1]}</b>` : ''}`, `role="button" aria-pressed="${x[2] ? 'true' : 'false'}"`))).join('')
  return `<div class="pchips" role="group">${c}${showing ? `<span class="shw" aria-live="polite">${showing}${note ? `<small> · ${note}</small>` : ''}</span>` : ''}${all ? A(all, 'all', 'Show all') : ''}</div>`
}

export const lkey = (items, end = 'Dates in BS') => `<div class="lkey">${items.map((x) => `<span>${x}</span>`).join('')}${end ? `<span class="end">${end}</span>` : ''}</div>`

// The list table. cols: [{label, w, r, tb:false (hidden on tablet)}];
// groups: [{label, note, rows:[{to, cells, sel}]}] (label null = no group row).
export function dtable(dev, cols, groups, { check = true, chev = true, quick = false } = {}) {
  // Narrower tables drop columns: tablet drops c.tb === false; an open Quick look drops c.ql === false (the live 'compact' table).
  const keep = cols.map((c) => !(dev === 'tb' && c.tb === false) && !(quick && c.ql === false))
  const cs = cols.filter((_, i) => keep[i])
  const tpl = [check ? '18px' : '', ...cs.map((c) => (dev === 'tb' && c.wt) || c.w || '1fr'), chev ? '16px' : ''].filter(Boolean).join(' ')
  // c.sort: 'asc' | 'desc' marks the sorted column (arrow + aria-sort); the Sort pill and the header stay in step.
  const head = `<div class="th" role="row" style="grid-template-columns:${tpl}">${check ? '<span class="cbx" aria-label="Select all shown"></span>' : ''}${cs.map((c) => `<span class="${c.r ? 'r' : ''}" role="columnheader"${c.sort ? ` aria-sort="${c.sort === 'asc' ? 'ascending' : 'descending'}"` : ''}>${c.sort ? `<span class="srt">${c.label}${icon(c.sort === 'asc' ? 'up' : 'down', 12, 2.6)}</span>` : c.label}</span>`).join('')}${chev ? '<span></span>' : ''}</div>`
  let first = true
  const body = groups.map((g) => {
    const gh = g.label ? `<div class="gh" role="row">${g.label}${g.note ? ` <span>· ${g.note}</span>` : ''}</div>` : ''
    const rows = g.rows.map((r) => {
      const cells = r.cells.filter((_, i) => keep[i]).map((c, j) => `<span class="${cs[j].r ? 'r' : ''}" role="cell">${c}</span>`).join('')
      const attrs = `role="row" style="grid-template-columns:${tpl}"${first ? ' data-row="1"' : ''}`
      first = false
      return A(r.to, `tr${r.sel ? ' sel' : ''}${r.look ? ' look' : ''}`, `${check ? `<span class="cbx${r.sel ? ' on' : ''}"></span>` : ''}${cells}${chev ? `<span class="chv">${icon('right', 16, 2)}</span>` : ''}`, attrs)
    }).join('')
    return gh + rows
  }).join('')
  return `<div class="dtbl" role="table">${head}${body}</div>`
}

export const nm = (name, sub, withAv = true) => `<span class="nm">${withAv ? av(name) : ''}<span class="rt"><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</span></span>`

// "1–25 of 272", rows per page, numbered pages (page-kit Pager).
export function fpager({ from, to, total, page = 1, pages = 1, size = 50, next }) {
  const nums = pages <= 7 ? Array.from({ length: pages }, (_, i) => i + 1) : [1, 2, 3, null, pages]
  const pp = nums.map((n) => (n === null ? '<span>…</span>' : n === page ? `<span class="on" aria-current="page">${n}</span>` : A(n === page + 1 ? next || null : null, '', String(n)))).join('')
  return `<div class="fpager"><span>${from}–${to} of ${total}</span><span class="sz">Rows per page <b>${size}${icon('down', 14, 2.2)}</b></span><span class="pp"><span class="dis">${icon('left', 16, 2.2)}</span>${pp}${pages > page ? A(next || null, '', icon('right', 16, 2.2), 'aria-label="Next page"') : `<span class="dis">${icon('right', 16, 2.2)}</span>`}</span></div>`
}
