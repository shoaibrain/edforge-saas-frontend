// Builds one prototype into:
//   <dir>/index.html              self-contained clickable prototype (all screens, 3 devices)
//   <dir>/canvas/project/*        design-canvas sources (one artboard per screen × device)
// Usage: node build.mjs p8 [p1 ...]
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CSS, DEVICES, esc } from './kit.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')
const FONT = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;display=swap'
const DEVS = ['ph', 'tb', 'dt']

export async function build(key) {
  const P = (await import(`./${key}.mjs`)).default
  const dir = join(ROOT, P.dir)
  mkdirSync(dir, { recursive: true })
  const screens = P.screens.map((s) => ({ ...s, devices: s.devices || DEVS }))
  const has = new Map(screens.map((s) => [s.id, new Set(s.devices)]))
  const rendered = screens.map((s) => ({ s, html: Object.fromEntries(s.devices.map((d) => [d, s.render(d)])) }))

  // ---- standalone -------------------------------------------------------
  const resolveHash = (html) => html.replace(/@@GO:([\w-]+)@@/g, (_, id) => {
    if (!has.has(id)) throw new Error(`${key}: link to unknown screen ${id}`)
    return `#${id}`
  })
  const tpl = rendered
    .map(({ s, html }) => s.devices.map((d) => `<template data-s="${s.id}" data-d="${d}">${resolveHash(html[d])}</template>`).join('\n'))
    .join('\n')
  const meta = screens.map((s) => ({ id: s.id, title: s.title, group: s.group || '', why: s.why || '', devices: s.devices }))
  const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(P.title)}</title>
<link href="${FONT}" rel="stylesheet">
<style>${CSS}
html,body{margin:0;background:#e7ede9;font-family:Inter,system-ui,sans-serif;color:#1d3533}
.vw-top{position:sticky;top:0;z-index:50;display:flex;align-items:center;gap:16px;padding:10px 18px;background:#fff;border-bottom:1px solid #d6e6da}
.vw-top h1{font-size:15px;margin:0;flex:1;font-weight:700}
.vw-seg{display:flex;background:#ecf5ec;border-radius:10px;padding:2px}
.vw-seg button{font:inherit;font-size:13px;border:0;background:none;padding:7px 12px;border-radius:8px;cursor:pointer;color:#4e6663}
.vw-seg button[aria-pressed=true]{background:#fff;color:#1d3533;font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.1)}
.vw{display:grid;grid-template-columns:300px 1fr;min-height:calc(100vh - 57px)}
.vw-nav{background:#fff;border-right:1px solid #d6e6da;padding:10px;overflow:auto;max-height:calc(100vh - 57px);position:sticky;top:57px}
.vw-nav .g{font-size:11px;font-weight:700;color:#5b6f6c;letter-spacing:.04em;text-transform:uppercase;margin:14px 8px 4px}
.vw-nav a{display:block;padding:8px 10px;border-radius:10px;color:#1d3533;text-decoration:none;font-size:14px}
.vw-nav a[aria-current=true]{background:#d9ece6;font-weight:600}
.vw-main{padding:18px 24px 40px;overflow:auto}
.vw-why{max-width:1100px;font-size:14px;line-height:1.5;color:#4e6663;margin:0 0 14px;white-space:pre-line}
.vw-why b{color:#1d3533}
.vw-stage{display:flex;gap:28px;align-items:flex-start}
.vw-f{display:flex;flex-direction:column;gap:6px;flex:none}
.vw-f>span{font-size:12px;font-weight:600;color:#5b6f6c}
.vw-f .fr{border-radius:22px;box-shadow:0 0 0 1px rgba(29,53,51,.12),0 8px 30px rgba(29,53,51,.12)}
.vw-f.dtf .fr{border-radius:12px}
.vw-intro{max-width:1100px;background:#fff;border-radius:16px;padding:16px 20px;margin-bottom:18px;font-size:14px;line-height:1.55;color:#4e6663}
.vw-intro h2{font-size:17px;color:#1d3533;margin:0 0 6px}
body.board .vw-top,body.board .vw-nav,body.board .vw-intro{display:none}
body.board .vw{display:block}
body.board .vw-main{padding:28px 32px 32px}
body.board .vw-why{font-size:15px}
</style></head>
<body>
<div class="vw-top"><h1>${esc(P.title)}</h1>
<div class="vw-seg" role="group" aria-label="Device"><button data-dev="all">All three</button><button data-dev="ph">Phone 375</button><button data-dev="tb">Tablet 820</button><button data-dev="dt">Desktop 1280</button></div></div>
<div class="vw"><nav class="vw-nav" id="nav"></nav><div class="vw-main"><div class="vw-intro">${P.intro}</div><h2 id="ttl" style="font-size:20px;margin:0 0 6px"></h2><p class="vw-why" id="why"></p><div class="vw-stage" id="stage"></div></div></div>
${tpl}
<script>
const META=${JSON.stringify(meta)};
const DEV=${JSON.stringify(DEVICES)};
let dev=new URLSearchParams(location.search).get('dev')||'all';
const board=new URLSearchParams(location.search).has('board');
if(board)document.body.classList.add('board');
function cur(){const id=location.hash.slice(1);return META.find(m=>m.id===id)||META[0]}
function draw(){const m=cur();
 document.getElementById('ttl').textContent=m.title;
 document.getElementById('why').innerHTML=m.why;
 const st=document.getElementById('stage');st.innerHTML='';
 const devs=dev==='all'?m.devices:[m.devices.includes(dev)?dev:m.devices[0]];
 const avail=board?Infinity:(document.querySelector('.vw-main').clientWidth-48);
 const total=devs.reduce((a,d)=>a+DEV[d].w,0)+28*(devs.length-1);
 const k=dev==='all'&&!board?Math.min(1,avail/total):1;
 for(const d of devs){const t=document.querySelector('template[data-s="'+m.id+'"][data-d="'+d+'"]');
  const w=document.createElement('div');w.className='vw-f '+d+'f';
  w.innerHTML='<span>'+DEV[d].label+'</span>';
  const box=document.createElement('div');box.style.width=DEV[d].w*k+'px';box.style.height=DEV[d].h*k+'px';
  const inner=t.content.cloneNode(true);const f=inner.firstElementChild;f.style.transform='scale('+k+')';f.style.transformOrigin='0 0';
  box.appendChild(inner);w.appendChild(box);st.appendChild(w);}
 document.querySelectorAll('.vw-nav a').forEach(a=>a.setAttribute('aria-current',a.dataset.id===m.id));
 document.querySelectorAll('.vw-seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.dev===dev));
}
const nav=document.getElementById('nav');let g=null;
for(const m of META){if(m.group!==g){g=m.group;if(g){const h=document.createElement('div');h.className='g';h.textContent=g;nav.appendChild(h)}}
 const a=document.createElement('a');a.href='#'+m.id;a.dataset.id=m.id;a.textContent=m.title;nav.appendChild(a)}
document.querySelectorAll('.vw-seg button').forEach(b=>b.onclick=()=>{dev=b.dataset.dev;draw()});
addEventListener('hashchange',()=>{draw();if(!board)document.querySelector('.vw-main').scrollTop=0});
addEventListener('resize',draw);
draw();
</script>
</body></html>`
  writeFileSync(join(dir, 'index.html'), page)

  // ---- design canvas ----------------------------------------------------
  const proj = join(dir, 'canvas', 'project')
  rmSync(join(dir, 'canvas'), { recursive: true, force: true })
  mkdirSync(proj, { recursive: true })
  const file = (id, d) => `${id}-${d}.dc.html`
  const resolveDc = (html, d) => html.replace(/@@GO:([\w-]+)@@/g, (_, id) => {
    const devs = has.get(id)
    return file(id, devs.has(d) ? d : [...devs][0])
  })
  const boards = {}
  const order = []
  const notes = {
    title: { x: 0, y: -330, text: P.title, kind: 'title1', maxW: 2600 },
    intro: { x: -560, y: 0, w: 440, text: P.introText, size: 'm', fill: 'teal' },
  }
  const X = { ph: 0, tb: 455, dt: 1355 }
  let y = 0
  for (const { s, html } of rendered) {
    const std = s.devices.every((d) => d in X)
    let cx = 0
    for (const d of s.devices) {
      const f = file(s.id, d)
      const bx = std ? X[d] : cx
      cx += DEVICES[d].w + 100
      const { w, h } = DEVICES[d]
      const body = resolveDc(html[d], d)
      const src = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(s.title)} · ${DEVICES[d].label}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="${FONT}" rel="stylesheet">
<style>
body{margin:0}
${CSS}
</style>
</helmet>
${body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${w},"height":${h}}}'>
class Component extends DCLogic {
renderVals() { return {}; }
}
</script>
</body>
</html>
`
      writeFileSync(join(proj, f), src)
      boards[f] = { x: bx, y, w, h, title: `${s.title} · ${DEVICES[d].label}`, is_interactive: /href="/.test(body), radius: d === 'dt' || d === 'tl' ? 12 : d === 'tw' ? 24 : 40 }
      order.push(f)
    }
    notes[`why-${s.id}`] = { x: 2715, y, w: 520, text: `${s.title}\n\n${s.whyText || stripTags(s.why || '')}`, size: 's', fill: 'gray' }
    y += Math.max(...s.devices.map((d) => DEVICES[d].h)) + 240
  }
  // The entry artboard must be Main.dc.html: a copy of the first screen's desktop board.
  const first = rendered[0]
  const firstDev = first.s.devices.includes('dt') ? 'dt' : first.s.devices[0]
  const mainSrc = (await import('node:fs')).readFileSync(join(proj, file(first.s.id, firstDev)), 'utf8')
  writeFileSync(join(proj, 'Main.dc.html'), mainSrc.replace(/<title>[^<]*<\/title>/, `<title>${esc(P.title)} · start</title>`))
  boards['Main.dc.html'] = { x: -560, y: 900, w: DEVICES[firstDev].w, h: DEVICES[firstDev].h, title: 'Start here · press Play to click through', is_interactive: true, radius: 12 }
  // Place Main to the left under the intro note.
  boards['Main.dc.html'].x = -560 - DEVICES[firstDev].w - 80 + 440 + 80 - 440
  boards['Main.dc.html'].x = -(DEVICES[firstDev].w + 200)
  boards['Main.dc.html'].y = 600
  notes.intro.x = -(DEVICES[firstDev].w + 200)
  notes.intro.w = DEVICES[firstDev].w
  order.unshift('Main.dc.html')
  const canvas = {
    v: 3,
    createdOnFiles: { v: 1, at: new Date().toISOString().replace(/\.\d+Z$/, 'Z') },
    title: P.title,
    launch: { view: 'canvas' },
    pages: [],
    boards,
    order,
    notes,
    designSystems: [{ title: 'EdForge', namespace: 'edforge', artifact: 'https://claude.ai/artifact/LaPywZxM1Y1EszMCjVHaUb', version: '1796081238-9236', copiedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z') }],
  }
  writeFileSync(join(proj, 'canvas.json'), JSON.stringify(canvas, null, 1))
  return { dir, screens: screens.length, artboards: order.length }
}

const stripTags = (s) => s.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const k of process.argv.slice(2)) console.log(k, await build(k))
}
