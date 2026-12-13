import { picture } from './art.js';
import { print } from './type.js';

const ink = '#151522', well = '#101d29', metal = '#342831', face = '#513742';
const copper = '#b8795a', edge = '#efb681', ivory = '#fff1d8', mint = '#a6ead5';
const amber = '#ffc376', shadow = '#31535b';
const center = n => Math.floor(n / 2);
function box(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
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

// The story is untimed. Keeping its place lets the reader compare the same line.
const pages = [
  ['commander-maya','Commander Maya',"See that light on the coast?\nThree quick flashes.\nThen it goes dark."],
  ['earth','Station window',"You count to ten. The light\nblinks three more times.\nIt is calling you."],
  ['station-corridor','Observation deck',"You race down the passage.\nMaya is waiting by the\nbig signal lamp."],
  ['commander-maya-happy','Commander Maya',"Dad runs that lighthouse.\nAs a kid, I knew three flashes\nmeant good night."],
  ['reply','Station window','You flash the lamp three times.\nMaya whispers, "Good night, Dad."'],
];
let page = 0;

// Dimensions are logical pixels. At 8x, 6x and 5x the label capitals measure
// 56, 54 and 55 device pixels. A story line has room for 33 letters in all modes.
// Strikes specify glyph width, height, stroke width and advance.
const layouts = {
  A: {top:19,foot:22,split:162,margin:2,art:135,story:88,
      ui:[5,7,1,6],body:[7,9,1,8],key:[9,13,2,12],sum:[10,14,2,13]},
  B: {top:25,foot:29,split:216,margin:3,art:180,story:117,
      ui:[6,9,1,8],body:[9,12,1,11],key:[12,17,3,16],sum:[13,19,3,17]},
  C: {top:30,foot:35,split:259,margin:3,art:216,story:141,
      ui:[8,11,2,10],body:[11,14,2,13],key:[14,21,3,19],sum:[16,22,3,21]},
};

function button(g,font,text,x,y,w,h,on=false) {
  const edgeHeight = h>=28 ? 2 : 1;
  box(g,x,y,w,h,ink);
  box(g,x,y,w,h-edgeHeight,on?mint:face);
  box(g,x+1,y,w-2,1,on?ivory:copper);
  box(g,x,y+h-2*edgeHeight,w,edgeHeight,on?shadow:metal);
  print(g,text,x+w/2,y+center(h-edgeHeight-font[1]),font,on?ink:ivory);
}

function controls(g,view,mode,name,budget,height,target) {
  const {q,top,ui,w,end}=view;
  box(g,0,0,w,top,metal);
  box(g,0,top-1,w,1,copper);
  for(const [i,tab] of ['Mars','Timed','Story'].entries()){
    const x=q(3+i*47);
    button(g,ui,tab.toUpperCase(),x,q(2),q(45),top-q(3),name===tab);
    target(tab,x,0,q(46),top,tab);
  }
  const legend=mode+' '+w+'X'+height+'  '+budget+' COLOURS';
  print(g,legend,w-q(6),center(top-ui[1]),ui,mint,'right');

  // Only the comparison strip gives up padding when iPadOS reserves the status bar.
  const foot=g.canvas.height-end;
  for(const [caption,start,keys,selected] of [
    ['GRID',8,['A','B','C'],mode],['COLOURS',148,['32','64','256'],String(budget)]
  ]) {
    print(g,caption,q(start),end+center(foot-ui[1]),ui,edge,'left');
    const x0=caption==='GRID'?39:198;
    keys.forEach((k,i)=>{
      const x=q(x0+i*31), width=q(x0+(i+1)*31)-x;
      button(g,ui,k,x,end+1,width-q(2),foot-2,k===selected);
      target(k,x-1,end,width,foot,k+' '+(caption==='GRID'?'grid':'colours'));
    });
  }
}

let marsEntry='', marsStatus='';
export function interact(action,scene) {
  if(scene==='Story') page=action==='next'?(page+1)%pages.length:Math.max(0,page-1);
  else if(scene==='Timed') play(action);
  else if(action==='go') {
    marsStatus=marsEntry==='42'?'POWER ON':'TRY AGAIN';
    marsEntry='';
  } else {
    marsStatus='';
    if(action==='clear') marsEntry='';
    else if(marsEntry.length<2) marsEntry+=action;
  }
}

function game(g,view,timed,budget,target) {
  const {w,top,end,split,margin,art,ui,q}=view;
  const iw=split-2*margin, mid=center(w+split);
  const y=top+margin, bar=y+art, barH=end-margin-bar;
  g.drawImage(picture(timed?'sky':'rover',iw,art,budget),margin,y);
  box(g,margin,bar,iw,barH,metal);
  box(g,margin,bar,iw,1,edge);
  box(g,split,top,w-split,end-top,metal);
  box(g,split,top,1,end-top,copper);
  const statusY=bar+center(barH-ui[1]), labelY=top+q(8);
  let equation,description;
  if(timed) {
    clock();
    const complete=round===sums.length;
    const control=running()?'PAUSE':complete||remaining===0?'RETRY':message?'RESUME':'START';
    const status=message||(running()?'ASCENT':'READY');
    const altitude=50+round*10;
    print(g,altitude+' KM',q(9),statusY,ui,ivory,'left');
    button(g,ui,control,split-q(61),bar+q(3),q(56),barH-q(5),!running());
    target('timer',split-q(63),bar,q(62),barH,control);
    box(g,q(6),top+q(6),q(67),q(14),ink);
    print(g,status,q(39.5),top+q(6)+center(q(14)-ui[1]),ui,remaining<=3?amber:mint);
    for(let i=0;i<5;i++)box(g,split-q(47-i*8),top+q(10),q(6),q(5),i<round?mint:copper);
    print(g,'TIME',split+q(7),labelY,ui,edge,'left');
    print(g,Math.ceil(remaining)+' S',w-q(7),labelY,ui,remaining<=3?amber:ivory,'right');
    const bw=w-split-q(74);
    box(g,split+q(38),top+q(10),bw,q(4),well);
    box(g,split+q(38),top+q(10),Math.ceil(bw*remaining/seconds),q(4),remaining<=3?amber:mint);
    equation=complete?'100 KM!':sums[round][0]+'='+(entry||'?');
    description='Timed ascent. '+altitude+' km. '+equation+'. '+status+'. '+control;
  } else {
    for(let i=0;i<4;i++)box(g,q(9+4*i),statusY+q(5-i*2),q(2),q(3+i*2),mint);
    print(g,marsStatus||'ROVER SIGNAL',q(30),statusY,ui,marsStatus?mint:ivory,'left');
    print(g,'04/08',split-q(9),statusY,ui,edge,'right');
    print(g,'POWER CELLS',mid,labelY,ui,edge);
    equation='24+18='+(marsEntry||'?');
    description='Mars rover. Power cells. '+equation+' '+marsStatus;
  }
  box(g,split+q(6),top+q(22),w-split-q(12),q(26),well);
  print(g,equation,mid,top+q(22)+center(q(26)-view.sum[1]),view.sum,mint);
  const start=top+q(53), left=split+q(7);
  const row=i=>start+Math.round(i*(end-start-q(3))/4);
  const col=i=>left+Math.round(i*(w-left-q(5))/3);
  ['1','2','3','4','5','6','7','8','9','clear','0','go'].forEach((id,i)=>{
    const r=Math.floor(i/3),c=i%3;
    const x=col(c),y=row(r),kw=col(c+1)-x-q(2),kh=row(r+1)-y-q(2);
    button(g,id==='clear'?ui:view.key,id==='clear'?'CLR':id.toUpperCase(),x,y,kw,kh,id==='go');
    target(id,x,y,kw,kh,id);
  });
  return description;
}

function story(g,view,budget,target) {
  const {w,top,end,margin,ui,body,q}=view;
  const [id,speaker,words]=pages[page];
  const y=top+margin+view.story;
  g.drawImage(picture(id,w-margin*2,view.story,budget),margin,top+margin);
  box(g,0,y,w,end-y,metal);
  box(g,0,y,w,1,copper);
  print(g,speaker.toUpperCase(),q(9),y+q(4),ui,amber,'left');
  print(g,'THREE FLASHES  '+(page+1)+'/5',w-q(9),y+q(4),ui,edge,'right');
  // Shared line breaks keep the reader on exactly the same words when switching.
  const lines=words.split('\n');
  lines.forEach((line,i)=>print(g,line,q(9),y+q(15+i*13),body,ivory,'left'));
  if(page>0){
    button(g,ui,'< BACK',q(7),end-q(18),q(55),q(17));
    target('back',q(5),end-q(19),q(60),q(19),'Previous page');
  }
  for(let i=0;i<pages.length;i++)box(g,center(w)+q(i*8-18),end-q(11),q(5),q(3),i===page?mint:copper);
  const next=page===pages.length-1?'REPLAY':'NEXT >';
  button(g,ui,next,w-q(72),end-q(18),q(65),q(17),true);
  target('next',w-q(75),end-q(19),q(72),q(19),next);
  return speaker+'. '+lines.join(' ');
}

export function render(g,mode,name,height,budget,target) {
  const w=g.canvas.width, layout=layouts[mode];
  const view={...layout,w,q:n=>Math.round(n*w/295),end:height-layout.foot};
  box(g,0,0,w,g.canvas.height,ink);
  controls(g,view,mode,name,budget,height,target);
  return name==='Story'?story(g,view,budget,target):game(g,view,name==='Timed',budget,target);
}
