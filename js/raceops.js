// ===== RACE OPERATIONS =====
// Uses the existing APEX 240 Hz physics, tyre, fuel and hybrid implementation.
R.raceOps = (() => {
  const types=Object.keys(R.systems.TYRES), $=id=>document.getElementById(id);
  const s={active:false,bay:null,samples:[],events:[],wet:0};let weatherCells=new Float32Array(0),rubberCells=new Float32Array(0);const stride=20;
  const stamp=t=>Number.isFinite(t)?Math.floor(t/60)+':'+(t%60).toFixed(3).padStart(6,'0'):'—';
  const tireFor=w=>w>.68?'wet':w>.28?'inter':'medium';
  function layout(S){
    let best=-Infinity,bay={s:95,u:5.5};
    for(let i=55;i<Math.min(S.n-90,1150);i+=4){
      let bend=0,line=0;for(let j=-18;j<=18;j+=3){bend+=Math.abs(S.k[i+j]);line+=S.line[i+j]/13;}
      const side=line>0?-1:1, score=-bend*160+Math.abs(line)*.8-i*.0004;
      if(score>best&&(side>0?S.wallL[i]:S.wallR[i])>7.3){best=score;bay={s:i,u:side*5.55};}
    } s.bay=bay;return bay;
  }
  function announce(msg){s.notice=msg;s.noticeT=5;s.events.push({time:s.time||0,msg});if(s.events.length>120)s.events.shift();}
  function visuals(){R.env.wet=.07+.91*s.wet;R.env.puddles=s.wet;R.env.fog[0]=.0016+.0035*s.wet;R.env.cloud[0]=.50+.35*s.wet;R.env.cloud[1]=.55+.32*s.wet;const sunset=clamp((s.time||0)/(R.stage.len/36*Math.max(1,s.laps||3)),0,1);R.env.sunFactor=lerp(1,.26,s.wet)*lerp(1,.7,sunset);R.env.lightFactor=lerp(1,.66,s.wet)*lerp(1,.83,sunset);R.env.sunTint=[1,lerp(1,.84,sunset),lerp(1,.65,sunset)];s.airTemp=lerp(20,12,s.wet)-sunset*2;s.trackTemp=lerp(36,15,s.wet)-sunset*5;R.env.wind[2]=.45+s.wet*.75+.15*Math.sin((s.time||0)*.14);}
  function surface(prog,side=0){if(!weatherCells.length)return s.wet;const i=Math.floor(R.stage.wrap(prog)/stride)%weatherCells.length;return clamp(weatherCells[i]-rubberCells[i]*(1-s.wet)*.13+(Math.abs(side)>2?.025:0),0,1);}
  function evolve(dt,car,target){if(!weatherCells.length)return;for(let i=0;i<weatherCells.length;i++){const localized=clamp(target+.065*Math.sin(i*.17+s.time*.015),0,1);weatherCells[i]=clamp(damp(weatherCells[i],localized,localized>weatherCells[i]?.045:.020,dt),0,1);rubberCells[i]=Math.max(0,rubberCells[i]-dt*(.0006+s.wet*.003));}for(const c of [car,...R.rivals.list]){if(!c.road&&!Number.isFinite(c.s))continue;const u=c.road?.u??c.u;if(Math.abs(u)>4)continue;const i=Math.floor(R.stage.wrap(c.road?.s??c.s)/stride)%weatherCells.length;weatherCells[i]=Math.max(0,weatherCells[i]-dt*.012*(1-target));rubberCells[i]=Math.min(1,rubberCells[i]+dt*.015);}}
  function yellow(prog,severity){if(!s.active||severity<.2)return;s.yellowAt=R.stage.wrap(prog);s.yellowUntil=s.time+clamp(6+severity*10,8,18);announce('LOCAL YELLOW · incident ahead');}
  function flag(prog){if(!s.active)return false;return s.yellowUntil>s.time&&Math.abs(R.stage.gap(R.stage.wrap(prog),s.yellowAt))<160;}

  function stop(car){s.active=false;s.pending=0;s.request=false;s.service=0;car.auto=true;R.env.wet=.55;R.env.puddles=1;R.env.fog[0]=.0016;R.env.cloud[0]=.50;R.env.cloud[1]=.55;R.env.lightFactor=1;R.env.sunFactor=1;R.env.sunTint=[1,1,1];$('raceops-rain').hidden=true;$('raceops-hud').hidden=true;}
  function start(car,laps,weather,tyre){
    Object.assign(s,{active:true,weather,wet:weather==='wet'?.8:weather==='change'?.04:0,tyre,next:tyre,laps,time:0,service:0,serviceTotal:0,request:false,stops:0,penalty:0,warn:0,offT:0,offLatch:false,invalid:false,started:false,sector:0,sectorStart:0,lapStart:0,sectors:[],lastSectors:[],bestSectors:[Infinity,Infinity,Infinity],bestLap:Infinity,lapTimes:[],samples:[],events:[],sampleAt:0,notice:'Green flag procedure',noticeT:5,pending:0,finished:false,aiOwner:null,finishTime:null});
    car.sim.tyre=tyre;car.sim.damageOn=true;fresh(car);weatherCells=new Float32Array(Math.ceil(R.stage.len/stride)).fill(s.wet);rubberCells=new Float32Array(weatherCells.length);s.yellowUntil=0;s.yellowAt=0;visuals();
    R.rivals.list.forEach((c,i)=>c.strategy={tyre:tireFor(s.wet),wear:0,stop:0,stops:0,request:false,lag:i%4*.045});
    announce('Weather: '+weather+' · '+R.systems.TYRES[tyre].name);
  }
  function fresh(car){const m=car.sim,t=R.systems.TYRES[m.tyre],best=m.p.temp[0]+t.dt;for(const w of car.wheels)Object.assign(w,{T:best-12,Tc:best-18,wear:0,grain:0,blister:0,flat:0,flatTyre:0,kap:0,alp:0});}
  function request(){if(!s.active||s.service>0||s.finished)return;s.request=!s.request;announce(s.request?'Box this lap — cyan service bay':'Service cancelled');}
  function cycle(){if(!s.active||s.finished||s.service>0)return;s.next=types[(types.indexOf(s.next)+1)%types.length];announce('Next set: '+R.systems.TYRES[s.next].name);}
  function grip(tyre,wet,v){const t=R.systems.TYRES[tyre];return t.mu*lerp(1,t.wet,wet)*(1-.70*wet*smooth(t.plane*.75,t.plane*1.35,v));}
  function before(car,dt,time){
    if(!s.active||s.finished)return;
    s.time=time;s.noticeT=Math.max(0,s.noticeT-dt);
    const approx=R.stage.len/36,t=time/approx,target=s.weather==='wet'?.79+.07*Math.sin(t*3):s.weather==='change'?.04+.84*smooth(.60,1.55,t)*(1-.94*smooth(3,4.65,t)):0;
    const old=s.wet;s.wet=damp(s.wet,target,.055,dt);evolve(dt,car,target);if(old<.28&&s.wet>=.28)announce('Rain increasing — intermediates recommended');if(old<.68&&s.wet>=.68)announce('Standing water — wet tyres recommended');if(old>.28&&s.wet<=.28)announce('Drying track — consider slicks');visuals();
    if(s.request&&s.bay&&car.road&&(!s.aiOwner||s.aiOwner.strategy.stop<=0)){
      const d=R.stage.gap(s.bay.s,car.road.s),l=Math.abs(s.bay.u-car.road.u);
      if(Math.abs(d)<8&&l<1.45&&Math.abs(car.speed)<1.3&&car.input.throttle<.15){
        const m=car.sim;s.serviceTotal=3.1+Math.max(m.dmg.fw,m.dmg.rw,m.dmg.floor,Math.abs(m.dmg.steer)*10)*6;s.service=s.serviceTotal;s.request=false;announce('Service underway');
      }
    }
    if(s.service>0){
      car.input={throttle:0,brake:1,steer:0,hand:1};car.auto=false;car.sim.clutchIn=1;car.sim.drs=0;car.sim.boost=false;
      s.service=Math.max(0,s.service-dt);
      if(s.service===0){car.sim.tyre=s.next;s.tyre=s.next;fresh(car);car.repair();car.auto=true;car.sim.clutchIn=0;if(car.gear<=0)car.gear=1;s.stops++;announce('Service complete — clear to rejoin');}
    }
  }
  function after(car,dt,time){
    if(!s.active||s.finished)return;
    const p=car.prog,m=car.sim;
    if(car.offroad>=3&&Math.abs(car.speed)>5&&!s.service){s.offT+=dt;if(s.offT>.65&&!s.offLatch){s.offLatch=true;s.invalid=true;s.warn++;if(s.warn%3===0){s.penalty+=5;announce('TRACK LIMITS · +5 sec');}else announce('Track limits · warning '+s.warn);}}else{s.offT=0;s.offLatch=false;}
    const n=Math.floor(Math.max(0,p)/R.stage.len*3);
    if(!s.started&&p>=0){s.started=true;s.sectorStart=s.lapStart=time;s.sector=0;s.invalid=false;}
    if(s.started&&n>s.sector){
      if(n===s.sector+1){const i=s.sector%3,v=time-s.sectorStart;s.sectors[i]=v;
        if(!s.invalid)s.bestSectors[i]=Math.min(s.bestSectors[i],v);
        if(i===2){const lt=time-s.lapStart;s.lapTimes.push({time:lt,valid:!s.invalid,tyre:m.tyre});if(!s.invalid){s.bestLap=Math.min(s.bestLap,lt);}s.lastSectors=s.sectors.slice();s.sectors=[];s.lapStart=time;s.invalid=false;}
      }else{s.invalid=true;}s.sector=n;s.sectorStart=time;
    }
    if(time>=s.sampleAt&&s.samples.length<72000){s.sampleAt=time+.05;s.samples.push([time,p,car.speed*3.6,car.gear,car.rpm,car.input.throttle,car.input.brake,car.input.steer,m.fuel,m.soc,m.ersW/1000,s.wet,...m.g,...car.wheels.map(w=>w.T),...car.wheels.map(w=>w.wear),m.dmg.fw,m.dmg.rw,m.dmg.floor,s.penalty,m.tyre,...car.wheels.map(w=>w.load||0),...car.wheels.map(w=>w.kap||0),...car.wheels.map(w=>w.disc||0),...car.wheels.map(w=>w.Tc||0),...m.aero,m.cool||0,m.oil||0,surface(car.road?.s||0),s.airTemp||0,s.trackTemp||0]);}
  }
  function ai(c,dt,hero,ut,vt){
    const a=c.strategy;if(!s.active||s.finished||!a||c.out||c.fin)return [ut,vt];
    a.wear=Math.min(1,a.wear+dt*.0005*R.systems.TYRES[a.tyre].wear*(1+Math.abs(s.wet-(a.tyre==='wet'?.85:a.tyre==='inter'?.45:0))));
    vt*=Math.sqrt(grip(a.tyre,surface(c.s,c.u),c.v))*(1-.10*a.wear);if(flag(c.s))vt=Math.min(vt,28);
    const want=tireFor(s.wet),dist=R.stage.gap(s.bay.s,c.s);
    if(c.prog>R.stage.len*.5&&c.prog<R.stage.len*(s.laps-.6)&&(a.tyre!==want&&(a.tyre==='wet'||a.tyre==='inter'||want!=='medium')||a.wear>.74+a.lag))a.request=true;
    if(a.request&&dist>0&&dist<100&&!s.aiOwner&&!(s.request&&hero.road&&Math.abs(R.stage.gap(s.bay.s,hero.road.s))<110)&&s.service<=0)s.aiOwner=c;
    if(s.aiOwner===c){
      if(dist>=-8&&dist<100){
        ut=s.bay.u;const lateral=Math.abs(c.u-ut);vt=Math.min(vt,Math.max(lateral>1.3?3:0,Math.sqrt(Math.max(0,dist-1)*9)),22);
        if(Math.abs(dist)<8&&c.v<1.7&&lateral<1.7){if(a.stop===0)a.stop=3.2+c.id*.1;a.stop=Math.max(.001,a.stop-dt);vt=0;if(a.stop<=.002){a.tyre=want;a.wear=0;a.stop=0;a.request=false;a.stops++;s.aiOwner=null;}}
      }else{s.aiOwner=null;a.stop=0;a.request=false;}
    }return [ut,vt];
  }
  function hud(car){
    if(!s.active)return;const out=(id,v)=>{$(id).textContent=v;},dist=car.road?R.stage.wrap(s.bay.s-car.road.s):0;
    out('raceops-weather',(s.wet>.68?'WET':s.wet>.28?'DAMP':'DRY')+' · '+Math.round(s.wet*100)+'%');out('sim-rain-detail','Air '+Math.round(s.airTemp||20)+'°C / track '+Math.round(s.trackTemp||35)+'°C · local '+Math.round(surface(car.road?.s||0)*100)+'%');out('sim-flag',flag(car.road?.s||0)?'LOCAL YELLOW · SLOW / NO DRS':R.rivals.list.some(c=>c.prog-car.prog>R.stage.len-60&&c.prog-car.prog<R.stage.len+30)?'BLUE FLAG · FASTER CAR APPROACHING':'GREEN FLAG');out('raceops-penalty',s.penalty?'+'+s.penalty+' SEC':s.warn?s.warn+' WARNING'+(s.warn>1?'S':''):'TRACK CLEAR');
    out('raceops-sectors',[0,1,2].map(i=>'S'+(i+1)+' '+((s.sectors[i]??s.lastSectors[i])!==undefined?(s.sectors[i]??s.lastSectors[i]).toFixed(2):'—')).join(' · '));out('raceops-best','Best '+stamp(s.bestLap)+(s.invalid?' · INVALID':''));
    out('raceops-service',s.service>0?'SERVICE '+s.service.toFixed(1)+'s':s.request?'BAY '+Math.round(dist)+'m · '+(s.bay.u>0?'LEFT':'RIGHT'):'NEXT '+R.systems.TYRES[s.next].name+' · '+s.stops+' stops');
    out('raceops-msg',s.finished?'Classifying · '+s.penalty+'s added':s.noticeT>0?s.notice:'K service · T next tyre');
    $('raceops-rain').hidden=s.wet<.1;$('raceops-rain').style.opacity=String(Math.min(.62,s.wet*.73));
  }
  function save(){if(!s.samples.length)return;const header='time_s,progress_m,speed_kmh,gear,rpm,throttle,brake,steer,fuel_kg,battery_soc,ERS_kW,track_wetness,lateral_g,vertical_g,longitudinal_g,temp_FL,temp_FR,temp_RL,temp_RR,wear_FL,wear_FR,wear_RL,wear_RR,frontwing_damage,rearwing_damage,floor_damage,penalty_s,compound,load_FL_N,load_FR_N,load_RL_N,load_RR_N,slip_FL,slip_FR,slip_RL,slip_RR,brake_FL_C,brake_FR_C,brake_RL_C,brake_RR_C,carcass_FL_C,carcass_FR_C,carcass_RL_C,carcass_RR_C,front_downforce_N,rear_downforce_N,drag_N,coolant_C,oil_C,local_wetness,air_C,track_C';const b=new Blob([header+'\n'+s.samples.map(a=>a.map(v=>typeof v==='number'?(Number.isFinite(v)?v.toFixed(3):''):v).join(',')).join('\n')],{type:'text/csv'});const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='korpi-race-telemetry.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
  function chart(){const c=$('raceops-chart'),x=c.getContext('2d'),W=c.width=640,H=c.height=160; x.fillStyle='#151c21';x.fillRect(0,0,W,H); if(s.samples.length<2)return;
    const a=s.samples, t=a[a.length-1][0]||1, max=Math.max(100,...a.map(v=>Math.abs(v[2])));x.font='12px sans-serif';x.fillStyle='#b2c2cf';x.fillText(Math.round(max)+' km/h',8,14);x.fillText('0',8,H-8);x.fillText('SPEED / THROTTLE / BRAKE',W-202,14);
    for(let j=1;j<=4;j++){let y=20+j*27;x.strokeStyle='#34414b';x.beginPath();x.moveTo(45,y);x.lineTo(W-8,y);x.stroke();}
    for(const [k,col,d] of [[2,'#55e6ff',max],[5,'#7ae4a1',1],[6,'#ff7979',1]]){x.strokeStyle=col;x.lineWidth=1.5;x.beginPath();a.forEach((v,i)=>{const X=45+v[0]/t*(W-54),Y=H-10-clamp(Math.abs(v[k])/d,0,1)*(H-32);i?x.lineTo(X,Y):x.moveTo(X,Y);});x.stroke();}
  }
  return {s,layout,start,stop,before,after,ai,request,cycle,hud,save,chart,announce,stamp,surface,flag,yellow};
})();
