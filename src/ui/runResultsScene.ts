import Phaser from 'phaser';
import {PRIMARY_FONT_FAMILY} from './fonts';
import {watchPad} from './runControls';
import {trialResults,type TrialResult} from './trialResults';
interface ResultConfig {
 trial?:TrialResult;
 practice?:boolean;
 result:'victory'|'defeat';stageName:string;level:number;defeated:number;
 time:number;seed:number;unlocks?:string[];onReturn:()=>void;
}
export class RunResultsScene extends Phaser.Scene {
 private config!:ResultConfig;
 private locked=false;
 returnButton!:Phaser.GameObjects.Text;
 constructor(){super('results');}
 init(config:ResultConfig){this.config=config;this.locked=false;}
 create(){
  this.cameras.main.setScroll(0,0);
  const c=this.config,win=c.result==='victory',stage=c.stageName.toUpperCase();
  if(c.trial){
   const panel=trialResults(c.trial,win,c.defeated,c.time,()=>this.returnToMenu());
   this.events.once('shutdown',()=>panel.destroy());
   return;
  }
  const title=win?stage+' CLEARED!':stage+' · RUN DEFEATED';
  const time=Math.floor(c.time/60)+':'+String(Math.floor(c.time%60)).padStart(2,'0');
  const rewards=c.unlocks??[],pages=Math.max(1,Math.ceil(rewards.length/4));
  const style={fontFamily:PRIMARY_FONT_FAMILY,fontSize:'20px',color:'#fff',align:'center'};
  this.add.rectangle(640,360,740,412,0x102019,.99).setStrokeStyle(2,0x6e9276);
  const heading=this.add.text(640,198,title,{...style,fontSize:'28px',color:win?'#ffe26b':'#ff8f8f'}).setOrigin(.5).setName('results-title');
  if(heading.width>690)heading.setScale(690/heading.width);
  this.add.text(640,259,'Level '+c.level+'   ·   '+c.defeated+' defeated   ·   '+time+'\nSeed '+c.seed,style).setOrigin(.5);
  const lines=this.add.text(640,361,'',{...style,fontSize:'18px',lineSpacing:4,color:'#c6f2a5'}).setOrigin(.5).setName('results-rewards');
  const pager=this.add.text(640,445,'',{...style,fontSize:'16px',color:'#ffe26b',backgroundColor:'#244c37',padding:{x:14,y:8}}).setOrigin(.5).setVisible(pages>1);
  let current=0;
  const show=(offset:number)=>{
   current=(current+offset+pages)%pages;
   lines.setText(rewards.slice(current*4,current*4+4).join('\n'));
   pager.setText('More rewards   ·   '+(current+1)+' / '+pages+'   →');
  };
  show(0);
  if(pages>1)pager.setInteractive({useHandCursor:true}).on('pointerdown',()=>show(1));
  this.returnButton=this.add.text(640,506,c.practice?'DESTINATIONS':'RETURN TO MENU',{...style,fontSize:'22px',backgroundColor:'#244c37',padding:{x:18,y:12},fixedWidth:260}).setOrigin(.5).setInteractive({useHandCursor:true});
  this.returnButton.on('pointerover',()=>this.returnButton.setBackgroundColor('#3c7652')).on('pointerout',()=>this.returnButton.setBackgroundColor('#244c37')).on('pointerdown',()=>this.returnToMenu());
  this.input.keyboard!.on('keydown',(event:KeyboardEvent)=>{
   if(event.repeat)return;
   if(event.key==='Enter'||event.key==='Escape')this.returnToMenu();
   else if(event.key==='ArrowRight'||event.key==='ArrowLeft')show(event.key==='ArrowRight'?1:-1);
  });
  watchPad(this,i=>{if(i===0||i===1)this.returnToMenu();else if(i===14||i===15)show(i===14?-1:1);});
  const compact=document.createElement('div'),panel=document.createElement('section');
  compact.className='compact-choices';
  const h=document.createElement('h2'),summary=document.createElement('p'),done=document.createElement('button');
  h.textContent=title;summary.textContent='Level '+c.level+' · '+c.defeated+' defeated · '+time+' · Seed '+c.seed;
  panel.append(h,summary);
  for(const reward of rewards){const row=document.createElement('div');row.textContent=reward;panel.append(row);}
  done.textContent=c.practice?'Destinations':'Return to menu';done.onclick=()=>this.returnToMenu();panel.append(done);
  compact.append(panel);document.body.append(compact);this.events.once('shutdown',()=>compact.remove());
 }
 private returnToMenu(){if(this.locked)return;this.locked=true;this.scene.stop();this.config.onReturn();}
}
