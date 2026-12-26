import {CampaignNode,CAMPAIGN_KIND_LABELS,CampaignDefinition} from '../campaign/data';
import {isFastMode,type SaveData} from '../save';
import {KANTO_BADGES,KANTO_UNLOCKS,STAGE_TMS} from '../data/kantoRewards';
import {tmLabel,TECHNICAL_MACHINES} from '../data/moveUnlocks';
import {MOVES,POKEMON} from '../content';
import {campaignArtwork} from './campaignArt';
import {CampaignNodeState,badgeSymbol} from './campaignNode';
import {actionButton,element,icon} from './dom';
export function campaignDuration(duration:CampaignNode['duration']){return duration===null?'At your pace':Array.isArray(duration)?`${duration[0]/60}–${duration[1]/60} Minutes`:`${duration/60} Minutes`;}
/** What a destination awards on its first clear, read from the reward data (never from the card text). */
export function stageRewardLines(stage:string){
  const lines:string[]=[];if(KANTO_BADGES[stage])lines.push(KANTO_BADGES[stage]);
  const tm=TECHNICAL_MACHINES.find(entry=>entry.id===STAGE_TMS[stage]);if(tm)lines.push(`${tmLabel(tm.id)} ${MOVES[tm.moveId]?.name??''}`.trim());
  const partners=Object.entries(KANTO_UNLOCKS).filter(([,rule])=>rule.kind==='clear'&&rule.stage===stage).map(([id])=>POKEMON[id]?.name??id);if(partners.length)lines.push(`${partners.join(' & ')} partner${partners.length>1?'s':''}`);
  return lines;
}
export function renderCampaignDetail(panel:HTMLElement,node:CampaignNode,state:CampaignNodeState,save:SaveData,campaign:CampaignDefinition,onLaunch:()=>void){
  panel.replaceChildren();panel.dataset.selectedStage=node.id;panel.setAttribute('aria-label',`${node.name} information`);
  const art=campaignArtwork(node);art.classList.add('campaign-detail__art');if(!state.implemented)art.append(element('span','campaign-preview-label',node.artwork?'STAGE PREVIEW':'PREVIEW · ART IN DEVELOPMENT'));panel.append(art);
  const body=element('div','campaign-detail__body'),meta=element('div','eyebrow',`${node.region} · ${CAMPAIGN_KIND_LABELS[node.kind]}`),title=element('h2','',node.name);title.id='campaign-location-title';body.append(meta,title);
  const facts=element('dl','campaign-facts');const fact=(name:string,value:string)=>{facts.append(element('dt','',name),element('dd','',value));};fact('DURATION',isFastMode()?'90 seconds · Test mode':campaignDuration(node.duration));fact(node.kind==='gym'?'LEADER':node.kind==='research'?'ACTIVITY':'BOSS',node.boss);const rewards=stageRewardLines(node.id);if(rewards.length)fact('REWARD',rewards.join(' · '));body.append(facts,element('p','campaign-detail__description',node.description));
  const progress=element('p','campaign-completion',state.completed?'✓ Journey milestone complete':node.route==='optional'?'Optional destination · Not yet cleared':'Journey milestone not yet complete');body.append(progress);
  const status=element('div',`campaign-availability${state.launchable?' is-available':''}`);status.append(element('strong','',state.launchable?(state.completed?'READY TO REPLAY':'READY TO EXPLORE'):state.status.toUpperCase()),element('p','',state.launchable?(state.completed?'Cleared. Replay it with any partner.':'Your next destination is open.'):!state.implemented?`${state.requirement}. Gameplay is not implemented yet.`:state.savedUnlock&&!state.requirementsMet?`Saved unlock preserved. ${state.requirement} to enter.`:`${state.requirement} to enter.`));body.append(status);
  if(state.secrets){const secrets=element('p','campaign-secrets',`${state.found}/${state.secrets} Secrets Found`);secrets.prepend(icon('mountain'));const known=campaign.secrets.filter(secret=>secret.parent===node.id&&(save.discoveredLocations??[]).includes(secret.id));secrets.title=known.length?known.map(secret=>secret.name).join(' · '):'A hidden entrance may be discovered during this stage. No discovery is recorded.';body.append(secrets);}
  if(node.nextRegion)body.append(element('p','campaign-next-region',`Beyond Kanto: ${node.nextRegion} · Future region`));
  panel.append(body);const action=element('div','campaign-detail__action'),button=actionButton(state.launchable?(node.id==='viridian'?'Enter Forest':'Enter Stage'):state.status,onLaunch,'ui-button ui-button--gold stage-enter',state.launchable?'play':'lock');button.disabled=!state.launchable;action.append(button,element('small','',state.launchable?'Single player · Your selected Pokémon':state.implemented?`${state.requirement}`:`${node.region} campaign preview · Not launchable`));panel.append(action);
}
