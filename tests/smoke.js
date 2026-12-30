// Run: node tests/smoke.js [screenshot-folder]   (needs Playwright)
const {chromium,devices}=require('playwright'),path=require('path'),assert=require('assert');
const shots=process.argv[2];
(async()=>{
  const br=await chromium.launch(),ctx=await br.newContext({...devices['iPhone 14'],defaultBrowserType:undefined}),p=await ctx.newPage(),errs=[];
  p.on('pageerror',e=>errs.push(e.stack));
  const snap=n=>shots?p.screenshot({path:path.join(shots,n+'.png')}):0;
  await p.goto('file://'+path.resolve(__dirname,'../index.html'));await p.waitForTimeout(600);await snap('title');
  await p.tap('#play');await p.waitForTimeout(700);await snap('start');

  // Two thumbs at once, through real touch events
  const cdp=await ctx.newCDPSession(p),touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y,id])=>({x,y,id}))});
  const x0=await p.evaluate(()=>game.s.P.x);
  await touch('touchStart',[[90,500,1]]);await touch('touchStart',[[90,500,1],[300,500,2]]);await touch('touchMove',[[40,500,1],[300,450,2]]);await p.waitForTimeout(700);
  const two=await p.evaluate(()=>({x:game.s.P.x,shots:game.s.B.length,a:game.s.P.a}));await snap('sticks');await touch('touchEnd',[]);
  assert(two.x<x0-60,'left stick moves');assert(two.shots>0,'right stick fires');assert(Math.abs(two.a+Math.PI/2)<.4,'aims up while moving left');

  // Pinches are refused on the canvas and on the HUD, and the run survives a sudden close
  const g=await p.evaluate(()=>['touchstart','touchmove','gesturestart','gesturechange'].flatMap(n=>['view','pause','guns'].map(i=>!document.getElementById(i).dispatchEvent(new Event(n,{bubbles:true,cancelable:true})))));
  assert(g.every(Boolean),'gestures blocked');assert(await p.evaluate(()=>JSON.parse(localStorage.getItem('deadlast.run')).wave===1),'run saved');
  // Pause works while a thumb is still down
  await touch('touchStart',[[90,500,1]]);await touch('touchStart',[[90,500,1],[355,40,2]]);await touch('touchEnd',[]);assert(await p.isVisible('#paused'),'pause with thumb down');
  // One-thumb mode: the gun fires by itself while the right side steers
  await p.waitForTimeout(100);await p.tap('#ctlPause');await snap('pause1');await p.tap('#back');
  await p.evaluate(()=>{game.s.B.length=0;game.spawn({k:'brute'});const z=game.s.Z.at(-1);z.x=game.s.P.x;z.y=game.s.P.y+130;game.update(.016)});
  const x1=await p.evaluate(()=>game.s.P.x);await touch('touchStart',[[300,500,1]]);await touch('touchMove',[[350,500,1]]);await p.waitForTimeout(500);await touch('touchEnd',[]);
  const one=await p.evaluate(()=>({x:game.s.P.x,z:game.s.Z.find(z=>z.k==='brute')}));assert(one.x>x1+40,'one thumb steers');assert(!one.z||one.z.hp<one.z.max,'auto fire hits');
  await p.evaluate(()=>{game.s.Z.length=0;document.getElementById('ctl').click()});

  // Waves grow
  const w=await p.evaluate(()=>[1,5,10,20].map(n=>game.buildWave(n).length));assert(w.every((n,i)=>!i||n>w[i-1]),'waves grow '+w);

  // Everything in the city can be reached, in many random cities
  const cities=await p.evaluate(()=>{let bad=0;for(let i=0;i<8;i++){document.getElementById('again').click();game.s.G.flowT=0;game.update(.016);for(const s of game.s.stores)if(game.flowAt(s.x,s.y)<0)bad++}return bad});assert.equal(cities,0,'stores reachable');

  const r=await p.evaluate(()=>{const o={},g=game,s=()=>g.s;
    // killing an armed zombie yields its gun
    g.spawn({k:'armed',gun:'shotgun'});let z=s().Z[0];z.x=s().P.x+20;z.y=s().P.y;g.hurt(z,9999,0,0);for(let i=0;i<5;i++)g.update(.016);o.gun=s().P.ammo.shotgun>0&&s().P.gun==='shotgun';
    // the store refills ammo once
    s().P.ammo.shotgun=1;const st=s().stores[0];s().P.x=st.x;s().P.y=st.y+30;s().G.rest=99;for(let i=0;i<80;i++)g.update(.016);o.ammo=s().P.ammo.shotgun;o.closed=!st.open;
    s().P.ammo.shotgun=1;for(let i=0;i<80;i++)g.update(.016);o.second=s().P.ammo.shotgun;
    // a hidden legendary is off the road, reachable, far away, and can be collected
    g.hide('storm');const c=g.cache;o.far=Math.hypot(c.x-s().P.x,c.y-s().P.y);o.reach=g.flowAt(c.x,c.y)>0;s().P.x=c.x;s().P.y=c.y;for(let i=0;i<5;i++)g.update(.016);o.legend=s().P.ammo.storm;
    // one turns up within a bounded number of waves
    let n=0;while(!g.cache&&n<20){s().G.wave=6+(n%3);g.openPick();g.choose(0);n++}o.waves=n;return o});
  assert(r.gun,'took gun');assert.equal(r.ammo,42);assert(r.closed);assert.equal(r.second,1);assert.equal(r.legend,110);assert(r.far>300&&r.reach);assert(r.waves<=5);

  // Upgrades: three different cards, tiers climb to legendary, extra mags and health apply, new map after wave 5
  const up=await p.evaluate(()=>{document.getElementById('again').click();const g=game,o={cards:true};g.give('smg',10);
    for(let i=0;i<60;i++){g.s.G.wave=1;g.openPick();const n=g.cards.map(c=>c.name);if(new Set(n).size!==3)o.cards=n;const want=g.cards.findIndex(c=>c.tier||/mag|health/.test(c.name));g.choose(Math.max(0,want))}
    o.tier=g.s.G.tier;o.mag=g.s.G.mag.smg||0;o.max=g.s.P.max;o.ammo=g.s.P.ammo.smg;
    o.maps=[5,10,15,20].map(w=>{g.s.G.wave=w;const old=g.s.stores;g.openPick();g.choose(0);return g.map.name+(old!==g.s.stores)});o.save=JSON.parse(localStorage.getItem('deadlast.run'));return o});
  console.log('upgrades',JSON.stringify(up));assert.equal(up.cards,true);assert.equal(up.tier.smg,4);assert.equal(up.tier.pistol,4);assert(up.mag>0&&up.max>100);
  assert.deepEqual(up.maps,['Frostbitetrue','Dust Bowltrue','Overgrowntrue','Sunset Citytrue']);assert.equal(up.save.tier.smg,4);assert.equal(up.save.wave,21);
  // Closing the game on the upgrade screen brings the same choice back; stats survive
  const back=await p.evaluate(()=>{game.s.G.wave=7;game.openPick();document.getElementById('home').click();document.getElementById('resume').click();return{mode:game.s.mode,n:game.cards.length,wave:game.s.G.wave,tier:game.s.G.tier.smg,map:game.map.name}});
  assert.deepEqual(back,{mode:'pick',n:3,wave:7,tier:4,map:'Frostbite'});
  await p.waitForTimeout(800);await p.tap('#cards button');assert.equal(await p.evaluate(()=>game.s.mode),'play','card tap works');
  await p.evaluate(()=>document.getElementById('again').click());

  // Bot plays with god mode through late waves: waves always finish, nothing sticks or throws
  const bot=await p.evaluate(()=>{const g=game;let t=0,ms=0,worst=0,maxZ=0;g.s.G.wave=8;g.s.G.rest=.1;
    while(g.s.G.wave<12&&t<900){if(g.s.mode==='pick')g.choose(0);const {P,Z}=g.s;P.hp=1e6;let b=null,bd=1e9;for(const z of Z){const d=Math.hypot(z.x-P.x,z.y-P.y);if(d<bd){bd=d;b=z}}
      if(b&&bd<(b.gun&&b.see?340:150))g.hurt(b,70,0,60);const a=performance.now();g.update(.033);const e=performance.now()-a;ms+=e;worst=Math.max(worst,e);maxZ=Math.max(maxZ,Z.length);t+=.033;
      for(const z of Z)if(!isFinite(z.x+z.y))throw Error('NaN zombie')}
    return{wave:g.s.G.wave,mode:g.s.mode,left:g.s.Z.length+g.s.G.q.length,t,avg:ms/(t/.033),worst,maxZ}});
  console.log('bot',bot);if(bot.wave<12)console.log(await p.evaluate(()=>game.s.Z.map(z=>({k:z.k,see:z.see,dx:z.x-game.s.P.x,dy:z.y-game.s.P.y,f:game.flowAt(z.x,z.y)}))));assert.equal(bot.wave,12,'waves complete');

  if(shots){
    await p.evaluate(()=>{document.getElementById('again').click();const {P,G}=game.s;G.wave=9;G.rest=.01;for(const k in game.GUNS)if(k!=='sunspear'&&k!=='storm')game.give(k,99);document.querySelector('[data-id=verdict]').click();for(let i=0;i<260;i++){P.hp=80;game.update(.033)}P.hp=1e4});
    await touch('touchStart',[[300,560,2]]);await touch('touchMove',[[340,520,2]]);await p.waitForTimeout(900);await snap('horde');await touch('touchEnd',[]);
    await p.evaluate(()=>{const {P,stores,Z}=game.s;Z.length=0;stores[1].open=true;P.x=stores[1].x+30;P.y=stores[1].t+270;P.hp=60});await p.waitForTimeout(900);await snap('store');
    await p.evaluate(()=>{game.s.P.hp=100});await p.tap('#pause');await snap('pause');await p.tap('#back');
    await p.evaluate(()=>{document.getElementById('again').click();game.give('smg',99);game.give('rifle',50);game.s.G.tier.smg=3;game.s.G.wave=3;game.openPick()});await p.waitForTimeout(900);await snap('pick');
    for(const w of [6,11,16]){await p.evaluate(w=>{localStorage.setItem('deadlast.run',JSON.stringify({wave:w,score:900,kills:9,hp:100,gun:'rifle',tier:{rifle:2,smg:4},ammo:{pistol:0,rifle:90,smg:200}}));document.getElementById('resume').click();const {P,stores}=game.s;P.x=stores[0].x;P.y=stores[0].t+290;for(let i=0;i<4;i++)game.spawn({k:'walker'});game.s.Z.forEach((z,i)=>{z.x=P.x-120+i*80;z.y=P.y+180})},w);await p.waitForTimeout(500);await snap('map'+w)}
    await p.evaluate(()=>{game.hide('sunspear');const {P}=game.s;P.x=game.cache.x+70;P.y=game.cache.y});await p.waitForTimeout(600);await snap('gold');
    await p.setViewportSize({width:844,height:390});await p.waitForTimeout(400);await snap('landscape');await p.evaluate(()=>{game.s.G.wave=3;game.openPick()});await p.waitForTimeout(800);await snap('pick-wide');await p.evaluate(()=>game.choose(0));
  }
  await p.evaluate(()=>{const {P}=game.s;P.hp=1;game.spawn({k:'walker'});const z=game.s.Z.at(-1);z.x=P.x+20;z.y=P.y;z.cool=0;for(let i=0;i<60&&game.s.mode==='play';i++)game.update(.033)});
  await p.waitForTimeout(1200);await snap('over');assert(await p.isVisible('#over'),'game over shows');
  await p.tap('#home');await p.waitForTimeout(300);await snap('title-wide');
  assert.deepEqual(errs,[]);console.log('ok');await br.close();
})().catch(e=>{console.error(e);process.exit(1)});
