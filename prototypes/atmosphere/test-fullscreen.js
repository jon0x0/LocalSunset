const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/candidate-layout.js','utf8');
async function check(native){
 const classes=new Set(),handlers={},button={setAttribute(k,v){this[k]=v;},focus(){}};
 const document={body:{classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)}},createElement:()=>button,addEventListener:(k,v)=>handlers[k]=v,fullscreenElement:null,exitFullscreen:async()=>{document.fullscreenElement=null;handlers.fullscreenchange();}};
 const workbench={};if(native)workbench.requestFullscreen=async()=>{document.fullscreenElement=workbench;};
 const home={append(n){n.parentNode=this;}},dock={append(n){n.parentNode=this;}},gestureButtons={parentNode:home};
 const c={document,workbench,drawer:{open:true},dock,gestureButtons,requestAnimationFrame:f=>f(),draw(){}};vm.createContext(c);
 vm.runInContext(source.slice(source.indexOf(" const expand=document.createElement('button')"),source.indexOf(' navigation.append(modeLabel')),c);
 await button.onclick();assert(classes.has('sky-expanded'));assert.equal(button.textContent,'Exit fullscreen');assert.equal(button['aria-pressed'],'true');assert.equal(gestureButtons.parentNode,dock);
 await button.onclick();assert(!classes.has('sky-expanded'));assert.equal(document.fullscreenElement,null);assert.equal(button.textContent,'Fullscreen');assert.equal(gestureButtons.parentNode,home);
 await button.onclick();handlers.keydown({key:'Escape'});await Promise.resolve();assert(!classes.has('sky-expanded'));assert.equal(document.fullscreenElement,null);
 await button.onclick();document.fullscreenElement=null;handlers.fullscreenchange();assert(!classes.has('sky-expanded'));
 workbench.requestFullscreen=()=>new Promise(()=>{});
 button.onclick();assert(classes.has('sky-expanded'));assert.equal(gestureButtons.parentNode,dock);
 button.onclick();assert(!classes.has('sky-expanded'));assert.equal(gestureButtons.parentNode,home);
}
(async()=>{await check(true);await check(false);console.log('Fullscreen enter, exit button, Escape, browser exit and mobile fallback passed');})().catch(e=>{console.error(e);process.exitCode=1;});
