const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/candidate-layout.js','utf8');
const classes=new Set(),queue=[],observers=[];
const document={body:{classList:{contains:c=>classes.has(c),add(c){classes.add(c);queue.push(...observers);},remove(c){classes.delete(c);queue.push(...observers);}}}};
const context={document,recoveryTimer:null,clearTimeout(){},revealSkyRecovery(){document.body.classList.add('sky-controls-awake');},rememberSkyButton(){},MutationObserver:class{constructor(fn){this.fn=fn;}observe(){observers.push(this.fn);}}};
vm.createContext(context);
// Exercise every body-class observer, including any accidentally reintroduced duplicate.
for(const line of source.split('\n').filter(l=>l.includes(".observe(document.body")))vm.runInContext(line,context);
function settle(){let count=0;while(queue.length){assert(++count<10,'Body class observer must settle without starving input');queue.shift()();}}
document.body.classList.add('sky-expanded');settle();
document.body.classList.remove('sky-expanded');settle();
document.body.classList.add('sky-only');settle();assert(classes.has('sky-controls-awake'));
document.body.classList.remove('sky-only');settle();assert(!classes.has('sky-controls-awake'));
console.log('Fullscreen and sky-only class observers settle without an input-blocking mutation loop');
