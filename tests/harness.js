// Runs the game's real physics, track and rivals without a browser. Usage: see run.sh
var window = this, self = this, performance = { now: () => Date.now() }, devicePixelRatio = 1, navigator = {}, location = {}, sessionStorage = { getItem() { return null; }, setItem() { } }, localStorage = sessionStorage, document = { createElement: () => ({ getContext: () => null, style: {} }), getElementById: () => null, addEventListener() { } }, setTimeout = f => f, console = { log: print, error: print, warn: print };
function addEventListener() { }
var ROOT = arguments[0], SUITE = arguments[1], ID = arguments[2] || '';
var FILES = ['core', 'glsl', 'sky', 'textures', 'stage', 'terrain', 'render', 'vegetation', 'water', 'people', 'platforms', 'carmodel', 'systems', 'dynamics', 'car', 'driver', 'rivals'];
var STUB = "\n;(()=>{for(const k of ['tex','mesh','instances','prog','chunk','mips','draw']) GLX[k]=()=>({}); GLX.gl=new Proxy({}, {get:()=>()=>0});})();";
var code = FILES.map(f => readFile(ROOT + '/js/' + f + '.js').replace("'use strict';", '') + (f === 'core' ? STUB : '')).join('\n;\n');
(0, eval)(code + '\n;(async()=>{ await R.stage.build(async()=>{}); R.env=Object.assign(R.env||{},{wind:[0,0,0],time:0}); globalThis.SUITE="' + SUITE + '"; globalThis.ID="' + ID + '"; try{ ' + readFile(ROOT + '/tests/suites.js') + ' }catch(e){ print("FAIL | '+SUITE+' '+ID+' | crashed | "+e+" "+(e.stack||"").split("\\n").slice(0,3).join(" ")); } })();');
drainMicrotasks();
