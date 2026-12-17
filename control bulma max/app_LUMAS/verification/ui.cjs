// Offline JSX handler smoke test with lightweight stubs, not a native renderer.
const fs = require('node:fs'),path = require('node:path'),assert = require('node:assert/strict');
// These dependencies are present in app_LUMAS's supplied package-lock.
const babel = require('@babel/core');
const root = path.resolve(__dirname, '../src/screens');
function transform(file) {
  return babel.transformSync(fs.readFileSync(file,'utf8'),{
    filename:file,configFile:false,babelrc:false,
    plugins:[
      ['@babel/plugin-transform-typescript',{isTSX:file.endsWith('.tsx')}],
      ['@babel/plugin-transform-react-jsx',{runtime:'automatic'}],
      '@babel/plugin-transform-modules-commonjs',
    ],
  }).code;
}
const calls=[],animated=[],refs={},cache={},allEffects=[];
let current,step=0;
const getSlot=(factory)=> {
 const i = step++;
 if (!current[i]) current[i]=factory();
 return current[i];
};
const useState=(init)=>{
 let point=getSlot(()=>({v:typeof init === 'function'?init():init}));
 return [point.v,v=>point.v=typeof v==='function'?v(point.v):v];
};
function changed(c,deps){
 const isNew=!c.deps||deps.length!==c.deps.length||c.deps.some((d,i)=>d!==deps[i]);
 c.deps=deps;return isNew;
}
const useEffect=(fn,deps)=> {
 const c=getSlot(()=>({}));
 if(changed(c,deps)){
   c.clean?.(); c.clean=fn(); if (c.clean) allEffects.push(c.clean);
 }
};
const react={memo:fn=>fn,useRef:v=>getSlot(()=>({current:v})),useState,useEffect,useLayoutEffect:useEffect,useCallback:fn=>fn,
 useMemo:(fn,deps)=>{const c=getSlot(()=>({}));if(changed(c,deps))c.v=fn();return c.v;}};
const jsx=(type,props,key)=>({type,props,key});
const newSub=()=>({remove(){}});
const rn={
  View:'View',Text:'Text',Image:'Image',Pressable:'Pressable',ScrollView:'ScrollView',Modal:'Modal',
  AppState:{currentState:'active',addEventListener:newSub},BackHandler:{addEventListener:newSub},
  AccessibilityInfo:{isReduceMotionEnabled:async()=>false,addEventListener:newSub},
  Easing:{linear:v=>v,cubic:v=>v*v*v,out:x=>x,inOut:x=>x},
  StyleSheet:{create:v=>v,hairlineWidth:.5,absoluteFill:{}},
  PanResponder:{create:panHandlers=>({panHandlers})},useWindowDimensions:()=>({width:390,height:844}),
  Animated:{Image:'Animated.Image',View:'Animated.View',Value:class {
    constructor(value){this.value=value;} setValue(v){this.value=v;} interpolate(o){return o;}
  },loop:v=>v,timing:(target,opts)=>{assert.equal(opts.useNativeDriver,true);return {start(){animated.push(opts)},stop(){}};}},
};
function load(file) {
 if(cache[file]) return cache[file];
 const s=transform(file);
 const mod={exports:{}};
 const req = id=>{
  if (id==='react') return react;
  if (id.endsWith('jsx-runtime'))return {jsx,jsxs:jsx,Fragment:'Fragment'};
  if(id==='react-native')return rn;
  if(id==='react-native-safe-area-context')return {SafeAreaView:'SafeAreaView'};
  if(id==='lucide-react-native')return new Proxy({},{get:(_,k)=>k});
  if(id==='../services/devices')return {sendDeviceCommand:async(...args)=>calls.push(args.slice(0,4))};
  if(/\.(png|jpg)$/.test(id)){
    const p=path.resolve(path.dirname(file),id);assert.ok(fs.statSync(p).size>50);return id;
  }
  if(id.startsWith('.'))return load(path.resolve(path.dirname(file),id+(id.endsWith('control')?'.ts':'.tsx')));
  throw Error('unexpected module '+id);
 };
 new Function('require','exports','module',s)(req,mod.exports,mod);
 cache[file]=mod.exports;
 return mod.exports;
}
const Screen=load(path.join(root,'BulmaMaxControlScreen.tsx')).default;
let nodes=[],texts=[];
function walk(node,p='root'){
 if (node==null || typeof node==='boolean')return;
 if(typeof node==='string'||typeof node==='number'){texts.push(node);return;}
 if(Array.isArray(node)) {node.forEach((child,i)=>walk(child,p+'.'+i));return;}
 const {props,type}=node;assert.ok(type,'missing component at '+p);
 if(typeof type==='function') {
   const id=p+':'+type.name;
   current=refs[id]??=[]; step=0;
   walk(type(props),id);return;
 }
 nodes.push(node);
 if(props.ref && type==='View' && props.onLayout){
   props.ref.current={measure:fn=>fn(0,0,348,100,21,300)};
   props.onLayout();
 }
 walk(props.children,p+'.child');
}
let device={id:'abc',name:'Bulma Max',model:'Bulma Max',kind:'air',online:true,power:true,led:false,childLock:false,pm25:28,fanLevel:1,filterLife:87};
let backs=0;
function render(){
 nodes=[];texts=[];
 walk(Screen({device,user:{uid:'u'},onBack:()=>backs++}));
}
function byId(testID){ const n=nodes.find(n=>n.props.testID===testID);assert.ok(n,testID);return n.props; }
function press(testID){ const p=byId(testID);(p.onPressIn??p.onPress)();return p; }
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 render();await flush();render();
 assert.ok(texts.includes('28'));assert.ok(texts.includes('87%'));
 assert.equal(nodes.filter(n=>n.type==='Animated.Image').length,2);
 press('bulma-speed-2');render();
 assert.equal(byId('bulma-speed-2').accessibilityState.checked,true);
 await flush();assert.deepEqual(calls,[['u','abc','fanLevel',2]]);
 device={...device,fanLevel:2,pm25:0};render();render();assert.ok(texts.includes('0'));
 const sw=nodes.find(n=>n.props.onPanResponderRelease).props;
 assert.equal(sw.onMoveShouldSetPanResponderCapture(null,{dx:15,dy:48,numberActiveTouches:1}),false);
 assert.equal(sw.onMoveShouldSetPanResponderCapture(null,{dx:22,dy:4,numberActiveTouches:1}),true);
 sw.onPanResponderGrant(null,{moveX:320});render();assert.equal(byId('bulma-speed-3').accessibilityState.checked,true);
 sw.onPanResponderTerminate();render();await flush();assert.equal(calls.length,1);
 sw.onPanResponderGrant(null,{moveX:340});sw.onPanResponderRelease(null,{moveX:340});
 await flush();assert.deepEqual(calls.at(-1),['u','abc','fanLevel',3]);
 device={...device,fanLevel:3};render();render();
 press('bulma-tab-0');press('bulma-tab-1');await flush();assert.equal(calls.length,2);
 press('bulma-led');render();assert.equal(byId('bulma-led').accessibilityState.checked,true);await flush();
 device={...device,led:true};render();render();
 press('bulma-lock');render();await flush();
 assert.equal(byId('bulma-lock').accessibilityState.checked,true);assert.ok(byId('bulma-speed-1').disabled);
 device={...device,childLock:true};render();render();assert.ok(byId('bulma-power').disabled);
 press('bulma-lock');await flush();device={...device,childLock:false};render();render();
 press('bulma-power');await flush();device={...device,power:false};render();render();
 assert.ok(texts.includes('Đã tắt'));assert.ok(!texts.includes('0'));
 assert.equal(nodes.filter(n=>n.type==='Animated.Image').length,0);
 assert.deepEqual(calls.slice(2).map(c=>c.slice(2)),[['led',true],['lock',true],['lock',false],['power',false]]);
 byId('bulma-settings').onPress();render();assert.ok(texts.includes('Giảm chuyển động'));
 nodes.find(n=>n.type==='Modal').props.onRequestClose();render();
 byId('bulma-back').onPress();assert.equal(backs,1);
 assert.ok(animated.some(a=>a.duration===280));assert.ok(animated.some(a=>a.duration===11400));
 console.log('JSX simulated press, swipe, cancel, lock, LED, power, PM2.5, modal and back passed. Native driver configured for all simulated animations.');
 console.log(calls);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>allEffects.forEach(f=>f()));
