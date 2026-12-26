import type Phaser from 'phaser';
import {saveWarning,SAVE_WARNING_EVENT,isFastMode} from '../save';
import './runControls.css';

/** Edge detection prevents a held confirm from selecting the next queued card. */
export function watchPad(scene:Phaser.Scene, onPress:(button:number)=>void){
 let frame=0,live=true,last:number[]|undefined;
 const onBlur=()=>{last=undefined;};
 window.addEventListener('blur',onBlur);
 const poll=()=>{
  if(!live)return;
  const down:number[]=[];
  try{
   const pad=Array.from(navigator.getGamepads?.()??[]).find(Boolean);
   if(pad){
    for(const i of [0,1,4,5,9,12,13,14,15])if(pad.buttons[i]?.pressed)down.push(i);
    const [x,y]=pad.axes;
    if(Math.max(Math.abs(x),Math.abs(y))>.6)down.push(Math.abs(x)>Math.abs(y)?x>0?15:14:y>0?13:12);
   }
  }catch{/* Input access can be disabled by the host. */}
  const previous=last;last=document.hasFocus()?down:undefined;
  if(!last)down.length=0;
  if(previous)for(const i of new Set(down))if(live&&!previous.includes(i))onPress(i);
  if(live)frame=requestAnimationFrame(poll);
 };
 scene.events.once('shutdown',()=>{live=false;window.removeEventListener('blur',onBlur);cancelAnimationFrame(frame);});
 poll();
}

interface Callbacks {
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
 constructor(scene:Phaser.Scene,private actions:Callbacks){
  const signal=this.controller.signal;
  this.button.className='pause-button';this.button.type='button';
  this.button.textContent='Ⅱ  PAUSE';this.button.ariaLabel='Pause game';
  this.button.onclick=()=>this.open();
  this.status.className='run-status';this.status.setAttribute('role','status');
  document.body.append(this.button,this.status);
  const update=()=>{this.status.textContent=saveWarning()||(isFastMode()?'TEST RUN · SEPARATE SAVE':'');};
  update();window.addEventListener(SAVE_WARNING_EVENT,update,{signal});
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
    if(i===9||i===1)this.close();
    else if(i>=12)this.toggleFocus();
    else if(i===0&&this.panel.contains(document.activeElement))(document.activeElement as HTMLElement).click();
   }else if(actions.ready()){
    if(i===9)this.open();
    else if(i===1||i===4||i===5)actions.inspect(i);
   }
  });
  scene.events.once('shutdown',()=>{
   this.controller.abort();this.button.remove();this.panel?.remove();this.status.remove();
  });
 }
 checkFocus(){if(document.hidden||!document.hasFocus())this.open();}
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
  this.panel?.remove();this.panel=undefined;this.actions.resume();
 }
}
