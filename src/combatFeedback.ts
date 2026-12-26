import type Phaser from 'phaser';
import {NEAREST_PIXEL_FILTER} from './pixelFiltering';
import {PRIMARY_FONT_FAMILY} from './ui/fonts';

/**
 * v0.8.0 combat feedback: hit shards, defeat puffs, rings, sparkles and damage numbers.
 *
 * Presentation only. It reads positions handed to it and never touches simulation state. Its
 * variation comes from a private counter-based generator, never the run's seeded RNG, so effects
 * cannot change a replay. Everything is pooled and capped; when combat is dense the per-event
 * particle counts shrink before anything is dropped.
 */
export const FEEDBACK_CAPACITY=220;
export const FEEDBACK_DENSE_AT=120;
export const NUMBER_CAPACITY=40;

export const TYPE_FEEDBACK_COLOURS:Readonly<Record<string,number>>={
 Normal:0xf2ecd8,Fire:0xff9a4a,Water:0x7cc8ff,Grass:0x8fe07a,Poison:0xc07ae0,Bug:0xc4d84a,Psychic:0xff8fc0,Dragon:0x9a8cff,
 Electric:0xffe45c,Flying:0xcfe8ff,Ground:0xd8b070,Rock:0xc8b080,Ice:0xa8ecf4,Fighting:0xe8785a,Ghost:0x9a7ad0,Dark:0x8a7a78,Steel:0xc8d0dc,Fairy:0xffb8e0,
};
export const feedbackColour=(type:string)=>TYPE_FEEDBACK_COLOURS[type]??TYPE_FEEDBACK_COLOURS.Normal;

/** How many particles an event may emit, given how many are already alive. Pure, for tests. */
export function feedbackBudget(wanted:number,active:number,capacity=FEEDBACK_CAPACITY,denseAt=FEEDBACK_DENSE_AT):number{
 const room=Math.max(0,capacity-active);
 const scaled=active>=denseAt?Math.max(1,Math.ceil(wanted*(1-(active-denseAt)/(capacity-denseAt))*.6)):wanted;
 return Math.min(room,scaled);
}

type Shape='shard'|'puff'|'spark'|'ring'|'plus';
const TEXTURE=(shape:Shape)=>'fx:feedback-'+shape;
const ART:Readonly<Record<Shape,readonly string[]>>={
 shard:['##.','.##'],
 spark:['..#..','..#..','#####','..#..','..#..'],
 plus:['.#.','###','.#.'],
 puff:['..####..','.######.','########','########','########','########','.######.','..####..'],
 ring:[],
};
interface Particle {image:Phaser.GameObjects.Image;born:number;life:number;x:number;y:number;vx:number;vy:number;gravity:number;from:number;to:number;spin:number;fade:number;}
interface FloatingNumber {text:Phaser.GameObjects.Text;born:number;x:number;y:number;critical:boolean;rise:number;}

export class CombatFeedback {
 private active:Particle[]=[];private free:Phaser.GameObjects.Image[]=[];private created=0;private dropped=0;private counter=0x2f6e2b1;
 private numbers:FloatingNumber[]=[];private freeNumbers:Phaser.GameObjects.Text[]=[];private createdNumbers=0;
 constructor(private scene:Phaser.Scene,private worldLayer:Phaser.GameObjects.Layer,private effectsLayer:Phaser.GameObjects.Layer){this.ensureTextures();}

 private ensureTextures(){
  for(const shape of Object.keys(ART) as Shape[]){
   const key=TEXTURE(shape);if(this.scene.textures.exists(key))continue;
   const rows=shape==='ring'?ringArt(15):ART[shape],texture=this.scene.textures.createCanvas(key,rows[0].length,rows.length);if(!texture)continue;
   const ctx=texture.getContext();ctx.fillStyle='#fff';
   rows.forEach((row,y)=>{for(let x=0;x<row.length;x++)if(row[x]==='#')ctx.fillRect(x,y,1,1);});
   texture.refresh();texture.setFilter(NEAREST_PIXEL_FILTER);
  }
 }
 /** Cosmetic variation only: a private xorshift, deliberately separate from the simulation RNG. */
 private random(){let v=this.counter;v^=v<<13;v^=v>>>17;v^=v<<5;this.counter=v>>>0;return this.counter/4294967296;}
 private spawn(shape:Shape,x:number,y:number,options:{vx?:number;vy?:number;gravity?:number;life:number;from:number;to?:number;colour?:number;spin?:number;fade?:number;rotation?:number;time:number}){
  if(this.active.length>=FEEDBACK_CAPACITY){this.dropped++;return;}
  let image=this.free.pop();
  if(!image){image=this.scene.add.image(x,y,TEXTURE(shape)).setName('combat-feedback');this.worldLayer.add(image);this.created++;}
  image.setTexture(TEXTURE(shape)).setPosition(x,y).setScale(options.from).setTint(options.colour??0xffffff).setAlpha(1).setRotation(options.rotation??0).setVisible(true).setActive(true).setDepth(y+40);
  this.active.push({image,born:options.time,life:options.life,x,y,vx:options.vx??0,vy:options.vy??0,gravity:options.gravity??0,from:options.from,to:options.to??options.from,spin:options.spin??0,fade:options.fade??.55});
 }

 /** A strike landing on a body: shards thrown along the blow; criticals and heavy blows add a star and a ring. */
 hit(x:number,y:number,dirX:number,dirY:number,colour:number,time:number,options:{critical?:boolean;heavy?:boolean;reduced?:boolean}={}){
  if(options.reduced)return;
  const length=Math.hypot(dirX,dirY)||1,nx=dirX/length,ny=dirY/length,count=feedbackBudget(options.heavy||options.critical?5:3,this.active.length);
  for(let i=0;i<count;i++){const spread=(this.random()-.5)*1.5,speed=70+this.random()*90,c=Math.cos(spread),s=Math.sin(spread);
   this.spawn('shard',x,y,{vx:(nx*c-ny*s)*speed,vy:(nx*s+ny*c)*speed-30,gravity:260,life:.22+this.random()*.12,from:2,to:1,colour:i%2?colour:0xffffff,rotation:this.random()*6.28,spin:8,time});}
  if(options.critical&&feedbackBudget(1,this.active.length))this.spawn('spark',x,y-4,{life:.2,from:2,to:4,colour:0xffe9a0,fade:.4,time});
  if(options.heavy&&feedbackBudget(1,this.active.length))this.spawn('ring',x,y,{life:.24,from:.7,to:2.2,colour,fade:.3,time});
 }
 /** A defeated body dissolves into a few drifting puffs; `size` is its on-screen body radius. */
 defeat(x:number,y:number,size:number,colour:number,time:number,reduced=false){
  if(reduced){if(feedbackBudget(1,this.active.length))this.spawn('puff',x,y-size*.6,{life:.3,from:Math.max(1.5,size/8),colour:0xf4f8f0,fade:0,time});return;}
  const big=size>24,count=feedbackBudget(big?9:4,this.active.length);
  for(let i=0;i<count;i++){const a=i/count*Math.PI*2+this.random(),r=size*.35;
   this.spawn('puff',x+Math.cos(a)*r,y-size*.6+Math.sin(a)*r*.6,{vx:Math.cos(a)*(30+this.random()*30),vy:Math.sin(a)*22-26,life:.34+this.random()*.16,from:Math.max(1,size/11),to:Math.max(.5,size/22),colour:i%3===0?colour:0xf4f8f0,fade:.2,time});}
  if(feedbackBudget(1,this.active.length))this.spawn('ring',x,y-size*.5,{life:.26,from:size/22,to:size/7,colour:0xffffff,fade:.2,time});
  if(big)for(let i=0;i<feedbackBudget(6,this.active.length);i++){const a=this.random()*Math.PI*2;this.spawn('spark',x,y-size*.6,{vx:Math.cos(a)*120,vy:Math.sin(a)*90-40,gravity:160,life:.5,from:2,to:1,colour:0xffe9a0,time});}
 }
 /** Level-up, evolution and reward moments: a ground ring with rising sparkles. */
 celebrate(x:number,y:number,colour:number,time:number,options:{sparks?:number;rings?:number;reduced?:boolean}={}){
  const rings=options.rings??1;
  for(let i=0;i<rings;i++)if(feedbackBudget(1,this.active.length))this.spawn('ring',x,y-10,{life:.5+i*.16,from:1,to:options.reduced?1:4+i*1.5,colour,fade:.25,time:time+i*.1});
  if(options.reduced)return;
  for(let i=0;i<feedbackBudget(options.sparks??8,this.active.length);i++){const a=i/(options.sparks??8)*Math.PI*2;
   this.spawn('spark',x+Math.cos(a)*22,y-12+Math.sin(a)*12,{vx:Math.cos(a)*18,vy:-70-this.random()*50,life:.55+this.random()*.25,from:2,to:1,colour:i%2?colour:0xffffff,time});}
 }
 /** Rising plus signs for healing. */
 heal(x:number,y:number,time:number,reduced=false){
  if(reduced)return;
  for(let i=0;i<feedbackBudget(3,this.active.length);i++)this.spawn('plus',x+(i-1)*12,y-18-this.random()*10,{vy:-46,life:.6,from:2,colour:0x9af5a8,time:time+i*.07});
 }
 /** A single slow sparkle, for ambient points of interest. */
 glint(x:number,y:number,time:number){if(feedbackBudget(1,this.active.length))this.spawn('spark',x,y,{life:.7,from:1,to:2,colour:0xfff4c0,fade:.3,time});}
 /** A pickup being collected: a quick pop where it was. */
 collect(x:number,y:number,colour:number,time:number,valuable:boolean,reduced=false){
  if(reduced)return;
  if(feedbackBudget(1,this.active.length))this.spawn('ring',x,y-8,{life:valuable?.34:.2,from:.5,to:valuable?2.4:1.3,colour,fade:.2,time});
  if(valuable)for(let i=0;i<feedbackBudget(5,this.active.length);i++){const a=i/5*Math.PI*2;this.spawn('spark',x,y-8,{vx:Math.cos(a)*60,vy:Math.sin(a)*40-30,life:.4,from:2,to:1,colour:0xffffff,time});}
 }

 /** Pooled floating damage number. The oldest is recycled at the cap, so dense fights never allocate. */
 number(x:number,y:number,label:string,critical:boolean,time:number,reduced:boolean){
  let text=this.freeNumbers.pop();
  if(!text&&this.createdNumbers>=NUMBER_CAPACITY){const oldest=this.numbers.shift();text=oldest?.text;}
  if(!text){text=this.scene.add.text(0,0,'',{fontFamily:PRIMARY_FONT_FAMILY,fontSize:'16px',fontStyle:'bold',color:'#fff',stroke:'#17231c',strokeThickness:3}).setOrigin(.5).setDepth(17000).setName('damage-number');this.effectsLayer.add(text);this.createdNumbers++;}
  const jitter=(this.random()-.5)*18;
  text.setText(label).setFontSize(critical?19:16).setColor(critical?'#ffe08c':'#ffffff').setPosition(x+jitter,y).setAlpha(1).setScale(1).setVisible(true).setActive(true);
  this.numbers.push({text,born:time,x:x+jitter,y,critical,rise:reduced?0:24});
 }

 update(time:number){
  for(let i=this.active.length-1;i>=0;i--){
   const p=this.active[i],age=time-p.born;
   if(age<0){p.image.setVisible(false);continue;}
   const t=age/p.life;
   if(t>=1){p.image.setVisible(false).setActive(false);this.free.push(p.image);this.active[i]=this.active[this.active.length-1];this.active.pop();continue;}
   const x=p.x+p.vx*age,y=p.y+p.vy*age+.5*p.gravity*age*age;
   p.image.setVisible(true).setPosition(Math.round(x),Math.round(y)).setScale(p.from+(p.to-p.from)*t).setAlpha(t<p.fade?1:1-(t-p.fade)/(1-p.fade)).setDepth(p.y+40);
   if(p.spin)p.image.setRotation(p.image.rotation+p.spin/60);
  }
  for(let i=this.numbers.length-1;i>=0;i--){
   const n=this.numbers[i],t=(time-n.born)/.62;
   if(t>=1||t<0){n.text.setVisible(false).setActive(false).setText('');this.freeNumbers.push(n.text);this.numbers.splice(i,1);continue;}
   // Criticals pop for the first tenth of their life, then every number drifts up and fades.
   n.text.setPosition(n.x,n.y-n.rise*(1-(1-t)*(1-t))).setAlpha(t<.55?1:1-(t-.55)/.45).setScale(n.critical&&n.rise?1+.35*Math.max(0,1-t*6):1);
  }
 }
 get diagnostics(){return{active:this.active.length,pooled:this.free.length,created:this.created,dropped:this.dropped,capacity:FEEDBACK_CAPACITY,numbers:this.numbers.length,numbersCreated:this.createdNumbers};}
 destroy(){for(const p of this.active)p.image.destroy();for(const image of this.free)image.destroy();for(const n of this.numbers)n.text.destroy();for(const text of this.freeNumbers)text.destroy();this.active=[];this.free=[];this.numbers=[];this.freeNumbers=[];}
}

/** A one-texel pixel ring of the given radius, as rows of '#'/'.'. */
export function ringArt(radius:number):string[]{
 const size=radius*2+1,rows:string[]=[];
 for(let y=0;y<size;y++){let row='';for(let x=0;x<size;x++){const d=Math.hypot(x-radius,y-radius);row+=d<=radius+.35&&d>=radius-.85?'#':'.';}rows.push(row);}
 return rows;
}
