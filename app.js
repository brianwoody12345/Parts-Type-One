
let ACtx, soundOn=true;
function ensureAC(){ if(!ACtx){ ACtx = new (window.AudioContext||window.webkitAudioContext)(); } }
function tone(freq=660, dur=0.12, type='triangle', vol=0.06){
  ensureAC(); const t=ACtx.currentTime; const o=ACtx.createOscillator(); const g=ACtx.createGain();
  o.type=type; o.frequency.value=freq; g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g).connect(ACtx.destination); o.start(t); o.stop(t+dur);
}
function correctSfx(){ if(!soundOn) return; tone(740,0.08,'triangle',0.07); setTimeout(()=>tone(880,0.07,'triangle',0.06),80); }
function wrongSfx(){ if(!soundOn) return; tone(220,0.14,'square',0.05); setTimeout(()=>tone(180,0.12,'square',0.04),90); }

function texPoly(s){ return s.replace(/sin x/g,'\\sin x').replace(/cos x/g,'\\cos x').replace(/−/g,'-'); }
function texExp(a){ return (a===1)?'e^{x}':(a===-1?'e^{-x}':`e^{${a}x}`); }
function texFrac(n,d){ return `\\tfrac{${n}}{${d}}`; }
function buildExpIntegrals(a,c){ const out=[]; for(let k=1;k<=c;k++){ const den=Math.abs(a)**k; const sign=(a<0 && k%2===1)?'-':''; const coeff=(den===1)?`${sign}`:`${sign}${texFrac(1,den)}`; out.push(`${coeff}${texExp(a)}`);} return out; }
function trigChainTex(start,count){ const sin=['\\sin x','-\\cos x','-\\sin x','\\cos x','\\sin x']; const cos=['\\cos x','\\sin x','-\\cos x','-\\sin x','\\cos x']; return (start==='sin'?sin:cos).slice(1,count+1); }
function renderMath(){ if(window.MathJax&&MathJax.typesetPromise){ MathJax.typesetPromise(); }}

function derivChainU(expr){ expr=expr.replace(/\s+/g,''); if(expr==="x") return ["x","1","0"]; if(expr==="x^2+1") return ["x^2+1","2x","2","0"];
  const m=expr.match(/^x\^(\d+)$/); if(m){ const n=parseInt(m[1],10), out=[]; for(let k=0;k<=n;k++){ const deg=n-k; if(deg<0) break;
    if(deg===0){ let c=1; for(let j=2;j<=n;j++) c*=j; out.push(`${c}`); out.push("0"); break; }
    else if(deg===1){ let c=1; for(let j=deg+1;j<=n;j++) c*=j; out.push(`${c}x`); }
    else { let c=1; for(let j=deg+1;j<=n;j++) c*=j; out.push(`${c}x^${deg}`); } } return out; } return [expr,"?","0"];}
function signsForDegree(n){ const a=[]; for(let i=0;i<=n;i++) a.push((i%2===0)?'+':'−'); return a; }

function buildProblem(exprU,rhs){ const u=derivChainU(exprU); const end=u.indexOf("0"); const termCount=(end>0)?end:Math.max(1,u.length-1); const signs=signsForDegree(termCount-1);
  let dv0,V; if(rhs.kind==='exp'){ dv0=texExp(rhs.a); V=buildExpIntegrals(rhs.a,termCount); } else if(rhs.kind==='sin'){ dv0='\\sin x'; V=trigChainTex('sin',termCount);} else { dv0='\\cos x'; V=trigChainTex('cos',termCount); }
  const terms=[]; for(let k=0;k<termCount;k++){ const s=(signs[k]==='−')?'-':'+'; terms.push(`${s}\\,(${texPoly(u[k])})\\,(${V[k]})`); }
  const rhsTex=(rhs.kind==='exp')?texExp(rhs.a):(rhs.kind==='sin'?'\\sin x':'\\cos x');
  const lhs = `\\( \\int ${texPoly(exprU)}\\, ${rhsTex}\\, dx \\)`; const prompt = `\\( u=${texPoly(exprU)},\\; dv=${rhsTex}\\,dx \\)`;
  return { lhs, prompt, signs, u:u.map(texPoly), dv0, V, terms };
}

const problems=[
  buildProblem('x^3',{kind:'exp',a:2}), buildProblem('x^3',{kind:'exp',a:1}),
  buildProblem('x^2',{kind:'cos'}), buildProblem('x^2',{kind:'sin'}),
  buildProblem('x^4',{kind:'sin'}), buildProblem('x^2+1',{kind:'exp',a:-1}),
  buildProblem('x^5',{kind:'exp',a:1}), buildProblem('x^5',{kind:'sin'}),
  buildProblem('x^3',{kind:'cos'}), buildProblem('x^3',{kind:'sin'}),
  buildProblem('x',{kind:'exp',a:3}), buildProblem('x^2',{kind:'exp',a:-2}),
];

let idx=0, dragging=null;
const pindex=document.getElementById('pindex'), ptotal=document.getElementById('ptotal');
const integralEl=document.getElementById('integral'), promptEl=document.getElementById('prompt'), lhsEl=document.getElementById('lhs');
const sCol=document.getElementById('sCol'), uCol=document.getElementById('uCol'), vCol=document.getElementById('vCol');
const termSlots=document.getElementById('termSlots'), pool=document.getElementById('pool'), statusEl=document.getElementById('status');
const diagonalsBox=document.getElementById('diagonals'), diagList=document.getElementById('diagList');
const card=document.getElementById('gridCard'), arrowLayer=document.getElementById('arrowLayer'), showArrows=document.getElementById('showArrows'), soundToggle=document.getElementById('soundToggle');

document.getElementById('prev').onclick=()=>{ idx=(idx-1+problems.length)%problems.length; load(); };
document.getElementById('next').onclick=()=>{ idx=(idx+1)%problems.length; load(); };
document.getElementById('reset').onclick=()=> load();
showArrows.onchange=()=>drawArrows();
soundToggle.onchange=()=>{ soundOn=soundToggle.checked; if(soundOn) ensureAC(); };
window.addEventListener('resize', ()=>{ drawArrows(); drawLPaths(false); });

function el(tag,cls){ const e=document.createElement(tag); if(cls) e.className=cls; return e; }
function slot(expect,id){ const s=el('div','slot'); s.dataset.expect=expect; if(id) s.id=id; s.ondragover=e=>e.preventDefault(); s.ondrop=onDrop; return s; }
function mjSpan(tex){ const sp=document.createElement('span'); sp.className='mj'; sp.innerHTML = `\\(${tex}\\)`; return sp; }

function load(){
  const P=problems[idx];
  pindex.textContent=idx+1; ptotal.textContent=problems.length;
  integralEl.innerHTML=P.lhs; lhsEl.innerHTML=P.lhs; promptEl.innerHTML=P.prompt;
  [sCol,uCol,vCol,termSlots,pool].forEach(n=>n.innerHTML=''); statusEl.textContent='Fill the three columns from the pool (left to right).';

  P.signs.forEach((_,i)=>sCol.appendChild(slot('s:'+i,`s${i}`)));
  P.u.forEach((_,i)=>uCol.appendChild(slot('u:'+i,`u${i}`)));
  vCol.appendChild(slot('v:0','v0')); P.V.forEach((_,i)=>vCol.appendChild(slot('v:'+(i+1),`v${i+1}`)));
  P.terms.forEach((_,i)=>{ const ts=slot('t:'+i); ts.style.minWidth='220px'; termSlots.appendChild(ts); });

  const chips=[]; P.signs.forEach((txt,i)=>chips.push({k:'s:'+i, tex:(txt==='−')?'-':'+'}));
  P.u.forEach((tex,i)=>chips.push({k:'u:'+i, tex}));
  chips.push({k:'v:0', tex:P.dv0});
  P.V.forEach((tex,i)=>chips.push({k:'v:'+(i+1), tex}));
  P.terms.forEach((tex,i)=>chips.push({k:'t:'+i, tex}));

  for(let i=chips.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [chips[i],chips[j]]=[chips[j],chips[i]]; }
  chips.forEach(c=>{ const chip=el('div','chip'); chip.dataset.key=c.k; chip.dataset.tex=c.tex; if(c.k.startsWith('s:')){ chip.dataset.sign=(c.tex==='-'?'-':'+'); } chip.draggable=true; chip.appendChild(mjSpan(c.tex));
    chip.ondragstart=e=>{ dragging=chip; e.dataTransfer.setData('text/plain','chip'); }; pool.appendChild(chip); });

  setupArrowLayer(); drawArrows(); drawLPaths(false);
  diagonalsBox.style.display='none'; diagList.innerHTML=''; renderMath();
}


function onDrop(e){
  e.preventDefault(); if(!dragging) return;
  const target=e.currentTarget; if(target.firstChild){ flash(target,false); wrongSfx(); return; }
  if(dragging.classList.contains('locked')) return;
  const need=target.dataset.expect; const [kind,iStr]=need.split(':');
  const got=dragging.dataset.key; const P=problems[idx];
  let ok=false;
  if(kind==='s'){
    const expected=(P.signs[parseInt(iStr,10)]==='−')?'-':'+';
    const chipSign=(dragging.dataset && dragging.dataset.sign)?dragging.dataset.sign:dragging.textContent.trim().replace('−','-');
    ok=(chipSign===expected);
  } else if (kind==='v'){
    const j=parseInt(iStr,10);
    const expectedTex=(j===0)?P.dv0:P.V[j-1];
    const chipTex=(dragging.dataset && dragging.dataset.tex)?dragging.dataset.tex:dragging.textContent;
    const norm=s=>(s||'').toString().replace(/\s+/g,'').replace(/−/g,'-');
    ok = norm(chipTex)===norm(expectedTex) || (need===got);
  } else {
    ok=(need===got);
  }
  if(ok){
    target.appendChild(dragging); dragging.classList.add('locked'); dragging.draggable=false;
    flash(target,true); correctSfx(); statusEl.textContent='Nice!'; renderMath(); checkRevealDiagonals();
  } else {
    flash(target,false); wrongSfx(); setTimeout(()=>pool.appendChild(dragging),220);
  }
}


function flash(el,ok){ el.classList.remove('flashG','flashR'); void el.offsetWidth; el.classList.add(ok?'flashG':'flashR'); }
function allLocked(sel){ return [...document.querySelectorAll(sel+' .slot')].every(s=>s.firstChild && s.firstChild.classList.contains('locked')); }

function checkRevealDiagonals(){
  if(allLocked('#sCol') && allLocked('#uCol') && allLocked('#vCol')){
    diagonalsBox.style.display='block';
    const P=problems[idx];
    diagList.innerHTML=P.terms.map(t=>`<span class="term mj">\\(${t}\\)</span>`).join('');
    statusEl.textContent='Great! Now drag the diagonal terms into the result line in order.'; renderMath();
    drawLPaths(true,true);
  }
  const done=[...document.querySelectorAll('#termSlots .slot')].every(s=>s.firstChild && s.firstChild.classList.contains('locked'));
  if(done){ statusEl.textContent='✅ Finished! \\(\\int u\\,dv\\) equals the sum of the diagonals + C.'; renderMath(); }
}

function setupArrowLayer(){ const svg=arrowLayer; svg.innerHTML='';
  const defs=document.createElementNS('http://www.w3.org/2000/svg','defs');
  const marker=document.createElementNS('http://www.w3.org/2000/svg','marker');
  marker.setAttribute('id','arrowHead'); marker.setAttribute('markerWidth','10'); marker.setAttribute('markerHeight','8');
  marker.setAttribute('refX','0'); marker.setAttribute('refY','4'); marker.setAttribute('orient','auto');
  const p=document.createElementNS('http://www.w3.org/2000/svg','path'); p.setAttribute('d','M0,0 L10,4 L0,8 Z'); p.setAttribute('fill','var(--accent)');
  marker.appendChild(p); defs.appendChild(marker); svg.appendChild(defs);
}
function clearDrawn(cls){ [...arrowLayer.querySelectorAll('.'+cls)].forEach(n=>n.remove()); }
function drawArrows(){ arrowLayer.setAttribute('width',card.clientWidth); arrowLayer.setAttribute('height',card.clientHeight);
  clearDrawn('arrow'); if(!document.getElementById('showArrows').checked) return; const P=problems[idx], n=P.terms.length;
  for(let k=0;k<n;k++){ const uEl=document.getElementById('u'+k), vEl=document.getElementById('v'+(k+1)); if(!uEl||!vEl) continue;
    const uR=uEl.getBoundingClientRect(), vR=vEl.getBoundingClientRect(), cR=card.getBoundingClientRect();
    const x1=(uR.right-cR.left)-8, y1=(uR.top+uR.height/2-cR.top); const x2=(vR.left-cR.left)+8, y2=(vR.top+vR.height/2-cR.top); const mx=(x1+x2)/2;
    const path=document.createElementNS('http://www.w3.org/2000/svg','path'); path.setAttribute('d',`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`);
    path.setAttribute('class','arrow'); arrowLayer.appendChild(path); } }
function svgLen(p){ try{return p.getTotalLength();}catch(e){return 200;} }
function drawLPaths(enabled,animated=false){ clearDrawn('lpath'); if(!enabled) return; const P=problems[idx], n=P.terms.length;
  for(let k=0;k<n;k++){ const uEl=document.getElementById('u'+k), vEl=document.getElementById('v'+(k+1)); if(!uEl||!vEl) continue;
    const u=uEl.getBoundingClientRect(), v=vEl.getBoundingClientRect(), c=card.getBoundingClientRect();
    const x1=(u.right-c.left)-6, y1=(u.top+u.height/2-c.top); const xMid=(v.left-c.left)-6, y2=(v.top+v.height/2-c.top);
    const path=document.createElementNS('http://www.w3.org/2000/svg','path'); path.setAttribute('d',`M ${x1} ${y1} L ${xMid} ${y1} L ${xMid} ${y2}`);
    path.setAttribute('class','lpath'); arrowLayer.appendChild(path);
    if(animated){ const L=svgLen(path); path.style.setProperty('--plen',`${Math.max(1,Math.floor(L))}`); path.classList.add('animated'); } } }
load();
