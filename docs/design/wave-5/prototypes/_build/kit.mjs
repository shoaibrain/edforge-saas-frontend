// Wave-5 prototype kit: tokens, icons, chrome and primitives shared by every
// prototype. Design tooling only (not product code). Each screen renders to
// static HTML for one device: 'ph' (375 × 812), 'tb' (820 × 1180) or
// 'dt' (1280 × 800). Links are written as go('screen') and resolved per output:
// a canvas artboard link, or a hash in the standalone page.

export const DEVICES = {
  ph: { w: 375, h: 812, label: 'Phone 375' },
  tb: { w: 820, h: 1180, label: 'Tablet 820' },
  dt: { w: 1280, h: 800, label: 'Desktop 1280' },
  // Landscape tablet (P-4's open question): one size, drawn with either layout.
  tl: { w: 1180, h: 820, label: 'Tablet landscape 1180 · option A, desktop layout', as: 'dt' },
  tw: { w: 1180, h: 820, label: 'Tablet landscape 1180 · option B, phone layout widened', as: 'tb' },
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
.tb .sc{padding:44px 0 128px}
.dt .sc{left:232px;padding:28px 0 48px;scrollbar-width:thin}
.pg{padding:0 16px}
.tb .pg{padding:0 32px}
.dt .pg{padding:0 40px;max-width:1120px}
.hd{display:flex;align-items:flex-end;gap:12px;padding-bottom:12px}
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
.cards{display:flex;gap:12px;overflow:hidden;margin:0 -16px;padding:0 16px}
.tb .cards{margin:0 -32px;padding:0 32px}
.dt .cards{margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.tc{flex:none;width:280px;height:212px;border-radius:26px;padding:16px 16px 14px;display:flex;flex-direction:column;gap:12px}
.dt .tc{width:auto}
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
.tb .tbar{margin:0 -32px;padding:6px 32px 8px}
.dt .tbar{margin:0 -40px;padding:8px 40px 10px;top:-28px}
.tbar.stuck{background:var(--glass);backdrop-filter:blur(22px) saturate(180%);border-bottom:.5px solid var(--glassb)}
.tbar .tr1{display:flex;gap:10px;align-items:center}
.search{flex:1;height:44px;border-radius:12px;background:var(--tert);display:flex;align-items:center;gap:8px;padding:0 12px;color:var(--tx3);font-size:16px;min-width:0}
.search span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.search.val{color:var(--tx)}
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
.side{position:absolute;top:0;left:0;bottom:0;width:232px;background:var(--card);border-right:.5px solid var(--hair);display:flex;flex-direction:column;padding:20px 12px 14px;gap:2px;z-index:8}
.side .grp{font-size:12px;font-weight:600;color:var(--tx3);padding:16px 12px 6px;letter-spacing:.02em}
.side .it{position:relative;display:flex;align-items:center;gap:12px;height:44px;padding:0 12px;border-radius:12px;color:var(--tx2);font-weight:500}
.side .it.on{background:var(--tsoft);color:var(--tink);font-weight:600}
.side .it .bd{margin-left:auto;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:var(--badge);color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center}
.side .it.on .bd{display:none}
.side .it.cur{color:var(--tx);font-weight:600}
.side .acc{margin-top:auto;display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:14px;min-height:56px}
.side .acc .me{width:36px;height:36px;border-radius:50%;background:var(--tsoft);color:var(--tink);display:grid;place-items:center;font-size:13px;font-weight:700}
.side .acc .rt{display:flex;flex-direction:column;line-height:1.25;min-width:0}
.side .acc .rt b{font-size:14px;font-weight:600}
.side .acc .rt small{font-size:12px;color:var(--tx2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.side .acc.on{background:var(--tert)}
.side .sch{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:14px;min-height:56px;margin-bottom:12px;background:var(--tert)}
.side .sch.on{background:var(--tsoft);color:var(--tink)}
.side .sch .cc{flex:none}
.side .sch .rt{flex:1;display:flex;flex-direction:column;line-height:1.25;min-width:0}
.side .sch .rt b{font-size:14px;font-weight:600;line-height:1.2}
.side .sch .rt small{font-size:12px;color:var(--tx2)}
.pop{position:absolute;left:16px;bottom:76px;width:340px;background:var(--card);border-radius:20px;box-shadow:0 18px 50px rgba(29,53,51,.24),0 0 0 .5px var(--glassb);z-index:30;padding:14px;max-height:700px;overflow:hidden}
.bar{height:8px;border-radius:4px;background:var(--tert);overflow:hidden;flex:1}
.bar i{display:block;height:100%;border-radius:4px;background:var(--teal)}
.bar i.g{background:var(--gold)}
.note{border:1.5px dashed var(--hair);border-radius:14px;padding:10px 12px;font-size:13px;color:var(--tx2)}
.kbd{font-size:12px;color:var(--tx3)}
.save{position:absolute;left:0;right:0;bottom:0;z-index:12;background:var(--glass);backdrop-filter:blur(22px) saturate(180%);border-top:.5px solid var(--glassb);padding:12px 16px 30px;display:flex;align-items:center;gap:12px}
.tb .save{padding:14px 32px 30px}
.dt .save{left:232px;padding:14px 40px}
.save .rt{flex:1;display:flex;flex-direction:column;font-size:13px;color:var(--tx2)}
.save .rt b{font-size:15px;color:var(--tx);font-weight:600}
.pa{display:flex;gap:6px}
.pa span{width:44px;height:40px;border-radius:12px;display:grid;place-items:center;font-weight:700;font-size:14px;background:var(--tert);color:var(--tx2)}
.pa span.p{background:var(--ok-bg);color:var(--ok-fg);box-shadow:inset 0 0 0 1.5px var(--teal)}
.pa span.a{background:var(--bad-bg);color:var(--bad-fg);box-shadow:inset 0 0 0 1.5px var(--red)}
.pa span.l{background:var(--warn-bg);color:var(--warn-fg);box-shadow:inset 0 0 0 1.5px var(--gold)}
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

export const header = ({ title, sub, back, backTo, action, actions }) =>
  `${back ? `<div>${A(backTo, 'back', `${icon('left', 22, 2.4)}${back}`)}</div>` : ''}<div class="hd"><h1>${sub ? `<span class="sub">${sub}</span>` : ''}${title}</h1>${actions || ''}${action || ''}</div>`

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
    ['classes', 'Classes', 'board'],
    ['students', 'Students', 'cap'],
  ],
  accountant: [
    ['today', 'Today', 'home'],
    ['payments', 'Payments', 'receipt'],
    ['accounts', 'Accounts', 'coins'],
  ],
}
const L2 = {
  academics: [
    ['overview', 'Overview', 'grid'],
    ['students', 'Students', 'cap'],
    ['classes', 'Classes', 'board'],
    ['exams', 'Exams', 'clip'],
  ],
  finance: [
    ['overview', 'Overview', 'grid'],
    ['payments', 'Payments', 'receipt'],
    ['invoices', 'Invoices', 'file'],
    ['accounts', 'Accounts', 'coins'],
  ],
  people: [
    ['overview', 'Overview', 'grid'],
    ['staff', 'Staff', 'people'],
    ['leave', 'Leave', 'away'],
    ['attendance', 'Attendance', 'userCheck'],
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
      .map(([k, label, ic]) => {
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
  return `<div class="dock"><div class="capsule">${tabs(L1[nav.persona || 'admin'])}</div>${A(L.account, `circ acct${nav.accountOn ? ' on' : ''}`, `<span class="me">${nav.initials || 'SP'}</span>`, 'aria-label="Your account"')}</div>`
}

function sidebar(nav) {
  const L = nav.links || {}
  const B = nav.badges || {}
  const persona = nav.persona || 'admin'
  const it = (key, label, ic, state) => {
    const bd = B[key] && state !== 'on' ? `<span class="bd">${B[key]}</span>` : ''
    const cls = state === 'on' ? 'it on' : state === 'cur' ? 'it cur' : 'it'
    return A(L[key], cls, `${icon(ic, 20, state ? 2.3 : 1.9)}<span>${label}</span>${bd}`, state === 'on' ? 'aria-current="page"' : '')
  }
  const inModule = persona === 'admin' && nav.module && L2[nav.module]
  let html = L1[persona]
    .map(([k, label, ic]) => {
      if (persona !== 'admin') return it(k, label, ic, nav.place === k ? 'on' : '')
      if (inModule) return it(k, label, ic, nav.module === k ? 'cur' : '')
      return it(k, label, ic, (nav.module || 'today') === k && !nav.none ? 'on' : '')
    })
    .join('')
  if (inModule) {
    html += `<div class="grp">${MOD_NAME[nav.module].toUpperCase()}</div>`
    html += L2[nav.module].map(([k, label, ic]) => it(`${nav.module}.${k}`, label, ic, nav.place === k ? 'on' : '')).join('')
  }
  // A multi-school admin's school row (P-6): the active school, opening /schools.
  if (nav.school) {
    const sc = nav.school
    html = A(sc.to, `sch${sc.on ? ' on' : ''}`, `${cc('gold', 'school', 16)}<span class="rt"><b>${sc.name}</b><small>${sc.sub}</small></span>${icon('right', 18, 2)}`, sc.on ? 'aria-current="page"' : '') + html
  }
  const accOn = nav.accountOpen ? ' on' : ''
  return `<nav class="side" aria-label="Places">${html}${A(L.account, `acc${accOn}`, `<span class="me">${nav.initials || 'SP'}</span><span class="rt"><b>${nav.who || 'Sarita Pokharel'}</b><small>${nav.role || 'Principal'}</small></span>`, 'aria-label="Your account"')}</nav>`
}

// The frame for one device. `overlay` renders above the scroll area (sheets,
// panels, save bars).
export function frame(dev, nav, body, overlay = '') {
  const real = SIZE || dev
  const { w, h } = DEVICES[real]
  const chrome = dev === 'dt' ? sidebar(nav) : dock(nav)
  return `<div class="ef lt fr ${dev}" data-dev="${real}" style="width:${w}px;height:${h}px">${dev === 'dt' ? chrome : ''}<main class="sc"><div class="pg">${body}</div></main>${dev !== 'dt' ? chrome : ''}${overlay}</div>`
}

// Toolbar of the one list data view (phone spec §6.5).
export function toolbar({ placeholder, value, count, chips = [], stuck, extra = '', filterTo }) {
  return `<div class="tbar${stuck ? ' stuck' : ''}"><div class="tr1"><div class="search${value ? ' val' : ''}">${icon('search', 18, 2)}<span>${value || placeholder}</span></div>${A(filterTo, `fbtn${count ? ' on' : ''}`, `${icon('sliders', 20, 2)}${count ? `<em>${count}</em>` : ''}`, 'aria-label="Filters" aria-haspopup="dialog"')}${extra}</div>${chips.length ? `<div class="chips">${chips.map((c) => `<span class="chip">${c}${icon('x', 14, 2.6)}</span>`).join('')}</div>` : ''}</div>`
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

export const money = (n) => {
  const s = String(Math.round(n))
  if (s.length <= 3) return 'NPR ' + s
  const last3 = s.slice(-3)
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')
  return `NPR ${rest},${last3}`
}
