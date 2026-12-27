import type Phaser from 'phaser';
import type {SimState} from '../simulation';
import {element} from '../ui/dom';
import {PHASES,TRIAL_MEDALS,TRIAL_SECONDS,medalFor,type TrialCourse,type TrialPhase} from './data';
import {PRIMARY_FONT_FAMILY} from '../ui/fonts';
import {WAVE_RADIUS,COMBO_SECONDS,type TrialState} from './game';
import './visuals.css';

type Graphics=Phaser.GameObjects.Graphics;
type Target=TrialState['targets'][number];
const INK=0x081722;
const ACCENT:Record<TrialPhase,number>={shards:0x63f5ea,gates:0xffca5b,beacon:0xcd9bff};
const TAU=Math.PI*2;
const points=new Intl.NumberFormat('en-US');

// Keep the contact radius in world units. The floor stays behind the player
// even when the camera stops following at the edge of a stage.
function drawFloor(g:Graphics,{x,y,radius:r}:Target,colour:number){
 g.fillStyle(INK,.40).fillCircle(x,y,r);
 g.fillStyle(colour,.17).fillCircle(x,y,r-3);
 g.lineStyle(6,INK,.82).strokeCircle(x,y,r);
 g.lineStyle(3,colour).strokeCircle(x,y,r);
 for(const sign of [-1,1]){
  g.fillStyle(0xffffff).fillRect(x-4,y+sign*r-2,8,4).fillRect(x+sign*r-2,y-4,4,8);
 }
}

function shard(g:Graphics,x:number,y:number,bob:number){
 y+=bob-12;
 // Four facets and a white glint distinguish shards from XP drops.
 g.fillStyle(INK).fillTriangle(x,y-21,x+16,y,x-16,y).fillTriangle(x,y+21,x+16,y,x-16,y);
 g.fillStyle(0xebffff).fillTriangle(x,y-16,x-12,y,x,y);
 g.fillStyle(ACCENT.shards).fillTriangle(x,y-16,x+12,y,x,y);
 g.fillStyle(0x17c4d7).fillTriangle(x,y+16,x-12,y,x,y);
 g.fillStyle(0x2582ba).fillTriangle(x,y+16,x+12,y,x,y);
 g.fillStyle(0xffffff).fillRect(x+9,y-17,10,2).fillRect(x+13,y-21,2,10);
}

function gate(g:Graphics,x:number,y:number,r:number,bob:number){
 for(const side of [-1,1]){
  const px=x+r*side;
  g.fillStyle(INK).fillRect(px-7,y-38,14,43).fillRect(px-10,y-5,20,11);
  g.fillStyle(0xcf671c).fillRect(px-4,y-35,8,32);
  g.fillStyle(ACCENT.gates).fillRect(px-4,y-35,8,9).fillRect(px-4,y-20,8,9).fillRect(px-7,y-2,14,4);
  g.fillStyle(0xfff5b1).fillRect(px-4,y-35,8,4);
 }
 for(const offset of [-24,-10]){
  const top=y+offset+bob;
  for(const side of [-1,1]){
   g.lineStyle(11,INK).lineBetween(x-15*side,top,x,top+10);
   g.lineStyle(6,offset===-24?0xfff5b1:ACCENT.gates).lineBetween(x-15*side,top,x,top+10);
  }
 }
}

function beacon(g:Graphics,{x,y,radius:r,progress}:Target){
 // The same clock face shows both where to stand and how long to stay.
 const end=-Math.PI/2+TAU*progress;
 g.lineStyle(10,INK,.85).strokeCircle(x,y,r-10);
 if(progress>0)g.lineStyle(6,0xfff9ce).beginPath().arc(x,y,r-10,-Math.PI/2,end).strokePath();
 for(let i=0;i<12;i++){
  const angle=i*TAU/12-Math.PI/2;
  const px=x+Math.round(Math.cos(angle)*(r-10)),py=y+Math.round(Math.sin(angle)*(r-10));
  g.fillStyle(progress>i/12?0xffffff:ACCENT.beacon).fillRect(px-2,py-2,4,4);
 }
 if(!progress){
  g.lineStyle(7,INK).strokeCircle(x,y,16);
  g.lineStyle(3,ACCENT.beacon).strokeCircle(x,y,16);
  g.fillStyle(0xffffff).fillRect(x-4,y-4,8,8);
 }
}

/** If all targets are out of sight, point from the player's feet toward the nearest one. */
function bearing(g:Graphics,state:SimState,target:Target,colour:number){
 const angle=Math.atan2(target.y-state.player.y,target.x-state.player.x);
 const dx=Math.cos(angle),dy=Math.sin(angle);
 const x=state.player.x+dx*94,y=state.player.y+dy*94;
 g.fillStyle(INK,.89).fillCircle(x,y,17);
 g.fillStyle(colour).fillTriangle(x+dx*12,y+dy*12,x-dx*8+dy*8,y-dy*8-dx*8,x-dx*8-dy*8,y-dy*8+dx*8);
}

function setLabel(el:HTMLElement,text:string){
 if(el.textContent!==text)el.textContent=text;
}

export class TrialVisuals {
 private readonly floor:Graphics;
 private readonly markers:Graphics;
 private readonly root=element('section','trial-hud');
 private readonly time=element('b','trial-hud__time');
 private readonly phase=element('small','trial-hud__phase');
 private readonly hint=element('b','trial-hud__hint');
 private readonly score=element('b','trial-hud__score');
 private readonly combo=element('b','trial-hud__combo');
 private readonly medal=element('small','trial-hud__medal');
 private lastScore=-1;
 private collected=0;
 private readonly reward:Phaser.GameObjects.Text;
 private burst?:{x:number;y:number;time:number;colour:number;wave:boolean};
 constructor(private scene:Phaser.Scene,private course:TrialCourse){
  this.floor=scene.add.graphics().setName('trial-floors').setDepth(.5);
  this.markers=scene.add.graphics().setName('trial-markers').setDepth(2.5);
  this.reward=scene.add.text(0,0,'',{fontFamily:PRIMARY_FONT_FAMILY,fontSize:'22px',color:'#fff0a0',
   stroke:'#0a1a23',strokeThickness:4}).setName('trial-reward').setOrigin(.5).setDepth(3).setVisible(false);
  this.root.setAttribute('aria-label',course.name+' · Field Trial');
  this.hint.setAttribute('aria-live','polite');
  const clock=element('div'),objective=element('div','trial-hud__objective'),record=element('div','trial-hud__record');
  clock.append(this.time,this.phase);
  objective.append(this.hint);
  record.append(this.score,this.combo,this.medal);
  this.root.append(clock,objective,record);
  document.body.append(this.root);
  const hide=()=>{this.root.hidden=true;},show=()=>{this.root.hidden=false;};
  scene.events.on('pause',hide).on('resume',show);
  scene.events.once('shutdown',()=>{
   scene.events.off('pause',hide).off('resume',show);
   this.root.remove();
  });
 }
 update(state:SimState,trial:TrialState,reduced:boolean){
  const {phase,targets}=trial,colour=ACCENT[phase];
  this.updateHud(state.time,trial);
  this.floor.clear();this.markers.clear();
  const view=this.scene.cameras.main.worldView;
  let nearest:Target|undefined,distance=Infinity,inView=false;
  for(const target of targets){
   const {x,y,radius}=target;
   // Reserve the edges for the desktop clock and mobile score overlay.
   if(view.contains(x,y)&&y>view.top+110&&y<view.bottom-120)inView=true;
   const d=Math.hypot(x-state.player.x,y-state.player.y);
   if(d<distance){distance=d;nearest=target;}
   if(x+radius<view.left||x-radius>view.right||y+radius<view.top||y-radius>view.bottom)continue;
   drawFloor(this.floor,target,colour);
   const bob=reduced?0:Math.round(3*Math.sin(state.time*4+target.id));
   if(phase==='shards')shard(this.markers,x,y,bob);
   else if(phase==='gates')gate(this.markers,x,y,radius,bob);
   else beacon(this.markers,target);
  }
  if(nearest&&!inView)bearing(this.markers,state,nearest,colour);
  if(trial.collected>this.collected){
   this.collected=trial.collected;
   const wave=trial.chain%4===0;
   this.burst={x:state.player.x,y:state.player.y,time:state.time,colour,wave};
   this.reward.setText((wave?'SHOCKWAVE  ':'')+'+'+trial.lastPoints).setVisible(true);
  }
  if(this.burst){
   const {x,y,time,colour,wave}=this.burst,t=(state.time-time)/.64;
   this.reward.setPosition(x,y-70-(reduced?0:Math.round(30*t))).setAlpha(reduced?1:Math.min(1,(1-t)*3));
   if(t>=1){this.reward.setVisible(false);this.burst=undefined;return;}
   if(reduced)return;
   const radius=20+((wave?WAVE_RADIUS:58)-20)*t*(2-t);
   if(wave){
    this.markers.lineStyle(5,colour,1-t).strokeCircle(x,y,radius);
    this.markers.lineStyle(2,0xfff6d6,1-t).strokeCircle(x,y,radius-7);
   }
   for(let i=0;i<10;i++){
    const angle=i*TAU/10,px=Math.round(x+Math.cos(angle)*radius),py=Math.round(y+Math.sin(angle)*radius);
    this.markers.fillStyle(i%2?colour:0xfff6d6,1-t).fillRect(px-3,py-3,6,6);
   }
  }
 }
 private updateHud(elapsed:number,trial:TrialState){
  const left=Math.max(0,Math.ceil(TRIAL_SECONDS-elapsed)),{phase,score,combo}=trial;
  setLabel(this.time,Math.floor(left/60)+':'+String(left%60).padStart(2,'0'));
  this.time.classList.toggle('is-low',left<=10);
  if(this.root.dataset.phase!==phase){
   this.root.dataset.phase=phase;
   this.root.style.setProperty('--accent','#'+ACCENT[phase].toString(16));
   setLabel(this.phase,'ROUND '+(this.course.phases.indexOf(phase)+1)+'/3');
   setLabel(this.hint,PHASES[phase].hint);
  }
  setLabel(this.combo,'×'+combo);
  this.combo.classList.toggle('is-active',combo>=2);
  const chain=Math.max(0,Math.round((trial.comboUntil-elapsed)*100/COMBO_SECONDS))+'%';
  if(this.root.style.getPropertyValue('--chain')!==chain)this.root.style.setProperty('--chain',chain);
  if(this.lastScore===score)return;
  this.lastScore=score;
  const next=TRIAL_MEDALS.find(goal=>score<goal);
  setLabel(this.score,points.format(score));
  setLabel(this.medal,next?points.format(next)+' FOR '+medalFor(next)!.toUpperCase():'GOLD EARNED');
  this.root.style.setProperty('--earned',Math.min(100,score/(next??TRIAL_MEDALS[2])*100)+'%');
 }
}
