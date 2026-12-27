import type Phaser from 'phaser';
import {NEAREST_PIXEL_FILTER} from './pixelFiltering';

// Reconstruct corners at twice the source resolution. Never use pixels from
// another pose, even when the art touches the edge of the frame.
export function doubleSpriteSheet(source:Uint32Array,target:Uint32Array,width:number,height:number,frameWidth:number,frameHeight:number){
 const stride=width*2;
 for(let y=0;y<height;y++){
  const top=y%frameHeight!==0,bottom=y%frameHeight!==frameHeight-1;
  for(let x=0,i=y*width,j=y*2*stride;x<width;x++,i++,j+=2){
   const n=top?source[i-width]:0,s=bottom?source[i+width]:0;
   const w=x%frameWidth?source[i-1]:0,e=x%frameWidth===frameWidth-1?0:source[i+1],c=source[i];
   const corner=n!==s&&w!==e;
   target[j]=corner&&w===n?w:c;
   target[j+1]=corner&&e===n?e:c;
   target[j+stride]=corner&&w===s?w:c;
   target[j+stride+1]=corner&&e===s?e:c;
  }
 }
}

const detailed=new WeakSet<Phaser.Textures.Texture>();
export const spriteDensity=(texture:Phaser.Textures.Texture)=>detailed.has(texture)?2:1;

// Keep the original sheet on small GPUs or where the replacement alone would
// exceed 12 MiB of texture memory. The original assets are never resized on disk.
export function canDoubleSheet(width:number,height:number,limit:number){
 return width*2<=limit&&height*2<=limit&&width*height<=768*1024;
}

/** Replace the backing sheet once, before animations take references to its frames.
 * The logical key, frame order, original palette and alpha levels stay the same. */
export function detailSpriteSheet(scene:Phaser.Scene,key:string,frameWidth:number,frameHeight:number){
 const manager=scene.textures;
 if(!manager.exists(key))return;
 const original=manager.get(key);
 if(detailed.has(original))return;
 original.setFilter(NEAREST_PIXEL_FILTER);
 // Headless animation registries have no browser image decoder or canvas.
 if(typeof HTMLImageElement==='undefined')return;
 const source=original.getSourceImage();
 if(!(source instanceof HTMLImageElement))return;
 const {width,height}=source,renderer=scene.game.renderer;
 const limit='getMaxTextureSize' in renderer?renderer.getMaxTextureSize():4096;
 if(!canDoubleSheet(width,height,limit)||width%frameWidth||height%frameHeight)return;
 const canvas=doubleArt(source,frameWidth,frameHeight);
 if(!canvas)return;
 const temporary='detail:'+key,texture=manager.create(temporary,canvas);
 if(!texture)return;
 manager.addSpriteSheet(temporary,texture,{frameWidth:frameWidth*2,frameHeight:frameHeight*2});
 texture.setFilter(NEAREST_PIXEL_FILTER);
 detailed.add(texture);
 manager.remove(key);
 manager.renameTexture(temporary,key);
}

function doubleArt(source:HTMLImageElement,frameWidth:number,frameHeight:number){
 const {naturalWidth:width,naturalHeight:height}=source;
 const canvas=document.createElement('canvas');
 canvas.width=width*2;canvas.height=height*2;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx)return;
 ctx.drawImage(source,0,0);
 const input=ctx.getImageData(0,0,width,height),output=ctx.createImageData(width*2,height*2);
 doubleSpriteSheet(new Uint32Array(input.data.buffer),new Uint32Array(output.data.buffer),width,height,frameWidth,frameHeight);
 ctx.putImageData(output,0,0);
 return canvas;
}

// Enlarge only the selected portrait. Keep the original URL as the fallback
// and let the browser discard the temporary data with the detail panel.
export function detailPortrait(image:HTMLImageElement){
 image.addEventListener('load',()=>{
  if(!image.isConnected)return;
  const enlarged=doubleArt(image,image.naturalWidth,image.naturalHeight);
  if(enlarged)image.srcset=enlarged.toDataURL()+' 1x';
 },{once:true});
}
