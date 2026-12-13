import { makeCanvas, Buf, bayer, fbm, rng, lerpHex } from '../../js/render/pixel.js';

const sources = new Map(), scenes = new Map();
const station = ['commander-maya','commander-maya-happy','station-corridor','maya-at-hatch'];

export async function loadArt(name) {
  const names = name === 'Mars' ? ['rover'] : name === 'Story' ? station : [];
  await Promise.all(names.map(async id => {
    if (sources.has(id)) return;
    const image = new Image();
    const path = id === 'rover' ? '../dialogue-src/mars.jpg' : '../iss-src/' + id + '.png';
    image.src = new URL(path,import.meta.url);
    await image.decode();
    sources.set(id,image);
  }));
}

// Older scenes reserve ten colours for controls. Full-frame previews include the controls.
export function limitColours(g, capacity) {
  const { width, height } = g.canvas;
  const image = g.getImageData(0, 0, width, height);
  const pixels = new Uint32Array(image.data.buffer);
  const histogram = new Map();
  for (const c of pixels) histogram.set(c, (histogram.get(c) || 0) + 1);
  if (histogram.size <= capacity) return;
  const items = [...histogram].map(([c, count]) => ({ c, count, rgb: [c & 255, c >>> 8 & 255, c >>> 16 & 255] }));
  function cluster(list) {
    const total = list.reduce((n, p) => n + p.count, 0);
    const mean = [0,1,2].map(i => Math.round(list.reduce((n, p) => n + p.rgb[i] * p.count, 0) / total));
    const variance = mean.map((m, i) => list.reduce((n, p) => n + (p.rgb[i] - m) ** 2 * p.count, 0));
    const score = Math.max(...variance);
    return { list, total, mean, score, axis: variance.indexOf(score) };
  }
  const groups = [cluster(items)];
  while (groups.length < capacity) {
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

export function picture(id, w, h, budget) {
  const name = [id,w,h,budget].join('/');
  if (!scenes.has(name)) {
    const layer = makeCanvas(w,h);
    const g = layer.getContext('2d');
    if (id === 'sky') sky(g,w,h);
    else if (id === 'earth' || id === 'reply') earth(g,w,h,id === 'reply');
    else frame(g,w,h,id);
    limitColours(g, budget - 10);
    // Keep the tiny glass reflection distinct even with a warm 32-colour palette.
    if (id==='sky') {
      g.fillStyle='#a6ead5';
      g.fillRect(Math.floor(w/2)-1,Math.round(h*.165)+Math.round(rocketSizes[w].body*.35)-1,2,2);
    }
    scenes.set(name, layer);
  }
  return scenes.get(name);
}

// Sample the same source rectangle into each native framebuffer. Sharpen edges
// before reducing colours so small details survive the coarsest display.
function frame(g,w,h,id) {
  g.imageSmoothingQuality='high';
  const img=sources.get(id);
  if (id==='rover') {
    g.drawImage(img,154,6,584,499,0,0,w,h);
  } else if (id==='station-corridor') {
    g.drawImage(img,0,118,384,120,0,0,w,h);
    const actor=sources.get('maya-at-hatch');
    const height=Math.round(h*1.94);
    g.drawImage(actor,Math.round(w*.51),Math.round(h*.04),Math.round(height*actor.width/actor.height),height);
  } else {
    // Frame the entire headset in the same panoramic station window.
    const rail=Math.round(w*.124);
    g.drawImage(img,0,51,384,160,rail,0,w-rail*2,h);
    const b=new Buf(w,h);
    for(const left of [0,w-rail]) {
      const u = f=>Math.round(rail*f);
      b.rect(left,0,rail,h,'#10112a');
      b.rect(left+u(.05),0,u(.9),h,'#383566');
      b.rect(left+u(.1),0,u(.8),h,'#242548');
      for (let i=0;i<9;i++) {
        const y=Math.round(h*(.045+i*.108));
        b.rect(left+u(.18),y,u(.64),u(.15),'#100f23');
        b.rect(left+u(.22),y+1,u(.56),u(.08),i===4?'#95f8e8':i<5?'#ffb750':'#b56139');
      }
    }
    g.drawImage(b.canvas,0,0);
  }
  const image=g.getImageData(0,0,w,h), data=image.data, src=data.slice();
  const amount = w<200 ? .24 : .17;
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
    for(let i=4*(y*w+x);i<4*(y*w+x)+3;i++) {
      const delta=4*src[i]-src[i-4]-src[i+4]-src[i-w*4]-src[i+w*4];
      data[i]+=Math.min(30,Math.max(-30,amount*delta));
    }
  }
  g.putImageData(image,0,0);
}

function sky(g,w,h) {
  const b=new Buf(w,h), random=rng(1977);
  const stops=['#080b30','#25205a','#703a78','#d65672','#ff965b','#ffe7a2'];
  const sunX=Math.round(w*.765), sunY=Math.round(h*.55), radius=Math.round(w*.139);
  for(let y=0;y<h;y++) {
    const t=y/h*(stops.length-1), i=Math.floor(t);
    const shades=[0,1].map(n=>lerpHex(stops[i],stops[i+1],(Math.floor((t-i)*18)+n)/18));
    for(let x=0;x<w;x++) {
      const d=Math.hypot(x-sunX,y-sunY)/radius;
      const c=shades[(t*18)%1>bayer(x,y)?1:0];
      b.set(x,y,d<1.8?lerpHex(c,'#ffd570',.3*(1.8-d)**2):c);
    }
  }
  for(let i=0;i<132;i++) {
    const x=Math.floor(random()*w), y=Math.floor(random()*h*.52);
    if(i%14===0) {
      const r=w>200?3:2;
      b.rect(x-r,y,2*r+1,1,'#b790ba');
      b.rect(x,y-r,1,2*r+1,'#b790ba');
    }
    b.set(x,y,i%3?'#bc99c6':'#ffedce');
  }
  for(let j=-radius;j<=radius;j++) {
    if(j>0 && (j/radius*6)%1<.22)continue;
    const r=Math.floor(Math.sqrt(radius*radius-j*j));
    b.rect(sunX-r,sunY+j,2*r+1,1,lerpHex('#fffad1','#ff9554',(j+radius)/(2*radius)));
  }
  // Each cloud bank follows a shared silhouette. The rim, shade and texture
  // are evaluated at the actual resolution instead of scaling a finished tile.
  const banks=[
    ['#ffcf96','#fb8b77','#d56072'],['#ffad80','#db5a6d','#a33c66'],
    ['#ff8a74','#99355c','#522752'],['#ed6264','#55254d','#301d46']
  ];
  banks.forEach(([rim,light,dark],layer)=>{
    for(let x=0;x<w;x++) {
      const u=x/w, edge=Math.min(u,1-u);
      const top=.485+.115*layer+edge*.61+fbm(u*15,layer,109)*.17;
      const dist=Math.abs(u-.5);
      if(dist<.125)continue;
      const y0=Math.round((top+.014*Math.sin(u*76+layer)+.014/(dist-.08))*h);
      for(let y=y0;y<h;y++) {
        const dy=(y-y0)/h;
        const blend=dy*10+fbm(u*16,y/h*55,layer+50)*.48;
        b.set(x,y,dy<.014?rim:blend>.9+.21*bayer(x,y)?dark:light);
      }
    }
  });
  rocket(b,random);
  g.drawImage(b.canvas,0,0);
}

// Nose, hull, boosters, glass and exhaust are drawn on the destination grid.
// Odd widths keep the porthole and exhaust centred on the same pixel.
const rocketSizes = {
    158:{r:6,body:76,port:4,fin:3},
    210:{r:8,body:101,port:5,fin:4},
    253:{r:10,body:122,port:6,fin:5},
};
function rocket(b,random) {
  const {r,body,port,fin}=rocketSizes[b.w];
  const cx=Math.floor(b.w/2), y0=Math.round(b.h*.165), bottom=y0+body;
  const line='#291633';
  function plume(x,y,radius,len) {
    for(let j=0;j<len;j++){
      const f=j/len, spread=Math.round(radius*(1-f)+random()*1.4);
      b.rect(x-spread,y+j,spread*2+1,1,lerpHex('#ffc13f','#fb6932',f));
      const core=Math.round(spread*.67);
      if(f<.71)b.rect(x-core,y+j,core*2+1,1,'#fffbc7');
    }
  }
  function hull(x,y,wide,end,back) {
    const len=end-y, tip=Math.round(len*.225);
    const white=back?['#97455e','#c97678','#f3a887','#a75668','#633359']:['#bd7881','#fff0cc','#fffdf0','#e8a494','#975476'];
    const red=['#92213e','#eb3942','#ff895b','#c32b43','#7b2448'];
    for(let j=0;j<len;j++) {
      const width=j<tip ? Math.round(wide*Math.sin(j/tip*1.57)) : wide;
      const panel=j<tip || (j>len*.55 && j<len*.6) || j>len*.91;
      const colors=panel?red:white;
      for(let i=-width;i<=width;i++) {
        const u=i/wide;
        let c=colors[u<-.72?0:u<-.4?2:u<.15?1:u<.55?3:4];
        if(Math.abs(i)===width||j===0||j===len-1)c=line;
        else if(j===tip||j===Math.round(len*.8))c=white[0];
        b.set(x+i,y+j,c);
      }
    }
    const bell=Math.max(2,Math.floor(wide*.72));
    for(let j=0;j<=bell;j++) {
      const span=bell+Math.round(j*.45);
      b.rect(x-span,end+j,2*span+1,1,line);
      if(j<bell)b.rect(x-span+1,end+j,span,1,'#99748d');
    }
  }
  for(const dir of [-1,1]) {
    const x=cx+dir*Math.round(r*2.1);
    for(let i=0;i<fin*2;i++){
      const y=bottom-Math.round(body*.1);
      b.rect(x+dir*(fin+i),y-fin*5+2*i,1,fin*5-2*i,i===2*fin-1?line:'#9a2947');
    }
    for(const [off,top] of [[2.1,.48],[1.34,.35]]) {
      const a=cx+dir*Math.round(off*r), base=bottom-fin;
      plume(a,base+2,fin-1,Math.round(body*.215));
      hull(a,y0+Math.round(top*body),fin,base,off>2);
    }
  }
  plume(cx,bottom+fin,r-2,Math.round(body*.34));
  hull(cx,y0,r,bottom,false);
  const py=y0+Math.round(body*.35);
  b.disc(cx,py,port,line);
  b.disc(cx,py,port-1,'#2a5b84');
  b.disc(cx-1,py-1,port-2,'#5dcddd');
  b.rect(cx-1,py-port+2,Math.ceil(port*.42),1,'#fffbdb');
  for(let x=cx-r+2;x<=cx+r-2;x+=3)b.set(x,py+port+2,'#873d57');
  if(r>=8) {
    for(const i of [-1,1]) b.rect(cx+i*(r-2),y0+Math.round(body*.66),1,fin*2,'#ab5b68');
    b.rect(cx-2,y0+Math.round(body*.7),5,2,'#954056');
    b.rect(cx-1,y0+Math.round(body*.7),2,1,'#ffb041');
  }
}
// A night coastline seen along the limb of the Earth.
function earth(g,w,h,reply) {
  const b = new Buf(w,h), random = rng(703);
  const unit=w/388, px=n=>Math.round(n*unit);
  const sea = ['#164777','#12325c','#10204b','#0c133a'];
  for(let x=0;x<w;x++) {
    const horizon = Math.floor(h*.24+(x-w*.59)**2/(w*1.7)-x*.036);
    for(let y=0;y<h;y++){
      const depth=y-horizon;
      let c;
      if (depth < -8) c = random()<.004 ? '#d9bde9' : '#090d28';
      else if (depth<0) c = ['#121944','#182963','#26508d','#4e96b4','#a3efea'][Math.floor((depth+8)*.6)];
      else {
        const u=x/unit, v=y/unit, n=fbm(u/31,v/18,32);
        const coast = n + .14*Math.sin(u/35) + depth/h*.32;
        const cloud = fbm((u+v*.85)/29,v/6,287);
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
    const x=lightX+px((i-1)*12);
    b.rect(x-px(4),lightY,2*px(4)+1,1,'#ffad56');
    b.rect(x,lightY-px(5),1,2*px(5)+1,'#ffcf81');
    b.rect(x-1,lightY-1,3,3,'#ffffe0');
  }
  for (const x of [Math.floor(w*.13), Math.floor(w*.87)]) {
    const r=px(4);
    b.rect(x-r,0,r*2+1,h,'#151522');
    b.rect(x-r+2,0,r*2-3,h,'#513742');
    b.rect(x-r+2,0,1,h,'#b8795a');
    b.rect(x+r-2,0,1,h,'#efb681');
    for(let y=px(7);y<h;y+=px(26)) b.rect(x,y,1,2,'#fff1d8');
  }
  g.drawImage(b.canvas,0,0);
}
