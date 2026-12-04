/* Additive local candidate: production controls and rendering remain the base. */
function syncTerrainVisibility(){
 const available=TerrainOption.enabled&&result&&!result.terrain.disabled;
 document.body.classList.toggle('terrain-off',!available);
 document.body.classList.toggle('terrain-downloads-off',!TerrainOption.enabled);
 $('contactTime').parentElement.hidden=!available;
 $('terrainOptionNote').hidden=TerrainOption.enabled;
 const check=$('candidateTerrainEnabled');check.checked=TerrainOption.enabled;check.disabled=calculationPending;
 const fit=document.querySelector('.sky-resize-bar button');if(fit)fit.disabled=!available;
 const calculate=$('calculate');calculate.title=TerrainOption.enabled?'Apply location and settings; cached terrain is reused where available.':'Apply location and settings without surrounding terrain downloads.';
}
const CandidateAtmosphere=(()=>{
 let analysis=null,analysisKey='',skyKey='',skyImage=null,weatherData=null,weatherSite='',gesture=null,scheduled=false;
 const compassStrip=document.createElement('div');compassStrip.className='sky-bearing-strip';compassStrip.setAttribute('aria-label','Compass bearings across the scenery; true north');document.querySelector('.scene').after(compassStrip);
 const centerBearing=document.createElement('span');centerBearing.className='sky-center-bearing';compassStrip.append(centerBearing);
 const compassMarks=Array.from({length:16},(_,i)=>{const mark=document.createElement('span');mark.className=i%2?'bearing-minor':'bearing-major';mark.textContent=i%2?'':['N','NE','E','SE','S','SW','W','NW'][i/2];compassStrip.append(mark);return mark;});
 function drawCompass(focus,fov){
  const projector=document.body.classList.contains('projector'),status=document.querySelector(projector?'.projector-hud':'.sky-status-strip');
  const statusHeight=status&&getComputedStyle(status).display!=='none'?status.offsetHeight:0;
  const controls=document.querySelector('.sky-gesture-buttons'),mobile=document.body.classList.contains('sky-expanded')||matchMedia('(max-width:760px), (max-width:1100px) and (max-height:540px)').matches;
  const parent=projector?document.querySelector('.scene'):document.querySelector(mobile?'.compact-dock':'.sky-status-geometry');
  if(controls.parentNode!==parent){if(mobile&&!projector)parent.prepend(controls);else parent.append(controls);}
  controls.style.bottom=(statusHeight+32)+'px';
  if(mobile&&!projector){
   if(compassStrip.previousElementSibling!==controls)controls.after(compassStrip);
   const swipe=document.querySelector('.time-scrubber');if(swipe&&swipe.previousElementSibling!==compassStrip)compassStrip.after(swipe);
  }else{
   // Desktop buttons stay in the status overlay; bearings get a separate full-width row.
   const scene=document.querySelector('.scene');if(compassStrip.previousElementSibling!==scene)scene.after(compassStrip);
   const swipe=document.querySelector('.time-scrubber');if(swipe&&swipe.previousElementSibling!==compassStrip)compassStrip.after(swipe);
  }
  centerBearing.textContent=((focus%360+360)%360).toFixed(1)+'°';
  compassMarks.forEach((mark,i)=>{const delta=((i*22.5-focus+540)%360)-180,x=50+delta/fov*100;mark.hidden=x<1||x>99;mark.style.left=x+'%';});
 }
 const aod=(t=currentTime)=>{const p=site(),v=typeof SmokeForecast!=='undefined'?SmokeForecast.value(t,p):null;return v?v.total:Math.max(0,Math.min(3,Number($('candidateAod').value)||0));};
 // Keep the user's visual comparison choices across reloads.
 const spectralPreference='localsunset.atmosphere.candidate.spectral';
 try{const saved=JSON.parse(localStorage.getItem(spectralPreference)||'null');$('spectralEnabled').checked=saved?saved.enabled!==false:true;if(saved&&Number.isFinite(saved.ozoneDU))$('ozoneDU').value=Math.max(0,Math.min(600,saved.ozoneDU));}catch(e){}
 for(const id of ['spectralEnabled','ozoneDU'])$(id).addEventListener('change',()=>{try{localStorage.setItem(spectralPreference,JSON.stringify({enabled:$('spectralEnabled').checked,ozoneDU:Number($('ozoneDU').value)}));}catch(e){}});
 const optics=()=>({spectral:$('spectralEnabled').checked,ozoneDU:Math.max(0,Math.min(600,Number($('ozoneDU').value)||0))});
 const padding=()=>Math.max(1,Math.min(45,Math.round(Number($('peakPadding').value)||10)));
 const site=()=>renderedKey?JSON.parse(renderedKey):null;
 function geometry(t){const p=site(),o=new Astronomy.Observer(p.lat,p.lon,result.terrain.observer_m),e=Astronomy.Equator('Sun',new Date(t),o,true,true),h=Astronomy.Horizon(new Date(t),o,e.ra,e.dec);return {alt:h.altitude,az:h.azimuth};}
 let weatherMemo=null,weatherMemoKey='';
 function weather(t){const p=site(),key=[t,weatherSite,weatherFetchedAt,$('candidateUseWeather').checked,p.lat,p.lon].join('|');if(key!==weatherMemoKey){weatherMemoKey=key;weatherMemo=$('candidateUseWeather').checked&&weatherSite===p.lat+','+p.lon?GlowModel.weatherAt(weatherData,t):null;}return weatherMemo;}
 function clouds(rgb,alt,az,t,sunAlt,observed=false,enhanced=true,usage=null){
  if(observed&&typeof SatelliteClouds!=='undefined'){const p=site(),r=SatelliteClouds.shade(rgb,alt,az,t,sunAlt,p.lat,p.lon,result.terrain.observer_m,aod(t),optics());if(r){if(usage)usage.satellite++;return r;}}
  const w=weather(t);if(!w){if(usage)usage.clear++;return rgb;}if(usage)usage.forecast++;
  let out=rgb.slice();
  for(const [amount,height,opacity] of [[w.high,10,.4],[w.mid,5,.6],[w.low,2,.85]]){
   if(amount===null)continue;
   const pattern=(Math.sin(az*.12+height)+Math.sin(alt*.32+az*.05+height*3)+Math.sin(az*.29-alt*.16))/3;
   const overcast=Math.max(0,Math.min(1,(amount-90)/10));
   const mask=Math.max(0,Math.min(1,(amount/100-(pattern*.45+.5))*8+.5))*(opacity+(.98-opacity)*overcast);
   const dip=Math.acos(6371/(6371+height))*180/Math.PI,lit=Math.max(0,Math.min(1,(sunAlt+dip+1)/3)),warm=Math.exp(-Math.pow((sunAlt+1)/5,2));
   const lighting=enhanced&&optics().spectral?SpectralSky.cloudLight(sunAlt,height*1000,aod(t),optics()):null;
   out=out.map((v,i)=>v*(1-mask)+mask*(lighting?lighting[i]:(.004+lit*[.2,.15,.1][i]*(1+warm*[.8,-.1,-.6][i]))));
  }return out;
 }
 function horizon(az){const p=((az%360+360)%360)/360*result.terrain.horizon.length,i=Math.floor(p);return result.terrain.horizon[i]*(1-(p-i))+result.terrain.horizon[(i+1)%result.terrain.horizon.length]*(p-i);}
 function analyzePrediction(prediction,mode){
  if(!prediction||!renderedKey)return null;
  const key=[typeof SmokeForecast==='undefined'?0:SmokeForecast.revision,TerrainOption.enabled,renderedKey,prediction.timeline[0].t,mode,JSON.stringify(optics()),aod(),$('candidateUseWeather').checked,weatherSite,weatherFetchedAt,weatherData&&weatherData.hourly.time[0],typeof SatelliteClouds==='undefined'?0:SatelliteClouds.revision].join('|');
  if(key===analysisKey)return analysis;
  analysisKey=key;skyKey='';
  const p=site(),o=new Astronomy.Observer(p.lat,p.lon,prediction.terrain.observer_m),start=prediction.timeline[0].t,end=prediction.timeline.at(-1).t;
  const event=Astronomy.SearchRiseSet('Sun',o,mode==='sunrise'?1:-1,new Date(start),(end-start)/86400000);
  const astro=event&&event.date.getTime()<end?event.date.getTime():null;
  const contact=!prediction.terrain.disabled&&TerrainOption.enabled&&prediction[mode]?Date.parse(prediction[mode].utc):null,center=astro??contact;
  if(center===null){analysis={samples:[],astro,contact,peak:null};return analysis;}
  const samples=[];let satelliteSamples=0;
  for(let t=Math.max(start,center-3600000);t<=Math.min(end,center+3600000);t+=60000){
   const s=geometry(t),rgb=[0,0,0],usage={satellite:0,forecast:0,clear:0};
   // Average three visible sky directions; avoid selecting a mountain as sky.
   for(const offset of [-20,0,20]){const az=s.az+offset,alt=Math.min(80,Math.max(6,horizon(az)+2)),r=clouds(GlowModel.radiance(alt,offset,s.alt,aod(t),result.terrain.observer_m),alt,az,t,s.alt,true,true,usage);for(let i=0;i<3;i++)rgb[i]+=r[i]/3;}
   if(usage.satellite) satelliteSamples++;
   samples.push({t,rgb,cloudSource:usage.satellite===3?'satellite':usage.satellite?'mixed':usage.forecast?'forecast':'clear',...GlowModel.metrics(rgb)});
  }
  const peak=PeakAnalysis.peak(samples);
  analysis={samples,astro,contact,peak,satelliteSamples};return analysis;
 }
 // Countdown focus may refer to another day while the live sky stays on today's clock.
 let navigationFocus=null,navigationBusy=false,navigationWorker=null,dayCache=new Map(),dayTerrain=null;
 function buildAnalysis(){
  if(navigationFocus&&(!realTimeView||navigationFocus.source!==result||navigationFocus.mode!==$('eventMode').value))navigationFocus=null;
  return analyzePrediction(navigationFocus?.prediction||result,$('eventMode').value);
 }
 function predictionForDay(date){
  if(date===JSON.parse(renderedKey).date)return Promise.resolve(result);
  if(dayTerrain!==result.terrain){dayCache.clear();dayTerrain=result.terrain;}
  if(dayCache.has(date))return dayCache.get(date);
  if(!navigationWorker)navigationWorker=new Worker('solar-day-worker.js');
  const p=site(),worker=navigationWorker;
  const promise=new Promise((resolve,reject)=>{
   const done=({data})=>{worker.removeEventListener('message',done);worker.removeEventListener('error',fail);data.error?reject(new Error(data.error)):resolve(data.result);};
   const fail=e=>{worker.removeEventListener('message',done);worker.removeEventListener('error',fail);navigationWorker=null;worker.terminate();reject(new Error(e.message||'Could not calculate adjacent-day events'));};
   worker.addEventListener('message',done);worker.addEventListener('error',fail);
   worker.postMessage({lat:p.lat,lon:p.lon,date,zone:result.timezone,terrain:result.terrain});
  });
  if(dayCache.size>=8)dayCache.delete(dayCache.keys().next().value);dayCache.set(date,promise);promise.catch(()=>dayCache.delete(date));return promise;
 }
 function previewPrediction(prediction,t){
  navigationFocus=null;playing=false;realTimeView=false;realtimeRequested=false;
  if(prediction!==result){const p=site();p.date=new Intl.DateTimeFormat('en-CA',{timeZone:prediction.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(prediction.timeline[0].t));$('date').value=p.date;result=prediction;renderedKey=JSON.stringify(p);resultDirty=false;currentTime=t;updatePlaceTitle();showResult(true);}
  updatePlay();setTime(t);updateCountdown();persistScene();persistView();
 }
 async function jumpMilestone(direction){
  if(!result||navigationBusy)return;
  const source=result,live=realTimeView,mode=$('eventMode').value,time=currentTime,generation=locationGeneration;
  const now=Date.now(),anchor=live?now:currentTime;
  const date=site().date,realtimeDate=new Intl.DateTimeFormat('en-CA',{timeZone:result.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
  const cancelled=()=>result!==source||locationGeneration!==generation||realTimeView!==live||$('eventMode').value!==mode||(!live&&currentTime!==time);
  navigationBusy=true;syncSkyMode();
  try{
   const event=await EventNavigation.find({date,anchor,direction,cancelled,realtimeTime:live?null:now,realtimeDate,eventsForDay:async date=>{
    const prediction=await predictionForDay(date);return ['sunrise','sunset'].flatMap(mode=>{const a=analyzePrediction(prediction,mode);return tableEvents(a,PeakAnalysis.windowAround(a.samples,a.peak,padding()),mode).map(e=>({...e,mode,prediction}));});
   }});
   if(cancelled())return;
   if(!event){status('No sunrise or sunset milestones found within a year.');return;}
   if(event.realtime){
    const prediction=await predictionForDay(event.date);if(cancelled())return;
    countdownSelection=null;previewPrediction(prediction,Date.now());enableLiveSky();setTime(Date.now(),true);
   }else{
    $('eventMode').value=event.mode;countdownSelection=event.key;previewPrediction(event.prediction,event.t);
   }
   eventRowsKey='';
   syncEventControls();invalidate();refresh();persistView();
  }catch(e){status('Event navigation: '+e.message);}finally{navigationBusy=false;syncSkyMode();}
 }
 let countdownSelection=null,eventRowsKey='';
 function tableEvents(a,window,mode){return [{key:'contact',t:a.contact,label:'Local terrain '+mode},{key:'start',t:window?.[0],label:'Viewing window start'},{key:'peak',t:a.peak?.t,label:mode[0].toUpperCase()+mode.slice(1)+' peak'},{key:'end',t:window?.[1],label:'Viewing window end'},{key:'astro',t:a.astro,label:'Astronomical '+mode}].filter(e=>e.key!=='contact'||TerrainOption.enabled);}
 function liveTiming(a,window,mode){const chosen=tableEvents(a,window,mode).find(e=>e.key===countdownSelection&&Number.isFinite(e.t));return chosen?SkyCountdown.countdownTo(chosen,Date.now()):SkyCountdown.next(a,window,mode,Date.now());}
 function refreshEventTable(a,window,mode){
  const events=tableEvents(a,window,mode),now=realTimeView?Date.now():currentTime,chosen=events.find(e=>e.key===countdownSelection&&Number.isFinite(e.t)),timing=chosen?SkyCountdown.countdownTo(chosen,now):SkyCountdown.next(a,window,mode,now),selected=chosen||events.find(e=>e.t===timing.event?.t);
  $('selectedEventCountdown').textContent=(realTimeView?'Realtime countdown: ':'From simulated time: ')+timing.label;
  $('skyEventZone').textContent=result.timezone+(navigationFocus?' · '+localDate(navigationFocus.event.t):'');
  const key=JSON.stringify([events,countdownSelection,selected?.key,result.timezone]);if(key===eventRowsKey)return;eventRowsKey=key;
  $('skyEventHead').replaceChildren(...events.map(event=>{const head=document.createElement('th');head.scope='col';head.textContent=event.label.replace('Local terrain','Terrain').replace('Viewing window','Window');return head;}));
  const row=document.createElement('tr');row.append(...events.map(event=>{const cell=document.createElement('td');cell.textContent=Number.isFinite(event.t)?stamp(event.t):'—';return cell;}));$('skyEventRows').replaceChildren(row);
 }
 function stamp(t){return t===null?'No event':formatClock(t,result.timezone,false)+(navigationFocus&&localDate(t)!==localDate(currentTime)?' · '+localDate(t):'');}
 const statusEvents=new WeakMap();
 function sceneStatus(a,window,mode,time,live,playing){
  if(!live)return SkyCountdown.displayStatus(a,window,mode,time,false,playing);
  const cached=statusEvents.get(result);let events=cached?.enabled===TerrainOption.enabled?cached.events:null;
  if(!events){
   const p=site(),o=new Astronomy.Observer(p.lat,p.lon,result.terrain.observer_m),start=result.timeline[0].t,end=result.timeline.at(-1).t;
   events=['sunrise','sunset'].flatMap(mode=>{
    const astro=Astronomy.SearchRiseSet('Sun',o,mode==='sunrise'?1:-1,new Date(start),(end-start)/86400000);
    return [{mode,t:astro&&astro.date.getTime()<end?astro.date.getTime():null},{mode,t:TerrainOption.enabled&&result[mode]?Date.parse(result[mode].utc):null}];
   }).filter(e=>Number.isFinite(e.t));statusEvents.set(result,{events,enabled:TerrainOption.enabled});
  }
  return SkyCountdown.liveStatus(events,time);
 }
 function syncSkyMode(){
  const button=$('skyRealtime');if(!button)return;for(const id of ['skyPrevEvent','skyNextMilestone'])if($(id)){$(id).disabled=!result||navigationBusy;$(id).textContent=navigationBusy?'Finding…':id==='skyPrevEvent'?'Prev':'Next';}
  button.textContent=realTimeView?'Realtime':realtimeRequested?'Starting…':'Go Realtime';
  button.setAttribute('aria-pressed',String(realTimeView));button.classList.toggle('is-live',realTimeView);
  button.title=realTimeView?'Sky follows the real clock. Click to pause.':'Sky shows a selected preview time. Click to follow the real clock.';
 }
 function precipitationText(w){
  if(!w||![w.precipitation,w.precipitationProbability,w.rain,w.showers,w.snowfall].some(Number.isFinite))return 'Precipitation unavailable';
  const fields=[];if(Number.isFinite(w.precipitationProbability))fields.push(Math.round(w.precipitationProbability)+'% chance');
  if(Number.isFinite(w.precipitation))fields.push((w.precipitation/25.4).toFixed(2)+' in ('+w.precipitation.toFixed(1)+' mm) water');
  if(w.rain>0)fields.push('rain '+w.rain.toFixed(1)+' mm');if(w.showers>0)fields.push('showers '+w.showers.toFixed(1)+' mm');
  if(w.snowfall>0)fields.push('snow '+(w.snowfall/2.54).toFixed(2)+' in ('+w.snowfall.toFixed(1)+' cm)');
  return 'Precip '+formatClock(w.precipitationStart,result.timezone,false)+'–'+formatClock(w.precipitationEnd,result.timezone,false)+': '+fields.join(' · ');
 }
 function refreshCloudEstimate(){
  const enabled=$('candidateUseWeather').checked,w=enabled&&result?weather(realTimeView?Date.now():currentTime):null,pct=v=>Number.isFinite(v)?Math.round(Math.max(0,Math.min(100,v)))+'%':'unavailable';
  const temperature=w&&Number.isFinite(w.temperature)?'Forecast temperature: '+Math.round(w.temperature*9/5+32)+'°F ('+Math.round(w.temperature)+'°C) · ': 'Forecast temperature unavailable · ';
  const direction=w&&Number.isFinite(w.windDirection)?['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round(w.windDirection/22.5)%16]+' ('+Math.round(w.windDirection)%360+'°)':'direction unavailable';
  const wind=w&&Number.isFinite(w.windSpeed)?'Wind: '+(w.windSpeed<.5?'calm':Math.round(w.windSpeed)+' mph ('+Math.round(w.windSpeed*1.609344)+' km/h) from '+direction)+' · ':'Wind unavailable · ';
  const precip=precipitationText(w);
  const text=temperature+wind+precip+' · '+(w?'Forecast cloud cover: '+pct(w.total)+' total · low '+pct(w.low)+' · middle '+pct(w.mid)+' · high '+pct(w.high):'Forecast cloud cover unavailable for this location/time.');
  for(const id of ['skyCloudEstimate','dockCloudEstimate','projectorCloudEstimate']){$(id).hidden=!enabled;$(id).textContent=enabled?text:'';}
  $('forecastCloudDetail').textContent=enabled?text+' Layer percentages overlap and should not be added. Temperature is forecast air temperature at 2 m; wind is at 10 m above ground, with direction indicating where it comes from. Temperature, wind and cloud cover are interpolated to the selected time. Precipitation is the forecast total/probability for the displayed one-hour interval containing that time, not an instantaneous rate; snow is new snowfall depth, total precipitation is liquid-water equivalent. Missing values are unavailable, not zero.':'Enable the local cloud estimate to download and show forecast percentages.';
 }
 function refreshProjector(){refreshCloudEstimate();
  if(!result||!document.body.classList.contains('projector'))return;
  const a=buildAnalysis();if(!a)return;const mode=$('eventMode').value,window=PeakAnalysis.windowAround(a.samples,a.peak,padding()),timing=realTimeView?liveTiming(a,window,mode):SkyCountdown.relative(a,window,mode,currentTime);
  const clock=realTimeView?Date.now():currentTime;
  document.querySelector('.projection-countdown > span').textContent=sceneStatus(a,window,mode,clock,realTimeView,playing);
  renderClock('projectionCurrentTime',formatClock(clock,result.timezone));
  $('projectionCountdownLabel').textContent=realTimeView?(countdownSelection?'SELECTED EVENT · LIVE CLOCK':'NEXT EVENT · LIVE CLOCK'):'From current simulated time:';
  $('projectionCountdown').textContent=timing.label;
  $('projectionClock').textContent=(realTimeView?'REALTIME · ':'SIMULATION · ')+formatClock(clock,result.timezone);
  if(!calculationPending&&!/failed|error/i.test($('status').textContent))$('projectionStatus').textContent=realTimeView?'Live sky follows the current clock.':'Preview · Swipe through time or select Realtime.';
  $('projectionNote').textContent=timing.event?stamp(timing.event.t)+' · '+result.timezone:'No remaining milestones on the selected date.';
  $('projectorBestWindow').textContent='Recommended '+mode+' viewing window: '+(window?stamp(window[0])+' – '+stamp(window[1]):'Unavailable');
 }
 function refresh(){if(typeof SmokeForecast!=='undefined'&&renderedKey)SmokeForecast.update(site(),realTimeView?Date.now():currentTime);if(result&&renderedKey&&typeof SatelliteClouds!=='undefined'){const p=JSON.parse(renderedKey);SatelliteClouds.update(realTimeView?Date.now():currentTime,p.lat,p.lon);}ensureWeather();syncSkyMode();refreshCloudEstimate();
  const a=buildAnalysis();if(!a)return;
  const mode=$('eventMode').value;$('astroLabel').textContent='Astronomical '+mode;$('contactLabel').textContent='Terrain '+mode;
  $('astroTime').textContent=stamp(a.astro);$('contactTime').textContent=stamp(a.contact);
  $('colorPeakTime').textContent=a.peak?stamp(a.peak.t):'No qualifying color peak';
  $('jumpColorPeak').disabled=!a.peak;
  const window=PeakAnalysis.windowAround(a.samples,a.peak,padding());refreshEventTable(a,window,mode);
  const timing=realTimeView?liveTiming(a,window,mode):SkyCountdown.relative(a,window,mode,currentTime);
  $('skyNextEvent').querySelector('small').textContent=realTimeView?(countdownSelection?'SELECTED EVENT · LIVE CLOCK':'NEXT MILESTONE · LIVE CLOCK'):'From current simulated time:';
  $('skyNextEventText').textContent=timing.label;
  $('skyNextEventTime').textContent=timing.event?stamp(timing.event.t)+' · '+result.timezone+' · '+timing.event.label:(a.samples.length?localDate(a.samples[0].t):'Choose another date or event');
  const bestWindowText='Recommended '+mode+' viewing window: '+(window?stamp(window[0])+' – '+stamp(window[1]):'Unavailable');$('skyBestWindow').textContent=bestWindowText;$('dockBestWindow').textContent=bestWindowText;
  $('colorWindow').textContent=a.peak?stamp(window[0])+' – '+stamp(window[1]):'No recommended window';
  const s=a.samples;$('colorTime').disabled=!s.length;$('colorTime').max=Math.max(0,s.length-1);
  if(s.length){$('colorTime').value=Math.max(0,Math.min(s.length-1,Math.round((currentTime-s[0].t)/60000)));$('colorTimeLabel').textContent=stamp(currentTime)+' · '+result.timezone+' · '+stamp(s[0].t)+'–'+stamp(s.at(-1).t)+' event timeline';}
  $('colorNote').textContent=($('atmosphereEnabled').checked?'Modeled atmosphere':'Production sky rendering')+' · '+(weather(currentTime)?'local cloud estimate':'no live weather')+'. '+(a.satelliteSamples?'Satellite cloud lighting and sunlight blocking applied at '+a.satelliteSamples+'/'+s.length+' sample times; remaining times/directions use forecast or clear atmosphere. Unknown sunlight paths retain estimated cloud lighting.':'No matching satellite lighting coverage; curve uses forecast or clear atmosphere.')+' Graph uses the atmospheric model even in production sky mode. Recommended window: peak ±'+padding()+' min, clipped to the sampled range. Peak is uncalibrated.'+(optics().spectral?' Spectral twilight affects the sky view; graph/peak retain the original RGB model.':'')+(a.peak&&(a.peak===s[0]||a.peak===s.at(-1))?' Peak reaches the sampled boundary; timing may lie outside this range.':'');
  const show=$('showColorComponents').checked;$('colorComponents').hidden=!show;
  if(show&&s.length){const nearest=s.reduce((a,b)=>Math.abs(a.t-currentTime)<=Math.abs(b.t-currentTime)?a:b),warm=s.reduce((a,b)=>a.warmStrength>=b.warmStrength?a:b);$('componentReadout').textContent='At '+stamp(nearest.t)+': colorfulness '+nearest.colorfulness.toFixed(0)+'/100 · warm strength '+nearest.warmStrength.toFixed(0)+'/100. '+(warm.warmStrength>=1?'Warm-strength maximum: '+stamp(warm.t)+'.':'No appreciable warm-color strength in this interval.');}
  $('skyTimeBadge').textContent=stamp(currentTime)+' · '+result.timezone;
  $('skyDisplayStatus').textContent=sceneStatus(a,PeakAnalysis.windowAround(a.samples,a.peak,padding()),mode,realTimeView?Date.now():currentTime,realTimeView,playing);
  syncTerrainVisibility();refreshProjector();graph(a);
 }
 function graph(a){
  const c=$('colorChart'),g=c.getContext('2d'),w=Math.max(240,c.getBoundingClientRect().width),h=302,dpr=Math.min(devicePixelRatio||1,2),s=a.samples;
  if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);if(!s.length)return;
  const top=128,bottom=270,x=t=>(t-s[0].t)/(s.at(-1).t-s[0].t||1)*w,max=Math.max(...s.map(v=>v.luminance),1e-9);
  if(a.peak){g.fillStyle='rgba(0,240,80,.12)';g.fillRect(x(a.peak.t-padding()*60000),top,2*padding()*60000/(s.at(-1).t-s[0].t)*w,bottom-top);}
  const curves=$('showColorComponents').checked?[['colorfulness','#c5a3ff',100,[4,3]],['warmStrength','#ff9b32',100,[8,4]]]:[];curves.push(['luminance','#ffd28a',max,[]],['potential','#ff8e87',100,[]]);
  for(const [key,color,scale,dash] of curves){g.setLineDash(dash);g.beginPath();g.strokeStyle=color;g.lineWidth=dash.length?1.5:2;s.forEach((v,i)=>{const xx=x(v.t),y=top+125-v[key]/scale*115;i?g.lineTo(xx,y):g.moveTo(xx,y);});g.stroke();}
  g.setLineDash([]);
  s.forEach(v=>{g.fillStyle='rgb('+GlowModel.display(v.rgb).join(',')+')';g.fillRect(x(v.t),top+130,w/s.length+1,14);});
  ChartMarkers.draw(g,ChartMarkers.markers(a,currentTime,$('eventMode').value,PeakAnalysis.windowAround(s,a.peak,padding())),x,w,top,bottom,stamp);
  g.fillStyle='#cedbe5';g.font='12px system-ui';g.fillText(stamp(s[0].t),4,h-4);g.fillText(stamp(s.at(-1).t),w-g.measureText(stamp(s.at(-1).t)).width-4,h-4);
  c.setAttribute('aria-label',ChartMarkers.markers(a,currentTime,$('eventMode').value,PeakAnalysis.windowAround(s,a.peak,padding())).map(m=>m.label+' '+stamp(m.t)).join('; '));
 }
 let skyWorker=null,skyPending=null,skyWanted=null,skyCompleted='',skyWorkerFailed=false,skyPresented=null,cloudWaitSince=0,lastFrameHealth=null;
 const atmosphereScript=document.currentScript?.src||new URL('../candidate-ui.js',location.href).href;
 function pumpSky(){
  if(skyPending||!skyWanted||skyWanted.key===skyCompleted||skyWorkerFailed)return;
  try{
   if(!skyWorker){skyWorker=new Worker(new URL('atmosphere-worker.js',atmosphereScript));
    skyWorker.onerror=()=>{skyWorkerFailed=true;skyPending=null;skyWorker.terminate();skyWorker=null;status('Atmosphere worker unavailable; using the base sky. Reload to retry.');};
    skyWorker.onmessage=({data:message})=>{
     const p=skyPending;skyPending=null;
     if(p&&message.key===skyWanted?.key){
      skyImage=document.createElement('canvas');skyImage.width=p.width;skyImage.height=p.height;
      const usage={satellite:0,forecast:0,clear:0};const frameSatellite=typeof SatelliteClouds!=='undefined'?SatelliteClouds.imageInfo(p.time,site().lat,site().lon):null;
      const g=skyImage.getContext('2d'),image=g.createImageData(p.width,p.height);
      for(let y=0;y<p.height;y++)for(let x=0;x<p.width;x++){
       const az=p.focus+(x/p.width-.5)*p.fov,alt=Math.min(90,Math.max(.15,(p.base-y/p.height*p.h)/p.scale)),i=(y*p.width+x)*3;
       const baseRGB=Array.from(message.pixels.subarray(i,i+3)),rgb=p.backgroundOnly?baseRGB:clouds(baseRGB,alt,az,p.time,p.sunAlt,true,true,usage);
       image.data.set([...GlowModel.display(rgb),255],(y*p.width+x)*4);
      }
      let total=0;for(let k=0;k<image.data.length;k+=4)total+=(image.data[k]+image.data[k+1]+image.data[k+2])/3;lastFrameHealth={frameTime:p.time,sunAltitude:p.sunAlt,meanPixel:total/(p.width*p.height),backgroundOnly:!!p.backgroundOnly,renderedAt:Date.now(),usage,satellite:frameSatellite,optics:p.options,aod:p.aod,observer:p.observer,weatherFetchedAt,weather:weather(p.time)};
      g.putImageData(image,0,0);skyPresented={site:p.site,time:p.time,sunAlt:p.sunAlt};skyCompleted=message.key;draw();
     }
     pumpSky();
    };
   }
   skyPending=skyWanted;skyWorker.postMessage(skyPending);
  }catch(e){skyWorkerFailed=true;skyPending=null;status('Atmosphere worker unavailable; using the base sky.');}
 }
 function renderSky(ctx,v){syncSkyMode();
  if(!$('atmosphereEnabled').checked||document.hidden)return;
  const p=site();if(typeof SatelliteClouds!=='undefined')SatelliteClouds.update(currentTime,p.lat,p.lon);
  const {focus,scale,base,w,h}=v,s=geometry(Math.round(currentTime/1000)*1000),width=64,height=28;
  const backgroundOnly=typeof SatelliteClouds!=='undefined'&&SatelliteClouds.updating;
  if(backgroundOnly){if(!cloudWaitSince)cloudWaitSince=Date.now();
   if(SkyFramePolicy.hold(skyPresented,{site:renderedKey,time:currentTime,sunAlt:s.alt,waitMs:Date.now()-cloudWaitSince})){skyWanted=null;if(skyImage)ctx.drawImage(skyImage,0,0,w,h);return;}
  }else cloudWaitSince=0;
  const key=[backgroundOnly,JSON.stringify(optics()),renderedKey,Math.round(s.alt*5),Math.round(s.az),Math.round(focus),Math.round(w/h*100),Math.round(base),Math.round(scale),Math.round(VIEW_FOV),aod(),result.terrain.observer_m,$('candidateUseWeather').checked,weatherSite,weatherFetchedAt,Math.floor(currentTime/60000),typeof SatelliteClouds==='undefined'?0:SatelliteClouds.revision].join(':');
  skyWanted={backgroundOnly,site:renderedKey,options:optics(),key,focus,scale,base,w,h,width,height,fov:VIEW_FOV,sunAlt:s.alt,sunAz:s.az,aod:aod(),observer:result.terrain.observer_m,time:currentTime};
  pumpSky();if(skyImage)ctx.drawImage(skyImage,0,0,w,h);
 }
 function invalidate(){analysisKey='';skyKey='';skyCompleted='';skyWanted=null;}
 function requestRefresh(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;refresh();});}
 for(const id of ['candidateAod','atmosphereEnabled','spectralEnabled','ozoneDU'])$(id).addEventListener('change',()=>{invalidate();draw();refresh();});
 $('showColorComponents').onchange=refresh;
 $('peakPadding').onchange=()=>{$('peakPadding').value=padding();refresh();};
 $('colorTime').oninput=()=>{const a=buildAnalysis();if(a&&a.samples.length){playing=false;updatePlay();previewPrediction(navigationFocus?.prediction||result,a.samples[+$('colorTime').value].t);refresh();}};
 $('jumpColorPeak').onclick=()=>{const a=buildAnalysis();if(a&&a.peak){playing=false;updatePlay();previewPrediction(navigationFocus?.prediction||result,a.peak.t);centerSunset();refresh();}};
 $('eventMode').addEventListener('change',()=>{navigationFocus=null;countdownSelection=null;invalidate();requestRefresh();});
 $('time').addEventListener('input',requestRefresh);
 // Intercept only single-pointer horizontal drags in timeline mode. Pan mode
 // leaves the original production pointer and pinch behavior in place.
 canvas.addEventListener('pointerdown',e=>{if($('candidateGesture').value!=='time'||!result)return;if(!e.isPrimary){e.stopImmediatePropagation();return;}if(e.button!==0)return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,t:realTimeView?Date.now():currentTime,active:false};e.stopImmediatePropagation();},{capture:true});
 canvas.addEventListener('pointermove',e=>{if(!gesture||gesture.id!==e.pointerId)return;e.stopImmediatePropagation();const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;if(!gesture.active){if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;if(Math.abs(dy)>Math.abs(dx)){gesture=null;return;}gesture.active=true;playing=false;realTimeView=false;realtimeRequested=false;updatePlay();canvas.setPointerCapture(e.pointerId);}const a=buildAnalysis();if(a.samples.length)setTime(gesture.t-dx/Math.max(1,canvas.getBoundingClientRect().width)*(a.samples.at(-1).t-a.samples[0].t));requestRefresh();},{capture:true});
 function finish(e){if(!gesture||gesture.id!==e.pointerId)return;e.stopImmediatePropagation();gesture=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);requestRefresh();}
 $('candidateGesture').onchange=()=>{gesture=null;document.querySelectorAll('[data-gesture]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.gesture===$('candidateGesture').value)));canvas.style.touchAction=$('candidateGesture').value==='time'?'pan-y':'none';document.querySelector('.view-tools > span').textContent=$('candidateGesture').value==='time'?'SWIPE TO CHANGE TIME · SELECT PAN MODE TO LOOK AROUND':'DRAG TO PAN · PINCH TO ZOOM · SCROLL TO CHANGE TIME';};$('candidateGesture').onchange();
 for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,finish,{capture:true});
 const weatherPreference='localsunset.atmosphere.candidate.weatherEnabled',weatherCache='localsunset.atmosphere.candidate.weatherCache.v4';
 let weatherRequest=null,weatherRequestId=0,weatherPendingKey='',weatherFetchedAt=0;
 const weatherAttempts=new Map(),weatherRetries=new Map();
 try{$('candidateUseWeather').checked=localStorage.getItem(weatherPreference)!=='false';const cached=JSON.parse(localStorage.getItem(weatherCache)||'null');if(cached&&cached.data?.hourly?.time?.length&&Number.isFinite(cached.fetchedAt)){weatherData=cached.data;weatherSite=cached.site;weatherFetchedAt=cached.fetchedAt;}}catch(e){}
 if($('candidateUseWeather').checked)$('candidateWeatherStatus').textContent=(weatherData?'Cached cloud forecast from '+new Date(weatherFetchedAt).toLocaleString()+' · automatic updates active.':'Local cloud estimate enabled · checking forecast automatically.');
 async function ensureWeather(){
  const checkbox=$('candidateUseWeather');if(!checkbox.checked||!result||!renderedKey||calculationPending||resultDirty||document.hidden)return;
  const p=site(),target=p.lat+','+p.lon,time=realTimeView?Date.now():currentTime,key=target+'|'+new Date(time).toISOString().slice(0,10),now=Date.now();
  if(weatherRequest&&weatherPendingKey!==key){weatherRequestId++;weatherRequest.abort();weatherRequest=null;weatherPendingKey='';}
  if(!ForecastRefresh.needed({enabled:true,ready:true,pending:!!weatherRequest,now,target,dataSite:weatherSite,hasData:!!weatherData,fetchedAt:weatherFetchedAt,covered:weatherSite===target&&!!GlowModel.weatherAt(weatherData,time),lastAttempt:weatherAttempts.get(key)||0,retryAt:weatherRetries.get(key)||0}))return;
  const id=++weatherRequestId,controller=new AbortController();weatherRequest=controller;weatherPendingKey=key;weatherAttempts.set(key,now);const timer=setTimeout(()=>controller.abort(),40000);checkbox.setAttribute('aria-busy','true');
  $('candidateWeatherStatus').textContent='Updating local cloud forecast automatically…';
  try{
   const u=new URL('https://api.open-meteo.com/v1/forecast');Object.entries({latitude:p.lat,longitude:p.lon,precipitation_unit:'mm',hourly:'precipitation,precipitation_probability,rain,showers,snowfall,wind_speed_10m,wind_direction_10m,temperature_2m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high',wind_speed_unit:'mph',temperature_unit:'celsius',timezone:'GMT',forecast_days:7}).forEach(([k,v])=>u.searchParams.set(k,v));
   const r=await fetch(u.href,{signal:controller.signal});if(!r.ok)throw Error('Weather provider returned '+r.status);const data=await r.json();if(!data.hourly?.time?.length)throw Error('No hourly forecast available.');
   if(id!==weatherRequestId||!checkbox.checked)return;
   const current=site();if(current.lat+','+current.lon!==target)return;
   weatherData=data;weatherSite=target;weatherFetchedAt=Date.now();weatherRetries.delete(key);
   try{localStorage.setItem(weatherCache,JSON.stringify({site:weatherSite,fetchedAt:weatherFetchedAt,data:weatherData}));}catch(e){}
   $('candidateWeatherStatus').textContent='Forecast updated '+new Date(weatherFetchedAt).toLocaleString()+'. Refreshes automatically about every 30 minutes and when the location or required coverage changes.'+(!GlowModel.weatherAt(data,time)?' Selected time is outside the available forecast.':'');
  }catch(e){if(id===weatherRequestId&&checkbox.checked){weatherRetries.set(key,Date.now()+ForecastRefresh.retryDelay);$('candidateWeatherStatus').textContent='Forecast refresh unavailable. Retrying automatically in 5 minutes; the last available forecast is retained where applicable.';}}
  finally{clearTimeout(timer);if(id===weatherRequestId){weatherRequest=null;weatherPendingKey='';checkbox.removeAttribute('aria-busy');invalidate();draw();refresh();}}
 }
 $('candidateUseWeather').onchange=()=>{
  const checkbox=$('candidateUseWeather');try{localStorage.setItem(weatherPreference,String(checkbox.checked));}catch(e){}
  if(!checkbox.checked){weatherRequestId++;if(weatherRequest)weatherRequest.abort();weatherRequest=null;weatherPendingKey='';checkbox.removeAttribute('aria-busy');$('candidateWeatherStatus').textContent='Local cloud estimate off.';}
  else{$('candidateWeatherStatus').textContent='Local cloud estimate enabled · automatic updates active.';weatherRetries.clear();}
  invalidate();draw();refresh();
 };
 let returnEventPending=true,returnEventBusy=false;
 function selectReturnEvent(){returnEventPending=true;return applyReturnEvent();}
 async function applyReturnEvent(){
  if(!returnEventPending||returnEventBusy)return;
  if(!result||!renderedKey||calculationPending||resultDirty||navigationBusy||remoteApplying||followsRemoteDisplay)return;
  const source=result,mode=$('eventMode').value,now=Date.now(),date=IdleMode.localDay(now,result.timezone);
  returnEventBusy=true;
  try{
   const prediction=await predictionForDay(date);
   if(!returnEventPending||result!==source||$('eventMode').value!==mode||document.hidden||calculationPending||resultDirty)return;
   const p=site(),observer=new Astronomy.Observer(p.lat,p.lon,prediction.terrain.observer_m),start=prediction.timeline[0].t,end=prediction.timeline.at(-1).t;
   const events=['sunrise','sunset'].map(mode=>{const e=Astronomy.SearchRiseSet('Sun',observer,mode==='sunrise'?1:-1,new Date(start),(end-start)/86400000);return {mode,t:e&&e.date.getTime()<end?e.date.getTime():null};});
   const selected=EventNavigation.nearbyMode(events,now);returnEventPending=false;if(!selected)return;
   navigationFocus=null;countdownSelection=null;$('eventMode').value=selected;
   previewPrediction(prediction,now);enableLiveSky();syncEventControls();invalidate();draw();refresh();persistScene();persistView();
  }catch(error){returnEventPending=false;/* Retain the current view if today's events are unavailable. */}
  finally{returnEventBusy=false;}
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){selectReturnEvent();ensureWeather();}});
 window.addEventListener('pageshow',()=>selectReturnEvent());
 $('eventMode').addEventListener('change',()=>{returnEventPending=false;});
 setInterval(()=>{if(returnEventPending&&!document.hidden)applyReturnEvent();},500);
 // Keep the graph cursor synced to playback, wheel, clocks and saved views.
 setInterval(requestRefresh,1000);
 return {selectReturnEvent,weatherAt:weather,precipitationText,imageInfo:()=>({frame:lastFrameHealth,selectedTime:realTimeView?Date.now():currentTime,realtime:realTimeView,atmosphere:$('atmosphereEnabled').checked,rendering:!!skyPending,workerFailed:skyWorkerFailed}),diagnostics:()=>({...lastFrameHealth,selectedTime:currentTime,realtime:realTimeView,loading:typeof SatelliteClouds!=='undefined'&&SatelliteClouds.updating}),renderSky,invalidate,refresh,buildAnalysis,refreshProjector,drawCompass,jumpMilestone};
})();

async function initializeCandidate(){
 if(document.body.dataset.browserEdition==='false'&&controllerPage){try{const state=await api('/api/display-config');if(state.config){followsRemoteDisplay=true;lastDisplayRevision=0;await applyRemoteDisplay(state);await followHDMIView();CandidateAtmosphere.refresh();return;}}catch(error){status('Shared scene unavailable: '+error.message);}}
 if(!result&&terrainSelectionRestored){if(realtimeRequested)await calculateToday();else await calculateCurrent();CandidateAtmosphere.refresh();return;}
 if(!TerrainOption.enabled&&!result){if(!$('lat').value){$('lat').value=39.6888;$('lon').value=-105.156;$('height').value=2;$('date').value=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Denver',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());currentName=displayedName='ZIP 80228 · approximate area center';}await calculateCurrent();CandidateAtmosphere.refresh();return;}
 if(result){CandidateAtmosphere.invalidate();draw();CandidateAtmosphere.refresh();await calculateCurrent();return;}
 try{
  const r=await fetch('../terrain-80228.json');if(!r.ok)throw Error('Default terrain unavailable');const fixture=await r.json();
  for(const [key,value] of Object.entries({lat:fixture.lat,lon:fixture.lon,height:fixture.height,radius:60,zoom:10,source:'global'}))$(key).value=value;
  $('date').value=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Denver',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  currentName=displayedName='ZIP 80228 · approximate area center';$('search').value='80228';$('zip').value='80228';$('zipCity').value='Colorado · ZIP area center';
  const input=calculationInput();await WebCache.put('horizon:'+JSON.stringify([1,input.lat,input.lon,input.height,input.radius,input.zoom,input.source]),fixture.terrain);
  TerrainOption.remember(input,fixture.terrain);result=BrowserSolar.calculate(input.lat,input.lon,input.date,'America/Denver',fixture.terrain);renderedKey=JSON.stringify(input);resultDirty=false;
  showResult();updatePlaceTitle();persistScene();CandidateAtmosphere.refresh();status('ZIP 80228 test terrain ready · modeled atmosphere · no live weather.');
 }catch(e){status(e.message);}
}
$('candidateTerrainEnabled').onchange=async()=>{
 if(calculationPending){$('candidateTerrainEnabled').checked=TerrainOption.enabled;return;}
 TerrainOption.set($('candidateTerrainEnabled').checked);CandidateAtmosphere.invalidate();syncTerrainVisibility();
 if(TerrainOption.enabled){await calculateCurrent();}
 else {try{const input=calculationInput();if(result&&renderedKey){const prior=JSON.parse(renderedKey);if(prior.lat===input.lat&&prior.lon===input.lon)TerrainOption.remember(input,result.terrain);}await TerrainOption.resolveGround(input);result=TerrainOption.calculate(input);renderedKey=JSON.stringify(input);displayedName=currentName;resultDirty=false;showResult(true);updatePlaceTitle();persistScene();status('Surrounding terrain disabled. Ground elevation retained; unobstructed sky calculated.');}catch(e){status(e.message);}}
 CandidateAtmosphere.invalidate();syncTerrainVisibility();draw();CandidateAtmosphere.refresh();
};
syncTerrainVisibility();initializeCandidate().then(()=>CandidateAtmosphere.selectReturnEvent());
