import type Phaser from 'phaser';

/**
 * v0.8.0 shared HUD frame: a dark outline with notched corners, a thin accent border and a deep
 * green fill with one highlight row, in whole pixels. One look for banners, notices and bars,
 * in place of flat translucent text backgrounds.
 */
export const FRAME_OUTLINE=0x08130f,FRAME_FILL=0x12241d,FRAME_HIGHLIGHT=0x1e3a2e,FRAME_ACCENT=0xcfe3c2;
export function drawPixelFrame(g:Phaser.GameObjects.Graphics,x:number,y:number,width:number,height:number,accent=FRAME_ACCENT,fillAlpha=.95){
 x=Math.round(x);y=Math.round(y);width=Math.round(width);height=Math.round(height);
 g.fillStyle(FRAME_OUTLINE,1).fillRect(x+2,y,width-4,height).fillRect(x,y+2,width,height-4);
 g.fillStyle(accent,1).fillRect(x+2,y+2,width-4,height-4);
 g.fillStyle(FRAME_FILL,fillAlpha).fillRect(x+4,y+4,width-8,height-8);
 g.fillStyle(FRAME_HIGHLIGHT,fillAlpha).fillRect(x+4,y+4,width-8,2);
 return g;
}
/** A framed bar: outline, track, fill with a highlight row, and optional tick marks. */
export function drawPixelBar(g:Phaser.GameObjects.Graphics,x:number,y:number,width:number,height:number,ratio:number,colours:{track:number;fill:number;light:number;border:number},ticks=0){
 const filled=Math.round(width*Math.max(0,Math.min(1,ratio)));
 g.fillStyle(FRAME_OUTLINE,1).fillRect(x-1,y-2,width+2,height+4).fillRect(x-2,y-1,width+4,height+2);
 g.fillStyle(colours.border,1).fillRect(x-1,y-1,width+2,height+2);
 g.fillStyle(colours.track,1).fillRect(x,y,width,height);
 if(filled>0){g.fillStyle(colours.fill,1).fillRect(x,y,filled,height);g.fillStyle(colours.light,1).fillRect(x,y,filled,Math.max(1,Math.floor(height/3)));}
 if(ticks>1){g.fillStyle(FRAME_OUTLINE,.45);for(let i=1;i<ticks;i++)g.fillRect(x+Math.round(width*i/ticks),y,1,height);}
 return g;
}
/**
 * Puts a pixel frame behind a screen-space Text. The frame follows the text's visibility and alpha
 * and is destroyed with it, so existing notice lifetimes, names and tweens keep working unchanged.
 */
export function attachPixelFrame(scene:Phaser.Scene,text:Phaser.GameObjects.Text,options:{padX?:number;padY?:number;accent?:number}={}){
 const padX=options.padX??16,padY=options.padY??10,bounds=text.getBounds();
 const frame=scene.add.graphics().setScrollFactor(0).setDepth(text.depth-.5).setName('pixel-frame').setVisible(text.visible);
 drawPixelFrame(frame,bounds.x-padX,bounds.y-padY,bounds.width+padX*2,bounds.height+padY*2,options.accent);
 if(text.getData('gameplayNotice'))frame.setData('gameplayNotice',true);
 const follow=()=>{frame.setAlpha(text.alpha);};
 scene.events.on('postupdate',follow);
 text.once('destroy',()=>{scene.events.off('postupdate',follow);frame.destroy();});
 return frame;
}
