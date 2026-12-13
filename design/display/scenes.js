// The display lab runs independently of player profiles, progression and the game clock.
import { drawText } from '../../js/render/font.js';
import { makeCanvas, Buf, bayer, fbm, rng, lerpHex } from '../../js/render/pixel.js';
import { PALETTES } from '../../js/render/palettes.js';
import { cloudSprite, rocketSprite, NOZZLES } from '../../js/render/sprites.js';

const ink = '#151522', well = '#101d29', metal = '#342831', face = '#513742';
const copper = '#b8795a', edge = '#efb681', ivory = '#fff1d8', mint = '#a6ead5';
const amber = '#ffc376', shadow = '#31535b';
const center = n => Math.floor(n / 2);
const scenes = new Map();
const characters = new Map();

function box(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}
function label(g, value, x, y, color = ivory, scale = 1, align = 'center') {
  drawText(g, value, x, y, { color, scale, align });
}

function key(g, title, x, y, w, h, bright = false, scale = 1) {
  box(g, x, y, w, h, ink);
  box(g, x, y, w, h - 2, bright ? mint : face);
  box(g, x + 1, y, w - 2, 1, bright ? ivory : copper);
  box(g, x, y + h - 4, w, 2, bright ? shadow : metal);
  label(g, title, x + center(w), y + center(h - 2 - 7 * scale), bright ? ink : ivory, scale);
}

// The top strip replaces the static title. All tabs stay on screen for quick comparisons.
function tabs(g, active, target) {
  box(g, 0, 0, 147, 19, metal);
  for (const [i, name] of ['Mars', 'Timed', 'Story'].entries()) {
    const x = 3 + i * 48;
    box(g, x, 2, 46, 15, active === name ? mint : face);
    label(g, name, x + 23, 6, active === name ? ink : ivory);
    target(name, x, 0, 47, 20, name);
  }
}

// Set aside the ten interface colours. Reduce only the picture, once per composition.
function reducePicture(g, capacity) {
  const { width, height } = g.canvas;
  const image = g.getImageData(0, 0, width, height);
  const pixels = new Uint32Array(image.data.buffer);
  const histogram = new Map();
  for (const c of pixels) histogram.set(c, (histogram.get(c) || 0) + 1);
  if (histogram.size <= capacity - 10) return;
  const items = [...histogram].map(([c, count]) => ({ c, count, rgb: [c & 255, c >>> 8 & 255, c >>> 16 & 255] }));
  function cluster(list) {
    const total = list.reduce((n, p) => n + p.count, 0);
    const mean = [0,1,2].map(i => Math.round(list.reduce((n, p) => n + p.rgb[i] * p.count, 0) / total));
    const variance = mean.map((m, i) => list.reduce((n, p) => n + (p.rgb[i] - m) ** 2 * p.count, 0));
    const score = Math.max(...variance);
    return { list, total, mean, score, axis: variance.indexOf(score) };
  }
  const groups = [cluster(items)];
  while (groups.length < capacity - 10) {
    const group = groups.reduce((a,b) => a.score >= b.score ? a : b);
    const { list, total, axis } = group;
    list.sort((a,b) => a.rgb[axis] - b.rgb[axis]);
    let cut = 0, sum = 0;
    while (cut < list.length - 1 && sum < total / 2) sum += list[cut++].count;
    groups.splice(groups.indexOf(group), 1, cluster(list.slice(0, cut)), cluster(list.slice(cut)));
  }
  const lookup = new Map();
  for (const { list, mean: [r, green, b] } of groups)
    for (const p of list) lookup.set(p.c, (0xff000000 | b << 16 | green << 8 | r) >>> 0);
  for (let i = 0; i < pixels.length; i++) pixels[i] = lookup.get(pixels[i]);
  g.putImageData(image, 0, 0);
}

function picture(id, w, h, budget, paint) {
  const name = [id,w,h,budget].join('/');
  if (!scenes.has(name)) {
    const layer = makeCanvas(w,h);
    const g = layer.getContext('2d');
    paint(g,w,h);
    reducePicture(g, budget);
    scenes.set(name, layer);
  }
  return scenes.get(name);
}

function sky(g, w, h) {
  const random = rng(1977);
  const stops = ['#0b0d33','#2a2356','#61356b','#c65568','#fc905f','#ffe095'];
  const b = new Buf(w,h);
  for (let y=0; y<h; y++) {
    const level = y / h * (stops.length - 1), i = Math.floor(level);
    const low = Math.floor((level-i)*8);
    const a = lerpHex(stops[i], stops[i+1], low/8);
    const c = lerpHex(stops[i], stops[i+1], (low+1)/8);
    for (let x=0; x<w; x++) b.set(x,y,(level-i)*8-low > bayer(x,y) ? c : a);
  }
  for (let i=0; i<w*h/260; i++) {
    const x = Math.floor(random()*w), y = Math.floor(random()*h*0.55);
    if (i%15===0) { b.rect(x-2,y,5,1,'#bc8dac'); b.rect(x,y-2,1,5,'#bc8dac'); }
    b.set(x,y,i%3 ? '#ab85af' : '#ffe6bc');
  }
  const sunX = Math.floor(w*.76), sunY = Math.floor(h*.58), r = Math.floor(w*.13);
  for (let j=-r; j<=r; j++) {
    if (j>0 && j%5===1) continue;
    const extent = Math.floor(Math.sqrt(r*r-j*j));
    b.rect(sunX-extent,sunY+j,2*extent+1,1,lerpHex('#fff2b6','#ff8a59',(j+r)/(2*r)));
  }
  g.drawImage(b.canvas,0,0);
  for (let i=0; i<14; i++) {
    const cw = Math.floor((.25+random()*.48)*w);
    const x = i%2 ? w-Math.floor(cw*.7) : -Math.floor(cw*.43);
    const y = Math.floor(h*(.52+i*.035));
    const shades = i < 7 ? ['#ffb58a','#ee7f75','#b95468'] : ['#ffcc91','#c66569','#693962'];
    g.drawImage(cloudSprite(shades, i+17, cw, Math.round(cw/5)).canvas,x,y);
  }
  const x = center(w)-19, y = center(h-92);
  for (const nozzle of NOZZLES) {
    const length = nozzle.w === 8 ? 31 : 19;
    for (let j=length; j>=0; j--) {
      const radius = Math.floor((length-j)/length*nozzle.w*.7 + random()*1.6);
      box(g,x+nozzle.x-radius,y+nozzle.y+j,radius*2+1,1, j>length*.55 ? '#fb7b3b' : '#ffc14c');
      if (j<length*.62) box(g,x+nozzle.x-center(radius),y+nozzle.y+j,radius+1,1,'#fff6c7');
    }
  }
  g.drawImage(rocketSprite(PALETTES.dusk.rocket).full.canvas, x, y);
}

const sums = [['18+7',25], ['32-9',23], ['16+17',33], ['51-14',37], ['28+14',42]];
const seconds = 12;
let round = 0, entry = '', message = '', remaining = seconds, deadline = 0;
export function running() { return deadline > 0; }
export function pause() {
  clock();
  if (running()) {
    deadline = 0;
    message = 'PAUSED';
  }
}
function clock() {
  if (running()) {
    remaining = Math.max(0,(deadline-performance.now())/1000);
    if (remaining === 0) { deadline = 0; message = 'TIME UP'; }
  }
}
function play(action) {
  clock();
  if (action === 'timer' && running()) { pause(); return; }
  if (message === 'TIME UP' || round === sums.length) {
    if (action !== 'timer') return;
    round = 0;
    entry = message = '';
    remaining = seconds;
  }
  if (!running()) {
    deadline = performance.now()+1000*remaining;
    message = '';
  }
  if (action === 'timer') return;
  if (action === 'go') {
    if (Number(entry) === sums[round][1]) {
      round++;
      remaining = seconds;
      deadline = round === sums.length ? 0 : performance.now()+seconds*1000;
      message = round === sums.length ? 'IN ORBIT' : 'BOOST!';
    } else message = 'TRY AGAIN';
    entry = '';
  } else {
    message = '';
    if (action === 'clear') entry = '';
    else if (entry.length < 2) entry += action;
  }
}

function flight(g,w,h,budget,target) {
  clock();
  const split = Math.floor(w*.55), mid = center(w+split), floor = h-26;
  box(g,0,20,w,h-20,ink);
  g.drawImage(picture('sky',split-4,floor-22,budget,sky),2,22);
  const complete = round === sums.length;
  const control = running() ? 'PAUSE' : complete || remaining === 0 ? 'RETRY' : message ? 'RESUME' : 'START';
  const status = message || (running() ? 'ASCENT' : 'READY');
  const altitude = 50 + round*10;
  box(g,2,floor,split-4,24,metal);
  label(g,altitude+' KM',8,floor+8,ivory,1,'left');
  key(g,control,split-59,floor+2,54,21,!running());
  target('timer',split-61,floor,60,25,control);
  box(g,7,27,65,13,ink);
  label(g,status,39,30,remaining<=3 ? amber : mint);
  for (let i=0;i<5;i++) box(g,split-47+i*8,31,6,5,i<round ? mint : copper);
  box(g,split,21,w-split,h-21,metal);
  box(g,split,21,1,h-21,copper);
  label(g,'TIME',split+8,28,edge,1,'left');
  label(g,Math.ceil(remaining)+' S',w-8,28,remaining<=3 ? amber : ivory,1,'right');
  box(g,split+40,30,w-split-76,4,well);
  box(g,split+40,30,Math.ceil((w-split-76)*remaining/seconds),4,remaining<=3 ? amber : mint);
  box(g,split+7,42,w-split-14,26,well);
  const equation = complete ? '100 KM!' : sums[round][0]+'='+(entry||'?');
  label(g,equation,mid,48,mint,2);
  const kw = Math.floor((w-split-16)/3), kh = Math.floor((h-76)/4);
  ['1','2','3','4','5','6','7','8','9','clear','0','go'].forEach((k,i)=>{
    const x = mid-Math.floor(kw*1.5)+i%3*kw+1, y = 73+Math.floor(i/3)*kh;
    key(g,k==='clear' ? 'CLR' : k,x,y,kw-2,kh-1,k==='go',k==='clear'?1:2);
    target(k,x,y,kw-2,kh-1,k);
  });
  return 'Timed ascent. '+altitude+' km. '+equation+'. '+status+'. '+control;
}

// The story is untimed. Keeping its place lets the reader compare the same line.
const pages = [
  ['commander-maya','Commander Maya',"See that light on the coast? Three quick flashes. Then it goes dark."],
  ['earth','Station window',"You count to ten. The light blinks three more times. It is calling you."],
  ['station-corridor','Observation deck',"You race down the passage. Maya is waiting by the big signal lamp."],
  ['commander-maya-happy','Commander Maya',"Dad runs that lighthouse. As a kid, I knew three flashes meant good night."],
  ['reply','Station window','You flash the lamp three times. Maya whispers, "Good night, Dad."'],
];
let page = 0;
export async function loadStory() {
  await Promise.all(['commander-maya','commander-maya-happy','station-corridor','maya-at-hatch'].map(async name=>{
    if (characters.has(name)) return;
    const image = new Image();
    image.src = new URL('../../assets/iss/'+name+'.png',import.meta.url);
    await image.decode();
    characters.set(name,image);
  }));
}

// A night coastline seen along the limb of the Earth.
function earth(g,w,h,reply) {
  const b = new Buf(w,h), random = rng(703);
  const sea = ['#164777','#12325c','#10204b','#0c133a'];
  for(let x=0;x<w;x++) {
    const horizon = Math.floor(h*.24+(x-w*.59)**2/(w*1.7)-x*.036);
    for(let y=0;y<h;y++){
      const depth=y-horizon;
      let c;
      if (depth < -8) c = random()<.004 ? '#d9bde9' : '#090d28';
      else if (depth<0) c = ['#121944','#182963','#26508d','#4e96b4','#a3efea'][Math.floor((depth+8)*.6)];
      else {
        const n=fbm(x/31,y/18,32);
        const coast = n + .14*Math.sin(x/35) + depth/h*.32;
        const cloud = fbm((x+y*.85)/29,y/6,287);
        c = sea[Math.min(3,Math.floor(depth*5/h+bayer(x,y)))];
        if(coast>.62) c = coast<.64 ? '#417382' : '#23204b';
        if(coast>.64 && coast<.74 && random()<.19) c=random()<.4?'#ffdf90':'#d57548';
        if(cloud>.63) c=lerpHex(c,'#9aafd3',Math.min(.8,Math.floor((cloud-.63)*18)/6));
      }
      b.set(x,y,c);
    }
  }
  const lightX=Math.floor(w*.58), lightY=Math.floor(h*.57);
  for (let i=0;i<(reply ? 3 : 1);i++){
    const x=lightX+(i-1)*12;
    b.rect(x-4,lightY,9,1,'#ffad56');
    b.rect(x,lightY-5,1,11,'#ffcf81');
    b.rect(x-1,lightY-1,3,3,'#ffffe0');
  }
  g.drawImage(b.canvas,0,0);
  // Brass window frame and two support rails.
  for (const x of [Math.floor(w*.13), Math.floor(w*.87)]) {
    box(g,x-4,0,9,h,ink);
    box(g,x-2,0,5,h,face);
    box(g,x-2,0,1,h,copper);
    box(g,x+2,0,1,h,edge);
    for(let y=7;y<h;y+=26)box(g,x,y,1,2,ivory);
  }
}

function illustration(g,w,h,id) {
  if (id==='earth'||id==='reply') { earth(g,w,h,id==='reply'); return; }
  const image=characters.get(id);
  const corridor=id==='station-corridor';
  const srcY = (corridor?184:145)-center(h);
  const x=center(w-image.width);
  box(g,0,0,w,h,well);
  // Extend the station casing on the sides, keeping faces at native scale.
  for(const side of [0,w-x]) if(x>0) {
    box(g,side,0,x,h,'#20264c');
    box(g,side+2,0,x-4,h,ink);
    if(x>15){
      box(g,side+6,0,x-12,h,'#292952');
      for(let y=6;y<h;y+=12) {
        box(g,side+10,y,x-20,6,ink);
        box(g,side+11,y+1,x-22,2,y<h*.5?edge:copper);
      }
    }
  }
  g.drawImage(image,x,-srcY);
  if(corridor)g.drawImage(characters.get('maya-at-hatch'),center(w)+1,Math.max(2,h-151));
}

// A compact lower-case strike for reading longer passages on the same grid.
const lower = {
  '"':[10,10,10,0,0,0,0],
  a:[0,0,14,1,15,17,15],b:[16,16,30,17,17,17,30],c:[0,0,15,16,16,16,15],
  d:[1,1,15,17,17,17,15],e:[0,0,14,17,31,16,15],f:[6,9,8,28,8,8,8],
  g:[0,0,15,17,17,15,1,14],h:[16,16,30,17,17,17,17],i:[4,0,12,4,4,4,14],
  j:[2,0,6,2,2,2,18,12],k:[16,16,18,20,24,20,18],l:[12,4,4,4,4,4,14],
  m:[0,0,26,21,21,21,21],n:[0,0,30,17,17,17,17],o:[0,0,14,17,17,17,14],
  p:[0,0,30,17,17,30,16,16],q:[0,0,15,17,17,15,1,1],r:[0,0,22,25,16,16,16],
  s:[0,0,15,16,14,1,30],t:[8,8,28,8,8,9,6],u:[0,0,17,17,17,17,15],
  v:[0,0,17,17,17,10,4],w:[0,0,17,17,21,21,10],x:[0,0,17,10,4,10,17],
  y:[0,0,17,17,17,15,1,14],z:[0,0,31,2,4,8,31],',':[0,0,0,0,0,0,4,8],
};
function prose(g,text,w,y,scale) {
  const columns = Math.floor((w-24)/(6*scale));
  let column = 0;
  for(const word of text.split(' ')){
    if(column+word.length>columns){ y+=11*scale; column=0; }
    for(const c of word){
      const x=12+6*scale*column++;
      if(lower[c]) lower[c].forEach((row,j)=>{
        for(let i=0;i<5;i++) if(row & (16>>i)) box(g,x+i*scale,y+j*scale,scale,scale,ivory);
      });
      else label(g,c,x,y,ivory,scale,'left');
    }
    column++;
  }
}

function story(g,w,h,budget,target) {
  const [id,speaker,words]=pages[page];
  const scale = w>380 ? 2 : 1;
  const y=h-(scale===1?66:110);
  box(g,0,20,w,h-20,ink);
  g.drawImage(picture(id,w-4,y-22,budget,(g,rw,rh)=>illustration(g,rw,rh,id)),2,22);
  box(g,0,y,w,h-y,metal);
  box(g,0,y,w,1,copper);
  label(g,speaker,12,y+7,amber,1,'left');
  label(g,'THREE FLASHES  '+(page+1)+'/5',w-12,y+7,edge,1,'right');
  prose(g,words,w,y+20,scale);
  if(page>0){
    key(g,'< BACK',8,h-22,59,21);
    target('back',6,h-24,64,24,'Previous page');
  }
  for(let i=0;i<pages.length;i++) box(g,center(w)-19+i*8,h-13,5,3,i===page?mint:copper);
  const next = page===pages.length-1?'REPLAY':'NEXT >';
  key(g,next,w-78,h-22,70,21,true);
  target('next',w-81,h-24,81,24,next);
  return speaker+'. '+words;
}
export function interact(action){
  if(action==='next') page=(page+1)%pages.length;
  else if(action==='back') page=Math.max(0,page-1);
  else play(action);
}
export function render(g,name,width,height,budget,target) {
  tabs(g,name,target);
  if(name==='Timed') return flight(g,width,height,budget,target);
  if(name==='Story') return story(g,width,height,budget,target);
  return 'Mars rover and arithmetic keypad.';
}
