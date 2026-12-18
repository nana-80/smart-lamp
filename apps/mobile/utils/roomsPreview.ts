import type { LocalRoom } from '../services/roomStore';
import type { ControlLight } from './roomControl';

const makeLight = (id: string, name: string, productType: 'lamp' | 'strip',
  colour: [number, number, number], brightness: number, online = true): ControlLight => ({
  id, name, productType, status:online?'online':'unavailable', stateIsStale:!online,
  lastKnownState:{power:true,brightness,color:{r:colour[0],g:colour[1],b:colour[2]},
    effect:{name:'static',periodMs:2000},revision:0,bootId:'preview'},
});

export const previewLights = [
  makeLight('preview-pendant','Pendant','lamp',[255,157,5],75),
  makeLight('preview-tv','TV strip','strip',[170,65,255],72),
  makeLight('preview-desk','Desk strip','strip',[255,194,120],74),
  makeLight('preview-bedside','Bedside','lamp',[255,181,92],78),
  makeLight('preview-lamp','Euphoria Lamp','lamp',[255,164,62],83),
  makeLight('preview-strip','Strip','strip',[255,194,120],35,false),
];
export const previewRoom:LocalRoom = {
  id:'preview-room', name:'Living room', icon:'sofa', revision:1, members:previewLights.slice(0,4).map(light=>light.id),
};
