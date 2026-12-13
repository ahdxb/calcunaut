// Pixel strokes, snapped to each strike before rasterization. X runs from 0 to 6,
// Y from 0 to 8 with a two-unit descender. A space starts another stroke.
const paths = {
  A:'080220406268 0565', B:'08005061635404 5465675808', C:'6150100107185867',
  D:'08004062664808', E:'60000868 0454', F:'600008 0454',
  G:'61501001071858676434', H:'0008 0464 6068', I:'1050 3038 1858',
  J:'106066481807', K:'0008 6005 2368', L:'000868',
  M:'0800346068', N:'08006860', O:'100107185867615010', P:'08005061635404',
  Q:'100107184866615010 4568', R:'08005061635404 3468', S:'60100103145465675808',
  T:'0060 3038', U:'000718586760', V:'00042838486460', W:'00071834586760',
  X:'0068 6008', Y:'0002346260 3438', Z:'00600868',
  '0':'200206284866624020 0662', '1':'023038 0868', '2':'01105061630868',
  '3':'006033536467581807', '4':'4840 400565', '5':'600003536467581807',
  '6':'50200207185867655404', '7':'00606128', '8':'14030110506163541405071858676554',
  '9':'1848666150100103145463', '+':'3137 0464', '-':'0464', '=':'0262 0666',
  '?':'01105061633536 38', '!':'3035 38', '.':'38', ',':'372a', '"':'1012 5052',
  '/':'6008', '<':'510457', '>':'116417', ' ':'',
  a:'13536468 65150607185867', b:'0008 04135364675808', c:'631304071868',
  d:'6068 6353130407185867', e:'681807041353646505', f:'60503238 1353',
  g:'6353130406175766684a1a 6366', h:'0008 0513536468', i:'133338 30 1858',
  j:'2353583a1a 50', k:'0008 6307 3568', l:'103038 1858',
  m:'0803 0413233438 3443536468', n:'0803 0513536468', o:'130407185867645313',
  p:'0a03 05135364675818', q:'636a 6353130407185867', r:'0803 05135364',
  s:'6313041556675808', t:'2127385867 0353', u:'030718586663 6668', v:'0305386563',
  w:'03071836586763', x:'0368 6308', y:'030618586663 66684a1a', z:'03630868',
};

// Keep the stroke joins at exact pixel coordinates, even on the coarsest grid.
const cache = new Map();
function glyph(c, width, height, weight) {
  const key = [c,width,height,weight].join('/');
  if (cache.has(key)) return cache.get(key);
  const points = [];
  for (const path of (paths[c] ?? paths['?']).split(' ')) {
    let x, y;
    for (let i=0; i<path.length; i+=2) {
      const u = Math.round(Number(path[i]) * (width-weight)/6);
      const v = Math.round(parseInt(path[i+1],16) * (height-weight)/8);
      if (!i) { x=u; y=v; points.push([x,y]); continue; }
      const n = Math.max(Math.abs(u-x),Math.abs(v-y));
      for (let j=1;j<=n;j++) points.push([Math.round(x+(u-x)*j/n), Math.round(y+(v-y)*j/n)]);
      x=u; y=v;
    }
  }
  cache.set(key,points);
  return points;
}

export function print(g, text, x, y, strike, color, align='center') {
  const [width,height,weight,advance] = strike;
  const size = (text.length-1)*advance+width;
  let pen = Math.round(x-(align==='right' ? size : align==='center' ? size/2 : 0));
  g.fillStyle=color;
  for (const c of text) {
    for (const [dx,dy] of glyph(c,width,height,weight)) g.fillRect(pen+dx,y+dy,weight,weight);
    pen+=advance;
  }
}
