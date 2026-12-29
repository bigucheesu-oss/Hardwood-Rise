// The season broadcast only reads the sealed ballot. All art is local, drawn at
// sprite resolution and enlarged with nearest-neighbour sampling.
(function (HR) {
  'use strict';
  const titles = ['Rookie of the Year', 'Defensive Player of the Year', 'Most Improved Player',
    'All-League First Team', 'All-League Second Team', 'All-League Third Team', 'Most Valuable Player',
    'Sixth Man of the Year', 'Coach of the Year'];
  // v159: the order the awards are handed out in, as places on the honour roll (`ids`). The MVP is last, then the way into the playoffs.
  // A show saved half way through on an older version has no sixth man and no coach.
  const orderOf = b => b.ids.length > 7 ? [0, 7, 1, 2, 8, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6];
  const gold = '#ffd458', ivory = '#fff5c9', black = '#070615';
  const poses = [['dunk', 2], ['defend', 1], ['signal', 2], ['celebrate', 0]];
  const clamp = n => Math.min(1, Math.max(0, n));
  const ease = n => 1 - (1 - clamp(n)) ** 3;
  function surface(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  // Gold basketball, engraved seams and a faceted, sloping plinth. Keep the
  // highlights on integer pixels, even when the camera pushes in.
  function trophy() {
    const c = surface(64, 112), g = c.getContext('2d');
    const metal = ['#6c3213','#af6017','#ee9921','#ffc33b','#ffe974','#fffbcd','#fff'];
    function bar(x,y,w,h,col) { g.fillStyle = col; g.fillRect(x,y,w,h); }
    function bevel(x,y,w,h) {
      for (let i = 0; i < w; i++) {
        const v = i / w;
        bar(x+i,y,1,h,metal[v < .05 ? 2 : v < .16 ? 4 : v < .22 ? 5 : v < .36 ? 3 : v < .61 ? 2 : v < .84 ? 1 : v < .94 ? 0 : 3]);
      }
      bar(x,y,w,1,ivory); bar(x,y+h-1,w,1,metal[0]);
    }
    for (let y = 39; y < 44; y++) {
      const h = y-39, l = 17 + Math.round(9*Math.sin(h/55*3)), r = 50 - Math.round(11*Math.sin(h/55*2.65));
      bevel(l,y,r-l,3);
    }
    for (let y=43; y<93; y++) {
      const l=17+Math.round(9*Math.sin((y-39)/55*3)), r=50-Math.round(11*Math.sin((y-39)/55*2.65));
      bar(l,y,r-l,1,metal[3]); bar(l+1,y,2,1,ivory); bar(l+4,y,2,1,metal[4]);
      bar(r-6,y,5,1,metal[1]); bar(r-3,y,2,1,metal[0]);
    }
    bevel(14,91,36,4); bevel(10,95,44,11); bevel(7,106,50,5);
    bar(20,97,24,7,metal[0]); bar(21,98,22,5,metal[4]); bar(24,100,16,1,metal[1]);
    for (let j=-23;j<=23;j++) for (let i=-23;i<=23;i++) {
      const d=i*i+j*j;
      if (d>529) continue;
      const z=Math.sqrt(529-d), x=.87*i-.49*j, y=.49*i+.87*j;
      let v=Math.max(0, Math.min(5, Math.floor((z*.53-i*.48-j*.6+8)/5.5)));
      if (d>465) v=d>511?1:4;
      if (Math.abs(x+z*.22)<.95 || Math.abs(y-z*.14)<.95 || Math.abs(Math.abs(x)-z*.83)<1.1) v=0;
      if ((i+10)**2+(j+12)**2<11) v=6;
      bar(i+32,j+25,1,1,metal[v]);
    }
    return c;
  }

  function stage(canvas, people, teamById, kitOf, step) {
    const intro = step === 'intro', mvp = step === 6, lineup = step >= 3 && step <= 5;
    const cup = intro && trophy(), sprites = people.map((p,i) => {
      const t = teamById(p.tid), pose = poses[intro ? [0,2,1,3][i] : mvp ? 3 : step % 4];
      return { color:t.primary, badge:HR.Sprites.logo(t), jersey: p.coach ? HR.Sprites.figure('coach', p.look) : HR.Sprites.player(p.look, kitOf(t,p.number), ...pose) };
    });
    const emblem = HR.Sprites.icon('trophy');
    const accent = mvp || intro ? gold : sprites[0]?.color || gold;
    const g = canvas.getContext('2d');
    let w,h,cx,unit,arena,aspect;
    function rect(x,y,a,b,color) {
      g.fillStyle=color; g.fillRect(Math.round(x),Math.round(y),Math.round(a),Math.round(b));
    }
    function beam(x,y,X,Y,r,color) {
      g.fillStyle=color; g.beginPath(); g.moveTo(x-2,y); g.lineTo(x+2,y); g.lineTo(X+r,Y); g.lineTo(X-r,Y); g.fill();
    }
    function sparkle(x,y,s) {
      rect(x-s,y,2*s+1,1,gold); rect(x,y-s,1,2*s+1,gold); rect(x,y,1,1,'white');
    }
    function setup() {
      const ratio=canvas.clientWidth/Math.max(1,canvas.clientHeight);
      aspect=ratio;
      h=canvas.height=Math.round(Math.min(440,Math.max(240,190/ratio)));
      w=canvas.width=Math.max(120,Math.min(860,Math.round(h*ratio)));
      cx=w/2; unit=Math.min(h,w*1.65);
      g.imageSmoothingEnabled=false;
      rect(0,0,w,h,black);
      // A bowl of tiny crowd lights, broken up by rings of LED boards.
      for(let x=0;x<w;x+=2) {
        const dy=Math.round(12*((x-cx)/cx)**2);
        for(let j=0;j<3;j++) {
          const y=Math.round(h*(.39+j*.105))-dy;
          rect(x,y,2,h*.1,'#100e24');
          rect(x,y,2,2,j===1?accent:'#40364e');
          for(let k=4;k<h*.1;k+=3) {
            const f=Math.sin(x*913+j*723+k*170);
            rect(x,y+k,1,1,f>.997?ivory:f>.91?accent:f>.58?'#4d4267':'#191730');
          }
        }
      }
      for(let i=-10;i<=10;i++) {
        const x=cx+i*unit*.103,y=h*.18-10*(i/5)**2;
        rect(x-6,y-2,14,8,'#24203a');
        for(let j=0;j<4;j++) { rect(x-5+j*3,y,2,2,ivory); rect(x-5+j*3,y+3,2,1,gold); }
      }
      for(let y=0;y<h*.31;y++) {
        const v=y/(h*.31);
        rect(0,h*.69+y,w,1,y%4===0?'#19152e':'#100c20');
        for(let j=-5;j<=5;j++) rect(cx+j*(.06+v*.18)*unit,h*.69+y,1,1,'#36304a');
      }
      const glow=g.createRadialGradient(cx,h*.45,0,cx,h*.45,unit*.48);
      glow.addColorStop(0,accent); glow.addColorStop(1,'transparent');
      g.globalAlpha=.52; rect(0,0,w,h,glow); g.globalAlpha=1;
      arena=surface(w,h); arena.getContext('2d').drawImage(canvas,0,0);
    }
    function banner(side, s, t) {
      const k=ease((t-(mvp ? .3:0)-(side>0 ? .16:0))/.65), r=Math.round(unit*.056);
      const x=Math.round(cx+side*unit*.225), y=Math.round(h*.19-(1-k)*unit*.24);
      const length=Math.round(unit*.21);
      g.globalAlpha=k;
      for(let i=-r;i<=r;i++) {
        const end=length-Math.round(Math.abs(i)*.6);
        rect(x+i,y,1,end,Math.abs(i)>=r-1?gold:s.color);
        rect(x+i,y+end,1,2,gold);
      }
      rect(x-r-2,y,2*r+5,2,ivory);
      rect(x-r,y+4,2*r+1,1,gold);
      rect(x-r+2,y+8,2*r-3,2*r-3,black);
      g.drawImage(side<0?s.badge:emblem,x-r+3,y+9,2*r-5,2*r-5);
      if (mvp) sparkle(x,y+length-6,2);
      g.globalAlpha=1;
    }
    function draw(t) {
      if (!arena || Math.abs(canvas.clientWidth/canvas.clientHeight-aspect)>.02) setup();
      g.globalAlpha=1; g.drawImage(arena,0,0);
      for (const side of [-1,1]) {
        for (let j=1;j<=3;j++) {
          g.globalAlpha=.09;
          beam(cx+side*unit*.103*j,h*.18-10*(j/5)**2,cx+side*unit*(.08*j+.15*Math.sin(t*.68+j)),h*.78,unit*.11,j===2?accent:ivory);
        }
      }
      g.globalAlpha=1;
      if (intro) {
        const lift=ease((t-.22)/2.2), push=ease(t/5.3);
        // Two depths, opposite entrances, a different jersey on every pennant.
        [1,3,0,2].forEach((i,n)=>{
          if (!sprites[i]) return;
          const s=sprites[i], side=i<2?-1:1, near=n>=2, k=ease((t-.62-n*.26)/1.04);
          const spread=Math.min(1.56,Math.max(1,w/h));
          const x=cx+side*unit*((near ? .20:.119)*spread+.012*push+(1-k)*.46);
          const y=h*.5-unit*(near ? .233:.398)+unit*.17*(1-k);
          const sz=unit*(near ? .378:.342)*(1+.055*push);
          g.globalAlpha=k*.59;
          beam(x,y-unit*.06,x+side*unit*.07,h*.77,unit*.13,s.color);
          g.globalAlpha=k;
          g.drawImage(s.badge,Math.round(x-unit*.034),Math.round(y-unit*.06),Math.round(unit*.068),Math.round(unit*.068));
          g.drawImage(s.jersey,Math.round(x-sz*s.jersey.width/s.jersey.height/2), Math.round(y),Math.round(sz*s.jersey.width/s.jersey.height),Math.round(sz));
        });
        const ch=unit*(.526+.045*push), cw=ch*64/112;
        const cy=h*.5-ch*.5+(1-lift)*h*.9;
        g.globalAlpha=1;
        g.drawImage(cup,Math.round(cx-cw/2),Math.round(cy),Math.round(cw),Math.round(ch));
        if (t>2.12) sparkle(cx-cw*.17,cy+ch*.11,Math.round(2+2*Math.sin(t*5)));
      } else if (!lineup && sprites.length) {
        const s=sprites[0], k=ease(t/(mvp?1.18:.65)), floor=h*(canvas.clientHeight<=540 ? .60:.618);
        banner(-1,s,t); banner(1,s,t);
        if (mvp) {
          for(let j=0;j<22;j++) {
            const a=j*Math.PI/11, spread=ease((t-.45)/1.1);
            const r=unit*(.176+.02*Math.sin(j*7+t))*spread;
            sparkle(cx+r*Math.cos(a),floor-unit*.195+r*Math.sin(a),1);
          }
        }
        const size=Math.min(h*(w>h ? .398:.445),w*.85)*(1+.025*Math.sin(t*.85)), sw=size*s.jersey.width/s.jersey.height;
        for (let i=0;i<4;i++) {
          const r=unit*(.17+i*.04);
          rect(cx-r,floor+i*3,r*2,3,'#151023'); rect(cx-r,floor+i*3,r*2,1,i?accent:ivory);
        }
        g.globalAlpha=k;
        g.drawImage(s.jersey,Math.round(cx-sw/2),Math.round(floor-size+18*(1-k)),Math.round(sw),Math.round(size));
        if(mvp && k<.99) { g.globalAlpha=1-k; rect(0,0,w,h,black); }
      }
      for (let i=0;i<(mvp||intro?96:30);i++) {
        const x=(i*113.7+Math.sin(i+t)*5)%w, y=(i*61+t*(6+i%13))%h;
        g.globalAlpha=.36+.32*Math.cos(i+t*2);
        if(i%15===0) sparkle(x,y,1);
        else rect(x,y,i%3?1:2,2,i%2?gold:ivory);
      }
      g.globalAlpha=1;
    }
    return draw;
  }
  function play({b,teamById,kitOf,esc,logo,pfImg,ico,Snd,year,persist,complete}) {
    const root=document.createElement('div');
    root.id='hr-awards'; root.setAttribute('role','dialog'); root.setAttribute('aria-label','Season awards');
    const app=document.getElementById('app');
    app.inert=true; document.body.appendChild(root);
    let frame, closing=false, quick=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fmt=v=>Number(v||0).toFixed(1);
    function row(p,i) {
      const t=teamById(p.tid);
      return `<div class="aw-pick" style="--tc:${t.primary};--i:${i}">
        ${pfImg(p.look,kitOf(t,p.number),'big')}
        <div><b>${esc(p.name)}</b><small>${esc(t.abbr)} · ${esc(p.pos)} · #${p.number}</small>
        <span>${fmt(p.pts)} PTS　${fmt(p.reb)} REB　${fmt(p.ast)} AST</span></div>${logo(t,'sm')}</div>`;
    }
    function solo(p,i) {
      const t=teamById(p.tid), d=p.change;
      if (p.coach) return `<div class="aw-hero">
        <strong>${esc(p.name)}</strong>
        <div>${logo(t,'xs')} ${esc(t.city+' '+t.name)} · HEAD COACH</div>
        <section><div><b>${p.w}</b>WINS</div><div><b>${p.l}</b>LOSSES</div>${p.was==null?'':`<div><b>${Math.round(p.w-p.was*(p.w+p.l))>=0?'+':''}${Math.round(p.w-p.was*(p.w+p.l))}</b>ON LAST YEAR</div>`}</section>
        <small>${p.over>0?`${p.over} MORE WIN${p.over===1?'':'S'} THAN A ROSTER LIKE THIS USUALLY GETS`:'REGULAR SEASON'}</small></div>`;      const cells=i===1 ? [['STL',p.stl],['BLK',p.blk],['DREB',p.dreb]] : [['PTS',p.pts],['REB',p.reb],['AST',p.ast]];
      return `<div class="aw-hero">
        <strong>${esc(p.name)}</strong>
        <div>${logo(t,'xs')} ${esc(t.city+' '+t.name)} · ${esc(p.pos)} #${p.number}</div>
        <section>${cells.map(([label,v])=>`<div><b>${fmt(v)}</b>${label}</div>`).join('')}</section>
        <small>${i===2 && d ? `${d.split?'LAST 5 VS EARLIER':'YEAR OVER YEAR'} · ${d.gain>0?'+':''}${fmt(d.gain)} IMPACT` : `${p.g} GAMES · PER GAME`}</small>
      </div>`;
    }
    function finish() {
      if(closing) return;
      closing=true; cancelAnimationFrame(frame);
      complete();
      root.classList.add('aw-out');
      setTimeout(()=>{ root.remove(); app.inert=false; },quick?0:390);
    }
    const order=orderOf(b), end=order.length;
    function reveal(n) {
      cancelAnimationFrame(frame);
      if(n!==b.step) { b.step=n; persist(); }
      const i=n===end?-1:order[n];
      const intro=n===end, mvp=i===6, group=i>=3 && i<6;
      const people=(intro?b.stars:b.ids[i]).map(id=>b.photos[id]);
      const tc=people.length ? teamById(people[0].tid).primary : gold;
      root.style.setProperty('--tc',tc);
      root.className=(quick?'aw-quick ':'')+(intro?'aw-film':mvp?'aw-mvp':'');
      const screen=`<canvas aria-hidden="true"></canvas>
        <div class="aw-top"><span>${ico('trophy','sm')} ${year} · ${intro?'POSTSEASON':'SEASON AWARDS'}</span>
          <button data-go="skip">${intro?'SKIP ›':quick?'ANIMATION OFF':'SKIP ANIMATION'}</button></div>`;
      root.innerHTML=screen+(intro?`<div class="aw-type"><i>Entering</i><strong>THE PLAYOFFS</strong></div>`:
        `<div class="aw-title"><span>${mvp?'★　M V P　★':String(n+1).padStart(2,'0')+' / '+String(end).padStart(2,'0')}</span>
        <h1>${esc(titles[i].toUpperCase())}</h1></div>
        ${!people.length?'<div class="aw-hero">No eligible players this season</div>':group?
          `<div class="aw-team">${people.map(row).join('')}</div>` : solo(people[0],i)}
        <div class="aw-foot"><div>${order.map((_,j)=>`<i class="${j<=n?'lit':''}"></i>`).join('')}</div>
          ${n?'<button class="btn" data-go="prev">BACK</button>':''}
          <button class="btn gold" data-go="next">${mvp?'ENTER PLAYOFFS':'NEXT ›'}</button></div>`);
      const draw=stage(root.querySelector('canvas'),people,teamById,kitOf,intro?'intro':i);
      const name=root.querySelector('.aw-hero strong');
      if(name && name.textContent.length>18) name.style.fontSize='min(5.8vw,4dvh)';
      let then=performance.now(), last=-1, hit=false;
      function tick(now) {
        const t=(now-then)/1000;
        if(t-last>=.031) { draw(quick?5:t); last=t; }
        if(!hit && (quick || t>=(intro?2.46:mvp ? .69:group ? .22:.14))) {
          hit=true; Snd.tone(141,.58,'sine',.21,-96); Snd.noise(.35,.07,1050);
          if(mvp||intro) { Snd.play('cheer'); [196,294,392,494,588].forEach((f,n)=>Snd.tone(f,.88,'triangle',.09,0,n*.085)); }
          else Snd.tone(523,.44,'triangle',.065,0,.08);
        }
        if(intro && t>(quick?1.4:5.75)) return finish();
        if(!quick || intro) frame=requestAnimationFrame(tick);
      }
      tick(then);
      root.onclick=e=>{
        const action=e.target.closest('button')?.dataset.go;
        if(!action || closing) return;
        if(intro) return finish();
        if(action==='skip') { quick=!quick; reveal(n); return; }
        if(performance.now()-then<250) return;
        Snd.play('tick');
        if(i===6 && action==='next' && !quick) {
          root.onclick=null; root.classList.add('aw-black');
          setTimeout(()=>reveal(end),410);
        } else reveal(n+(action==='prev'?-1:1));
      };
    }
    reveal(b.step);
  }
  HR.Awards={play,titles,orderOf};
})(window.HR);
