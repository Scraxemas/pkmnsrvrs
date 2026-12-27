import {actionButton,element} from './dom';
import {formatRunTime} from './menuData';
import {MenuInput} from './menuInput';
import {award} from './trialBoard';
import {PERKS,SURVIVAL_BONUS,TRIAL_MEDALS,medalFor,type TrialCourse,type TrialPerk} from '../trials/data';
import type {TrialState} from '../trials/game';
import './trialResults.css';

export interface TrialResult {
 course:TrialCourse;
 perk:TrialPerk;
 run:TrialState;
 record:{improved:boolean;best:number};
 onRetry:()=>void;
}

export function trialResults(result:TrialResult,finished:boolean,kos:number,time:number,returnToBoard:()=>void){
 const {course,perk,record,run,onRetry}=result;
 const points=(value:number)=>value.toLocaleString('en-US');
 const root=element('div','trial-results'),panel=element('section','trial-podium');
 root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');
 root.setAttribute('aria-label','Field Trial results');
 panel.style.setProperty('--course',course.color);
 const label=element('p','trial-result-label',course.name+'  /  '+PERKS.find(p=>p.id===perk)!.name+'  /  '+formatRunTime(time));
 const title=element('h2','',finished?'Trial complete!  +'+SURVIVAL_BONUS:'Trial ended');
 const score=element('div','trial-total',points(run.score));
 const tier=medalFor(run.score);
 if(tier)score.prepend(award(tier));
 const best=element('p','trial-record',record.improved?'New personal best!':'Personal best  '+points(record.best));
 const next=TRIAL_MEDALS.find(target=>target>run.score);
 const goal=element('p','trial-next',next
  ?(tier?tier+'   ·   ':'')+points(next-run.score)+' more for '+medalFor(next)
  :'Gold   ·   All medal targets reached');
 const stats=element('div','trial-stats');
 for(const [key,value] of [['Targets',run.collected],['Best chain','×'+run.bestCombo],['KOs',kos]]){
  const item=element('div');item.append(element('strong','',String(value)),element('span','',String(key)));stats.append(item);
 }
 let leaving=false;
 const once=(action:()=>void)=>()=>{if(!leaving){leaving=true;action();}};
 const back=once(returnToBoard);
 const buttons=element('div','trial-replay');
 const retry=actionButton('Retry',once(onRetry),'retry-trial','play');
 buttons.append(actionButton('All trials',back,'all-trials','back'),retry);
 panel.append(label,title,score,best,goal,stats,buttons);root.append(panel);document.body.append(root);
 const menu=new MenuInput(root,back,{initialFocus:()=>retry});
 return {destroy(){menu.destroy();root.remove();}};
}
