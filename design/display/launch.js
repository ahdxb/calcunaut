// Two stills from the winter mission, independent of saved games and the system clock.
import { GLYPHS } from '../../js/render/closeup.js';
import { Scene } from '../../js/render/scene.js';
import { PALETTES } from '../../js/render/palettes.js';
import { makeCanvas } from '../../js/render/pixel.js';
import { drawText, fancyText } from '../../js/render/font.js';
import { avatarPixels, avatarURL, guestURL, iconURL } from '../../js/icons.js';
import { limitColours } from './art.js?v=5';
import { print } from './type.js';

const p = PALETTES.dusk.panel;
const missions = [
  ['LAIKA','VERY EASY','Plus and minus to 10','laika',p.good],
  ['GAGARIN','EASY','Plus and minus to 20','gagarin','#c8ea64'],
  ['ARMSTRONG','MEDIUM','Times tables · Numbers to 1000','apollo','#ffe678'],
  ['KIRK','HARD','Division · Fractions · Decimals','tunic',p.acc],
  ['QUILL','VERY HARD','Powers · Negatives · Equations','walkman',p.bad],
  ['HAL','NIGHTMARE','Big multiplications · Roots · Cubes','hal','#c08afa'],
];
const icons = new Map(), frames = new Map();
export async function loadLaunchArt() {
  const urls = [['guest',guestURL()],['knight',avatarURL('#ff7070',1,{helmet:'knight'})],
    ...missions.map(([, , ,id])=>[id,iconURL(id)])];
  await Promise.all(urls.map(async ([id,src])=>{
    if (icons.has(id)) return;
    const img=new Image();
    img.src=src;
    await img.decode();
    icons.set(id,img);
  }));
}

function rect(g,x,y,w,h,color) {
  g.fillStyle=color;
  g.fillRect(x,y,w,h);
}
function panel(g,x,y,w,h,border,fill,d=1) {
  rect(g,x,y,w,h,border);
  rect(g,x+d,y+d,w-2*d,h-2*d,fill);
}
function bevel(g,x,y,w,h,gold=false) {
  const [base,hi,lo] = gold ? [p.go,p.goHi,p.goSh] : [p.btn,p.btnHi,p.btnSh];
  const d=h>20?2:1;
  rect(g,x,y,w,h,p.frame2);
  rect(g,x+1,y+1,w-2,h-2,lo);
  rect(g,x+1,y+1,w-2-d,h-2-d,hi);
  rect(g,x+1+d,y+1+d,w-2-2*d,h-2-2*d,base);
}
function title(g,s,x,y,color=p.fg,align='left') {
  drawText(g,s,x,y,{color,align});
}

// Compact 3 by 5 capitals for badges and 4 by 5 lower case with real descenders.
// The low grid cannot fit the original web fonts at their CSS sizes.
const small = {
  A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',G:'34553',
  H:'55755',I:'72227',J:'11152',K:'55655',L:'44447',M:'57755',N:'57555',
  O:'25552',P:'65644',Q:'25573',R:'65655',S:'34216',T:'72222',U:'55557',
  V:'55552',W:'55775',X:'55255',Y:'55222',Z:'71247',
  '0':'75557','1':'26227','2':'61247','3':'71216','4':'55711','5':'74616',
  '6':'34757','7':'71122','8':'75757','9':'75716','>':'42124','!':'22202',
  '.':'00002','/':'11244','-':'00700','+':'02720','?':'61202',"'":'22000',
};
const wide = { M:[17,27,21,17,17], N:[17,25,21,19,17], W:[17,17,21,21,10] };
const initials = {
  A:'699f999', B:'e99e99e', C:'7888887', D:'e99999e', E:'f88e88f', F:'f88e888',
  J:'7111196', P:'e99e888', R:'e99ea99', T:'7222222',
};
const lower = {
  a:'00e1797',b:'88e999e',c:'0078887',d:'1179997',e:'0069f87',f:'348e888',
  g:'00799716',h:'88e9999',i:'2022222',j:'10111116',k:'889aca9',l:'6222223',
  m:[0,0,26,21,21,21,21],n:'00e9999',o:'0069996',p:'00e99e88',q:'00799711',r:'0056444',
  s:'007861e',t:'44e4443',u:'0099997',v:'0099952',w:'0099dd6',x:'0096699',
  y:'00999716',z:'00f124f',
};
function pixelString(g,text,x,y,color,body=false,align='left') {
  const glyphs = [...text].map(c=>{
    if(c===' ')return [[],body?2:3,0];
    if(c==='·')return [[1],2,body?4:2];
    if(body && initials[c])return [initials[c],c==='T'?3:4,0];
    if(wide[c])return [wide[c],5,body?1:0];
    if(body && lower[c])return [lower[c],c==='m'?5:'ilr'.includes(c)?3:4,0];
    return [small[c]||small['?'],3,body?1:0];
  });
  const width=glyphs.reduce((n,[,w])=>n+w+1,-1);
  let pen=x-(align==='center'?Math.floor(width/2):align==='right'?width:0);
  for (const [rows,w,dy] of glyphs) {
    for(let j=0;j<rows.length;j++)for(let i=0;i<w;i++) {
      if((typeof rows[j]==='number'?rows[j]:parseInt(rows[j],16))&(1<<(w-1-i)))rect(g,pen+i,y+dy+j,1,1,color);
    }
    pen+=w+1;
  }
  return width;
}
const tiny=(g,s,x,y,color=p.fg,align)=>pixelString(g,s,x,y,color,false,align);
const body=(g,s,x,y,color=p.fg)=>pixelString(g,s,x,y,color,true);

class DecemberPad extends Scene {
  buildPadLayers() {
    this.season={snow:true,lights:true,santa:false};
    super.buildPadLayers();
  }
  // Keep the same winter sky and idle launch site when comparing settings.
  spawnVisitors() {}

  // Keep the drifting clouds at their reference positions on the narrower grid.
  padClouds(t) {
    const scale=this.W/236;
    const positions=this.pcam ? [206,197,23,72] : [183,-12,42,46];
    return super.padClouds(t).map((cloud,i)=>({...cloud,x:positions[i]*scale}));
  }

  // The game's small close-up omits the pilot and lettering. Fit a smaller
  // helmet and hand-lettered marking so both views show the same cockpit.
  closeup(z) {
    const cu=super.closeup(z);
    if(z>=2.6)return cu;
    const c=cu.cv.getContext('2d'), cx=Math.round((19+cu.ox)*z);
    if(z<2.4) {
      const cy=Math.round((25+cu.oy)*z);
      const visor=['..hhhhhh..','.hggggggh.','hggggggggh','ggvvvvvvgg','ggvhhvvvgg',
        'ggvhvvvvgg','ggvvvvvvgg','ggbbbbbbgg','.hggggggh.','..hhhhhh..'];
      const glass={h:'#fff0c8',g:'#a79eb8',v:'#3e3552',b:'#554970'};
      visor.forEach((row,y)=>[...row].forEach((px,x)=>{
        if(glass[px])rect(c,cx-5+x,cy-5+y,1,1,glass[px]);
      }));
    }
    const base=Math.round((35.6+cu.oy)*z)+18;
    [...'CALCUNAUT'].forEach((ch,i)=>GLYPHS[ch].forEach((row,y)=>{
      [...row].forEach((bit,x)=>{if(bit==='1')rect(c,cx-2+y,base-i*4-x-1,1,1,this.P.rocket.accSh);});
    }));
    return cu;
  }
}

function pad(g,w,h,home) {
  const canvas=makeCanvas(w,h);
  const s=new DecemberPad(canvas);
  s.setPilot(avatarPixels('#b8b8c8'));
  s.setPalette(PALETTES.dusk);
  const compact=w<220, t=home?19710:21810;
  const boosters=Array(5).fill(false);
  if(!home) {
    // Keep the nose clear of the timer and the engine above the lamps.
    const freeHeight=h-(compact?78:93);
    s.closeZ=Math.min(compact?2.3:2.75,Math.floor(freeHeight*40/78)/40);
    s.planPadZoom();
  }
  if(compact && home) {
    // The 236-column ground layout fits the snowman between the pad and the
    // hangar. Composite that layer alone at B's pitch, with a native dithered sky.
    const wide=new DecemberPad(makeCanvas(236,Math.round(h*236/w)));
    wide.setPalette(PALETTES.dusk);
    wide.ctx.drawImage(wide.padFront,0,0);
    wide.drawTowerLights(t);
    wide.drawArms(-1,{z:1});
    wide.drawRocket(wide.padCx-19,wide.padTop-73,boosters,t,0);
    s.ctx.drawImage(s.padBack,0,0);
    s.drawTwinkles(t);
    s.drawClouds(s.padClouds(t));
    s.drawBirds(t,5,h*.32);
    s.ctx.drawImage(wide.cv,0,0,w,h);
    s.drawSnowfall(t);
  } else s.drawPadPhase(t,{phase:home?'home':'pad',boosters});
  if(home) {
    s.drawLogo(t);
    if(compact)s.padTop+=13; // The wide shot's rocket is 13 rows shorter on B.
    s.drawRocketLabel(t,{name:'Classic',index:0,count:12,unlocked:[true]});
    const c=s.ctx, height=compact?38:35, y=h-height-3;
    panel(c,4,y,w-8,height,'#53465e','#1a142e');
    tiny(c,'SPACE FACT',10,y+3,p.go);
    const fact='A day on Jupiter lasts only about 10 hours.';
    if(compact) {
      body(c,'A day on Jupiter lasts only',10,y+11);
      body(c,'about 10 hours.',10,y+19);
    } else body(c,fact,10,y+13);
    tiny(c,'NEXT FACT >',10,y+height-8,'#ded7e9');
  } else {
    s.drawLamps(boosters,t);
    if(!compact) s.drawCountdown(t,46,50);
    else {
      const c=s.ctx, x=Math.floor((w-108)/2);
      panel(c,x,4,108,51,'#4b405e','#0d0a20');
      title(c,'LAUNCH IN',x+54,7,'#c8d0ff','center');
      const digits=fancyText('46',{scale:4,grad:['#ffffff','#fff6b0','#ffd040','#ff9020'],extrude:'#8a3a1a',depth:2,outline:'#14081e'});
      c.drawImage(digits,x+43,14);
      drawText(c,'T-',x+17,23,{scale:2,color:'#e0e2ff'});
      for(let i=0;i<16;i++)rect(c,x+6+6*i,49,5,3,i===15?'#2a2840':'#6ae06a');
      for(const a of [3,103])for(const b of [3,46])rect(c,x+a,4+b,2,2,'#c8c8d8');
    }
  }
  g.drawImage(canvas,0,0);
}

const shapes={
  music:['......###','..#######','..##...##','..##...##','..##...##','..##.####','####.####','####..##.','.##......'],
  audio:['....#.....','...##..#..','..###...#.','#####.#..#','#####..#.#','#####.#..#','..###...#.','...##..#..','....#.....'],
  light:['..#.......','#...#.....','..#.......','#...#...##','..#....#..','......#...','......#...','.......#..','........##'],
  erase:['..######.','.#......#','#..#..#.#','#...##..#','#..#..#.#','.#......#','..######.'],
  glass:['#######','.#####.','..###..','...#...','..###..','.#####.','#######'],
};
function pictogram(g,which,cx,cy) {
  const rows=shapes[which], x=cx-(rows[0].length>>1), y=cy-(rows.length>>1);
  rows.forEach((row,j)=>[...row].forEach((bit,i)=>{if(bit==='#')rect(g,x+i,y+j,1,1,p.bg);}));
}

function chooser(g,x,w,h,compact) {
  const icon=compact?14:16, card=compact?30:34, ch=compact?25:29;
  title(g,"WHO'S FLYING?",x,compact?9:13,p.acc);
  bevel(g,x+w-42,compact?6:10,42,13);
  tiny(g,'FEEDBACK',x+w-21,compact?10:14,p.bg,'center');
  const cy=compact?20:25;
  ['GUEST',compact?'MMM..':'MMMM..','NEW'].forEach((label,i)=>{
    const a=x+i*(card+4);
    panel(g,a,cy,card,ch,i===0?p.acc:p.frame2,i===0?p.frame2:p.bg);
    if(i===2)print(g,'+',a+Math.floor(card/2),cy+5,[7,8,2,8],p.muted);
    else g.drawImage(icons.get(i?'knight':'guest'),a+Math.floor((card-icon)/2),cy+2,icon,icon);
    tiny(g,label,a+Math.floor(card/2),cy+ch-8,i===2?p.muted:p.fg,'center');
  });
  const start=cy+ch+15;
  title(g,'CHOOSE YOUR MISSION',x,start-10,p.acc);
  const step=compact?23:28;
  missions.forEach(([name,difficulty,caption,id,tint],i)=>{
    const y=start+i*step, tx=x+icon+(compact?8:12);
    panel(g,x,y,w,step-2,i?p.frame2:p.acc,i?p.bg:p.frame2);
    g.drawImage(icons.get(id),x+(compact?4:6),y+Math.floor((step-2-icon)/2),icon,icon);
    const ty=y+(compact?2:4), tagX=tx+name.length*6+3;
    title(g,name,tx,ty);
    rect(g,tagX,ty-1,difficulty.length*4+5+2*(difficulty.match(/[MNW]/g)?.length||0),9,tint);
    tiny(g,difficulty,tagX+3,ty+1,p.bg);
    body(g,caption,tx,ty+(compact?9:10),'#c3b3ce');
  });
  const bh=compact?20:23, gap=compact?2:3, y=h-bh-(compact?11:14);
  const launchWidth=w-3*(bh+gap);
  bevel(g,x,y,launchWidth,bh,true);
  print(g,'LAUNCH!',x+Math.floor(launchWidth/2),y+Math.floor((bh-9)/2),[8,9,2,10],p.bg);
  ['light','music','audio'].forEach((id,i)=>{
    const a=x+launchWidth+gap+(bh+gap)*i;
    bevel(g,a,y,bh,bh);
    pictogram(g,id,a+(bh>>1),y+(bh>>1));
  });
  tiny(g,'VERSION 107',x+w,y+bh+2,p.muted,'right');
  return {x,y,w:launchWidth,h:bh};
}

function question(g,x,w,h,compact) {
  const sz=compact?14:16, y=compact?9:13;
  const badge=compact?46:50;
  rect(g,x,y,badge,sz+6,p.frame2);
  g.drawImage(icons.get('guest'),x+3,y+3,sz,sz);
  tiny(g,'GUEST',x+sz+6,y+(sz>>1));
  panel(g,x+badge+4,y+5,29,11,p.frame2,p.bg);
  tiny(g,'LAIKA',x+badge+9,y+8,p.muted);
  tiny(g,'SCORE',x+w-55,y+(sz>>1),p.muted);
  title(g,'0',x+w-32,y+(sz>>1)-1,p.acc);
  bevel(g,x+w-19,y+1,19,18);
  for(const dx of [13,9])rect(g,x+w-dx,y+6,3,8,p.bg);
  const label=y+sz+10;
  title(g,'FIRE THE BOOSTERS!',x,label,p.acc);
  title(g,'BOOSTERS 0/5',x+w,label,p.fg,'right');
  const pace=label+12;
  panel(g,x,pace,22,16,'#50313b','#643838');
  pictogram(g,'glass',x+11,pace+8);
  for(let i=0;i<3;i++)panel(g,x+26+i*7,pace+5,5,5,p.frame,p.ansBg);
  panel(g,x+49,pace+5,w-81,5,p.frame,p.ansBg);
  tiny(g,'PACE',x+w,pace+5,p.muted,'right');
  const qy=pace+20,qh=Math.round(h*.275);
  panel(g,x,qy,w,qh,p.frame,p.frame2,2);
  rect(g,x+3,qy+3,w-6,qh-6,p.bg);
  const side=compact?23:28;
  const font=compact?[14,16,3,17]:[17,19,3,20];
  const row=qy+6;
  ['6','+','6','=','?'].forEach((c,i)=>{
    const cx=x+Math.round(w*(.085+i*.192));
    if(i===4)bevel(g,cx-(side>>1),row,side,side,true);
    print(g,c,cx,row+Math.floor((side-font[1])/2),font,i===4?p.bg:p.fg);
  });
  const answerY=row+side+4, answerH=qy+qh-17-answerY;
  panel(g,x+6,answerY,w-12,answerH,p.frame,p.ansBg,2);
  title(g,"SPOTTED: SANTA'S SLEIGH!",x+(w>>1),qy+qh-12,p.good,'center');
  const start=qy+qh+5, gap=compact?2:3;
  const tx=i=>x+Math.round((w+gap)*i/3);
  const ty=i=>start+Math.round((h-start-8)*i/4);
  const keys=['7','8','9','4','5','6','1','2','3','erase','0','go'].map((id,i)=>{
    const a=i%3,b=Math.floor(i/3), x=tx(a),y=ty(b),kw=tx(a+1)-x-gap,kh=ty(b+1)-y-gap;
    bevel(g,x,y,kw,kh,id==='go');
    const cx=x+(kw>>1);
    if(id==='erase')pictogram(g,'erase',cx,y+(kh>>1));
    else {
      const keyFont=compact?[9,11,2,12]:[11,13,2,14];
      print(g,id.toUpperCase(),cx,y+Math.floor((kh-keyFont[1])/2),keyFont,p.bg);
    }
    return {id,x,y,kw,kh};
  });
  return {keys,answerY,answerH};
}

// The comparison toolbar uses the same framebuffer and palette as the game.
function toolbar(g,w,y,h,mode,name,budget,target) {
  const bar=h-y;
  rect(g,0,y,w,bar,p.ansBg);
  let a=2;
  for (const tab of ['Home','Launch','Mars','Timed','Story']) {
    const tw=Math.round(w*.109);
    rect(g,a,y+2,tw,bar-4,tab===name?p.go:p.bg);
    title(g,tab.toUpperCase(),a+(tw>>1),y+Math.floor((bar-7)/2),tab===name?p.bg:p.fg,'center');
    target(tab,a,y,tw,bar,tab);
    a+=tw+2;
  }
  const bw=Math.floor(w*.068);
  for(const [label,keys,selected] of [['GRID',['B','C'],mode],['COL',['64','256'],String(budget)]]) {
    a+=5;
    tiny(g,label,a,y+Math.floor((bar-5)/2),p.acc);
    a+=label.length*4+3;
    for(const k of keys) {
      rect(g,a,y+2,bw,bar-4,k===selected?p.good:p.bg);
      title(g,k,a+(bw>>1),y+Math.floor((bar-7)/2),k===selected?p.bg:p.fg,'center');
      target(k,a,y,bw,bar,k);
      a+=bw+2;
    }
  }
}

let entry='',feedback='',clean=false;
export function launchInput(id) {
  if(id==='toggle')clean=!clean;
  else if(id==='go') { feedback=entry==='12'?'CORRECT!':'TRY AGAIN'; entry=''; }
  else {
    feedback='';
    if(id==='erase')entry=entry.slice(0,-1);
    else if(entry.length<2)entry+=id;
  }
}

export function renderLaunch(g,mode,name,budget,target) {
  const {width:w,height:rows}=g.canvas, compact=mode==='B', home=name==='Home';
  const h=rows-(clean?0:compact?17:21);
  const field=Math.floor(w/2), x=field+(compact?8:10), width=w-x-(compact?6:7);
  const id=[name,w,h,budget,clean].join('/');
  if(!frames.has(id)) {
    const layer=makeCanvas(w,rows), c=layer.getContext('2d');
    c.imageSmoothingEnabled=false;
    rect(c,0,0,w,rows,p.bg);
    pad(c,field,h,home);
    rect(c,field,0,2,h,p.frame);
    const controls=home?chooser(c,x,width,h,compact):question(c,x,width,h,compact);
    const tabs=[];
    if(!clean)toolbar(c,w,h,rows,mode,name,budget,(...args)=>tabs.push(args));
    // Reserve two inks for live answers, including changes while the frame is cached.
    limitColours(c,home?budget:budget-2);
    frames.set(id,{layer,tabs,controls});
  }
  const {layer,tabs,controls}=frames.get(id);
  g.drawImage(layer,0,0);
  for(const args of tabs)target(...args);
  target('toggle',0,0,field,h,clean?'Show comparison controls':'Hide comparison controls');
  if(home) {
    target('start',controls.x,controls.y,controls.w,controls.h,'Launch mission');
    return 'Home. Choose your mission. Guest. Laika. Launch!';
  }
  for(const {id,x,y,kw,kh} of controls.keys)target(id,x,y,kw,kh,id==='erase'?'Delete':id);
  const text=feedback||entry;
  if(text) {
    const font=compact?[8,9,2,11]:[10,12,2,13];
    print(g,text,x+(width>>1),controls.answerY+Math.floor((controls.answerH-font[1])/2),font,
      feedback==='TRY AGAIN'?p.acc:p.fg);
  }
  return 'Launch. T minus 46. Fire the boosters! 6 + 6 = '+(text||'?');
}
