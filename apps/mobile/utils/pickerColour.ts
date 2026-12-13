export type WheelPoint = {x: number; y: number};

export function wheelPoint(x: number, y: number, radius: number): WheelPoint {
  'worklet';
  const distance = Math.hypot(x, y);
  const scale = distance > radius ? radius / distance : 1;
  return {x: x * scale, y: y * scale};
}

function encode(r: number, g: number, b: number) {
  'worklet';
  return '#' + [r,g,b].map(value => Math.round(value).toString(16).padStart(2,'0')).join('').toUpperCase();
}

export function hsvFromHex(hex: string) {
  'worklet';
  const [r,g,b] = [1,3,5].map(index => parseInt(hex.slice(index,index+2),16)/255);
  const max = Math.max(r,g,b), delta = max-Math.min(r,g,b);
  const sector = !delta ? 0 : max === r ? (g-b)/delta : max === g ? (b-r)/delta+2 : (r-g)/delta+4;
  return {hue: (sector+6)%6, saturation: max ? delta/max : 0, value: max};
}

export function hexFromHsv(hue: number, saturation: number, value: number) {
  'worklet';
  const chroma = value * saturation;
  const x = chroma * (1-Math.abs(hue%2-1));
  const [r,g,b] = [[chroma,x,0],[x,chroma,0],[0,chroma,x],[0,x,chroma],[x,0,chroma],[chroma,0,x]][Math.floor(hue)];
  const offset = value-chroma;
  return encode((r+offset)*255,(g+offset)*255,(b+offset)*255);
}

export function colourFromPoint(point: WheelPoint, current: string) {
  'worklet';
  const hue = (6-Math.atan2(point.y,point.x)*3/Math.PI)%6;
  return hexFromHsv(hue,Math.min(1,Math.hypot(point.x,point.y)*2),hsvFromHex(current).value || 1);
}

export function pointFromColour(colour: string): WheelPoint {
  'worklet';
  const {hue,saturation} = hsvFromHex(colour);
  const angle = hue*Math.PI/3;
  return {x:Math.cos(angle)*saturation/2,y:-Math.sin(angle)*saturation/2};
}

const warm = [255,182,109], neutral = [255,240,220], cool = [199,222,255];
export function whiteFromPoint(point: WheelPoint) {
  'worklet';
  const ratio = Math.max(0,Math.min(1,(point.x+0.45)/0.9));
  const start = ratio < 0.5 ? warm : neutral;
  const end = ratio < 0.5 ? neutral : cool;
  const fraction = ratio < 0.5 ? ratio*2 : (ratio-0.5)*2;
  return encode(
    start[0]+(end[0]-start[0])*fraction,
    start[1]+(end[1]-start[1])*fraction,
    start[2]+(end[2]-start[2])*fraction,
  );
}

export function pointFromWhite(colour: string): WheelPoint {
  'worklet';
  const rgb = [1,3,5].map(index => parseInt(colour.slice(index,index+2),16));
  function project(start: number[], end: number[]) {
    const vector = end.map((channel,index) => channel-start[index]);
    const length = vector.reduce((sum,channel) => sum+channel*channel,0);
    const dot = vector.reduce((sum,channel,index) => sum+(rgb[index]-start[index])*channel,0);
    const fraction = Math.max(0,Math.min(1,dot/length));
    const error = vector.reduce((sum,channel,index) => sum+(rgb[index]-start[index]-fraction*channel)**2,0);
    return {fraction,error};
  }
  const a = project(warm,neutral), b = project(neutral,cool);
  return {x:a.error <= b.error ? 0.45*(a.fraction-1) : 0.45*b.fraction,y:0};
}
