// Stick-figure rig and poses shared by the Log icons and the Library (ported from Training Log v10).
// @ts-nocheck
export const RIG = (() => {

// Stick-figure rig: absolute segment angles (deg, SVG coords: 0 = right, 90 = down).
const RIG_L = {torso:50, neck:5, head:9, ua:29, fa:27, th:43, sh:41, ft:13};
const GROUND = 186;
function rv(a, len){ const r = a*Math.PI/180; return [Math.cos(r)*len, Math.sin(r)*len]; }
function add(p, v){ return [p[0]+v[0], p[1]+v[1]]; }
function sub(p, v){ return [p[0]-v[0], p[1]-v[1]]; }
function ik(root, target, l1, l2, bend){
  const dx = target[0]-root[0], dy = target[1]-root[1];
  let d = Math.hypot(dx,dy); d = Math.min(d, l1+l2-0.01);
  const a = Math.atan2(dy,dx);
  const cosB = (l1*l1 + d*d - l2*l2)/(2*l1*d);
  const b = Math.acos(Math.max(-1,Math.min(1,cosB)));
  const ang = a + bend*b;
  return [root[0]+Math.cos(ang)*l1, root[1]+Math.sin(ang)*l1];
}
function lerp(a,b,t){ return a+(b-a)*t; }
function lerpPose(A,B,t){
  const o = {};
  for (const k in A){
    const va = A[k], vb = B[k] ?? va;
    if (typeof va === "number") o[k] = lerp(va, vb, t);
    else if (Array.isArray(va)) o[k] = va.map((x,i)=>lerp(x, vb[i], t));
    else o[k] = va;
  }
  return o;
}
function solve(p){
  const L = RIG_L; const J = {};
  if (p.mode === "top") return p;
  let hip;
  if (p.ankle){ hip = sub(sub(p.ankle, rv(p.sh,L.sh)), rv(p.th,L.th)); }
  else if (p.toe){ const ankle = sub(p.toe, rv(p.ft,L.ft)); hip = sub(sub(ankle, rv(p.sh,L.sh)), rv(p.th,L.th)); }
  else if (p.hand){ const sh = sub(sub(p.hand, rv(p.fa,L.fa)), rv(p.ua,L.ua)); hip = sub(sh, rv(p.torso,L.torso)); }
  else if (p.knee){ hip = sub(p.knee, rv(p.th,L.th)); }
  else hip = p.hip;
  J.hip = hip;
  J.shoulder = add(hip, rv(p.torso,L.torso));
  J.head = add(J.shoulder, rv(p.torso, L.neck+L.head));
  J.elbow = add(J.shoulder, rv(p.ua,L.ua));
  J.hand = add(J.elbow, rv(p.fa,L.fa));
  J.knee = add(hip, rv(p.th,L.th));
  J.ankle = add(J.knee, rv(p.sh,L.sh));
  J.toe = add(J.ankle, rv(p.ft ?? 0, L.ft));
  if (p.ua2 != null){ J.elbow2 = add(J.shoulder, rv(p.ua2,L.ua)); J.hand2 = add(J.elbow2, rv(p.fa2,L.fa)); }
  if (p.ik2){ J.ankle2 = p.ik2; J.knee2 = ik(hip, p.ik2, L.th, L.sh, p.ik2bend ?? 1); J.toe2 = add(J.ankle2, rv(p.ft2 ?? 0, L.ft)); }
  else if (p.th2 != null){ J.knee2 = add(hip, rv(p.th2,L.th)); J.ankle2 = add(J.knee2, rv(p.sh2,L.sh)); J.toe2 = add(J.ankle2, rv(p.ft2 ?? 0, L.ft)); }
  return J;
}
const f1 = n => Math.round(n*10)/10;
const P = p => f1(p[0])+" "+f1(p[1]);
function seg(a,b,cls){ return `<line class="${cls}" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"/>`; }
function drawProps(props, J, layer){
  let s = "";
  (props||[]).forEach(pr => {
    if ((pr.layer||"back") !== layer) return;
    const at = pr.at ? (Array.isArray(pr.at) ? pr.at : J[pr.at]) : null;
    if (pr.t === "rect") s += `<rect class="eqf" x="${pr.x}" y="${pr.y}" width="${pr.w}" height="${pr.h}" rx="${pr.r ?? 2}"/>`;
    else if (pr.t === "line") s += `<line class="eq" x1="${pr.x1}" y1="${pr.y1}" x2="${pr.x2}" y2="${pr.y2}" stroke-width="${pr.w ?? 3}"/>`;
    else if (pr.t === "poly") s += `<polyline class="eq" points="${pr.pts}" stroke-width="${pr.w ?? 3}" fill="none"/>`;
    else if (pr.t === "plate" && at) s += `<circle class="eqp" cx="${f1(at[0]+(pr.dx||0))}" cy="${f1(at[1]+(pr.dy||0))}" r="${pr.r ?? 12}"/>`;
    else if (pr.t === "pad" && at) s += `<circle class="eqf" cx="${f1(at[0]+(pr.dx||0))}" cy="${f1(at[1]+(pr.dy||0))}" r="${pr.r ?? 5}"/>`;
    else if (pr.t === "db" && at){
      const ang = (pr.rot != null) ? pr.rot : 0;
      s += `<g transform="translate(${f1(at[0])} ${f1(at[1])}) rotate(${f1(ang)})"><rect class="eqd" x="-9" y="-1.5" width="18" height="3" rx="1.5"/><rect class="eqd" x="-12" y="-5" width="5" height="10" rx="1.5"/><rect class="eqd" x="7" y="-5" width="5" height="10" rx="1.5"/></g>`;
    }
    else if (pr.t === "cable"){
      const to = J[pr.to]; if (!to) return;
      s += `<line class="eq" x1="${pr.from[0]}" y1="${pr.from[1]}" x2="${f1(to[0])}" y2="${f1(to[1])}" stroke-width="1.5"/><circle class="eqp" cx="${pr.from[0]}" cy="${pr.from[1]}" r="4"/>`;
    }
  });
  return s;
}
function renderFigure(ex, t){
  const p = lerpPose(ex.A, ex.B, t);
  const hl = new Set(ex.hl||[]);
  const c = k => hl.has(k) ? "hl" : "bd";
  if (p.mode === "top") return renderTop(ex, p, hl);
  const J = solve(p);
  let s = `<line class="gr" x1="6" y1="${GROUND}" x2="194" y2="${GROUND}"/>`;
  s += drawProps(ex.props, J, "back");
  // far limbs (behind)
  if (J.knee2){ s += seg(J.hip,J.knee2,"far")+seg(J.knee2,J.ankle2,"far")+seg(J.ankle2,J.toe2,"far"); }
  if (J.elbow2){ s += seg(J.shoulder,J.elbow2,"far")+seg(J.elbow2,J.hand2,"far"); }
  s += drawProps(ex.props, J, "mid");
  s += seg(J.hip,J.knee,c("th")) + seg(J.knee,J.ankle,c("sh")) + seg(J.ankle,J.toe,c("sh")==="hl"?"hl":"bd");
  s += seg(J.hip,J.shoulder,c("torso"));
  s += `<circle class="hd" cx="${f1(J.head[0])}" cy="${f1(J.head[1])}" r="${RIG_L.head}"/>`;
  s += seg(J.shoulder,J.elbow,c("ua")) + seg(J.elbow,J.hand,c("fa"));
  s += drawProps(ex.props, J, "front");
  return s;
}
function renderTop(ex, p, hl){
  const cx = 100, cy = 116, hw = 22, len = 56*(p.reach ?? 1);
  let s = "";
  s += drawProps(ex.props, {}, "back");
  const armCls = hl.has("ua") ? "hl" : "bd";
  const R = [cx+hw, cy], Lf = [cx-hw, cy];
  const dR = (-90 + p.a), dL = (-90 - p.a);
  const bend = p.bend ?? 0;
  const eR = add(R, rv(dR - bend, len*0.52)), hR = add(eR, rv(dR + bend, len*0.48));
  const eL = add(Lf, rv(dL + bend, len*0.52)), hL = add(eL, rv(dL - bend, len*0.48));
  const J = {handR:hR, handL:hL, hands:[(hR[0]+hL[0])/2,(hR[1]+hL[1])/2]};
  s += `<line class="${hl.has("torso")?"hl":"bd"}" x1="${Lf[0]}" y1="${cy}" x2="${R[0]}" y2="${cy}"/>`;
  s += seg(R,eR,armCls)+seg(eR,hR,armCls)+seg(Lf,eL,armCls)+seg(eL,hL,armCls);
  s += `<circle class="hd" cx="${cx}" cy="${cy}" r="11"/>`;
  s += drawProps(ex.props, J, "front");
  return s;
}


const POSES = {
"barbell-back-squat": {hl:["th"], ecc:"AB", c:1.0, e:2.2, hA:0.5, hB:0.2,
  A:{ankle:[96,182], ft:0, torso:-88, th:92, sh:88, ua:150, fa:-55},
  B:{ankle:[96,182], ft:0, torso:-52, th:12, sh:112, ua:150, fa:-55},
  props:[{t:"plate", at:"hand", r:13, layer:"front"}]},
"pull-up": {hl:["torso","ua"], ecc:"BA", c:1.0, e:2.4, hA:0.6, hB:0.3,
  A:{hand:[100,20], torso:-90, ua:-90, fa:-90, th:60, sh:150, ft:70},
  B:{hand:[100,20], torso:-86, ua:75, fa:-85, th:62, sh:150, ft:70},
  props:[{t:"line", x1:55, y1:20, x2:145, y2:20, w:3},{t:"plate", at:"hip", r:7, dy:12, layer:"front"}]},
"smith-incline-press": {hl:["torso","ua"], ecc:"BA", c:1.0, e:2.5, hA:0.3, hB:0.3,
  A:{hip:[112,140], torso:-150, ua:100, fa:-90, th:-5, sh:90, ft:0},
  B:{hip:[112,140], torso:-150, ua:-95, fa:-88, th:-5, sh:90, ft:0},
  props:[{t:"line", x1:62, y1:24, x2:62, y2:186, w:2},{t:"poly", pts:"124,149 52,108", w:6},{t:"line", x1:104, y1:149, x2:134, y2:149, w:6},{t:"line", x1:118, y1:149, x2:118, y2:186, w:3},{t:"plate", at:"hand", r:12, layer:"front"}]},
"seated-leg-curl": {hl:["th"], ecc:"BA", c:1.0, e:3.0, hA:0.4, hB:0.3,
  A:{hip:[78,120], torso:-96, th:0, sh:28, ft:-62, ua:78, fa:12},
  B:{hip:[78,120], torso:-96, th:0, sh:118, ft:28, ua:78, fa:12},
  props:[{t:"line", x1:60, y1:128, x2:122, y2:128, w:6},{t:"line", x1:66, y1:128, x2:60, y2:66, w:6},{t:"line", x1:90, y1:128, x2:90, y2:186, w:3},{t:"rect", x:96, y:108, w:22, h:6},{t:"pad", at:"ankle", r:5, layer:"front"}]},
"cable-lateral-raise": {hl:["ua"], ecc:"BA", c:1.0, e:2.2, hA:0.3, hB:0.2, view:"Vista frontal",
  A:{ankle:[108,182], ft:10, torso:-90, th:94, sh:90, ua:80, fa:82, ua2:100, fa2:96, ik2:[88,182], ft2:170, ik2bend:-1},
  B:{ankle:[108,182], ft:10, torso:-90, th:94, sh:90, ua:-6, fa:-10, ua2:100, fa2:96, ik2:[88,182], ft2:170, ik2bend:-1},
  props:[{t:"cable", from:[40,178], to:"hand"}]},
"dumbbell-overhead-triceps-extension": {hl:["ua"], ecc:"BA", c:1.0, e:2.5, hA:0.5, hB:0.2,
  A:{hip:[96,140], torso:-90, th:0, sh:90, ft:0, ua:-78, fa:128},
  B:{hip:[96,140], torso:-90, th:0, sh:90, ft:0, ua:-78, fa:-84},
  props:[{t:"line", x1:70, y1:147, x2:130, y2:147, w:6},{t:"line", x1:100, y1:147, x2:100, y2:186, w:3},{t:"db", at:"hand", layer:"front"}]},
"bayesian-cable-curl": {hl:["ua"], ecc:"BA", c:1.0, e:2.5, hA:0.4, hB:0.3,
  A:{hip:[104,140], torso:-92, th:0, sh:90, ft:0, ua:112, fa:116},
  B:{hip:[104,140], torso:-92, th:0, sh:90, ft:0, ua:112, fa:-62},
  props:[{t:"line", x1:84, y1:147, x2:130, y2:147, w:6},{t:"line", x1:90, y1:147, x2:86, y2:86, w:6},{t:"line", x1:108, y1:147, x2:108, y2:186, w:3},{t:"cable", from:[22,128], to:"hand"}]},
"standing-calf-raise": {hl:["sh"], ecc:"BA", c:0.8, e:2.0, hA:2.0, hB:0.4,
  A:{toe:[116,170], ft:-24, torso:-90, th:90, sh:90, ua:112, fa:-62},
  B:{toe:[116,170], ft:38, torso:-90, th:90, sh:90, ua:112, fa:-62},
  props:[{t:"rect", x:108, y:170, w:40, h:16},{t:"pad", at:"shoulder", r:5, layer:"front"}]},
"cable-crunch": {hl:["torso"], ecc:"BA", c:1.0, e:2.0, hA:0.3, hB:0.5,
  A:{knee:[108,180], th:78, sh:180, ft:150, torso:-78, ua:-28, fa:172},
  B:{knee:[108,180], th:78, sh:180, ft:150, torso:-18, ua:40, fa:-160},
  props:[{t:"cable", from:[150,12], to:"hand"}]},
"romanian-deadlift": {hl:["th"], ecc:"AB", c:1.0, e:2.5, hA:0.4, hB:0.3,
  A:{ankle:[100,182], ft:0, torso:-90, th:90, sh:90, ua:90, fa:90},
  B:{ankle:[100,182], ft:0, torso:-30, th:55, sh:95, ua:105, fa:100},
  props:[{t:"plate", at:"hand", r:12, layer:"front"}]},
"seated-overhead-press": {hl:["ua"], ecc:"BA", c:1.0, e:2.2, hA:0.3, hB:0.3,
  A:{hip:[100,134], torso:-90, th:-4, sh:90, ft:0, ua:55, fa:-82},
  B:{hip:[100,134], torso:-90, th:-4, sh:90, ft:0, ua:-88, fa:-90},
  props:[{t:"line", x1:92, y1:140, x2:92, y2:70, w:6},{t:"line", x1:88, y1:141, x2:132, y2:141, w:6},{t:"line", x1:108, y1:141, x2:108, y2:186, w:3},{t:"plate", at:"hand", r:12, layer:"front"}]},
"chest-supported-t-bar-row": {hl:["torso","ua"], ecc:"BA", c:1.0, e:2.2, hA:0.3, hB:1.0,
  A:{ankle:[60,182], ft:0, torso:-35, th:110, sh:95, ua:90, fa:90},
  B:{ankle:[60,182], ft:0, torso:-35, th:110, sh:95, ua:170, fa:95},
  props:[{t:"line", x1:97, y1:101, x2:119, y2:86, w:6},{t:"line", x1:112, y1:90, x2:112, y2:186, w:3},{t:"plate", at:"hand", r:12, layer:"front"}]},
"bulgarian-split-squat": {hl:["th"], ecc:"AB", c:1.0, e:2.2, hA:0.4, hB:0.2,
  A:{ankle:[126,182], ft:0, torso:-85, th:95, sh:90, ua:92, fa:90, ik2:[76,140], ft2:190, ik2bend:-1},
  B:{ankle:[126,182], ft:0, torso:-72, th:18, sh:100, ua:92, fa:90, ik2:[76,140], ft2:190, ik2bend:-1},
  props:[{t:"rect", x:46, y:144, w:40, h:8},{t:"line", x1:66, y1:152, x2:66, y2:186, w:3},{t:"db", at:"hand", rot:90, layer:"front"}]},
"dips": {hl:["ua","torso"], ecc:"AB", c:1.0, e:2.2, hA:0.4, hB:0.2,
  A:{hand:[110,104], torso:-74, ua:88, fa:92, th:100, sh:150, ft:60},
  B:{hand:[110,104], torso:-64, ua:168, fa:72, th:100, sh:150, ft:60},
  props:[{t:"line", x1:92, y1:106, x2:150, y2:106, w:4},{t:"line", x1:140, y1:106, x2:140, y2:186, w:3}]},
"single-arm-lat-pulldown": {hl:["torso","ua"], ecc:"BA", c:1.0, e:2.5, hA:0.4, hB:0.3,
  A:{hip:[96,142], torso:-98, th:0, sh:90, ft:0, ua:-92, fa:-92},
  B:{hip:[96,142], torso:-98, th:0, sh:90, ft:0, ua:104, fa:-72},
  props:[{t:"cable", from:[98,8], to:"hand"},{t:"line", x1:80, y1:149, x2:124, y2:149, w:6},{t:"line", x1:100, y1:149, x2:100, y2:186, w:3},{t:"rect", x:114, y:128, w:18, h:6}]},
"leg-extension": {hl:["th"], ecc:"BA", c:1.0, e:2.5, hA:0.3, hB:0.5,
  A:{hip:[78,122], torso:-100, th:0, sh:98, ft:8, ua:92, fa:22},
  B:{hip:[78,122], torso:-100, th:0, sh:-6, ft:-96, ua:92, fa:22},
  props:[{t:"line", x1:60, y1:130, x2:122, y2:130, w:6},{t:"line", x1:64, y1:130, x2:54, y2:68, w:6},{t:"line", x1:90, y1:130, x2:90, y2:186, w:3},{t:"pad", at:"ankle", r:5, dx:4, dy:3, layer:"front"}]},
"dumbbell-preacher-curl": {hl:["ua"], ecc:"BA", c:1.0, e:3.0, hA:0.3, hB:0.3,
  A:{hip:[68,142], torso:-70, th:4, sh:90, ft:0, ua:40, fa:56},
  B:{hip:[68,142], torso:-70, th:4, sh:90, ft:0, ua:40, fa:-72},
  props:[{t:"line", x1:86, y1:104, x2:116, y2:129, w:6},{t:"line", x1:112, y1:128, x2:112, y2:186, w:3},{t:"line", x1:54, y1:148, x2:90, y2:148, w:6},{t:"line", x1:72, y1:148, x2:72, y2:186, w:3},{t:"db", at:"hand", layer:"front"}]},
"reverse-pec-deck": {hl:["ua"], ecc:"BA", c:1.0, e:2.2, hA:0.3, hB:0.5, view:"Vista superior",
  A:{mode:"top", a:-16, bend:8, reach:1},
  B:{mode:"top", a:96, bend:8, reach:1},
  props:[{t:"rect", x:82, y:92, w:36, h:6}]},
"pallof-press": {hl:["torso"], ecc:"BA", c:1.0, e:1.2, hA:0.4, hB:2.0, view:"Vista superior", labels:["Empuje","Pausa anti-rotación","Retorno","Pausa"],
  A:{mode:"top", a:-20, bend:0, reach:0.42},
  B:{mode:"top", a:-20, bend:0, reach:1},
  props:[{t:"cable", from:[188,86], to:"hands", layer:"front"}]},
"reverse-crunch": {hl:["torso"], ecc:"BA", c:1.2, e:2.0, hA:0.3, hB:0.4,
  A:{hip:[116,172], torso:180, th:-60, sh:40, ft:-40, ua:6, fa:2},
  B:{hip:[116,166], torso:174, th:-125, sh:-35, ft:-80, ua:10, fa:2},
  props:[{t:"rect", x:20, y:180, w:170, h:6}]},
"hammer-grip-curl": {hl:["ua","fa"], ecc:"BA", c:1.0, e:2.5, hA:0.3, hB:0.3,
  A:{ankle:[100,182], ft:0, torso:-90, th:90, sh:90, ua:84, fa:88},
  B:{ankle:[100,182], ft:0, torso:-90, th:90, sh:90, ua:84, fa:-58},
  props:[{t:"db", at:"hand", rot:90, layer:"front"}]},
"pec-deck": {hl:["torso","ua"], ecc:"BA", c:1.0, e:2.5, hA:0.5, hB:0.4, view:"Vista superior",
  A:{mode:"top", a:98, bend:10, reach:1},
  B:{mode:"top", a:-17, bend:10, reach:1},
  props:[{t:"rect", x:78, y:124, w:44, h:6}]}
};



  // Pull-ups: the weighted Monday variant keeps the plate at the hip, the bodyweight Friday variant drops it.
  POSES["barbell-preacher-curl"] = {...POSES["dumbbell-preacher-curl"], props: POSES["dumbbell-preacher-curl"].props.map(p => p.t==="db" ? {t:"plate", at:"hand", r:10, layer:"front"} : p)};
  // Machine curl: seated, upper arm on the pad, handle on a lever that pivots at the elbow.
  POSES["machine-biceps-curl"] = {hl:["ua"], ecc:"BA", c:1.0, e:3.0, hA:0.3, hB:0.3,
    A:{hip:[72,142], torso:-80, th:2, sh:90, ft:0, ua:38, fa:48},
    B:{hip:[72,142], torso:-80, th:2, sh:90, ft:0, ua:38, fa:-76},
    props:[{t:"line", x1:90, y1:104, x2:118, y2:126, w:6},{t:"line", x1:122, y1:60, x2:122, y2:186, w:4},{t:"line", x1:58, y1:149, x2:96, y2:149, w:6},{t:"line", x1:76, y1:149, x2:76, y2:186, w:3},{t:"cable", from:[122,124], to:"hand"},{t:"pad", at:"hand", r:5, layer:"front"}]};
  POSES["weighted-pull-up"] = POSES["pull-up"];
  POSES["pull-up"] = {...POSES["pull-up"], props: POSES["pull-up"].props.filter(p => p.t!=="plate")};
  return {renderFigure, POSES};
})();
const GR_RE = /<line class="gr"[^>]*\/>/;
const ICON_VB = {};
const easeC = x => 0.5 - 0.5*Math.cos(Math.PI*x);
function poseAt(p, time){
  const conc = p.ecc==="BA";
  const ph = [[0,1,conc?p.c:p.e],[1,1,p.hB],[1,0,conc?p.e:p.c],[0,0,p.hA]];
  const total = ph.reduce((a,x)=>a+x[2],0); let t = time % total;
  for (const [a,b,d] of ph){ if (t <= d){ const k = d ? t/d : 1; return a + (b-a)*easeC(k); } t -= d; }
  return 0;
}
// Square viewBox around everything the figure touches across its range of motion, so each icon fills its tile.
function iconVB(key, motion){
  const ck = key + (motion ? ":m" : "");
  if (ICON_VB[ck]) return ICON_VB[ck];
  const p = RIG.POSES[key]; let x0=1e9, y0=1e9, x1=-1e9, y1=-1e9;
  const pt = (x,y,r=0) => { x0=Math.min(x0,x-r); y0=Math.min(y0,y-r); x1=Math.max(x1,x+r); y1=Math.max(y1,y+r); };
  (motion ? [0,0.25,0.5,0.75,1] : [1]).forEach(t => {
    const s = RIG.renderFigure(p,t).replace(GR_RE,"");
    for (const m of s.matchAll(/x1="(-?[\d.]+)" y1="(-?[\d.]+)" x2="(-?[\d.]+)" y2="(-?[\d.]+)"/g)){ pt(+m[1],+m[2],3); pt(+m[3],+m[4],3); }
    for (const m of s.matchAll(/cx="(-?[\d.]+)" cy="(-?[\d.]+)" r="([\d.]+)"/g)) pt(+m[1],+m[2],+m[3]+2);
    for (const m of s.matchAll(/<rect class="eqf" x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)){ pt(+m[1],+m[2]); pt(+m[1]+ +m[3], +m[2]+ +m[4]); }
    for (const m of s.matchAll(/translate\((-?[\d.]+) (-?[\d.]+)\)/g)) pt(+m[1],+m[2],12);
  });
  const size = Math.max(x1-x0, y1-y0, 60) + 12, cx = (x0+x1)/2, cy = (y0+y1)/2;
  return ICON_VB[ck] = `${(cx-size/2).toFixed(1)} ${(cy-size/2).toFixed(1)} ${size.toFixed(1)} ${size.toFixed(1)}`;
}

export { iconVB, poseAt, GR_RE };
