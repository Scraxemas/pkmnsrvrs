import Phaser from 'phaser';
import {PRIMARY_FONT_FAMILY} from './ui/fonts';
import { assetFor, ENEMIES, ITEMS, MOVES, POKEMON, SPRITE_FRAMES } from './content';
import { FACINGS, Facing, facingRow, facingFromVector } from './direction';
import { ENVIRONMENT_ASSETS, ENVIRONMENT_ATLASES, environmentKey, environmentUrl, safeEnvironmentTexture } from './environmentAssets';
import {cliffFrame,decorationVisual,visibleChunkRange} from './worldPresentation';
import {GrassBrushField} from './grassBrush';
import {GRASS_FOREGROUND_ALPHA,grassFootCoverage,measureVisibleRows,VisibleRows} from './grassOcclusion';
import {grassImages} from './meadowGrass';
import {gameplayHudLayout, GameplayHudLayout, hpBarColor,experienceProgress,formatSurvivalTimer} from './hudLayout';
import {seedForRun} from './runSeed';
import {RENDER_SETTINGS} from './renderSettings';
import {renderProfile} from './renderProfiles';
import {detailSpriteSheet,spriteDensity} from './spriteDetail';
import {bodyRadius,presentationScale} from './hitboxes';
import { applyUpgrade, AttackEvent, beginBossEncounter, enterStage, isUpgradeAvailable, makeState, masteryOptions, rewardRoll, SimState, spawnSpecies, stateHash, tick, Upgrade, upgradeOptions, canSpendMoveCredit } from './simulation';
import {UpgradeScene} from './upgradeScene';
import {RunResultsScene} from './ui/runResultsScene';
import {RunControls} from './ui/runControls';
import {earnedBadges} from './data/kantoRewards';
import {nationalPartner} from './national/roster';
import {CAMPAIGN_MOVES} from './content';
import {COURSES,TRIAL_SECONDS,type TrialCourse,type TrialEntry} from './trials/data';
import {startTrial,scheduleTrial,stepTrial,type TrialState} from './trials/game';
import {TrialVisuals} from './trials/visuals';
import {stageScaleAt} from './stages/bossKits';
import {recordTrialScore,beginSaveRun,endSaveRun,isFastMode, discover, discoverTm, loadSave, recordEvolution, recordForestDiscoveries,recordStageDiscovery, recordRun, recordSessionEvents } from './save';
import {adjacencyMask,TERRAIN,terrainAt} from './terrain';
import {PokemonAnimationController} from './animationState';
import {encounterPhaseAt} from './encounters';
import {stageDef,type StageDef} from './stages/kantoStages';
import {buildStageMap} from './stages/layout';
import {directStage,spawnOpening,spawnWave,runSpecies,familyLine} from './stages/stageEncounters';
import {StageGroundRenderer,drawStageZones,preloadStageArt} from './stages/stageRenderer';
import {frameGroundOffset} from './groundOffsets';
import {interpolatePosition,interpolationAlpha,Position} from './interpolation';
import {chunkKey,prewarmWorldChunk,syncWorldChunks as syncWorldData} from './worldgen';
import {forestGuardianBearing,forestObjectiveText} from './forestObjectives';
import {renderLandmarkArt,landmarkDiscoveryLabel} from './landmarkPresentation';
import {forestHash} from './forestPlan';
import {ForestCanopyRenderer} from './forestCanopyRenderer';
import {GroundPageRenderer} from './groundPageRenderer';
import {CombatFeedback,feedbackColour} from './combatFeedback';
import {enemyShotArt,enemyShotTexture} from './enemyProjectileArt';
import {forestResearchHud} from './forestResearch';
import {playGameCue,installGameAudioUnlock} from './gameAudio';
import {fusionForResult} from './data/moveFusions';
import {MenuScene,PokemonScene,NationalScene,FreePlayScene,TrialScene,StageScene,DexScene,ResearchScene,SettingsScene,stopFrontendScenes} from './menuScenes';
import {motionReduced,PlayerSettings} from './preferences';
import {preloadItemArt} from './itemAssets';
import {hasMoveArt,moveTexture,preloadMoveArt} from './moveAssets';
import {pixelArt} from './ui/pixelArt';
import {attachPixelFrame,drawPixelBar,drawPixelFrame} from './ui/pixelFrame';
import {PickupRenderer} from './pickupRenderer';
import {ItemHud} from './ui/itemHud';
import {MobileCombatHud} from './ui/mobileCombatHud';
import {MoveHud} from './ui/moveHud';
import {progressionNoticeText} from './upgrades';
import {MoveVfxRenderer,preloadMoveVfx} from './moveVfx';
import {nativeActionFor,nativeAnimationKey,nativeOrigin,nativeTexture,preloadNativeActions,registerNativeAnimations} from './nativeAnimation';
import {TM_RESEARCH_REWARDS,tmLabel} from './data/moveUnlocks';
import {PointerMovementController} from './pointerMovement';
import {combineMovement,readGamepadMovement,type MovementVector} from './movementVector';
import './style.css';

const W=1280,H=720,FONT=PRIMARY_FONT_FAMILY;
interface GrassView {back:Phaser.GameObjects.Image;front:Phaser.GameObjects.Image;blades:Phaser.GameObjects.Image;x:number;y:number;}
interface ChoiceRequest {id:number;title:string;kind:'level'|'mastery'|'fixed'|'credit';options?:Upgrade[];onDone?:()=>void;}
const DEV_TOOL_SPECIES=['bulbasaur','ivysaur','venusaur','charmander','charmeleon','charizard','squirtle','wartortle','blastoise'] as const;
class GameScene extends Phaser.Scene {
 groundLayer!:Phaser.GameObjects.Layer;groundPages!:GroundPageRenderer;canopyRenderer!:ForestCanopyRenderer;worldLayer!:Phaser.GameObjects.Layer;effectsLayer!:Phaser.GameObjects.Layer;
 preferences!:PlayerSettings;
 state!:SimState;keys!:Record<string,Phaser.Input.Keyboard.Key>;player!:Phaser.GameObjects.Sprite;playerShadow!:Phaser.GameObjects.Ellipse;cameraTarget!:Phaser.GameObjects.Zone;
 portrait!:Phaser.GameObjects.Image;hud!:Phaser.GameObjects.Text;timerText!:Phaser.GameObjects.Text;researchHud!:Phaser.GameObjects.Text;expGraphics!:Phaser.GameObjects.Graphics;expText!:Phaser.GameObjects.Text;playerHpGraphics!:Phaser.GameObjects.Graphics;bossGraphics!:Phaser.GameObjects.Graphics;bossText!:Phaser.GameObjects.Text;hpLayout!:GameplayHudLayout;
 expDisplay=0;expLevel=1;expFlash=0;playerHpBounds={x:0,y:0,width:0,height:0,fillWidth:0};
 debugText?:Phaser.GameObjects.Text;debugGraphics?:Phaser.GameObjects.Graphics;enemyViews=new Map<number,Phaser.GameObjects.Sprite>();enemyShadows=new Map<number,Phaser.GameObjects.Ellipse>();pickupViews=new Map<number,Phaser.GameObjects.Image>();projectileViews=new Map<number,Phaser.GameObjects.Image>();
 pickupRenderer!:PickupRenderer;itemHud!:ItemHud;moveHud!:MoveHud;mobileHud!:MobileCombatHud;previousPickups=new Map<number,Position>();
 playerAnimation!:PokemonAnimationController;enemyAnimations=new Map<number,PokemonAnimationController>();previousPlayer!:Position;previousEnemies=new Map<number,Position>();previousProjectiles=new Map<number,Position>();renderPlayer:Position={x:0,y:0};
 chunkViews=new Map<string,Phaser.GameObjects.GameObject[]>();chunkRangeKey='';activeChunk={cx:Number.NaN,cy:Number.NaN};sessionDefeats:Record<string,number>={};sessionBalls=0;sessionUnlockedTms:string[]=[];runStartPokemon:string[]=[];acc=0;overlay?:Phaser.GameObjects.Container;fast=false;debug=false;duration=1800;nextSpawn=0;miniIndex=0;bossWarningShown=false;ended=false;
 grassViews=new Map<string,GrassView>();grassBrush=new GrassBrushField();grassParticles=new Set<Phaser.GameObjects.Rectangle>();grassBrushCount=0;
 pokemonVisibleRows=new Map<string,VisibleRows[]>();
 private runSprites=new Set<string>();
 moveVfx!:MoveVfxRenderer;feedback!:CombatFeedback;lastHurtAt=Number.NEGATIVE_INFINITY;evolveFlashUntil=Number.NEGATIVE_INFINITY;lastGlintBeat=-1;statusHud!:Phaser.GameObjects.Text;researchBase:Record<string,number>={};lastHitReaction=Number.NEGATIVE_INFINITY;
 objectiveHud!:Phaser.GameObjects.Text;inspectMove=0;inspectItem=0;
 pendingChoices:ChoiceRequest[]=[];activeChoice?:{request:ChoiceRequest;options:Upgrade[]};choiceSerial=0;
 chunkContentRevision=0;
 forestDiscoveryCount=0;stage?:StageDef;stageGround?:StageGroundRenderer;zoneGraphics?:Phaser.GameObjects.Graphics;introShown=false;knownDiscoveries=new Set<string>();
 controls!:RunControls;
 private countedDefeats=0;
 private nextCheckpoint=15;
 private startBadges:string[]=[];
 private secondBossText!:Phaser.GameObjects.Text;
 pointerMovement!:PointerMovementController;
 private movement:MovementVector={x:0,y:0};private padMovement:MovementVector={x:0,y:0};
 private controlPointer!:Phaser.Input.Pointer;
 readonly fixedStep=1/30;readonly miniProgress=[5/30,8/30,11/30,15/30,19/30,23/30,27/30];

 constructor(){super('game')}
 trial?:{run:TrialState;course:TrialCourse;entry:TrialEntry;partner:string};
 private trialVisuals?:TrialVisuals;
 private nationalMoves?:string[];
 init(d:{pokemon:string;fast?:boolean;seed?:number;stage?:string;trial?:TrialEntry;moves?:string[]}){
  this.nationalMoves=d.moves;
  const partner=d.moves?nationalPartner(d.pokemon,d.moves):POKEMON[d.pokemon]??POKEMON.bulbasaur;
  this.trial=undefined;this.trialVisuals=undefined;
  const course=COURSES.find(candidate=>candidate.id===d.trial?.course);
  const saved=beginSaveRun();
  this.events.once('shutdown',()=>endSaveRun());
  this.runStartPokemon=[...saved.unlockedPokemon];this.knownDiscoveries=new Set(saved.discoveredLocations??[]);this.preferences=saved.settings;this.researchBase={...saved.research};this.fast=isFastMode();this.startBadges=earnedBadges(saved);this.nextCheckpoint=15;this.countedDefeats=0;this.debug=import.meta.env.DEV&&new URLSearchParams(location.search).has('debug');const seed=seedForRun(location.search,d.trial?.seed??d.seed);this.stage=stageDef(course?.id??d.stage??'');this.stageGround=undefined;this.introShown=false;
  this.state=makeState(partner,seed,this.stage?buildStageMap(seed,this.stage.id,this.stage.theme,this.stage.layout):undefined,{discoveredTms:partner.national?[]:saved.discoveredTms});if(this.stage)enterStage(this.state,this.stage.id);this.duration=this.fast?90:this.stage?.duration??1800;if(this.state.stage)this.state.stage.duration=this.duration;this.ended=false;this.overlay=undefined;this.acc=0;this.nextSpawn=0;this.miniIndex=0;this.sessionDefeats={};this.sessionBalls=0;this.sessionUnlockedTms=[];this.expDisplay=0;this.expLevel=1;this.expFlash=0;this.inspectMove=0;this.inspectItem=0;
  if(d.moves){
   this.state.moveSlots=d.moves.map((id,index)=>({id,rank:1,starter:index===0}));
   this.state.moveHistory=[...d.moves];
  }
  if(course&&d.trial&&this.state.stage){
   this.duration=TRIAL_SECONDS;
   const scale=stageScaleAt(1,0);
   this.state.stage={id:course.id,tier:1,duration:this.duration,queue:[],steps:0,hpScale:scale.hp,damageScale:scale.damage};
   const run=startTrial(this.state,course,d.trial.perk);
   this.trial={run,course,entry:d.trial,partner:d.pokemon};
  }
  this.enemyViews.clear();this.enemyShadows.clear();this.enemyAnimations.clear();this.pickupViews.clear();this.projectileViews.clear();this.previousEnemies.clear();this.previousProjectiles.clear();this.chunkViews.clear();this.chunkRangeKey='';this.activeChunk={cx:Number.NaN,cy:Number.NaN};this.previousPlayer={x:this.state.player.x,y:this.state.player.y};
  this.grassViews.clear();this.grassBrush.clear();this.grassParticles.clear();this.grassBrushCount=0;
  this.previousPickups.clear();
  this.chunkContentRevision=0;
  this.bossWarningShown=false;
  this.forestDiscoveryCount=0;
  this.pendingChoices=[];this.activeChoice=undefined;this.choiceSerial=0;this.lastHitReaction=Number.NEGATIVE_INFINITY;
 }
 preload(){preloadItemArt(this);preloadMoveVfx(this);preloadStageArt(this);
  // Only this run's Pokémon are loaded: the player's line and the stage's residents and bosses, not all 151.
  const ids=runSpecies(this.state.pokemonId,this.stage);
  const partners=new Set(familyLine(this.state.pokemonId));
  // The development move lab swaps starters mid-run. Production only needs
  // the selected family's move icons, portraits and native action sheets.
  if(import.meta.env.DEV)for(const id of DEV_TOOL_SPECIES){ids.add(id);partners.add(id);}
  // Retain shared sheets across retries. Drop obsolete frames and their
  // animation references before switching regions or National partners.
  for(const id of this.runSprites){
   if(ids.has(id))continue;
   for(const facing of FACINGS)this.anims.remove(id+'-walk-'+facing);
   if(this.textures.exists(id+'-sprite'))this.textures.remove(id+'-sprite');
  }
  this.runSprites=ids;
  this.pokemonVisibleRows.clear();
  const icons=new Set([...partners].flatMap(id=>[POKEMON[id].startingMove,...POKEMON[id].learnset]));
  for(const slot of this.state.moveSlots)icons.add(slot.id);
  if(this.nationalMoves)for(const id of this.state.pokemon.learnset)icons.add(id);
  if(import.meta.env.DEV)for(const id of Object.keys(CAMPAIGN_MOVES))icons.add(id);
  preloadMoveArt(this,icons);
  preloadNativeActions(this,partners);
  for(const id of ids){
   const f=SPRITE_FRAMES[id];
   if(f&&!this.textures.exists(`${id}-sprite`))this.load.spritesheet(`${id}-sprite`,assetFor(id,'sprite'),{frameWidth:f.width,frameHeight:f.height});
   if(partners.has(id)&&!this.textures.exists(`${id}-portrait`))this.load.image(`${id}-portrait`,assetFor(id,'portrait'));
  }
  for(const name of new Set(Object.values(ENVIRONMENT_ASSETS))){if(ENVIRONMENT_ATLASES.has(name))this.load.spritesheet(environmentKey(name),environmentUrl(name),{frameWidth:16,frameHeight:16});else if(name.startsWith('original/'))this.load.svg(environmentKey(name),environmentUrl(name));else this.load.image(environmentKey(name),environmentUrl(name));}}
 create(){
  stopFrontendScenes(this);
  // World-coordinate depths sort only inside these layers. Their bounded
  // scene depths keep terrain below actors and the HUD above any world y.
  this.groundLayer=this.add.layer().setName('terrain-layer').setDepth(0);this.groundPages=new GroundPageRenderer(this,this.groundLayer);
   this.canopyRenderer=new ForestCanopyRenderer(this,this.state.world.seed,this.preferences.canopyIntensity);
  this.worldLayer=this.add.layer().setName('world-layer').setDepth(1);
  this.effectsLayer=this.add.layer().setName('world-effects-layer').setDepth(2);
  this.events.once('shutdown',()=>{this.scene.stop('upgrade');this.scene.stop('results');this.pickupRenderer.destroy();this.itemHud.destroy();this.moveHud.destroy();this.mobileHud.destroy();this.moveVfx.destroy();this.feedback.destroy();});
  if(this.state.world.biome==='stage'){this.stageGround=new StageGroundRenderer(this,this.groundLayer,this.state.world);this.zoneGraphics=this.add.graphics().setDepth(2);this.groundLayer.add(this.zoneGraphics);}
  this.cameras.main.centerOn(this.state.player.x,this.state.player.y);this.drawForest();
  // Prepare one likely next chunk between crossings, never the whole world.
  this.time.addEvent({delay:175,loop:true,callback:()=>prewarmWorldChunk(this.state.world,this.state.player.x,this.state.player.y)});
  for(const id of this.runSprites){
   const f=SPRITE_FRAMES[id];
   if(!f)continue;
   detailSpriteSheet(this,id+'-sprite',f.width,f.height);
   if(f.portraitOnly||!this.textures.exists(`${id}-sprite`))continue;
   for(const facing of FACINGS){
    const start=facingRow(facing)*f.frames,key=`${id}-walk-${facing}`;
    if(!this.anims.exists(key))this.anims.create({
     key,frames:this.anims.generateFrameNumbers(`${id}-sprite`,{start,end:start+f.frames-1}),
     frameRate:Math.max(6,Math.min(10,f.frames*1.5)),repeat:-1
    });
   }
  }
  registerNativeAnimations(this);this.moveVfx=new MoveVfxRenderer(this,this.worldLayer);this.feedback=new CombatFeedback(this,this.worldLayer,this.effectsLayer);this.lastHurtAt=Number.NEGATIVE_INFINITY;this.evolveFlashUntil=Number.NEGATIVE_INFINITY;
  this.keys=this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,ESC') as Record<string,Phaser.Input.Keyboard.Key>;
  const profile=renderProfile(this.state.pokemonId);this.playerAnimation=new PokemonAnimationController(this.state.pokemonId);
  this.playerShadow=this.add.ellipse(this.state.player.x,this.state.player.y+profile.shadowOffsetY,profile.shadowWidth,profile.shadowHeight,0x0a1710,.42).setDepth(this.state.player.y-2).setVisible(RENDER_SETTINGS.entityShadows);
  this.player=this.add.sprite(this.state.player.x,this.state.player.y,`${this.state.pokemonId}-sprite`,0).setOrigin(.5,1).setDepth(this.state.player.y+20);
  this.applyPokemonAnimation(this.player,this.playerAnimation,this.state.pokemonId,this.state.player.facing,0,this.state.player);
  this.worldLayer.add([this.playerShadow,this.player]);
  this.cameraTarget=this.add.zone(this.state.player.x,this.state.player.y,1,1);if(!this.state.world.stream)this.cameras.main.setBounds(0,0,this.state.world.width,this.state.world.height);else this.cameras.main.removeBounds();this.cameras.main.roundPixels=true;this.cameras.main.startFollow(this.cameraTarget,true,1,1);
  this.hpLayout=gameplayHudLayout(W,H);
   const layout=this.hpLayout;
   this.expGraphics=this.add.graphics().setDepth(22000).setScrollFactor(0);
   this.expText=this.add.text(layout.experience.x,20,'',{fontFamily:FONT,fontSize:'11px',color:'#e8f8ff',backgroundColor:'#102019ea',padding:{x:6,y:3}}).setDepth(22001).setScrollFactor(0).setVisible(false);
   this.expGraphics.setInteractive(new Phaser.Geom.Rectangle(layout.experience.x,layout.experience.y,layout.experience.width,layout.experience.height),Phaser.Geom.Rectangle.Contains);
   this.expGraphics.on('pointerover',()=>this.expText.setVisible(true));this.expGraphics.on('pointerout',()=>this.expText.setVisible(false));
   this.timerText=this.add.text(layout.timer.x,layout.timer.y,'',{fontFamily:FONT,fontSize:'28px',fontStyle:'bold',color:'#ffffff',stroke:'#0c1c1c',strokeThickness:5}).setName('survival-timer').setOrigin(.5).setDepth(22001).setScrollFactor(0);
   this.playerHpGraphics=this.add.graphics().setDepth(18000);
   this.bossGraphics=this.add.graphics().setDepth(21990).setScrollFactor(0);
   this.bossText=this.add.text(W/2,layout.boss.y-17,'',{fontFamily:FONT,fontSize:'13px',fontStyle:'bold',color:'#fff',stroke:'#2a1010',strokeThickness:3}).setOrigin(.5).setDepth(21991).setScrollFactor(0);
   this.secondBossText=this.add.text(W/2,layout.boss.y+40,'',{fontFamily:FONT,fontSize:'13px',fontStyle:'bold',color:'#fff',stroke:'#2a1010',strokeThickness:3}).setOrigin(.5).setDepth(21991).setScrollFactor(0).setName('paired-boss').setVisible(false);
   this.portrait=this.add.image(layout.portrait.x,layout.portrait.y,`${this.state.pokemonId}-portrait`).setDisplaySize(48,48).setDepth(20000).setScrollFactor(0);
   this.hud=this.add.text(layout.character.x,layout.infoY,'',{fontFamily:FONT,fontSize:'14px',fontStyle:'bold',color:'#fff',backgroundColor:'#102019b0',padding:{x:8,y:5}}).setOrigin(1,0).setName('character-summary').setDepth(20000).setScrollFactor(0);
  this.effectsLayer.add(this.playerHpGraphics);
  this.objectiveHud=this.add.text(layout.objective.x,layout.objective.y,'',{fontFamily:FONT,fontSize:'12px',color:'#dce8c8',backgroundColor:'#102019ad',padding:{x:6,y:4}}).setOrigin(1,0).setName('forest-objective').setDepth(20000).setScrollFactor(0);
   this.researchHud=this.add.text(layout.research.x,layout.research.y,'',{fontFamily:FONT,fontSize:'11px',color:'#b9eacc',backgroundColor:'#1020199c',padding:{x:6,y:4}}).setOrigin(1,0).setName('field-research-compact').setDepth(20000).setScrollFactor(0);
  if(this.debug){this.debugGraphics=this.add.graphics().setDepth(19990);this.effectsLayer.add(this.debugGraphics);this.debugText=this.add.text(W-440,H-215,'',{fontFamily:FONT,fontSize:'13px',color:'#9fffb3',backgroundColor:'#07120ddd',padding:{x:8,y:6}}).setDepth(22010).setScrollFactor(0);}
  this.pickupRenderer=new PickupRenderer(this,this.worldLayer,this.effectsLayer);this.pickupViews=this.pickupRenderer.views;this.itemHud=new ItemHud(this);this.moveHud=new MoveHud(this);this.mobileHud=new MobileCombatHud();this.mobileHud.update(this.state);this.itemHud.update(this.state,motionReduced(this.preferences));this.renderMoveHud();
   // Keyboard digits inspect move slots 1–5 and held-item slots 6–9.
   const inspectKeyboard=(event:KeyboardEvent)=>{
    if(this.overlay||this.ended)return;
    const key=Number(event.key);
    if(Number.isInteger(key)&&key>=1&&key<=5){this.itemHud.hideDetail();this.moveHud.showDetail(key-1);}
    else if(Number.isInteger(key)&&key>=6&&key<=9){this.moveHud.hideDetail();this.itemHud.showDetail(key-6);}
   };
   this.input.keyboard?.on('keydown',inspectKeyboard);
   this.events.once('shutdown',()=>this.input.keyboard?.off('keydown',inspectKeyboard));
   this.controls=new RunControls(this,{
    trial:!!this.trial,practice:!!this.nationalMoves&&!this.trial,
    ready:()=>this.scene.isActive()&&!this.overlay&&!this.ended,
    dismissDetail:()=>{
     if(!this.moveHud.detailVisible&&!this.itemHud.detailVisible)return false;
     this.moveHud.hideDetail();this.itemHud.hideDetail();return true;
    },
    pause:()=>{this.mobileHud.setVisible(false);this.scene.manager.pause(this);},
    checkpoint:()=>{if(!this.ended)this.checkpoint();},
    resume:()=>{this.mobileHud.setVisible(true);this.input.keyboard?.resetKeys();this.scene.manager.resume(this);},
    leave:()=>{this.ended=true;if(this.trial)this.returnToTrials();else if(this.nationalMoves)this.returnToPractice();else this.scene.start('menu');},
    inspect:button=>{
     if(button===4){this.itemHud.hideDetail();this.moveHud.showDetail(this.inspectMove++%5);}
     else if(button===5){this.moveHud.hideDetail();this.itemHud.showDetail(this.inspectItem++%4);}
     else{this.moveHud.hideDetail();this.itemHud.hideDetail();}
    },
   });
  this.statusHud=this.add.text(layout.status.x+330,layout.status.y,'',{fontFamily:FONT,fontSize:'11px',color:'#cce8d5',backgroundColor:'#102019b8',padding:{x:7,y:5},wordWrap:{width:330}}).setOrigin(1,0).setName('combat-status-hud').setDepth(20000).setScrollFactor(0);
  if(import.meta.env.DEV)void import('./devMoveTools').then(({installMoveDevelopmentTools})=>installMoveDevelopmentTools(this));
  spawnOpening(this.state,this.stage);this.renderHealthBars();
  if(this.trial)this.trialVisuals=new TrialVisuals(this,this.trial.course);
  // This unregistered pointer is used only for hit testing at native event coordinates.
  this.controlPointer=new Phaser.Input.Pointer(this.input.manager,-1);
  this.pointerMovement=new PointerMovementController(this.game.canvas,{
   isEnabled:()=>this.movementEnabled(),overControl:(x,y)=>this.overGameplayControl(x,y),onInterrupt:this.clearMovement,
  });
  this.events.on(Phaser.Scenes.Events.PAUSE,this.clearMovement);
  this.events.on(Phaser.Scenes.Events.SLEEP,this.clearMovement);
  this.events.once(Phaser.Scenes.Events.SHUTDOWN,this.destroyMovement);
  this.events.once(Phaser.Scenes.Events.DESTROY,this.destroyMovement);
 }
 applyPokemonAnimation(sprite:Phaser.GameObjects.Sprite,controller:PokemonAnimationController,species:string,facing:Facing,speed:number,ground:Position,multiplier=1){
  const f=SPRITE_FRAMES[species],profile=renderProfile(species);if(!f)return 0;controller.setSpecies(species);const decision=controller.update(this.state.time,facing,speed),row=f.portraitOnly?0:facingRow(facing),walkKey=`${species}-walk-${facing}`,actionKind=decision.state==='hit'?'hurt':controller.actionKind,action=nativeActionFor(species,decision.state,actionKind);
  // Keep the simulation footprint and the frame's foot anchor in world units.
  const scale=profile.scale*multiplier*(sprite===this.player?1.2:1);
  if(action&&sprite===this.player){
   const actionFacing=decision.state==='attack'?controller.actionFacing:facing,key=nativeAnimationKey(species,actionKind,actionFacing);
   if(sprite.texture.key!==nativeTexture(species,actionKind)||sprite.anims.currentAnim?.key!==key||(decision.state==='attack'&&sprite.getData('nativeActionStartedAt')!==controller.startedAt)){sprite.play(key);sprite.setData('nativeActionStarts',(sprite.getData('nativeActionStarts')??0)+1).setData('nativeActionStartedAt',controller.startedAt);}
   const origin=nativeOrigin(action,Number(sprite.frame.name));
   sprite.setOrigin(origin.x,origin.y).setScale(scale/spriteDensity(sprite.texture)).setPosition(ground.x,ground.y+profile.elevation).setDepth(ground.y+20).setData('nativeAction',action.action).setData('nativeActionKind',actionKind);
   this.applyGrassOcclusion(sprite,species,ground);return profile.elevation;
  }
  if(sprite.texture.key!==`${species}-sprite`){sprite.anims.stop();sprite.setTexture(`${species}-sprite`,row*f.frames);}
  sprite.setData('nativeAction',null).setData('nativeActionKind',null);
  if(!f.portraitOnly&&decision.moving&&decision.state!=='stun'&&decision.state!=='evolution'&&decision.state!=='defeat'){
   if(sprite.anims.currentAnim?.key!==walkKey||!sprite.anims.isPlaying){const progress=sprite.anims.isPlaying?sprite.anims.getProgress():0;sprite.play(walkKey,true);if(progress>0)sprite.anims.setProgress(progress);}
  }else if(sprite.anims.isPlaying||Number(sprite.frame.name)!==row*f.frames){sprite.anims.stop();sprite.setFrame(row*f.frames);}
  sprite.setOrigin(.5,1).setScale(scale/spriteDensity(sprite.texture));const frame=Number(sprite.frame.name)||0,offset=frameGroundOffset(species,frame)*scale+profile.elevation;
  sprite.setPosition(ground.x,ground.y+offset).setDepth(ground.y+20);this.applyGrassOcclusion(sprite,species,ground);return offset;
 }
 applyGrassOcclusion(sprite:Phaser.GameObjects.Sprite,species:string,ground:Position){
  const coverage=renderProfile(species).elevation<-4?0:grassFootCoverage(ground.x,ground.y,this.state.world.terrain.tileSize,(cx,cy)=>this.grassViews.get(chunkKey(cx,cy)));
  // The complete body is always drawn. Depth-sorted foliage supplies the
  // overlap, including during native attacks and all eight walk directions.
  sprite.setData('grassCoverage',coverage);
 }
 visibleRows(sprite:Phaser.GameObjects.Sprite,species:string){
  const cacheKey=sprite.texture.key;let rows=this.pokemonVisibleRows.get(cacheKey);const f={width:sprite.frame.width,height:sprite.frame.height};
  if(!rows){
   const source=sprite.texture.getSourceImage() as HTMLImageElement|HTMLCanvasElement;
   const canvas=source instanceof HTMLCanvasElement?source:document.createElement('canvas');
   if(canvas!==source){canvas.width=source.width;canvas.height=source.height;}
   const context=canvas.getContext('2d',{willReadFrequently:true})!;
   if(canvas!==source)context.drawImage(source,0,0);
   rows=measureVisibleRows(context.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,f.width,f.height);
   this.pokemonVisibleRows.set(cacheKey,rows);
  }
  return rows[Number(sprite.frame.name)]??{top:0,bottom:f.height};
 }
 renderHealthBars(delta=16.67){
  const layout=this.hpLayout,summary=experienceProgress(this.state.level,this.state.xp,this.state.nextXp),bar=layout.experience,g=this.expGraphics;
  if(this.expLevel!==this.state.level){this.expLevel=this.state.level;this.expDisplay=0;this.expFlash=1;}
  this.expDisplay+=(summary.ratio-this.expDisplay)*(1-Math.exp(-delta/80));this.expFlash=Math.max(0,this.expFlash-delta/450);
  g.clear();drawPixelBar(g,bar.x,bar.y,bar.width,bar.height,this.expDisplay,{track:0x1d2d51,fill:this.expFlash>.3?0xbfeeff:0x62c8ff,light:this.expFlash>.3?0xe6fbff:0x9fe0ff,border:0xc5e4d5},10);
  if(this.expText.text!==summary.label)this.expText.setText(summary.label);
  const hpRatio=Math.max(0,Math.min(1,this.state.hp/Math.max(1,this.state.maxHp))),zoom=this.cameras.main.zoom,rows=this.visibleRows(this.player,this.state.pokemonId),head=this.player.y-this.player.displayOriginY*this.player.scaleY+rows.top*this.player.scaleY;
  const width=Math.max(35,Math.min(55,renderProfile(this.state.pokemonId).shadowWidth+5))/zoom,height=5/zoom,x=this.renderPlayer.x-width/2,y=head-10/zoom;
  this.playerHpBounds={x,y,width,height,fillWidth:width*hpRatio};this.playerHpGraphics.clear().setVisible(hpRatio<1);
  if(hpRatio<1)this.playerHpGraphics.fillStyle(0x071411,1).fillRect(x-2/zoom,y-2/zoom,width+4/zoom,height+4/zoom).fillStyle(0x402c31,1).fillRect(x,y,width,height).fillStyle(hpBarColor(hpRatio),1).fillRect(x,y,width*hpRatio,height).fillStyle(0xffffff,.28).fillRect(x,y,width*hpRatio,Math.max(1,height/3));
  const bosses=this.state.enemies.filter(enemy=>enemy.boss);
  const bg=this.bossGraphics,b=layout.boss;bg.clear();
  for(const [i,label] of [this.bossText,this.secondBossText].entries()){
   const boss=bosses[i];label.setVisible(!!boss);if(!boss)continue;
   const y=b.y+i*53,ratio=Math.max(0,Math.min(1,boss.hp/Math.max(1,boss.maxHp)));
   drawPixelFrame(bg,b.x-8,y-8,b.width+16,b.height+16,0xf1d5a8);
   drawPixelBar(bg,b.x,y,b.width,b.height,ratio,{track:0x3b2023,fill:0xcc4b5d,light:0xf07f8c,border:0x5a2c30},3);
   const bearing=this.state.world.stream?forestGuardianBearing(this.state.player,boss,this.cameras.main.worldView):'';
   label.setY(y-17).setText(`${boss.name.toUpperCase()} · PHASE ${boss.phase}     ${Math.max(0,Math.ceil(boss.hp))} / ${Math.ceil(boss.maxHp)}${bearing}`);
  }
 }
 terrainTexture(x:number,y:number){
  return terrainAt(this.state.world.terrain,x,y)===TERRAIN.water?ENVIRONMENT_ASSETS.waterAtlas:ENVIRONMENT_ASSETS.pathAtlas;
 }
 drawForest(){if(!this.stageGround)this.cameras.main.setBackgroundColor('#70c8a0');this.syncWorldChunks(true);}
 groundObject<T extends Phaser.GameObjects.GameObject>(object:T):T{this.groundLayer.add(object);return object;}
 addForestTree(x:number,y:number,name:string,scale=2){
  const image=this.add.image(x,y,safeEnvironmentTexture(this,name));
  this.worldLayer.add(image);
  // Both metatrees include two pixels of padding and four pixels of ground
  // below the trunk. Sort at the trunk so overlapping canopies stay intact.
  return image.setOrigin(.5,(image.height-6)/image.height).setScale(scale).setDepth(y).setData('forestTree',true);
 }
 addGrass(x:number,y:number,cellX:number,cellY:number){
  // Preserve the complete silhouette, including its sway, at world borders.
  if(!this.state.world.stream){x=Math.max(32,Math.min(this.state.world.width-32,x));y=Math.max(40,Math.min(this.state.world.height-12,y));}
  const key=chunkKey(cellX,cellY);
  const {back,front,blades}=grassImages(this,this.state.world.seed,x,y,cellX,cellY);
  back.setDepth(2);front.setDepth(y+24).setAlpha(GRASS_FOREGROUND_ALPHA);blades.setDepth(y+24.01);
  this.groundLayer.add(back);this.worldLayer.add([front,blades]);
  this.grassViews.set(key,{back,front,blades,x:back.x,y:back.y});
  back.once('destroy',()=>{this.grassViews.delete(key);this.grassBrush.forget(key);});
  return[back,front,blades];
 }
 emitGrassBlades(x:number,y:number,vx:number,vy:number){
  if(this.grassParticles.size>=72)return;
  const phase=this.grassBrushCount++,direction=Math.abs(vx)>8?Math.sign(vx):Math.sign(vy)||1;
  for(let i=0;i<3&&this.grassParticles.size<72;i++){
   const blade=this.add.rectangle(x+(i-1)*4,y-4,2,5,[0x389030,0x98d878,0x58b848][i]).setRotation((i-1)*.6).setDepth(y+26);
   this.worldLayer.add(blade);
   this.grassParticles.add(blade);blade.once('destroy',()=>this.grassParticles.delete(blade));
   this.tweens.add({targets:blade,x:x+direction*(8+i*4)+Math.sin(phase+i)*10,y:y-12-(i%2)*12,angle:direction*(45+i*32),alpha:0,duration:280+i*60,ease:'Quad.easeOut',onComplete:()=>blade.destroy()});
  }
 }
 updateGrass(){
  const time=this.state.time,tile=this.state.world.terrain.tileSize;
  const brush=(x:number,y:number,vx:number,vy:number,leaves:boolean)=>{
   if(Math.hypot(vx,vy)<8)return;
   const cx=Math.floor(x/tile),cy=Math.floor(y/tile);
   for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
    const key=chunkKey(cx+ox,cy+oy),view=this.grassViews.get(key);
    if(view&&Math.abs(x-view.x)<24&&Math.abs(y-(view.y-8))<22&&this.grassBrush.touch(key,time,vx,vy)){
     if(leaves)this.emitGrassBlades(x,y,vx,vy);
    }
   }
  };
  brush(this.renderPlayer.x,this.renderPlayer.y,this.state.player.vx,this.state.player.vy,true);
  for(const enemy of this.state.enemies)if(renderProfile(enemy.species).elevation>=-4)brush(enemy.x,enemy.y,enemy.vx,enemy.vy,false);
  for(const key of this.grassBrush.impulses.keys()){
   const view=this.grassViews.get(key);if(!view){this.grassBrush.forget(key);continue;}
   const bend=this.grassBrush.sample(key,time);
   for(const image of [view.back,view.front,view.blades])image.setRotation(bend?.rotation??0).setScale(bend?.scaleX??1,bend?.scaleY??1);
  }
 }
 renderWorldChunk(cx:number,cy:number){
  // Small render pages are independent of the larger generation chunks.
  const cells=16,map=this.state.world,key=chunkKey(cx,cy),tile=map.terrain.tileSize,pageSize=cells*tile,objects:Phaser.GameObjects.GameObject[]=[],baseX=cx*cells,baseY=cy*cells;
  const ownerKey=chunkKey(Math.floor(cx*pageSize/map.chunkSize),Math.floor(cy*pageSize/map.chunkSize));if(!map.chunks[ownerKey])return;
  for(let ly=0;ly<cells;ly++)for(let lx=0;lx<cells;lx++){
   const x=baseX+lx,y=baseY+ly;if(!map.stream&&(x<0||y<0||x>=map.terrain.cols||y>=map.terrain.rows))continue;const wx=x*tile+tile/2,wy=y*tile+tile/2,value=terrainAt(map.terrain,x,y);
   // Grass, ground detail, path tiles and contact shadows are baked into the page texture below.
   // The legacy 48x48 cliff PNG is actually one boulder, NOT a 3x3
   // cliff tileset. Never slice it into mountain-wall fragments in the
   // endless forest, even if an old save somehow contains cliff tiles.
   if(map.biome==='stage'){if(value===TERRAIN.tallGrass)objects.push(...this.addGrass(wx+((y%2)*2-1)*2,wy+12,x,y));continue;}
   if(value===TERRAIN.water&&map.biome!=='forest')objects.push(this.groundObject(this.add.image(wx,wy,environmentKey(this.terrainTexture(x,y)),adjacencyMask(map.terrain,x,y,value)).setDisplaySize(tile,tile).setDepth(1)));
   else if(value===TERRAIN.cliff&&map.biome!=='forest'){const mask=adjacencyMask(map.terrain,x,y,value),image=this.add.image(wx,wy,environmentKey(ENVIRONMENT_ASSETS.cliffAtlas),cliffFrame(!!(mask&1),!!(mask&4),!!(mask&16),!!(mask&64))).setDisplaySize(tile,tile).setDepth(wy+tile/2);this.worldLayer.add(image);objects.push(image);}
   // Transparent whole tufts can bend without rotating opaque ground squares.
   else if(value===TERRAIN.tallGrass)objects.push(...this.addGrass(wx+((y%2)*2-1)*2,wy+12,x,y));
  }
  if(this.stageGround){objects.push(...this.stageGround.renderPage(cx,cy,cells),...this.stageGround.renderProps(cx,cy,pageSize,this.worldLayer));this.chunkViews.set(key,objects);return;}
  objects.push(...this.groundPages.renderPage(map,cx,cy,cells));
  for(const d of (map.decorationBuckets[ownerKey]??[]).filter(d=>Math.floor(d.x/pageSize)===cx&&Math.floor(d.y/pageSize)===cy)){
   const visual=decorationVisual(d.id,d.x,d.y,map.seed,d.radius),image=this.add.image(Math.round(d.x),Math.round(d.y),safeEnvironmentTexture(this,visual.name));
   this.worldLayer.add(image);
   image.setOrigin(.5,(image.height-visual.trunkPadding)/image.height).setDepth(d.y).setScale(visual.scale).setData('mapProp',d.id);if(d.id==='tree')image.setData('forestTree',true);objects.push(image);
  }
  for(const landmark of map.landmarks.filter(l=>Math.floor(l.x/pageSize)===cx&&Math.floor(l.y/pageSize)===cy)){
   objects.push(...renderLandmarkArt(this,landmark,this.worldLayer));
  }
  objects.push(...this.canopyRenderer.renderPage(cx,cy,pageSize,map.landmarks));
  this.chunkViews.set(key,objects);
 }
 syncWorldChunks(force=false){
  const map=this.state.world,size=16*map.terrain.tileSize,cam=this.cameras.main,halfW=cam.width/(2*cam.zoom),halfH=cam.height/(2*cam.zoom),centerX=cam.scrollX+cam.width/2,centerY=cam.scrollY+cam.height/2;
  syncWorldData(map,this.state.player.x,this.state.player.y);
  if(map.stream&&this.chunkContentRevision!==map.stream.contentRevision){for(const objects of this.chunkViews.values())for(const object of objects)object.destroy();this.chunkViews.clear();this.chunkContentRevision=map.stream.contentRevision;}
  this.activeChunk={cx:Math.floor(this.state.player.x/map.chunkSize),cy:Math.floor(this.state.player.y/map.chunkSize)};
  const range=map.stream?{minX:Math.floor((centerX-halfW-128)/size),maxX:Math.floor((centerX+halfW+128)/size),minY:Math.floor((centerY-halfH-128)/size),maxY:Math.floor((centerY+halfH+256)/size)}:visibleChunkRange({left:centerX-halfW,right:centerX+halfW,top:centerY-halfH,bottom:centerY+halfH},size,Math.ceil(map.width/size),Math.ceil(map.height/size)),rangeKey=JSON.stringify([range,map.stream?.revision]);if(!force&&rangeKey===this.chunkRangeKey)return;this.chunkRangeKey=rangeKey;const wanted=new Set<string>();
  for(let cy=range.minY;cy<=range.maxY;cy++)for(let cx=range.minX;cx<=range.maxX;cx++){const key=chunkKey(cx,cy),owner=chunkKey(Math.floor(cx*size/map.chunkSize),Math.floor(cy*size/map.chunkSize));if(map.chunks[owner]){wanted.add(key);if(!this.chunkViews.has(key))this.renderWorldChunk(cx,cy);}}
  for(const [key,objects] of this.chunkViews)if(!wanted.has(key)){for(const object of objects)object.destroy();this.chunkViews.delete(key);}
 }
 movementEnabled(){return this.scene.isActive()&&!this.overlay&&!this.ended&&this.input.enabled&&!document.hidden&&document.hasFocus();}
 private readonly clearMovement=()=>{
  this.pointerMovement?.reset();this.input.keyboard?.resetKeys();
  this.movement.x=0;this.movement.y=0;this.padMovement.x=0;this.padMovement.y=0;
  this.state.player.vx=0;this.state.player.vy=0;this.acc=0;
  this.previousPlayer={x:this.state.player.x,y:this.state.player.y};
 };
 private readonly destroyMovement=()=>{
  this.clearMovement();this.pointerMovement.destroy();this.controlPointer.destroy();
  this.events.off(Phaser.Scenes.Events.PAUSE,this.clearMovement);this.events.off(Phaser.Scenes.Events.SLEEP,this.clearMovement);
  this.events.off(Phaser.Scenes.Events.SHUTDOWN,this.destroyMovement);this.events.off(Phaser.Scenes.Events.DESTROY,this.destroyMovement);
 };
 private overGameplayControl(clientX:number,clientY:number){
  const rect=this.game.canvas.getBoundingClientRect();
  this.controlPointer.position.set((clientX-rect.left)*W/rect.width,(clientY-rect.top)*H/rect.height);
  // Phaser includes nested interactive objects and applies their camera transforms.
  return this.input.hitTestPointer(this.controlPointer).length>0;
 }
 moveInput(){
  if(!this.movementEnabled()){this.movement.x=0;this.movement.y=0;return this.movement;}
  this.padMovement.x=0;this.padMovement.y=0;
  try{if(typeof navigator.getGamepads==='function')readGamepadMovement(navigator.getGamepads(),this.padMovement);}catch{/* A browser policy may restrict gamepad access. */}
  return combineMovement(this.movement,
   (this.keys.D.isDown||this.keys.RIGHT.isDown?1:0)-(this.keys.A.isDown||this.keys.LEFT.isDown?1:0),
   (this.keys.S.isDown||this.keys.DOWN.isDown?1:0)-(this.keys.W.isDown||this.keys.UP.isDown?1:0),
   this.pointerMovement.joystick.vector,this.padMovement);
 }
 showChoices(title:string,options:Upgrade[],onDone?:()=>void){this.pendingChoices.push({id:++this.choiceSerial,title,kind:'fixed',options,onDone});this.showNextChoice();}
 queueLevelChoice(kind:'level'|'mastery',level:number){this.pendingChoices.push({id:++this.choiceSerial,title:kind==='mastery'?`LEVEL ${level} · MOVE MASTERY`:`LEVEL ${level} · CHOOSE YOUR POWER`,kind});this.showNextChoice();}
 showNextChoice(allowRecoveredCredit=true){
  if(this.activeChoice||this.ended)return;
  if(allowRecoveredCredit&&!this.pendingChoices.length&&this.state.moveUpgradeCredits>0&&canSpendMoveCredit(this.state))this.pendingChoices.push({id:++this.choiceSerial,title:'RECOVERED MOVE INVESTMENT',kind:'credit'});
  if(!this.pendingChoices.length){this.resumeAfterChoices();return;}
  const request=this.pendingChoices.shift()!;
  // A recovered move credit remains banked if its queued pool became exhausted.
  // Skip the request and continue ordinary queued rewards without spending it.
  if(request.kind==='credit'&&!canSpendMoveCredit(this.state)){this.showNextChoice(false);return;}
  let options=(request.kind==='fixed'?request.options!:request.kind==='mastery'?masteryOptions(this.state):upgradeOptions(this.state,3,request.kind==='credit'?'move':'all')).filter(u=>isUpgradeAvailable(this.state,u));
  if(request.kind==='credit'&&!options.length){this.showNextChoice(false);return;}
  if(!options.length||options.every(u=>u.kind==='evolution'))options=upgradeOptions(this.state);
  this.activeChoice={request,options};this.acc=0;this.overlay??=this.add.container(0,0).setScrollFactor(0);
  this.renderMoveHud();this.renderHealthBars();this.setGameplayNoticesVisible(false);this.controls.setVisible(false);this.mobileHud.setVisible(false);this.moveHud.hideDetail();this.itemHud.hideDetail();
  // Immediate manager pause freezes Clock, TweenManager, sprite animation and scene updates together.
  if(!this.scene.isPaused('game'))this.scene.manager.pause(this);
  this.scene.launch('upgrade',{title:request.title,options,state:this.state,onSelect:(u:Upgrade)=>this.completeChoice(request.id,u)});
 }
 completeChoice(id:number,u:Upgrade){
  const active=this.activeChoice;if(!active||active.request.id!==id||!active.options.includes(u))return;
  if(!isUpgradeAvailable(this.state,u)||!applyUpgrade(this.state,u)){this.activeChoice=undefined;this.pendingChoices.unshift(active.request);this.showNextChoice();return;}
  if(active.request.kind==='credit')this.state.moveUpgradeCredits=Math.max(0,this.state.moveUpgradeCredits-1);
  if(u.kind==='evolution'){this.showEvolution(u.id);this.showProgressionNotices();}this.pickupRenderer.onUpgrade(u,this.state);if(u.kind==='moveFusion')playGameCue('fusion',this.preferences);else if(u.kind==='moveEvolution')playGameCue('reward',this.preferences);this.itemHud.update(this.state,motionReduced(this.preferences));this.renderMoveHud();if(u.kind==='moveEvolution'||u.kind==='moveFusion')this.showProgressionNotices();this.activeChoice=undefined;this.acc=0;active.request.onDone?.();this.renderHealthBars();
  this.showNextChoice();
 }
 resumeAfterChoices(){
  if(this.activeChoice||this.pendingChoices.length||this.ended)return;
  this.overlay?.destroy(true);this.overlay=undefined;this.acc=0;this.setGameplayNoticesVisible(true);this.controls.setVisible(true);this.mobileHud.setVisible(true);
  if(this.scene.isPaused('game')){this.input.keyboard?.resetKeys();this.scene.manager.resume(this);this.controls.checkFocus();}
 }
 cancelChoices(resume=true){this.scene.manager.stop('upgrade');this.pendingChoices=[];this.activeChoice=undefined;this.overlay?.destroy(true);this.overlay=undefined;this.acc=0;this.controls.setVisible(resume&&!this.ended);this.mobileHud.setVisible(resume&&!this.ended);if(resume&&!this.ended){this.setGameplayNoticesVisible(true);if(this.scene.isPaused('game')){this.input.keyboard?.resetKeys();this.scene.manager.resume(this);}}}
 setGameplayNoticesVisible(visible:boolean){for(const object of this.children.list)if(object.getData('gameplayNotice'))(object as Phaser.GameObjects.Text).setVisible(visible);}
 renderMoveHud(){
  this.moveHud.update(this.state);
  const summary='LV '+this.state.level+'  ·  KO '+this.state.defeated;
  if(this.hud.text!==summary)this.hud.setText(summary);
  if(this.trial){
   this.timerText.setVisible(false);this.researchHud.setVisible(false);this.objectiveHud.setVisible(false);
   return;
  }
  const timer=formatSurvivalTimer(Math.min(this.state.time,this.duration));
  if(this.timerText.text!==timer)this.timerText.setText(timer);
  const warning=this.state.time>=this.duration-60&&!this.state.bossSpawned;
  const timerColor=warning?'#ffb884':'#ffffff';
  if(this.timerText.style.color!==timerColor)this.timerText.setColor(timerColor);
  const objective=forestObjectiveText(this.state.world,this.state.player,this.state.bossSpawned);
  if(this.objectiveHud.text!==objective)this.objectiveHud.setText(objective);
  this.objectiveHud.setVisible(!!objective);
  const research=this.nationalMoves||this.state.bossSpawned?'':forestResearchHud(this.researchBase,this.sessionDefeats,this.state.discoveredTms,1);
  if(this.researchHud.text!==research)this.researchHud.setText(research);
  this.researchHud.setVisible(!!research);
 }
 showProgressionNotices(){
  if(!this.state.progressionNotices.length)return;this.children.getByName('move-progression-notice')?.destroy(true);this.renderMoveHud();
  const text=this.add.text(0,0,this.state.progressionNotices.map(progressionNoticeText).join('\n'),{fontFamily:FONT,fontSize:'16px',fontStyle:'bold',color:'#ffe9a0',backgroundColor:'#102019ed',padding:{x:12,y:8},align:'center',wordWrap:{width:950}}).setOrigin(.5,0);
  const notice=this.add.container(W/2,176,[text]).setName('move-progression-notice').setDepth(21000).setScrollFactor(0).setData('gameplayNotice',true).setVisible(!this.overlay);
  let row=0;for(const change of this.state.progressionNotices){
   if(change.kind!=='move'||!hasMoveArt(this,change.from)||!hasMoveArt(this,change.to))continue;
   const y=text.height+20+row++*40;
   notice.add([pixelArt(this,-32,y,moveTexture(change.from),32,'move-evolution-from').setData('assetId',change.from),this.add.text(0,y,'→',{fontFamily:FONT,fontSize:'21px',color:'#ffe9a0',stroke:'#102019',strokeThickness:3}).setOrigin(.5),pixelArt(this,32,y,moveTexture(change.to),32,'move-evolution-to').setData('assetId',change.to)]);
  }
  this.time.delayedCall(2800,()=>notice.destroy(true));
 }
 showEventBanner(message:string,color='#ffe7a2',duration=2400,y=208){
  const notice=this.add.text(W/2,y,message,{fontFamily:FONT,fontSize:'22px',fontStyle:'bold',color,align:'center',stroke:'#102019',strokeThickness:2}).setName('forest-event-notice').setOrigin(.5,0).setDepth(21000).setScrollFactor(0).setData('gameplayNotice',true).setVisible(!this.overlay);
  attachPixelFrame(this,notice,{accent:Phaser.Display.Color.HexStringToColor(color).color});
  if(!motionReduced(this.preferences))this.tweens.add({targets:notice,alpha:0,duration:220,delay:Math.max(0,duration-220)});
  this.time.delayedCall(duration,()=>{if(notice.active)notice.destroy();});
 }
 showEvolution(id:string){const p=POKEMON[id],profile=renderProfile(id);if(!this.trial&&!this.nationalMoves)recordEvolution(id);playGameCue('evolution',this.preferences);this.evolveFlashUntil=this.state.time+.28;this.feedback.celebrate(this.state.player.x,this.state.player.y,0xffe9a1,this.state.time,{sparks:14,rings:3,reduced:motionReduced(this.preferences)});this.player.anims.stop();this.player.setTexture(`${id}-sprite`,0);this.playerAnimation.setSpecies(id);this.playerAnimation.trigger('evolution',this.state.time,1.8);this.playerShadow.setSize(profile.shadowWidth,profile.shadowHeight);this.portrait.setTexture(`${id}-portrait`);const text=this.add.text(W/2,H/2,`Congratulations!\nYour Pokémon evolved into ${p.name}!`,{fontFamily:FONT,fontSize:'30px',color:'#ffe26b',align:'center',stroke:'#102019',strokeThickness:3}).setName('evolution-notice').setOrigin(.5).setDepth(21000).setScrollFactor(0).setData('gameplayNotice',true).setVisible(!this.overlay);attachPixelFrame(this,text,{padX:30,padY:22,accent:0xffe26b});this.time.delayedCall(1800,()=>text.destroy());}
 showReward(tier:1|2|3){playGameCue('reward',this.preferences);const options=rewardRoll(this.state,tier);this.showChoices(`${tier===3?'ULTRA':tier===2?'GREAT':'POKÉ'} BALL OPENED!`,options);}
 renderAttack(a:AttackEvent){
  this.moveVfx.emit(a,this.state.time,motionReduced(this.preferences));if(a.damage>=55||fusionForResult(a.moveId))playGameCue('major-attack',this.preferences);
  const reduced=motionReduced(this.preferences);
  if(a.damage>0&&this.preferences.damageNumbers)this.feedback.number(a.tx,a.ty-22,`${a.critical?'CRIT ':''}${Math.round(a.damage)}`,!!a.critical,this.state.time,reduced);
  // Shards fly along the blow, from the attack's origin through each struck body (at most six per event).
  if(a.damage>0&&!reduced){const colour=feedbackColour(a.type),heavy=a.damage>=55;let shown=0;for(const id of a.hits){const view=this.enemyViews.get(id);if(!view||shown++>=6)break;this.feedback.hit(view.x,view.y-view.displayHeight*.4,view.x-a.x,view.y-a.y,colour,this.state.time,{critical:a.critical,heavy:heavy&&shown===1});}}
  for(const id of a.hits)this.enemyViews.get(id)?.setData('hitFlashUntil',this.state.time+(a.phase==='impact'?.07:.1));
 }
 syncTmResearch(){
  if(this.state.time>=this.nextCheckpoint||TM_RESEARCH_REWARDS.some(r=>
    !this.state.discoveredTms.includes(r.tm)&&(this.researchBase[r.research]??0)+(this.sessionDefeats[r.research]??0)>=r.count
  ))this.checkpoint();
 }
 private checkpoint(){
  if(this.nationalMoves)return;
  if(this.trial)return;
  this.nextCheckpoint=this.state.time+15;
  if(!this.sessionBalls&&!Object.keys(this.sessionDefeats).length)return;
  const old=new Set(this.state.discoveredTms);
  const saved=recordSessionEvents(this.sessionDefeats,this.sessionBalls,undefined,true);
  this.countedDefeats+=Object.values(this.sessionDefeats).reduce((a,b)=>a+b,0);
  this.sessionDefeats={};this.sessionBalls=0;
  this.researchBase={...saved.research};this.state.discoveredTms=[...saved.discoveredTms];
  const unlocked=saved.discoveredTms.filter(id=>!old.has(id));if(!unlocked.length)return;for(const id of unlocked)if(!this.sessionUnlockedTms.includes(id))this.sessionUnlockedTms.push(id);playGameCue('tm',this.preferences);
  const notice=this.add.text(W/2,183,`TM DISCOVERED! ${unlocked.map(tmLabel).join(' · ')}\nPermanently unlocked for compatible moves`,{fontFamily:FONT,fontSize:'15px',color:'#b9f1cd',align:'center'}).setName('tm-discovery-notice').setOrigin(.5,0).setDepth(21000).setScrollFactor(0).setData('gameplayNotice',true).setVisible(!this.overlay);
  attachPixelFrame(this,notice,{padX:14,padY:10,accent:0xb9f1cd});
  this.time.delayedCall(3500,()=>notice.destroy());
 }
 renderCombatStatus(){
  const labels=this.state.combatRuntime.buffs.map(buff=>`${buff.kind.replace(/([A-Z])/g,' $1').toUpperCase()} ${Math.ceil(buff.remaining)}s`);
  if(this.state.combatRuntime.terrains.some(terrain=>terrain.kind==='grass'))labels.push('GRASSY TERRAIN');
  this.statusHud.setText(labels.slice(0,4).join(' · ')).setVisible(labels.length>0);
 }
 syncViews(alpha:number){
  const reduced=motionReduced(this.preferences),alive=new Set<number>();for(const e of this.state.enemies){alive.add(e.id);let v=this.enemyViews.get(e.id),shadow=this.enemyShadows.get(e.id),controller=this.enemyAnimations.get(e.id);const multiplier=presentationScale(e),profile=renderProfile(e.species),position=interpolatePosition(this.previousEnemies.get(e.id),e,alpha);
   if(!v){shadow=this.add.ellipse(position.x,position.y+profile.shadowOffsetY,profile.shadowWidth*multiplier,profile.shadowHeight*multiplier,0x08130d,.38).setVisible(RENDER_SETTINGS.entityShadows);v=this.add.sprite(position.x,position.y,`${e.species}-sprite`,0).setOrigin(.5,1);this.worldLayer.add([shadow,v]);controller=new PokemonAnimationController(e.species);this.enemyViews.set(e.id,v);this.enemyShadows.set(e.id,shadow);this.enemyAnimations.set(e.id,controller);if(!this.trial&&!this.nationalMoves)discover(e.species);}
   const flashing=(v.getData('hitFlashUntil')??0)>this.state.time,reducedFlash=reduced;v.setAlpha(flashing&&reducedFlash?.6:1);shadow!.setPosition(position.x,position.y+profile.shadowOffsetY).setDepth(position.y-2);this.applyPokemonAnimation(v,controller!,e.species,e.facing,Math.hypot(e.vx,e.vy),position,multiplier);v.setTint((e.staggerUntil??0)>this.state.time?0xffd577:e.attackWindup>0?0xffe58a:e.statuses.some(s=>s.kind==='toxic')?0xa653c7:e.statuses.some(s=>s.kind==='poison')?0xc86fea:e.statuses.some(s=>s.kind==='burn')?0xff7651:e.statuses.some(s=>s.kind==='sleep')?0xa6bfe7:e.statuses.some(s=>s.kind==='defenseBreak'||s.kind==='exposed')?0xe7cb81:e.statuses.some(s=>s.kind==='weaken'||s.kind==='worried')?0xafd4a1:0xffffff);if(flashing&&!reducedFlash){v.setTintFill(0xffffff);v.setScale(v.scaleX*1.1,v.scaleY*.9);}
  }
  for(const [id,v] of this.enemyViews)if(!alive.has(id)){v.destroy();this.enemyShadows.get(id)?.destroy();this.enemyViews.delete(id);this.enemyShadows.delete(id);this.enemyAnimations.delete(id);}
  this.pickupRenderer.draw(this.state,this.previousPickups,alpha,motionReduced(this.preferences));
  this.moveVfx.syncProjectiles(this.state.playerProjectiles,alpha,this.state.time+this.acc,motionReduced(this.preferences));
  const shots=new Set<number>();for(const p of this.state.projectiles){shots.add(p.id);let v=this.projectileViews.get(p.id);const position=interpolatePosition(this.previousProjectiles.get(p.id),p,alpha);const art=enemyShotArt(p.source,p.type);if(!v){v=this.add.image(position.x,position.y,enemyShotTexture(this,art)).setScale(art.scale).setName('enemy-projectile');this.worldLayer.add(v);this.projectileViews.set(p.id,v);}v.setPosition(Math.round(position.x),Math.round(position.y)-10).setDepth(position.y+30);if(art.turns)v.setRotation(Math.atan2(p.vy,p.vx));}for(const [id,v] of this.projectileViews)if(!shots.has(id)){v.destroy();this.projectileViews.delete(id);}
 }
 scheduleStage(def:StageDef){
  if(!this.introShown){this.introShown=true;this.showEventBanner(def.intro,'#f1e9b1',3600);}
  for(const event of directStage(this.state,def,this)){
   if(event==='warning'){this.showEventBanner(def.warning,'#ffe0a0',3200);playGameCue('boss-warning',this.preferences);}
   else if(event==='squad')this.showEventBanner('A GYM TRAINER STEPS FORWARD','#ffd9a0',2200,146);
   else if(event==='boss'){const state=this.state;this.announceBosses();this.previousPlayer={x:state.player.x,y:state.player.y};this.previousEnemies.clear();this.cameraTarget.setPosition(state.player.x,state.player.y);this.cameras.main.centerOn(state.player.x,state.player.y);this.syncWorldChunks(true);this.cameras.main.fadeIn(400,0,0,0);}
  }
 }
 announceBosses(){const names=this.state.enemies.filter(e=>e.boss).map(e=>e.name);if(names.length){this.showEventBanner(names.join('   &   '),'#ffafb7',3600);playGameCue('boss-phase',this.preferences);}}
 /** Points of interest are found by walking up to them; some open hidden destinations on the campaign map. */
 checkStageLandmarks(def:StageDef){
  for(const landmark of this.state.world.landmarks){const id=landmark.id.slice(4),key=`${def.id}:${id}`;if(this.knownDiscoveries.has(key)||Math.hypot(landmark.x-this.state.player.x,landmark.y-this.state.player.y)>landmark.radius)continue;
   this.knownDiscoveries.add(key);recordStageDiscovery(def.id,id);this.showEventBanner('DISCOVERED · '+(def.landmarkNames[id]??id),'#f1e9b1',2600,146);playGameCue('reward',this.preferences);this.feedback.celebrate(landmark.x,landmark.y,0xfff3c4,this.state.time,{reduced:motionReduced(this.preferences)});}
 }
 schedule(){
  if(this.trial)return scheduleTrial(this.state,this.trial.run);
  if(this.stage)return this.scheduleStage(this.stage);
  const phase=encounterPhaseAt(this.state.time,this.duration);this.state.encounterPhase=phase.id;this.state.maxRangedEnemies=phase.maxRanged;this.state.maxEnemyProjectiles=phase.projectileCap;
  if(this.state.time>=this.nextSpawn&&this.state.enemies.length<phase.maxAlive){
   spawnWave(this.state,phase,this.fast?2:Math.min(1+Math.floor(this.state.time/360),5),this.state.time%2<1?'caterpie':'weedle',this.state.time/this.duration);
   this.nextSpawn=this.state.time+phase.spawnInterval*(this.fast?.55:1);
  }
  if(!this.bossWarningShown&&this.state.time>=this.duration-(this.fast?5:30)){this.bossWarningShown=true;this.showEventBanner('The hive is stirring... Beedrill approaches!', '#ffe0a0',3200);playGameCue('boss-warning',this.preferences);}
  const progress=this.state.time/this.duration;if(this.miniIndex<this.miniProgress.length&&progress>=this.miniProgress[this.miniIndex]){spawnSpecies(this.state,this.miniIndex%2?'pidgeotto':'butterfree',1,true);this.miniIndex++;}
  if(!this.state.bossSpawned&&this.state.time>=this.duration&&beginBossEncounter(this.state)){
   this.showEventBanner('BEEDRILL · GUARDIAN OF VIRIDIAN FOREST','#ffafb7',3600);playGameCue('boss-phase',this.preferences);
   this.previousPlayer={x:this.state.player.x,y:this.state.player.y};this.previousEnemies.clear();this.cameraTarget.setPosition(this.state.player.x,this.state.player.y);this.cameras.main.centerOn(this.state.player.x,this.state.player.y);this.syncWorldChunks(true);this.cameras.main.fadeIn(400,0,0,0);
  }
 }
 private returnToPractice(){
  this.scene.start('freePlay',{pokemon:this.state.pokemonId,moves:this.nationalMoves});
 }
 private returnToTrials(){
  if(!this.trial)return;
  const {entry,partner}=this.trial;
  this.scene.start('trials',{pokemon:partner,moves:this.nationalMoves,course:entry.course,perk:entry.perk});
 }
 finish(result:'victory'|'defeat'){
  if(this.ended)return;
  this.ended=true;playGameCue(result,this.preferences);this.cancelChoices(false);
  if(!this.scene.isPaused('game'))this.scene.manager.pause(this);
  // A completed forest run is a victory, not the player's defeat animation.
  if(result==='defeat')this.playerAnimation.trigger('defeat',this.state.time);
  if(this.trial){
   const {course,entry,run,partner}=this.trial;
   const record=recordTrialScore(this.nationalMoves?'national:'+course.id:course.id,run.score);
   this.scene.launch('results',{
    result,stageName:course.name,level:this.state.level,defeated:this.state.defeated,time:this.state.time,seed:entry.seed,
    trial:{course,run,record,perk:entry.perk,onRetry:()=>this.scene.restart({pokemon:partner,trial:entry,moves:this.nationalMoves})},
    onReturn:()=>this.returnToTrials(),
   });
   return;
  }
  if(this.nationalMoves){
   this.scene.launch('results',{result,stageName:this.stage?.name??'Viridian Forest',level:this.state.level,
    defeated:this.state.defeated,time:this.state.time,seed:this.state.world.seed,
    unlocks:['Free Play · Campaign records unchanged'],practice:true,onReturn:()=>this.returnToPractice()});
   return;
  }
  const prior=loadSave();
  this.checkpoint();
  const saved=recordRun({
   result,pokemon:this.state.pokemonId,stage:this.stage?.id??'viridian',
   level:this.state.level,time:this.state.time,defeated:this.state.defeated
  },undefined,this.countedDefeats);
  const earnedTms=new Set([...this.sessionUnlockedTms,...saved.discoveredTms.filter(id=>!prior.discoveredTms.includes(id))]);
  const unlocks=[
   ...earnedBadges(saved).filter(name=>!this.startBadges.includes(name)).map(name=>`Badge earned: ${name}`),
   ...saved.unlockedPokemon.filter(id=>!this.runStartPokemon.includes(id)).map(id=>`Pokémon unlocked: ${POKEMON[id]?.name??id}`),
   ...[...earnedTms].map(id=>`TM discovered: ${tmLabel(id)}`)
  ];
  this.overlay=this.add.container(0,0).setScrollFactor(0);
  this.scene.launch('results',{result,stageName:this.stage?.name??'Viridian Forest',level:this.state.level,defeated:this.state.defeated,time:this.state.time,seed:this.state.world.seed,unlocks,onReturn:()=>this.scene.start('menu')});
 }
 step(){
  if(this.overlay||this.ended)return;
  this.previousPlayer={x:this.state.player.x,y:this.state.player.y};this.previousEnemies=new Map(this.state.enemies.map(e=>[e.id,{x:e.x,y:e.y}]));this.previousProjectiles=new Map(this.state.projectiles.map(p=>[p.id,{x:p.x,y:p.y}]));this.previousPickups.clear();for(const p of this.state.pickups)this.previousPickups.set(p.id,{x:p.x,y:p.y});const previousHp=this.state.hp;
  const previousLevel=this.state.level;this.schedule();const events=tick(this.state,this.fixedStep,this.moveInput());
  if(this.trial){
   stepTrial(this.state,this.trial.run,events,this.fixedStep);
   if(events.includes('trial-target'))playGameCue('reward',this.preferences);
   if(events.includes('trial-phase'))playGameCue('fusion',this.preferences);
   if(events.includes('trial-elite'))this.showEventBanner('ELITE INBOUND   +100 KO BONUS','#ffdf99',1600,152);
   if(this.state.hp<=0||this.state.time>=this.duration){
    this.finish(this.state.hp>0?'victory':'defeat');
    return;
   }
  }
  // A body that leaves the simulation while on screen was defeated on this step (streaming only
  // retires enemies far outside the view). Its view still exists here, so the puff matches its size.
  if(this.previousEnemies.size>this.state.enemies.length||events.some(e=>e.startsWith('defeated:'))){const alive=new Set(this.state.enemies.map(e=>e.id)),view=this.cameras.main.worldView;for(const [id,position] of this.previousEnemies){if(alive.has(id)||!view.contains(position.x,position.y))continue;const body=this.enemyViews.get(id);this.feedback.defeat(position.x,position.y,Math.max(12,(body?.displayWidth??30)*.42),0xfff3c4,this.state.time,motionReduced(this.preferences));}}const fired=this.state.attacks.filter(attack=>attack.animationEligible),primary=fired.find(attack=>attack.signature)??fired[0];if(primary){const kind=MOVES[primary.moveId].damageClass==='Special'?'special':'physical',action=nativeActionFor(this.state.pokemonId,'attack',kind);this.playerAnimation.attack(this.state.time,kind,facingFromVector(primary.tx-primary.x,primary.ty-primary.y,this.state.player.facing),action?.durationSeconds??.24,!!primary.signature);}if(this.state.hp<previousHp){this.lastHurtAt=this.state.time;if(this.state.time-this.lastHitReaction>=.45&&this.playerAnimation.trigger('hit',this.state.time,nativeActionFor(this.state.pokemonId,'hit')?.durationSeconds??.12))this.lastHitReaction=this.state.time;if(this.preferences.screenShake&&!motionReduced(this.preferences))this.cameras.main.shake(80,.002);}
  const discoveries=this.state.world.stream?.persistent.discoveries??[];if(discoveries.length!==this.forestDiscoveryCount){this.forestDiscoveryCount=discoveries.length;if(!this.nationalMoves)recordForestDiscoveries(discoveries);}
  this.pickupRenderer.onStep(this.state);for(const pickup of this.state.collectedPickups)this.feedback.collect(pickup.x,pickup.y,pickup.kind==='xp'?0xd4f8ff:pickup.kind==='ball'?0xffe9a0:0x9af5a8,this.state.time,pickup.kind!=='xp',motionReduced(this.preferences));for(const a of this.state.attacks){this.renderAttack(a);for(const id of a.hits)this.enemyAnimations.get(id)?.trigger('hit',this.state.time,.1);}
  this.moveVfx.syncProjectiles(this.state.playerProjectiles,1,this.state.time,motionReduced(this.preferences));
  for(const event of events)if(event.startsWith('evolution:'))this.showEvolution(event.split(':')[1]);this.showProgressionNotices();let earnedLevel=previousLevel;for(const e of events){if(e==='level-up'||e==='mastery-up'){playGameCue('level',this.preferences);this.feedback.celebrate(this.state.player.x,this.state.player.y,0x9fe8ff,this.state.time,{reduced:motionReduced(this.preferences)});this.queueLevelChoice(e==='mastery-up'?'mastery':'level',++earnedLevel);}else if(e.startsWith('ball-collected:')){this.sessionBalls++;this.showReward(Number(e.split(':')[1]) as 1|2|3);}else if(e.startsWith('defeated:')){const id=e.split(':')[1];this.sessionDefeats[id]=(this.sessionDefeats[id]??0)+1;}else if(e.startsWith('forest-discovery:tm-cache:')){
   const tm='sv:020'; // Trailblaze: a permanent optional wilderness discovery.
   if(!this.nationalMoves&&!this.trial&&discoverTm(tm,undefined,'overworld')){
    if(!this.state.discoveredTms.includes(tm))this.state.discoveredTms.push(tm);
    if(!this.sessionUnlockedTms.includes(tm))this.sessionUnlockedTms.push(tm);
    this.showEventBanner('HIDDEN TM CACHE · '+tmLabel(tm),'#ffefb0',3300);playGameCue('tm',this.preferences);
   }else this.showEventBanner('HIDDEN CACHE DISCOVERED','#ffefb0',2300);
  }else if(e.startsWith('forest-discovery:')){
   const id=e.slice('forest-discovery:'.length),key='viridian:'+id;
   const label=landmarkDiscoveryLabel(id);
   if(label&&!this.knownDiscoveries.has(key)){
    this.knownDiscoveries.add(key);
    this.showEventBanner('DISCOVERED · '+label,'#f1e9b1',2500,146);
   }
  }else if(e==='xp-collected')playGameCue('xp',this.preferences);else if(e==='boss-windup')playGameCue('boss-windup',this.preferences);else if(e==='boss-attack')playGameCue('boss-attack',this.preferences);else if(e.startsWith('boss-phase:')){const phase=Number(e.split(':')[1]);if(!this.stage)this.showEventBanner(phase===2?'BEEDRILL · POISON LANES':'BEEDRILL · HIVE SWARM','#ffafb7');playGameCue('boss-phase',this.preferences);}}
  if(this.trial)return;
  // Commit research once before ending the run. The old flow finalized
  // victory mid-loop, then wrote the same pending defeats a second time here.
  if(this.stage){if(!this.nationalMoves)this.checkStageLandmarks(this.stage);if(events.includes('boss-arrive'))this.announceBosses();else if(events.includes('boss-step-defeated')&&this.state.stage?.queue.length)this.showEventBanner('The next challenger steps forward...','#ffe0a0',2000);}
  if(!this.nationalMoves)this.syncTmResearch();
  if(events.includes('boss-defeated'))this.finish('victory');
  else if(this.state.hp<=0)this.finish('defeat');
 }
 drawDebug(){const g=this.debugGraphics;if(!g)return;g.clear();g.lineStyle(2,0xff5d73,.65);for(const d of this.state.world.decorations)if(Math.abs(d.x-this.state.player.x)<900&&Math.abs(d.y-this.state.player.y)<650)g.strokeCircle(d.x,d.y,d.collisionRadius+14);g.lineStyle(2,0x62e8ff,.8);for(const e of this.state.enemies.slice(0,100)){g.lineBetween(e.x,e.y,e.x+e.vx*.28,e.y+e.vy*.28);if(e.blockedFor>.4){g.lineStyle(2,0xffd45c,.9);g.strokeCircle(e.x,e.y,18);g.lineStyle(2,0x62e8ff,.8);}}g.lineStyle(3,0x8fff89,.9);g.lineBetween(this.state.player.x,this.state.player.y,this.state.player.x+this.state.player.vx*.3,this.state.player.y+this.state.player.vy*.3);this.drawHitboxes(g);}
 /** ?debug=1: authoritative ground-plane collision shapes, drawn at simulation (not interpolated) positions. */
 drawHitboxes(g:Phaser.GameObjects.Graphics){const s=this.state;g.lineStyle(2,0xffa646,.95);for(const e of s.enemies)if(e.hp>0&&Math.abs(e.x-s.player.x)<900&&Math.abs(e.y-s.player.y)<650){g.strokeCircle(e.x,e.y,bodyRadius(e));g.fillStyle(0xffa646,.9).fillCircle(e.x,e.y,2);}g.lineStyle(2,0x8fff89,.9).strokeCircle(s.player.x,s.player.y,14);for(const p of s.playerProjectiles){if(p.lobbed){g.lineStyle(1,0xfff27a,.7).strokeCircle(p.landX,p.landY,p.radius+6);g.lineBetween(p.landX-5,p.landY,p.landX+5,p.landY).lineBetween(p.landX,p.landY-5,p.landX,p.landY+5);}g.lineStyle(2,p.lobbed?0xfff27a:0xffffff,.95).strokeCircle(p.x,p.y,p.radius);}g.lineStyle(2,0xff4fd8,.9);for(const p of s.projectiles)g.strokeCircle(p.x,p.y,p.radius);}
 update(_t:number,delta:number){
  if(this.zoneGraphics)drawStageZones(this.zoneGraphics,this.state.world,this.state.time+this.acc,this.cameras.main.worldView,motionReduced(this.preferences));
  this.renderHealthBars(delta);this.moveVfx.update(this.state.time+this.acc);this.feedback.update(this.state.time+this.acc);this.renderCombatStatus();
  this.itemHud.update(this.state,motionReduced(this.preferences));this.mobileHud.update(this.state);this.renderMoveHud();
  if(this.overlay||this.ended)return;this.acc+=Math.min(delta/1000,.1);while(this.acc>=this.fixedStep&&!this.overlay&&!this.ended){this.acc-=this.fixedStep;this.step();}if(this.overlay||this.ended)return;const alpha=interpolationAlpha(this.acc,this.fixedStep),profile=renderProfile(this.state.pokemonId);this.renderPlayer=interpolatePosition(this.previousPlayer,this.state.player,alpha);const playerOffset=this.applyPokemonAnimation(this.player,this.playerAnimation,this.state.pokemonId,this.state.player.facing,Math.hypot(this.state.player.vx,this.state.player.vy),this.renderPlayer);this.playerShadow.setPosition(this.renderPlayer.x,this.renderPlayer.y+profile.shadowOffsetY).setDepth(this.renderPlayer.y-2);
  // Presentation-only reactions: a white silhouette while evolving, a brief warm tint when hurt.
  if(this.state.time<this.evolveFlashUntil&&!motionReduced(this.preferences))this.player.setTintFill(0xffffff);else if(this.state.time-this.lastHurtAt<.12&&!motionReduced(this.preferences))this.player.setTint(0xff9c8c);else this.player.clearTint();this.cameraTarget.setPosition(this.renderPlayer.x,this.renderPlayer.y);this.syncViews(alpha);this.syncWorldChunks();this.drawDebug();this.renderHealthBars(0);
  if(this.trial)this.trialVisuals?.update(this.state,this.trial.run,motionReduced(this.preferences));
  this.updateGrass();
  // Ambient life: an occasional glint on an unopened TM cache in view. Cosmetic and reduced-motion aware.
  const glintBeat=Math.floor(this.state.time/1.7);if(glintBeat!==this.lastGlintBeat){this.lastGlintBeat=glintBeat;if(!motionReduced(this.preferences)){const view=this.cameras.main.worldView;for(const site of this.state.world.landmarks)if(site.id.startsWith('tm-cache:')&&view.contains(site.x,site.y))this.feedback.glint(site.x+6,site.y-22,this.state.time);}}
  if(this.debugText){const ranged=this.state.enemies.filter(e=>e.behavior==='ranged').length;this.debugText.setText(`DEBUG\nFPS ${Math.round(this.game.loop.actualFps)}  SIM 30 Hz  α ${alpha.toFixed(2)}\nAnim ${this.playerAnimation.state}  Key ${this.player.anims.currentAnim?.key??'idle'}  Frame ${String(this.player.frame.name)}\nFacing ${this.state.player.facing}  Ground offset ${playerOffset.toFixed(1)}\nSim ${this.state.player.x.toFixed(1)},${this.state.player.y.toFixed(1)}  Prev ${this.previousPlayer.x.toFixed(1)},${this.previousPlayer.y.toFixed(1)}\nRender ${this.renderPlayer.x.toFixed(1)},${this.renderPlayer.y.toFixed(1)}  Shadow ${this.playerShadow.x.toFixed(1)},${this.playerShadow.y.toFixed(1)}\nCamera ${this.cameraTarget.x.toFixed(1)},${this.cameraTarget.y.toFixed(1)}  Chunk ${this.activeChunk.cx},${this.activeChunk.cy}\nPhase ${this.state.encounterPhase}  Ranged ${ranged}/${this.state.maxRangedEnemies}  Shots ${this.state.projectiles.length}/${this.state.maxEnemyProjectiles}\nEnemies ${this.state.enemies.length}  Checks ${this.state.collisionChecks}  Nav ${this.state.navigationRebuilds}\nWorld ${this.state.world.seed}  RNG ${this.state.seed}  Hash ${stateHash(this.state)}`);}
 }
}
// Register before the first menu click: Web Audio requires real user activation.
installGameAudioUnlock(()=>loadSave().settings);
// Canvas text keeps its initial font, so load the primary face before creating scenes.
document.fonts.load(`16px ${PRIMARY_FONT_FAMILY}`)
 .catch(error=>console.warn('Could not load the primary font; using monospace.',error))
 .then(()=>{
  const game=new Phaser.Game({type:Phaser.AUTO,width:W,height:H,parent:'app',scene:[MenuScene,PokemonScene,NationalScene,FreePlayScene,TrialScene,StageScene,DexScene,ResearchScene,SettingsScene,GameScene,UpgradeScene,RunResultsScene],input:{activePointers:3},render:{pixelArt:true,antialias:false},scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH}});
  (window as unknown as {__POKEMON_SURVIVORS__:Phaser.Game}).__POKEMON_SURVIVORS__=game;
  if(import.meta.env.DEV)void import('./devStageTools').then(({installStageDevelopmentTools})=>installStageDevelopmentTools(game));
 });
