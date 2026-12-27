import {assetFor,MOVES,POKEMON,TYPES,type MoveDef,type PokemonDef,type PokemonType} from '../content';
import {moveArtUrl} from '../moveAssets';
import {detailPortrait} from '../spriteDetail';
import {legalLoadout,nativeMoves,recommendedMoves} from '../national/roster';
import {TYPE_COLORS} from '../upgrades';
import {actionButton,element} from './dom';
import type {Direction} from './menuInput';
import './nationalBoard.css';

interface BoardOptions {
 pokemon?:string;
 moves?:string[];
 onBack:()=>void;
 onConfirm:(pokemon:string,moves:string[])=>void;
 onFreePlay:(pokemon:string,moves:string[])=>void;
}

const regions=['Kanto','Johto','Hoenn','Sinnoh','Unova','Kalos','Alola','Galar','Paldea'];
const generation=(dex:number)=>[151,251,386,493,649,721,809,905,1025].findIndex(end=>dex<=end);
const stats=[['HP','hp'],['Attack','attack'],['Defense','defense'],['Sp. Atk','specialAttack'],['Sp. Def','specialDefense'],['Speed','speed']] as const;
const number=(dex:number)=>'#'+String(dex).padStart(4,'0');
const format=(n:number)=>n.toLocaleString('en-US');
const key=(text:string)=>text.toLowerCase().normalize('NFD').replace(/♀/g,'f').replace(/♂/g,'m').replace(/[^a-z0-9]/g,'');
const tint=(type:PokemonType)=>'#'+(TYPE_COLORS[type]??0xbed9d1).toString(16).padStart(6,'0');
function thumbnail(url:string){
 const img=element('img');img.alt='';img.draggable=false;img.loading='lazy';img.src=url;
 img.onerror=()=>img.replaceWith(element('span','national-missing','?'));
 return img;
}
function typeChip(type:PokemonType){
 const chip=element('span','national-type',type);
 chip.style.setProperty('--tint',tint(type));return chip;
}

function filter(label:string,all:string,options:readonly string[],refresh:()=>void){
 const select=element('select','national-filter');select.dataset.nav='';select.setAttribute('aria-label',label);
 select.append(new Option(all,''),...options.map(name=>new Option(name,name)));
 select.onchange=refresh;
 // A gamepad confirm generates a synthetic click, which cannot open a native select.
 select.onclick=event=>{
  if(!event.isTrusted){select.selectedIndex=(select.selectedIndex+1)%select.length;refresh();}
 };
 return select;
}

/** A page holds a bounded set of buttons so keyboard focus and image fetching stay fast. */
export function nationalBoard(content:HTMLElement,footer:HTMLElement,opts:BoardOptions){
 const roster=Object.values(POKEMON).sort((a,b)=>a.dex-b.dex);
 const catalog=Object.values(MOVES).sort((a,b)=>a.name.localeCompare(b.name,'en'));
 let partner=roster.find(p=>p.id===opts.pokemon)??roster[0];
 let equipped:string[]=opts.moves?opts.moves.slice():recommendedMoves(partner.id);
 let choosingMoves=!!opts.moves;
 let known=new Set(nativeMoves(partner.id));
 let page=0;
 const header=element('header','national-header'),title=element('h1','','National Dex');
 const step=element('p','national-step');
 const filters=element('div','national-filters'),search=element('input','national-search');
 search.type='search';search.autocomplete='off';search.dataset.nav='';
 const type=filter('Type','All types',TYPES,refresh);
 const generations=regions.map((_,i)=>'Gen '+(i+1));
 const gen=filter('Generation','All gens',generations,refresh);
 const category=filter('Move category','Class',['Physical','Special','Status'],refresh);
 const native=actionButton('Learnset',()=>{native.setAttribute('aria-pressed',String(!onlyKnown()));refresh();},'national-native');
 const onlyKnown=()=>native.getAttribute('aria-pressed')==='true';
 const list=element('section','national-list'),grid=element('div','national-grid');
 const pager=element('div','national-pager'),summary=element('span','national-count');
 summary.setAttribute('aria-live','polite');
 const prev=actionButton('Previous',()=>changePage(-1),'national-page-prev','back');
 const next=actionButton('Next',()=>changePage(1),'national-page-next','play');
 const panel=element('section','national-panel'),identity=element('div','national-identity');
 const details=element('div','national-details');
 const message=element('span','national-message');message.setAttribute('role','status');
 const free=actionButton('Free Play',()=>{
  if(legalLoadout(partner.id,equipped))opts.onFreePlay(partner.id,[...equipped]);
 },'national-free','forest');
 free.title='Play a full stage and its boss without campaign rewards';
 const advance=actionButton('',()=>{
  if(!choosingMoves){showStep(true);initialFocus().focus({preventScroll:true});}
  else if(legalLoadout(partner.id,equipped))opts.onConfirm(partner.id,[...equipped]);
 },'national-next','play');
 function back(){
  if(!choosingMoves){opts.onBack();return;}
  showStep(false);
  const selected=initialFocus();selected.focus({preventScroll:true});selected.scrollIntoView({block:'nearest'});
 }
 const backButton=actionButton('Back',back,'national-back','back');
 const shuffle=actionButton('Random',()=>{
  const candidates=filteredPartners();
  if(!candidates.length)return;
  const choice=candidates[Math.floor(Math.random()*candidates.length)];
  selectPartner(choice);page=Math.floor(candidates.indexOf(choice)/pageSize());renderPage();
  initialFocus().scrollIntoView({block:'nearest'});
 },'national-shuffle');
 header.append(title,step);
 filters.append(search,gen,type,category,native);
 pager.append(prev,summary,next);list.append(filters,grid,pager);
 panel.append(identity,details);content.append(header,list,panel);
 footer.append(backButton,shuffle,message,free,advance);

 function showStep(moves:boolean){
  choosingMoves=moves;content.dataset.picker=moves?'moves':'roster';
  step.textContent=moves?'02  /  Pick up to 4 moves':'01  /  Choose a partner';
  advance.querySelector('.button-label')!.textContent=moves?'Field Trials':'Choose moves';
  gen.hidden=shuffle.hidden=moves;category.hidden=native.hidden=free.hidden=!moves;
  search.value=type.value=gen.value=category.value='';
  native.setAttribute('aria-pressed','false');
  search.placeholder=moves?'Search moves':'Name or Dex number';
  search.setAttribute('aria-label',moves?'Search moves':'Search Pokémon');
  grid.setAttribute('aria-label',moves?'Moves':'Pokémon');
  page=moves?0:Math.floor(roster.indexOf(partner)/pageSize());
  updateIdentity();renderPage();
  if(!moves)initialFocus().scrollIntoView({block:'nearest'});
 }
 function selectPartner(p:PokemonDef){
  if(partner.id!==p.id){
   partner=p;known=new Set(nativeMoves(p.id));equipped=recommendedMoves(p.id);
   updateIdentity();
  }
  markSelection();
 }
 function updateIdentity(){
  panel.style.setProperty('--tint',tint(partner.types[0]));
  const tags=element('div','national-types');tags.append(...partner.types.map(typeChip));
  const name=element('div','national-name');
  const region=generation(partner.dex);
  name.append(element('p','national-number',number(partner.dex)+'  ·  '+generations[region]+'  ·  '+regions[region]),element('h2','',partner.name),tags);
  const portrait=thumbnail(assetFor(partner.id,'portrait'));
  detailPortrait(portrait);
  identity.replaceChildren(portrait,name);
  if(choosingMoves){updateLoadout();return;}
  const graph=element('dl','national-stats');
  for(const [label,k] of stats){
   const value=partner.stats[k],line=element('div'),bar=element('span'),fill=element('i');
   fill.style.width=Math.min(100,value/255*100)+'%';bar.append(fill);
   line.append(element('dt','',label),bar,element('dd','',String(value)));graph.append(line);
  }
  const total=stats.reduce((sum,[,k])=>sum+partner.stats[k],0);
  const heading=element('h3','','Base stats');heading.append(element('span','',String(total)+' total'));
  details.replaceChildren(heading,graph);
  message.textContent='Free Play and Field Trials keep campaign progress separate.';
  advance.disabled=false;
 }
 function updateLoadout(){
  const heading=element('h3','','Starting moves');
  heading.append(element('span','',equipped.length+' / 4'));
  const slots=element('div','national-slots');
  for(let i=0;i<4;i++){
   const move=MOVES[equipped[i]];
   if(!move){slots.append(element('span','national-slot empty','Slot '+(i+1)));continue;}
   const slot=actionButton(move.name,()=>{
    toggle(move.id);
    (details.querySelectorAll<HTMLButtonElement>('button.national-slot')[Math.min(i,equipped.length-1)]??details.querySelector<HTMLButtonElement>('.national-reset'))?.focus({preventScroll:true});
   },'national-slot');
   slot.dataset.move=move.id;slot.setAttribute('aria-label','Remove '+move.name);
   slot.prepend(thumbnail(moveArtUrl(move.id)));slot.append(element('span','national-remove','×'));
   slots.append(slot);
  }
  const reset=actionButton('Recommended',()=>{equipped=recommendedMoves(partner.id);updateLoadout();grid.querySelector('button')?.focus();},'national-reset');
  const clear=actionButton('Clear',()=>{equipped=[];updateLoadout();search.focus();},'national-clear');
  clear.disabled=equipped.length===0;
  const tools=element('div','national-tools');tools.append(reset,clear);
  details.replaceChildren(heading,slots,tools);
  free.disabled=advance.disabled=!legalLoadout(partner.id,equipped);
  message.textContent=advance.disabled?'Choose at least one damaging move.':'Play a full stage or a 3-minute trial.';
  markSelection();
 }
 function toggle(id:string){
  if(equipped.includes(id))equipped=equipped.filter(move=>move!==id);
  else if(equipped.length<4)equipped.push(id);
  else {message.textContent='Remove a move to free a slot.';return;}
  updateLoadout();
 }
 function markSelection(){
  for(const button of grid.querySelectorAll('button')){
   const on=choosingMoves?equipped.includes(button.dataset.move!):Number(button.dataset.dex)===partner.dex;
   button.setAttribute('aria-pressed',String(on));
  }
 }
 function tile(p:PokemonDef){
  const button=actionButton(p.name,()=>selectPartner(p),'national-tile');
  button.dataset.dex=String(p.dex);
  button.setAttribute('aria-label',p.name+' · '+number(p.dex));
  button.style.setProperty('--tint',tint(p.types[0]));
  button.prepend(element('small','',number(p.dex)),thumbnail(assetFor(p.id,'portrait')));
  button.addEventListener('click',e=>{if(e.detail===0)advance.focus({preventScroll:true});});
  return button;
 }
 function moveRow(m:MoveDef){
  const button=actionButton(m.name,()=>toggle(m.id),'national-move');
  button.dataset.move=m.id;button.style.setProperty('--tint',tint(m.type));
  const power=m.damageClass==='Status'?'':(m.power||'Variable')+' power   ·   ';
  const line=element('span','national-move-meta',m.damageClass+'   ·   '+power+Number(m.cooldown.toFixed(2))+'s cooldown');
  const top=element('span','national-move-title');
  top.append(button.firstChild!,typeChip(m.type));
  button.append(thumbnail(moveArtUrl(m.id)),top,line,element('span','national-effect',m.description));
  return button;
 }
 function filteredPartners(){
  const query=key(search.value);
  return roster.filter(p=>(!gen.value||gen.value===generations[generation(p.dex)])&&
   (!type.value||p.types.some(t=>t===type.value))&&
   (!query||(/^\d+$/.test(query)&&p.dex===Number(query))||key(p.name).includes(query)||key(p.id).includes(query)));
 }
 function filteredMoves(){
  const query=key(search.value);
  return catalog.filter(m=>(!onlyKnown()||known.has(m.id))&&(!type.value||m.type===type.value)&&
   (!category.value||m.damageClass===category.value)&&(!query||key(m.name).includes(query)||key(m.id).includes(query)));
 }
 function pageSize(){return choosingMoves?16:36;}
 function renderPage(){
  const entries=choosingMoves?filteredMoves():filteredPartners();
  const size=pageSize(),start=page*size;
  grid.replaceChildren();
  for(const item of entries.slice(start,start+size)){
   grid.append('dex' in item?tile(item):moveRow(item));
  }
  if(!entries.length)grid.append(element('p','national-empty','No matches. Change your search or filters.'));
  markSelection();grid.scrollTop=0;
  summary.textContent=entries.length?format(start+1)+'–'+format(Math.min(start+size,entries.length))+' of '+format(entries.length):'0 results';
  prev.disabled=!page;next.disabled=start+size>=entries.length;shuffle.disabled=!entries.length;
 }
 function refresh(){page=0;renderPage();}
 function changePage(delta:number){
  page+=delta;renderPage();
  const target=initialFocus();target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});
 }
 function initialFocus(){
  return grid.querySelector<HTMLButtonElement>('.national-tile[aria-pressed=true]')??grid.querySelector('button')??search;
 }
 search.oninput=refresh;
 search.onkeydown=e=>{
  if(!e.isComposing&&(e.key==='Enter'||e.key==='ArrowDown')){
   e.preventDefault();e.stopPropagation();
   const button=grid.querySelector('button');
   if(button){button.focus({preventScroll:true});if(e.key==='Enter')button.click();}
  }
 };
 // A scrolled row can sit geometrically behind the footer. Move within the list
 // before falling back to the shared spatial navigation for surrounding controls.
 function move(direction:Direction){
  if((direction!=='up'&&direction!=='down')||!grid.contains(document.activeElement))return false;
  const buttons=[...grid.querySelectorAll('button')];
  const index=buttons.findIndex(button=>button===document.activeElement);
  if(index<0)return false;
  const columns=choosingMoves?1:getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const target=buttons[index+(direction==='up'?-columns:columns)];
  if(!target)return false;
  target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});
  return true;
 }
 showStep(choosingMoves);
 return {initialFocus,back,move};
}
