import type { EffectName } from './effectCatalog';

type RGB = readonly [number, number, number];
const spectrum = [[255,0,0],[255,165,0],[0,255,0],[0,210,255],[0,15,255],[210,0,255]] as const;
const aurora = [[10,210,125],[32,95,225],[165,25,230],[12,174,164]] as const;
const sea = [[5,31,120],[10,100,200],[25,210,205],[10,142,145]] as const;
const wrap = (n:number) => n-Math.floor(n);
const clamp = (n:number) => Math.max(0,Math.min(1,n));
const smooth = (n:number) => {const t=clamp(n);return t*t*(3-2*t);};
const triangle = (n:number) => 1-Math.abs(2*wrap(n)-1);
const wave = (n:number) => smooth(triangle(n));
const blend = (a:RGB,b:RGB,t:number):RGB => [
  a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,
];
const palette = (stops:readonly RGB[],phase:number,soften=1) => {
  const cursor=wrap(phase)*stops.length;
  const i=Math.floor(cursor);
  return blend(stops[i],stops[(i+1)%stops.length],smooth((cursor-i-1+soften)/soften));
};
const noise = (seed:number) => {
  const hashed=Math.imul((seed ^ 61) ^ (seed >>> 16),0x27d4eb2d);
  return ((hashed ^ (hashed >>> 15)) & 255)/255;
};
const variation = (step:number,seed:number) => {
  const index=Math.floor(step), t=smooth(wrap(step));
  return noise(index+seed)*(1-t)+noise(index+seed+1)*t;
};
const toHex = (rgb:RGB) => '#' + rgb.map(channel=>Math.round(channel).toString(16).padStart(2,'0')).join('');

export function effectFrame(name:EffectName, cycles:number, position:number, base:RGB, strip:boolean) {
  const phase=wrap(cycles);
  let colour=base;
  let level=1;
  switch(name) {
    case 'static': break;
    case 'pulse': level=1-0.75*triangle(phase); break;
    case 'breathing': level=0.12+0.88*wave(phase); break;
    case 'colour-flow': colour=palette(spectrum,phase); break;
    case 'rgb-cycle': colour=palette([[255,0,0],[0,255,0],[0,0,255]],phase,0.35); break;
    case 'seven-colour': colour=palette([[255,0,0],[255,130,0],[255,225,0],[0,255,30],[0,170,255],[30,0,255],[160,0,255]],phase,0.7); break;
    case 'candle':
    case 'fireplace': {
      const hearth=name==='fireplace';
      const heat=variation(cycles*(hearth ? 6 : 8),hearth ? 459 : 0);
      colour=hearth ? blend([255,48,4],[255,151,38],heat) : blend([255,75,12],[255,184,75],heat);
      level=hearth ? 0.48+0.52*heat : 0.72+0.28*heat;
      break;
    }
    case 'heartbeat':
      level=0.35+0.65*Math.max(smooth(1-Math.abs(phase-0.19)/0.14),0.68*smooth(1-Math.abs(phase-0.44)/0.12));
      break;
    case 'sunset': colour=palette([[255,169,53],[255,73,18],[255,65,125],[207,53,110]],phase); break;
    case 'ocean':
    case 'ocean-waves': colour=palette(sea,strip ? position-phase : phase); break;
    case 'aurora':
      colour=palette(aurora,strip ? position+phase : phase);
      level=0.7+0.3*wave(phase+(strip ? position : 0));
      break;
    case 'lavender': colour=blend([100,48,209],[240,108,194],wave(phase)); break;
    case 'moonlight': colour=[145,175,255]; level=0.45+0.25*variation(cycles/2,13); break;
    case 'sunrise': level=smooth(cycles/60); colour=blend([255,62,8],[255,219,154],level); break;
    case 'starlight': colour=[182,205,255]; level=0.32+0.60*variation(cycles*4,712); break;
    case 'rainbow': colour=palette(spectrum,position); break;
    case 'rainbow-flow': colour=palette(spectrum,position-phase); break;
    case 'running-lights': level=0.10+0.90*smooth((wave(position*3-phase)-0.48)*2.1); break;
    case 'meteor': level=0.05+0.95*clamp(1-wrap(phase-position)*3.6)**3; break;
    case 'colour-wave':
      colour=blend(colour,[134,65,240],wave(position-phase));
      level=0.50+0.50*wave(position*2-phase);
      break;
    case 'wipe': level=smooth((1.2*triangle(phase)-0.10-position)*10); break;
    case 'comet': {
      const tail=clamp(1-wrap(phase-position)*7);
      level=0.08+0.92*tail;
      colour=blend(colour,[255,232,215],smooth((tail-0.80)*5));
      break;
    }
    case 'scanner': level=0.06+0.94*smooth(1-Math.abs(position-triangle(phase))*8); break;
    case 'centre-burst': level=smooth(1-Math.abs(Math.abs(position-0.5)*2-phase*1.25)*5)*(1-phase); break;
    case 'sparkle':
    case 'twinkle': {
      const sparkle=name==='sparkle';
      const envelope=variation(cycles*(sparkle?8:2),Math.imul(Math.floor(position*65536),104729));
      level=sparkle ? 0.06+0.94*smooth((envelope-0.68)*3.125) : 0.12+0.88*envelope**2;
      break;
    }
    case 'fire': {
      const heat=clamp((1-position)*0.60+0.55*variation(cycles*8,Math.floor(position*32)*967));
      colour=blend([160,12,0],[255,197,52],heat);
      level=0.25+0.75*heat;
      break;
    }
  }
  return {colour:toHex(colour),level:clamp(level)};
}
