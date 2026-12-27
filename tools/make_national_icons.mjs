/** Original 32px National move glyphs. Node 22+, no source artwork or network required.
 * Run after import_national_catalog.py. --check verifies the committed files without writing.
 */
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {crc32,deflateSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../',import.meta.url));
const output=join(root,'public/assets/moves/national');
const moves=readFileSync(join(root,'src/national/moveData.ts'),'utf8').split(/\r?\n/)
 .filter(line=>line.trimStart().startsWith('{"id"')).map(line=>JSON.parse(line.trim().replace(/,$/,'')));
const check=process.argv.includes('--check');
const swatches={
 Normal:'775b57 c99879 f9dcac',Fighting:'872e41 e1533f ffaa5a',Flying:'3d4f95 849ff6 c4f3ff',
 Poison:'5a206e af40db f69bff',Ground:'854232 d87742 ffd18a',Rock:'6a4a30 b98b50 ffe39e',
 Bug:'43722b 96bd2d e2ff70',Ghost:'422360 7851bd dbadff',Steel:'38526f 86a7c7 e3fbff',
 Fire:'c0322c ff6626 ffd351',Water:'1a52b1 228ef9 8eecff',Grass:'1a673d 3cbc4a b5ff73',
 Electric:'b05b19 f9b20d ffff58',Psychic:'a92563 f84b9c ffaac5',Ice:'1d879c 47d9df cbfcff',
 Dragon:'43329c 6354ff 88beff',Dark:'38283a 834c78 ee98ad',Fairy:'aa4c93 ff85c9 ffd7ef',
};
const types={
 Normal:'impact',Fighting:'fist',Flying:'wing',Poison:'skull',Ground:'spikes',Rock:'gem',
 Bug:'web',Ghost:'wisp',Steel:'gear',Fire:'fire',Water:'drop',Grass:'leaf',Electric:'bolt',
 Psychic:'eye',Ice:'frost',Dragon:'fang',Dark:'moon',Fairy:'star',
};
function motif(m){
 const name=m.name.toLowerCase();
 const matches=[
  [/present|gift|bestow|replenish|happy hour/,'gift'],
  [/sketch|doodle|decorate|camouflage/,'brush'],
  [/card|trick$|switcheroo|court change|shift$|role play/,'cards'],
  [/bind|wring out|coil|lariat|confuse|round$|constrict|whirl/,'spiral'],
  [/paw|assist|follow me|covet|pounce|snatch|fake out|feint|pluck|thief/,'paw'],
  [/dance|encore|drum|uproar|round$|resort/,'note'],
  [/secret power|hidden power|nature power|acrobatics|judgment|volley|after you/,'star'],
  [/cuddle|sweet|snuggle|decorate/,'heart'],
  [/disable|embargo|torment|spite|grudge|imprison|panic|spite|baneful/,'deny'],
  [/odor|facade|confide|mind|daze|substitute|plot/,'eye'],
  [/pass|first|psych up|extreme|spit up|endeavor/,'arrow'],
  [/teatime|milk|salts|purify|replenish/,'heal'],
  [/bell|song|aria|voice|sound|whistle|chant|noise|operetta|roar|snarl|howl|chatter|uproar/,'note'],
  [/claw|scratch|rend|swipe|slash|chop|cleave/,'claw'],
  [/punch|pummel|knuckle|fist|slap|palm|hand|grip/,'fist'],
  [/kick|stomp|step|axel/,'boot'],
  [/hammer|cudgel|smash|club|mash/,'hammer'],
  [/blade|slash|axe |cutter|sword|guillotine|cut$|glaive/,'blade'],
  [/spike|icicle|needle|barb|shard/,'spikes'],
  [/fang|jaw|bite/,'fang'],
  [/arrow|drill|dart|stinger|spear|lance/,'arrow'],
  [/shield|protect|guard|endure|safeguard|shelter|bunker|armor|bulwark|block|veil/,'shield'],
  [/heart|attract|love|kiss|snuggle|sweet|charm/,'heart'],
  [/heal|cure|refresh|blessing|milk|aromatherapy|slack off|purify/,'heal'],
  [/powder|spore|mist|fog|haze|smoke|smog|gas|steam/,'cloud'],
  [/vision|glare|laser focus|reader|look|eye|sight|detect|spotlight|lock-on/,'eye'],
  [/mirror|copy|swap|switch|steal|recycl|conversion|mimic|split|replace|turn$/,'swap'],
  [/flower|bloom|floral|petal|aromatic/,'flower'],
  [/moon|eclipse|night|lunar|sleep|snore|yawn/,'moon'],
  [/sun|flare|light |flash|glow|star|comet|wish|bright|cosmic|shine|celebrate/,'star'],
  [/beam|cannon|laser|purge|ray|jet/,'beam'],
  [/ball|bomb|sphere|shot|bombard|blast|zap cannon/,'orb'],
  [/wheel|gear|roller|torque|spin|grind/,'gear'],
  [/web|net|trap|bind|lock|thread|constrict|tangle|chain|shackle|cage/,'web'],
  [/wave|wind|tornado|twister|storm|swirl|vortex|gale|maelstrom|typhoon|pulse/,'wave'],
  [/aqua|bubble|rain|tear|dive|drench|splash/,'drop'],
  [/ice|chill|cold|freez|snow|frost|subzero/,'frost'],
  [/flame|fire|burn|lava|magma|erupt|heat|torch|inferno|searing/,'fire'],
  [/bolt|shock|electric|lightning|spark|thunder|volt|zap|charge$|plasma/,'bolt'],
  [/rock|stone|crystal|diamond|gem|salt|prism/,'gem'],
  [/wing|flight|fly|sky|floaty/,'wing'],
  [/spirit|soul|curse|ghost|malice|spite/,'wisp'],
  [/fang|horn|tooth|tusk/,'fang'],
  [/drain|absorb|leech|sap/,'heart'],
  [/meteor|slam|force|strike|press|crash|bash|impact|burst|assault|rage|explosion|crush|wrath/,'impact'],
  [/speed|quick|rush|dash|blitz|thrust|boost|rising/,'arrow'],
 ];
 for(const [pattern,id] of matches)if(pattern.test(name))return id;
 if(m.healing>0)return 'heal';
 if(m.ailment===5||m.ailment===12)return 'skull';
 if(m.change&&m.damageClass==='Status')return 'boost';
 if(m.maxHits>1)return 'claw';
 return types[m.type];
}

// Index zero is fully transparent. All paint is opaque and stays within a 1px gutter.
const N=32;
function render(m,kind,seed){
 const pixels=new Uint8Array(N*N);
 const flip=(seed&1)===1;
 const fill=(x,y,c)=>{if(x>=2&&x<=29&&y>=2&&y<=29)pixels[y*N+(flip?31-x:x)]=c;};
 function box(x,y,w,h,c){for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)fill(i,j,c);}
 function oval(x,y,a,b,c){
  for(let i=-a;i<=a;i++)for(let j=-b;j<=b;j++)if(i*i*b*b+j*j*a*a<=a*a*b*b)fill(x+i,y+j,c);
 }
 function line(c,r,...points){
  for(let i=0;i<points.length-2;i+=2){
   const [x,y,u,v]=points.slice(i,i+4),n=Math.max(Math.abs(u-x),Math.abs(v-y),1);
   for(let j=0;j<=n;j++)oval(Math.round(x+j*(u-x)/n),Math.round(y+j*(v-y)/n),r,r,c);
  }
 }
 function polygon(c,...path){
  for(let y=2;y<=29;y++){
   const hits=[];
   for(let i=0,j=path.length-2;i<path.length;j=i,i+=2){
    const x=path[i],a=path[i+1],b=path[j+1];
    if((a>y)!==(b>y))hits.push(x+(path[j]-x)*(y-a)/(b-a));
   }
   hits.sort((a,b)=>a-b);
   for(let i=0;i<hits.length;i+=2)for(let x=Math.ceil(hits[i]);x<=hits[i+1];x++)fill(x,y,c);
  }
 }
 const glint=(x,y,r=2)=>{box(x-r,y,2*r+1,1,4);box(x,y-r,1,2*r+1,4);fill(x,y,5);};
 const gem=(x,y,r,c)=>polygon(c,x-r,y,x,y-r,x+r,y,x,y+r+1);
 const disk=(x,y,r)=>{oval(x,y,r,r,2);oval(x,y-1,r-1,r-1,3);oval(x-1,y-2,r-3,r-3,4);box(x-2,y-3,2,2,5);};
 const slash=(x,y,c)=>polygon(c,x,y+14,x+3,y+4,x+9,y-2,x+16,y-5,x+7,y+4);
 const cross=(x,y,w,l,c)=>{box(x-w,y-l,w*2+1,l*2+1,c);box(x-l,y-w,l*2+1,w*2+1,c);};
 switch(kind){
  case 'gift':
   line(7,2,15,10,10,4,6,5,7,9,15,10,21,4,25,6,23,10,15,10);
   box(6,12,20,15,2);box(7,14,16,11,3);box(5,10,22,6,2);box(5,10,22,4,4);
   box(14,10,5,17,6);box(14,10,3,16,7);box(14,10,3,3,5);box(8,17,2,6,4);break;
  case 'brush':
   line(2,2,13,19,27,5);line(3,1,12,18,26,4);line(5,0,18,11,25,4);
   polygon(2,3,28,7,18,13,16,17,21,13,26);
   polygon(4,4,27,7,19,11,17,15,21,10,24);
   line(7,1,11,15,17,21);gem(6,24,3,6);glint(9,20);break;
  case 'cards':
   polygon(2,3,8,15,4,21,22,9,27);polygon(3,3,8,14,5,19,21,9,25);line(4,1,6,10,12,8);
   polygon(1,15,4,29,8,24,28,10,24);polygon(4,16,5,28,9,23,26,11,23);
   polygon(5,17,8,26,10,22,23,13,22);gem(19,15,4,3);gem(19,14,2,2);break;
  case 'paw':
   for(const [x,y] of [[5,14],[11,8],[20,8],[26,14]])disk(x,y,3);
   oval(15,19,7,6,3);oval(11,23,5,4,3);oval(20,23,5,4,3);
   oval(15,19,5,4,4);oval(11,22,4,3,4);oval(20,22,4,3,4);glint(14,18);break;
  case 'spiral':
   line(2,2,24,25,10,25,5,20,5,11,11,5,21,5,26,10,26,17,21,21,14,21,11,17,11,13,15,10,19,11,20,15,17,16);
   line(4,1,24,24,10,24,5,19,5,10,11,4,21,4,26,9,26,16,21,20,14,20,11,16,11,12,15,9,19,10,20,14,17,15);
   line(5,0,6,9,11,4,19,4);break;
  case 'deny':
   oval(16,16,12,12,2);oval(16,15,11,11,3);oval(16,15,8,8,0);
   line(2,2,8,24,24,8);line(4,1,8,23,23,8);line(5,0,9,21,20,10);break;
  case 'blade':
   polygon(2,7,20,21,5,28,3,26,11,12,25);polygon(3,8,19,22,5,27,4,24,10,12,22);
   polygon(5,9,20,22,5,26,5,11,21);line(2,2,4,27,11,20);line(6,1,4,27,10,21);
   line(1,2,5,15,16,26);line(7,1,5,15,16,26);glint(23,8);break;
  case 'claw':
   for(let i=2;i>=0;i--){const x=3+4*i,y=9+4*i;slash(x,y,2);slash(x,y-1,3);line(5,0,x+3,y+5,x+8,y);}
   break;
  case 'note':
   oval(9,23,6,4,2);oval(22,19,6,4,2);oval(9,22,5,3,3);oval(22,18,5,3,3);
   box(11,10,4,14,3);box(24,5,4,15,3);polygon(2,11,9,27,4,27,11,11,16);
   polygon(4,11,8,27,3,27,8,11,13);line(5,0,12,9,26,4);box(6,21,4,1,5);box(19,17,4,1,5);break;
  case 'fist':
   polygon(2,5,11,24,9,26,17,20,28,7,25);polygon(3,5,11,22,9,23,18,17,25,7,22);
   for(let i=0;i<4;i++){const x=4+5*i,y=[9,6,5,8][i];box(x,y,6,10,2);box(x,y,5,8,3);box(x,y,4,3,4);box(x,y,2,1,5);}
   line(2,3,12,18,21,16,24,19);line(4,2,12,17,20,15,23,17);box(10,16,4,2,5);break;
  case 'boot':
   polygon(2,5,5,15,5,18,17,26,15,29,20,12,28,8,26);
   polygon(3,6,5,13,5,17,20,26,16,26,19,11,25);polygon(4,6,5,9,5,13,21,10,23);
   line(7,1,7,12,14,10);line(5,0,6,10,14,8);line(5,0,18,20,24,17);break;
  case 'hammer':
   line(2,2,5,27,19,13);line(6,1,5,26,18,13);polygon(2,8,10,16,3,29,16,22,24);
   polygon(3,9,9,16,3,28,15,22,20);polygon(4,9,9,15,4,18,7,12,12);
   line(5,0,12,11,16,7);line(7,1,17,16,22,11);break;
  case 'spikes':
   for(const [x,y,w] of [[7,8,4],[23,11,5],[15,3,6]]){
    polygon(2,x,y,x+w,24,x,28,x-w,24);polygon(3,x,y,x+w-1,22,x,26,x-w,23);polygon(4,x,y,x,23,x-w,22);line(5,0,x-1,y+7,x-2,20);
   }break;
  case 'fang':
   polygon(2,3,9,12,4,24,6,28,11,22,17,9,15);polygon(3,3,9,14,5,26,7,28,10,8,13);
   for(const x of [6,18]){polygon(2,x,11,x+9,10,x+6,22,x+1,28);polygon(4,x,11,x+7,10,x+4,20,x+1,25);polygon(5,x,11,x+3,11,x+1,20);}break;
  case 'arrow':
   for(let n=0;n<2;n++)line(3,1,4+n*6,19+n*6,10+n*6,13+n*6);
   polygon(2,4,25,15,11,8,10,28,3,22,24,20,17,7,28);polygon(3,4,25,16,11,11,10,27,4,21,19,20,14,7,26);
   polygon(4,5,24,16,11,11,10,26,5);line(5,0,9,20,24,6);break;
  case 'shield':
   polygon(2,4,7,16,3,27,7,26,19,22,24,16,29,9,24,5,19);
   polygon(4,5,7,16,3,26,7,25,18,16,26,6,18);
   polygon(3,8,9,16,6,23,9,23,17,16,24,8,17);polygon(2,16,6,23,9,23,17,16,24);
   gem(16,14,4,4);gem(16,13,2,5);line(5,0,7,8,15,5);break;
  case 'heart':case 'heal':
   for(const x of [10,21]){oval(x,12,7,7,2);oval(x,11,6,6,3);}
   polygon(2,3,12,28,12,16,28);polygon(3,4,11,27,11,16,25);line(4,1,6,12,8,8,11,8);box(8,7,3,2,5);
   if(kind==='heal')cross(17,14,1,5,5);else glint(22,10,3);break;
  case 'cloud':
   for(const [x,y,r] of [[11,18,7],[16,11,6],[22,17,6],[8,14,4]])disk(x,y,r);
   line(3,1,9,20,22,19);line(4,1,11,16,15,15);break;
  case 'eye':
   polygon(2,2,16,10,8,20,6,29,14,24,21,16,25,8,22);polygon(5,4,16,11,10,21,9,27,14,19,21,11,21);
   disk(16,15,7);oval(16,15,3,5,1);box(14,11,3,3,5);break;
  case 'swap':
   for(let i=0;i<2;i++){
    const p=(c,...pts)=>polygon(c,...(i?pts.map(x=>31-x):pts));
    p(2,4,17,7,8,19,8,19,3,28,11,19,17,19,13,10,13);
    p(3,4,15,7,8,19,8,19,3,27,10,20,14,20,11,10,11);p(4,7,8,20,8,20,5,24,9,7,10);
   }break;
  case 'flower':
   for(const [x,y] of [[15,8],[7,14],[24,14],[10,22],[21,22]])disk(x,y,5);
   oval(16,16,5,5,2);oval(16,15,4,4,7);glint(15,14);break;
  case 'moon':
   oval(15,16,11,12,2);oval(15,15,11,11,3);oval(15,14,10,10,4);oval(19,12,10,10,0);glint(22,10,4);break;
  case 'star':
   polygon(2,16,2,20,10,29,12,23,19,24,28,16,24,7,28,9,19,2,12,12,10);
   polygon(3,16,3,19,11,28,12,21,18,23,25,16,21,9,25,11,18,4,12,13,11);
   polygon(4,16,4,16,16,4,12,13,11);gem(16,15,4,5);break;
  case 'beam':case 'orb':
   for(const [x,y] of [[3,18],[8,25],[15,28]])line(3,1,x,y,20,11);
   if(kind==='orb'){disk(19,12,9);glint(16,9,3);}
   else{line(2,3,5,25,25,5);line(4,2,5,24,25,4);line(5,0,6,22,23,5);glint(22,9,5);}
   break;
  case 'gear':
   cross(16,16,3,13,3);line(3,3,8,8,24,24);line(3,3,24,8,8,24);
   disk(16,16,10);oval(16,16,5,5,2);oval(16,16,3,3,0);break;
  case 'web':
   line(3,1,4,4,27,27);line(3,1,4,27,27,4);cross(16,16,0,13,4);
   for(const n of [5,9])line(4,0,16-n,16-n,16,18-n,16+n,16-n,14+n,16,16+n,16+n,16,14+n,16-n,16+n,18-n,16,16-n,16-n);
   disk(16,16,4);break;
  case 'wave':
   for(let i=0;i<3;i++){
    const y=9+i*7;
    polygon(2,3,y+3,10,y-3,23,y,29,y-4,22,y+4,10,y+1,3,y+5);
    line(3,1,4,y+2,10,y-3,22,y,28,y-3);line(4,0,5,y+1,10,y-3,20,y-1);
   }break;
  case 'wing':
   polygon(2,4,27,5,14,11,9,29,3,26,11,22,13,25,13,21,19,16,20,19,21,13,26);
   polygon(3,5,26,6,14,11,9,28,4,23,11,11,16);
   polygon(4,6,20,7,14,12,9,27,4,20,10,11,14);line(5,0,10,12,23,6);
   line(4,1,10,19,22,14);line(3,1,9,23,15,21);break;
  case 'drop':
   oval(16,19,9,9,2);polygon(3,7,19,16,3,25,19);oval(16,18,8,8,3);
   oval(15,19,6,6,4);line(5,1,10,18,14,11);glint(20,21);break;
  case 'frost':
   for(const [u,v] of [[0,12],[10,6],[10,-6],[0,-12],[-10,-6],[-10,6]]){
    line(3,1,16,16,16+u,16+v);gem(16+u,16+v,2,4);line(5,0,16,16,16+u,16+v);
   }
   disk(16,16,5);break;
  case 'fire':case 'wisp':
   polygon(2,6,9,11,14,16,3,22,13,26,7,26,21,20,28,11,28,5,21);
   polygon(3,7,12,12,17,16,5,22,17,25,13,24,21,19,26,12,26,7,20);
   polygon(4,10,18,14,21,17,13,22,21,19,26,13,26);
   if(kind==='wisp'){box(11,17,3,4,1);box(18,17,3,4,1);}else gem(16,22,3,5);break;
  case 'bolt':
   polygon(2,16,3,27,3,19,13,25,13,6,29,12,19,5,19);polygon(3,16,3,26,3,17,13,22,13,9,25,14,17,7,17);
   polygon(4,16,3,22,3,14,14,19,14,10,23,14,16,8,16);line(5,0,11,14,18,4);break;
  case 'gem':
   polygon(2,3,14,11,5,22,5,29,14,16,28);polygon(3,4,13,11,5,21,5,28,13,16,25);
   polygon(4,4,13,11,5,21,5,28,13);polygon(2,11,13,21,13,16,25);
   polygon(5,11,13,16,5,21,13);line(5,0,5,13,26,13);break;
  case 'leaf':
   polygon(2,5,24,6,14,10,9,28,4,25,17,19,24,11,26);
   polygon(3,6,23,7,14,11,10,27,4,23,16,16,22);polygon(4,7,22,8,14,12,10,26,5);
   line(2,1,4,28,17,15,24,9);line(5,0,8,23,22,9);break;
  case 'skull':
   disk(16,14,11);box(10,19,13,7,3);box(11,21,10,3,4);
   for(const x of [11,20])oval(x,15,3,4,1);
   for(const x of [13,17])box(x,22,2,4,2);gem(16,19,2,2);break;
  case 'boost':
   for(let i=0;i<2;i++){
    const y=4+i*10;
    const path=[5,y+9,16,y,27,y+9,27,y+14,16,y+6,5,y+14];
    const sign=m.change>=0?1:-1;
    const arrow=(c,offset)=>polygon(c,...path.map((p,k)=>k%2?16+sign*(p-16+offset):p));
    arrow(2,1);arrow(3,0);arrow(4,-2);
   }break;
  case 'impact':
   polygon(2,4,5,13,10,19,3,20,10,28,8,23,16,29,23,19,22,15,29,11,22,3,25,7,16);
   polygon(3,6,7,14,12,18,6,19,12,26,10,21,16,26,21,18,20,15,26,12,20,6,22,9,16);
   gem(15,16,7,4);glint(15,16,5);break;
  default: throw Error('Unknown motif '+kind);
 }
 // Secondary sparks vary in position and shape within each move family. Powerful
 // moves add another particle. Status glyphs carry an extra diamond.
 const locations=[[5,5],[16,4],[26,5],[27,15],[26,26],[16,27],[5,26],[4,15]];
 let v=seed;
 for(let i=0;i<(m.power>=90||m.damageClass==='Status'?3:2);i++){
  v=(Math.imul(v,1664525)+1013904223)>>>0;
  const [u,w]=locations[(v>>>24)%8],x=u+((v>>>5)%3)-1,y=w+((v>>>9)%3)-1;
  if(i===0&&m.damageClass==='Status'){gem(x,y,3,2);gem(x,y,2,4);fill(x,y,5);}
  else if((v>>>16)%3===0)glint(x,y);
  else if((v>>>16)%3===1){oval(x,y,2,2,3);box(x-1,y-1,2,2,5);}
  else line(4,1,x-1,y+1,x+1,y-1);
 }
 // Single-pixel charcoal keyline, including the inner edge of hollow shapes.
 const mask=pixels.slice();
 for(let i=0;i<mask.length;i++)if(!mask[i]&&(mask[i-1]||mask[i+1]||mask[i-N]||mask[i+N]))pixels[i]=1;
 return pixels;
}

function chunk(tag,body){
 const payload=Buffer.concat([Buffer.from(tag),body]);
 const result=Buffer.alloc(payload.length+8);
 result.writeUInt32BE(body.length);payload.copy(result,4);
 result.writeUInt32BE(crc32(payload),payload.length+4);
 return result;
}
function encode(move,pixels){
 const palette=['000000','161629',...swatches[move.type].split(' '),'fffde6','cc7647','ffc64b'].map(hex=>Buffer.from(hex,'hex'));
 const header=Buffer.alloc(13);
 header.writeUInt32BE(N,0);header.writeUInt32BE(N,4);header[8]=8;header[9]=6;
 const scan=Buffer.alloc(N*(N*4+1));
 for(let i=0;i<pixels.length;i++)if(pixels[i]){
  const offset=i*4+Math.floor(i/N)+1;
  palette[pixels[i]].copy(scan,offset);scan[offset+3]=255;
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(scan,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}

const masks=new Set(),ids=new Set(),motifs=new Set();
assert(moves.length>0,'No rows in moveData.ts');
if(!check)mkdirSync(output,{recursive:true});
for(const m of moves){
 assert(/^[A-Za-z0-9]+$/.test(m.id)&&!ids.has(m.id),m.id);
 assert(swatches[m.type],m.type);
 const kind=motif(m);motifs.add(kind);ids.add(m.id);
 let seed=[...m.id].reduce((s,c)=>Math.imul(s^c.charCodeAt(0),16777619)>>>0,2166136261);
 let pixels;
 for(let retry=0;retry<200;retry++){
  const candidate=render(m,kind,seed),mask=Buffer.from(candidate.map(p=>p?1:0)).toString('base64');
  if(!masks.has(mask)){pixels=candidate;masks.add(mask);break;}
  seed=(seed+0x9e3779b9)>>>0;
 }
 assert(pixels,'Repeated glyph for '+m.id);
 const target=join(output,m.id+'.png'),png=encode(m,pixels);
 if(check)assert(readFileSync(target).equals(png),'Outdated icon '+m.id);
 else if(!existsSync(target)||!readFileSync(target).equals(png))writeFileSync(target,png);
}
assert.deepEqual(readdirSync(output).sort(),[...ids].map(id=>id+'.png').sort());
console.log(check?'Verified':'Rendered',moves.length,'distinct move glyphs from',motifs.size,'motifs.');
