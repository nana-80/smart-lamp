const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');

function load(path, imports={}) {
  const js=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  const mod={exports:{}};
  new Function('require','module','exports',js)(name=>imports[name],mod,mod.exports);
  return mod.exports;
}
const colours=load('utils/pickerColour.ts');

test('white tone round-trips from a saved colour and stays inside the wheel',()=>{
  for(const x of [-0.45,-0.3,0,0.3,0.45]) {
    const saved=colours.whiteFromPoint({x,y:0});
    assert.ok(Math.abs(colours.pointFromWhite(saved).x-x)<0.005);
  }
  const clamped=colours.wheelPoint(1,1,0.45);
  assert.ok(Math.abs(Math.hypot(clamped.x,clamped.y)-0.45)<0.00001);
});

test('release keeps the exact last-painted point through stale updates and matching acknowledgement',()=>{
  const values=[], actions={}, notifications=[];
  let reaction, paint;
  const pan={};
  for(const method of ['enabled','minDistance','maxPointers']) pan[method]=()=>pan;
  for(const method of ['onBegin','onUpdate','onFinalize']) pan[method]=fn=>{actions[method]=fn; return pan;};
  const {useColourPickerGesture}=load('hooks/useColourPickerGesture.ts',{
    react:{useEffect:fn=>fn(),useRef:current=>({current}),useCallback:fn=>fn},
    'react-native-gesture-handler':{Gesture:{Pan:()=>pan}},
    'react-native-reanimated':{
      useSharedValue:current=>{const box={get:()=>current,set:next=>{current=next;}}; values.push(box);return box;},
      useAnimatedReaction:(prepare,react)=>{reaction=()=>react(prepare());},
      useAnimatedStyle:fn=>{paint=fn; return {};},
    },
    'react-native-worklets':{scheduleOnRN:(fn,...args)=>fn(...args)},
    '../utils/pickerColour':colours,
  });
  const original='#FFF0DC';
  useColourPickerGesture({size:100,colour:original,disabled:false,syncFailed:false,radius:0.45,
    fromPoint:colours.whiteFromPoint,toPoint:colours.pointFromWhite,onChange:(...args)=>notifications.push(args)});
  actions.onBegin({x:50,y:50});
  actions.onUpdate({x:70,y:68});
  const dragged=paint().transform;
  actions.onFinalize({x:0,y:0});
  const [released,final]=notifications.at(-1);
  assert.equal(final,true);
  assert.equal(released,colours.whiteFromPoint({x:0.2,y:0.18}));
  const publish=(colour,syncFailed=false)=>{values[0].set({colour,disabled:false,syncFailed}); reaction();};
  publish(original);
  assert.deepEqual(paint().transform,dragged);
  publish(released);
  assert.deepEqual(paint().transform,dragged);
  publish(original,true);
  assert.notDeepEqual(paint().transform,dragged);
});
