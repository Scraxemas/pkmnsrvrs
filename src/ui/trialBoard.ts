import {actionButton,element} from './dom';
import {COURSES,PERKS,PHASES,TRIAL_MEDALS,TRIAL_SECONDS,medalFor,type TrialPerk} from '../trials/data';
import './trialBoard.css';

interface TrialBoardOptions {
 national?:boolean;
 course:string;
 perk:TrialPerk;
 partner:string;
 bests:Record<string,number>;
 featured:string;
 onBack:()=>void;
 onPlay:(course:string,perk:TrialPerk)=>void;
}

// Each stamp has a silhouette, a lit face and a highlight. Only static artwork goes into SVG.
const stamps:Record<string,string>={
 ceruleanGarden:`
  <path fill="#288976" d="M2 14h4v2h3v3h3v5H8v-2H5v-2H3v-3H2zM13 23v-5h3v-3h3v-2h5v4h-2v3h-3v2h-3v1z"/>
  <path d="M9 1h6v2h2v4h4v2h2v5h-2v2h-5v4H8v-4H3v-2H1V9h2V7h4V3h2z"/>
  <path fill="#fff9cf" d="M9 3h4v5H9zM3 9h5v3H3zm13 0h5v2h-5zm-6 6h4v3h-4z"/>
  <path fill="#fdad50" d="M9 8h6v2h2v4h-2v2H9v-2H7v-4h2z"/><path fill="#ffe78f" d="M9 9h5v4H9z"/>`,
 vermilionHarbor:`
  <path d="M1 18h3v-2h2v-3h2V9h2V6h3V4h7v2h2v2h2v4h-3v-2h-4v2h-2v4h2v2h6v4H1z"/>
  <path fill="#3088ce" d="M2 20h4v-2h3v-4h2v-4h2V8h4v2h-2v2h-2v5h2v2h4v2H2z"/>
  <path fill="#edfffa" d="M10 6h3V4h7v2h2v2h-5V7h-4v2h-3zM3 9h3v3H3zm3-6h2v2H6zM2 17h3v2H2zm14 1h7v3h-3v-1h-4z"/>`,
 mtMoon:`
  <path d="M9 1h6v2h-3v2h-2v7h2v3h3v2h5v-2h3v3h-2v2h-3v2H8v-2H5v-2H3v-3H1V8h2V5h3V3h3z"/>
  <path fill="#fff0ea" d="M8 4h2v2H8v3H6v5H4V8h2V6h2zM17 2h2v4h4v2h-4v4h-2V8h-4V6h4z"/>
  <path fill="#855abd" d="M6 17h3v2H6zm4-2h2v2h-2z"/>`,
 gameCorner:`
  <path fill="#c17036" d="M6 3h12v2h3v3h2v9h-2v3h-3v3H6v-3H3v-3H1V8h2V5h3z"/>
  <path d="M7 1h10v2h3v3h2v9h-2v3h-3v2H7v-2H4v-3H2V6h2V3h3z"/>
  <path fill="#fff8b7" d="M7 2h9v2H7v3H5v4H3V6h2V4h2z"/>
  <path fill="#c77534" d="M11 5h2v3h2v2h3v2h-3v2h-2v3h-2v-3H9v-2H6v-2h3V8h2z"/>`,
 vermilionGym:`
  <path fill="#ed902e" d="M11 3h9l-6 8h8L6 24l4-9H3z"/>
  <path d="M10 1h10l-7 9h8L5 23l5-10H2z"/>
  <path fill="#ffffdc" d="M10 1h8v2h-7L5 12H3zM0 4h4v2H0zm18 14h4v2h-4z"/>`,
 mtEmber:`
  <path d="M10 0h3v2h2v3h2v5h2V7h2v3h2v8h-2v3h-3v2H6v-2H3v-3H1v-7h2V8h2V5h2v5h2V7h2V3h-1z"/>
  <path fill="#ffb24e" d="M6 13h2v2h2v-4h2V7h2v5h2v4h2v-2h1v5h-2v3H7v-2H5v-5h1z"/>
  <path fill="#fff0a0" d="M11 14h2v3h2v4h-2v2h-3v-2H8v-3h3z"/>`,
};
function pixelArt(body:string,viewBox:string){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox',viewBox);svg.setAttribute('aria-hidden','true');svg.setAttribute('shape-rendering','crispEdges');
 svg.innerHTML=body;
 return svg;
}
function trialStamp(id:string){
 const stamp=pixelArt(`
  <path fill="currentColor" opacity=".24" d="M0 19h24v1H0zm7 6h17v1H7zm63-4h26v1H70zm-5 6h19v1H65z"/>
  <path fill="currentColor" d="M24 10h2v2h2v2h-2v2h-2v-2h-2v-2h2zm45 19h2v2h2v2h-2v2h-2v-2h-2v-2h2zM79 9h2v2h-2zM15 32h2v2h-2zM32 37h2v2h-2zM66 5h1v1h-1z"/>
  <g fill="currentColor" transform="translate(30 4) scale(1.5)">${stamps[id]}</g>`,'0 0 96 44');
 stamp.classList.add('trial-stamp');
 return stamp;
}
export function award(rank:ReturnType<typeof medalFor>){
 const medal=pixelArt(`<path fill="#cf6051" d="M4 10h8v8l-4-2-4 2z"/>
  <path fill="currentColor" d="M5 0h6v2h2v2h2v6h-2v2h-2v2H5v-2H3v-2H1V4h2V2h2z"/>
  <path fill="#19262d" opacity=".45" d="M7 3h2v2h2v1h1v2h-2v2H6V8H4V6h1V5h2z"/>
  <path fill="#fff" opacity=".5" d="M5 1h5v1H5v2H3V2h2z"/>`,'0 0 16 18');
 medal.classList.add('trial-medal');medal.dataset.rank=rank??'none';
 return medal;
}

const phaseIcons={
 shards:'M8 1h4v3h2v3h2v6h-2v3h-2v3H8v-3H6v-3H4V7h2V4h2zm0 6v6h4V7z',
 gates:'M1 1h4v18H1zm14 0h4v18h-4zM7 5h2v2h2v2h2v2h-2v2H9v2H7v-3h2V8H7z',
 beacon:'M9 1h2v3H9zM3 3h2v2H3zm12 0h2v2h-2zM8 6h4v2h2v4h-2v3H8v-3H6V8h2zM3 14h2v2h10v-2h2v4H3z',
};

export function trialBoard(content:HTMLElement,footer:HTMLElement,opts:TrialBoardOptions):HTMLElement{
 let selected=COURSES.find(c=>c.id===opts.course)??COURSES[0];
 let perk=PERKS.find(p=>p.id===opts.perk)??PERKS[0];
 const title=element('header','trial-header');
 title.append(element('span','trial-partner-mobile',opts.partner),element('h1','',opts.national?'National Trials':'Field Trials'),element('p','','Chain within 6s for up to 4× points. Every fourth target fires a shockwave.'));
 const grid=element('section','trial-grid');grid.setAttribute('aria-label','Choose a circuit');
 const cards=COURSES.map(course=>{
  const card=actionButton(course.name,()=>{selected=course;updateCourse();},'trial-card');
  card.dataset.course=course.id;card.style.setProperty('--course',course.color);
  const art=element('span','trial-art');art.append(trialStamp(course.id));card.prepend(art);
  if(opts.featured===course.id)card.append(element('span','trial-daily','Daily'));
  const score=opts.bests[course.id]??0,rank=medalFor(score);
  const best=element('span','trial-best',score?'Best '+score.toLocaleString('en-US'):'No score');
  if(rank){best.prepend(award(rank));best.setAttribute('aria-label',rank+' medal · '+best.textContent);}
  card.append(best);grid.append(card);return card;
 });

 const brief=element('section','trial-brief');
 const route=element('div','trial-route');route.setAttribute('aria-live','polite');
 const location=element('p','trial-location'),heading=element('h2'),steps=element('ol','trial-phases');
 route.append(location,heading,steps);
 const scores=element('div','trial-medals');scores.setAttribute('aria-label','Medal targets');
 TRIAL_MEDALS.forEach(score=>{
  const tier=medalFor(score),item=element('span','',score.toLocaleString('en-US'));
  item.prepend(award(tier));item.setAttribute('aria-label',tier+' at '+score+' points');item.title=tier+' · '+score+' points';scores.append(item);
 });
 const perks=element('section','trial-perks'),buttons=element('div','trial-options');
 const hint=element('p','trial-hint');hint.setAttribute('aria-live','polite');
 perks.append(element('h3','','Starting perk'),buttons,hint);
 const choices=PERKS.map(p=>{
  const button=actionButton(p.name,()=>{perk=p;updatePerk();},'trial-perk');
  button.dataset.perk=p.id;button.title=p.hint;buttons.append(button);return button;
 });
 function updatePerk(){
  choices.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.perk===perk.id)));
  hint.textContent=perk.hint;
 }
 function updateCourse(){
  cards.forEach(card=>card.setAttribute('aria-pressed',String(card.dataset.course===selected.id)));
  brief.style.setProperty('--course',selected.color);
  location.textContent=selected.location;
  if(opts.featured===selected.id)location.append(element('span','trial-daily-spot',' · Daily layout'));
  heading.textContent=selected.name;
  steps.replaceChildren(...selected.phases.map((phase,i)=>{
   const row=element('li','trial-phase');row.dataset.phase=phase;
   row.append(element('span','trial-time',(selected.phases.length-i)+':00'),pixelArt(`<path fill="currentColor" fill-rule="evenodd" d="${phaseIcons[phase]}"/>`,'0 0 20 20'),element('span','',PHASES[phase].hint));
   return row;
  }));
 }
 brief.append(route,scores,perks);
 content.append(title,grid,brief);
 const start=actionButton('Start Trial   '+Math.floor(TRIAL_SECONDS/60)+':00',()=>opts.onPlay(selected.id,perk.id),'trial-start','play');
 footer.append(actionButton('Back',opts.onBack,'ui-button ui-button--back','back'),element('span','trial-partner','Partner · '+opts.partner),start);
 updateCourse();updatePerk();
 return cards.find(card=>card.dataset.course===selected.id)!;
}
