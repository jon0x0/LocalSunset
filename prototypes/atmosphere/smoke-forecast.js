/* Column AOD drives the existing aerosol model; brown carbon is diagnostic only. */
(function(root){
 function at(data,t){
  if(!data||!Number.isFinite(t)||t<data.time[0]||t>data.time.at(-1))return null;
  let i=0;while(i+1<data.time.length&&data.time[i+1]<=t)i++;
  const j=Math.min(i+1,data.time.length-1),f=i===j?0:(t-data.time[i])/(data.time[j]-data.time[i]);
  const value=k=>Number.isFinite(data[k]?.[i])&&(f===0||Number.isFinite(data[k]?.[j]))?data[k][i]+(f===0?0:(data[k][j]-data[k][i])*f):null;
  const total=value('totexttau');return total===null?null:{total,smoke:value('brexttau')};
 }
 const significant=v=>!!v&&Number.isFinite(v.smoke)&&v.smoke>=.1;
 const api={at,significant,revision:0};root.SmokeForecast=api;
 if(typeof module!=='undefined')module.exports=api;
 if(typeof document==='undefined')return;
 const toggle=document.getElementById('wildfireSmokeEnabled');
 const note=document.getElementById('wildfireSmokeStatus');
 const warning=document.createElement('div');warning.className='smoke-effect-notice';warning.setAttribute('role','status');warning.hidden=true;
 warning.style.cssText='position:absolute;left:12px;right:12px;top:12px;padding:8px 12px;background:rgba(55,29,8,.88);color:#ffe0a0;border:1px solid #dca65c;border-radius:6px;pointer-events:none;z-index:10;font-size:13px';
 document.querySelector('.scene').append(warning);
 let data=null,key='',pending='',attempt=0,loaded=0,lastError='';
 const changed=()=>{api.revision++;if(typeof CandidateAtmosphere!=='undefined'){CandidateAtmosphere.invalidate();CandidateAtmosphere.refresh();draw();}};
 toggle.checked=true;
 try{toggle.checked=localStorage.getItem('localsunset.nasa-aerosol')!=='false';}catch(e){}
 toggle.onchange=()=>{try{localStorage.setItem('localsunset.nasa-aerosol',String(toggle.checked));}catch(e){}attempt=0;changed();};
 api.value=(t,p)=>toggle.checked&&p&&key===p.lat+','+p.lon?at(data,t):null;
 api.update=async(p,t)=>{
  warning.hidden=true;
  if(!toggle.checked){note.textContent='Manual haze (AOD) is in use.';return;}
  if(!p)return;
  const target=p.lat+','+p.lon,v=api.value(t,p);
  warning.hidden=!significant(v);
  if(!warning.hidden)warning.textContent='Wildfire smoke may noticeably affect this sunset · NASA brown-carbon AOD '+v.smoke.toFixed(2)+'. Color and brightness may change.';
  const coverage=data&&key===target?'Available NASA forecast: '+new Date(data.time[0]).toLocaleString()+' – '+new Date(data.time.at(-1)).toLocaleString()+'. ':'';
  note.textContent=v?'NASA GEOS-FP · total AOD '+v.total.toFixed(3)+' · brown-carbon smoke AOD '+(v.smoke===null?'unavailable':v.smoke.toFixed(3))+' · grid '+data.lat.toFixed(2)+'°, '+data.lon.toFixed(2)+'° · retrieved '+new Date(data.fetchedAt).toLocaleString()+'. Fixed aerosol height profile; color estimate is approximate.':pending?'Fetching NASA aerosol forecast… Clouds display without waiting.':coverage?coverage+(t<data.time[0]||t>data.time.at(-1)?'Selected time is outside this range.':'Aerosol values are missing at the selected time.')+' Manual haze is in use.':(lastError||'NASA forecast has not loaded yet.')+' Manual haze is in use.';
  if(pending||Date.now()-attempt<300000||(target===key&&Date.now()-loaded<1800000))return;
  pending=target;attempt=Date.now();note.textContent='Fetching NASA aerosol forecast… Clouds display without waiting.';const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),110000);
  try{
   const r=await fetch('/smoke-forecast?'+new URLSearchParams({lat:p.lat,lon:p.lon}),{signal:controller.signal});if(!r.ok)throw Error(r.status===404?'This server lacks the NASA endpoint; restart the candidate server.':'NASA download failed (HTTP '+r.status+'); retrying automatically.');
   const next=await r.json();if(!Array.isArray(next.time)||!next.time.length||!Array.isArray(next.totexttau))throw Error('Invalid NASA data');
   data=next;key=target;loaded=Date.now();lastError='';
  }catch(e){lastError=e.name==='AbortError'?'NASA download timed out; retrying automatically.':e.message;}
  finally{pending='';clearTimeout(timer);changed();}
 };
})(globalThis);
