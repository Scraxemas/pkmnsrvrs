import type Phaser from 'phaser';
import {GAMEPAD_DEAD_ZONE} from '../movementVector';
import {saveWarning,saveProblem,SAVE_WARNING_EVENT,isFastMode} from '../save';
import './runControls.css';

/** Sample held inputs on entry and reconnect. Only a new press can make a choice. */
export function watchPad(scene:Phaser.Scene,onPress:(button:number)=>void,onDisconnect?:()=>void){
 let frame=0,live=true,active:number|undefined;
 const last=new Map<number,{id:string;down:number[]}>();
 const listeners=new AbortController(),{signal}=listeners;
 const disconnected=()=>{
  active=undefined;last.clear();onDisconnect?.();
 };
 window.addEventListener('blur',()=>last.clear(),{signal});
 window.addEventListener('gamepaddisconnected',event=>{
  if(event.gamepad.index===active)disconnected();
  else last.delete(event.gamepad.index);
 },{signal});
 const poll=()=>{
  if(!live)return;
  let pads:readonly (Gamepad|null)[]=[];
  try{
   pads=navigator.getGamepads?.()??[];
  }catch{/* Input access can be disabled by the host. */}
  // Poll as well as listening for an event. Movement can come from any pad.
  if(active!==undefined){
   const current=pads[active];
   if(!current||current.connected===false||(last.has(active)&&current.id!==last.get(active)?.id))disconnected();
  }
  for(const index of last.keys())if(!pads[index]||pads[index]?.connected===false)last.delete(index);
  const focused=document.hasFocus();
  let pressed:number|undefined;
  for(let index=0;index<pads.length;index++){
   const pad=pads[index];if(!pad||pad.connected===false)continue;
   const down=[9,0,1,4,5,12,13,14,15].filter(i=>pad.buttons[i]?.pressed);
   const [x=0,y=0]=pad.axes;
   if(active===undefined||down.length||Math.hypot(x,y)>GAMEPAD_DEAD_ZONE)active=index;
   if(!focused){last.delete(index);continue;}
   if(Math.max(Math.abs(x),Math.abs(y))>.6)down.push(Math.abs(x)>Math.abs(y)?x>0?15:14:y>0?13:12);
   const previous=last.get(index);last.set(index,{id:pad.id,down});
   if(!previous||previous.id!==pad.id)continue;
   pressed??=down.find(i=>!previous.down.includes(i));
  }
  // A pause or a confirmation can change scenes. Don't dispatch another action into it.
  if(pressed!==undefined&&live)onPress(pressed);
  if(live)frame=requestAnimationFrame(poll);
 };
 scene.events.once('shutdown',()=>{live=false;listeners.abort();cancelAnimationFrame(frame);});
 poll();
}

interface Callbacks {
 trial?:boolean;
 practice?:boolean;
 ready:()=>boolean;
 checkpoint:()=>void;
 resume:()=>void;
 pause:()=>void;
 leave:()=>void;
 dismissDetail:()=>boolean;
 inspect:(index:number)=>void;
}

/** Lives above the canvas so that pause remains usable when the scene clock stops. */
export class RunControls {
 private button=document.createElement('button');
 private status=document.createElement('div');
 private panel?:HTMLDivElement;
 private controller=new AbortController();
 private confirming=false;
 private lostController=false;
 constructor(scene:Phaser.Scene,private actions:Callbacks){
  const signal=this.controller.signal;
  this.button.className='pause-button';this.button.type='button';
  this.button.textContent='Ⅱ  PAUSE';this.button.ariaLabel='Pause game';
  this.button.onclick=()=>this.open();
  this.status.className='run-status';this.status.setAttribute('role','status');
  document.body.append(this.button,this.status);
  const update=()=>{this.status.textContent=saveWarning()||(actions.practice?'FREE PLAY · PRACTICE':isFastMode()?'TEST RUN · SEPARATE SAVE':'');};
  update();
  window.addEventListener(SAVE_WARNING_EVENT,()=>{
   update();
   // A write can detect a conflict inside a checkpoint. Finish that checkpoint first.
   if(saveProblem()==='conflict')queueMicrotask(()=>{if(!signal.aborted)this.open();});
  },{signal});
  window.addEventListener('keydown',e=>{
   if(e.repeat)return;
   if(e.key==='Escape'||e.code==='KeyP'){
    if(this.panel){if(this.confirming)this.showChoices(false);else this.close();}
    else if(e.key!=='Escape'||!actions.dismissDetail())this.open();
   }else if(this.panel&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(e.key)){
    e.preventDefault();this.toggleFocus();
   }
  },{signal});
  window.addEventListener('blur',()=>this.checkFocus(),{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){this.open();actions.checkpoint();}},{signal});
  window.addEventListener('pagehide',actions.checkpoint,{signal});
  watchPad(scene,i=>{
   if(this.panel){
    if(i===9||i===1){if(this.confirming)this.showChoices(false);else this.close();}
    else if(i>=12)this.toggleFocus();
    else if(i===0&&this.panel.contains(document.activeElement))(document.activeElement as HTMLElement).click();
   }else if(actions.ready()){
    if(i===9)this.open();
    else if(i===1||i===4||i===5)actions.inspect(i);
   }
  },()=>{
   // A choice already freezes play. Pause on its return without stealing card focus.
   this.lostController=true;
   this.open();
  });
  scene.events.once('shutdown',()=>{
   this.controller.abort();this.button.remove();this.panel?.remove();this.status.remove();
  });
 }
 checkFocus(){if(this.lostController||document.hidden||!document.hasFocus())this.open();}
 setVisible(visible:boolean){this.button.hidden=!visible;}
 private toggleFocus(){
  const buttons=this.panel?.querySelectorAll('button');
  if(buttons)buttons[document.activeElement===buttons[0]?1:0]?.focus();
 }
 private showChoices(confirm:boolean){
  this.confirming=confirm;
  const box=document.createElement('section'),title=document.createElement('h2'),hint=document.createElement('p');
  title.textContent=confirm?'Leave this run?':'Game paused';
  hint.textContent=confirm?'You cannot resume a run after leaving. Research and discoveries are kept.':'Resume when you’re ready. Press P, Escape or Start to continue.';
  if(confirm&&this.actions.practice)hint.textContent='Leave Free Play and choose another destination?';
  if(confirm&&this.actions.trial)hint.textContent='Leaving forfeits this score. Finish the trial to record a personal best.';
  if(confirm&&saveWarning())hint.textContent='Leaving ends this run. Progress is only in this tab. Export it in Settings before closing.';
  if(!confirm&&this.lostController)hint.textContent='Controller disconnected. Reconnect or continue with keyboard or touch. Press P or choose Resume when ready.';
  const resume=document.createElement('button'),leave=document.createElement('button');
  resume.textContent=confirm?'Stay paused':'Resume';
  leave.textContent=confirm?'End run and return':'Leave run';
  resume.onclick=()=>confirm?this.showChoices(false):this.close();
  leave.onclick=()=>{if(confirm){this.actions.checkpoint();this.panel?.remove();this.actions.leave();}else this.showChoices(true);};
  box.append(title,hint,resume,leave);this.panel!.replaceChildren(box);resume.focus();
 }
 private open(){
  if(this.panel||!this.actions.ready())return;
  this.actions.pause();this.actions.checkpoint();
  this.panel=document.createElement('div');this.panel.className='pause-dialog';
  this.panel.setAttribute('role','dialog');this.panel.ariaLabel='Paused game';this.panel.setAttribute('aria-modal','true');
  document.body.append(this.panel);this.showChoices(false);
 }
 private close(){
  this.panel?.remove();this.panel=undefined;this.lostController=false;this.actions.resume();
 }
}
