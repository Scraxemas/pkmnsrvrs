/**
 * Lobbed-flight presentation height, shared by the simulation (debug, tests) and the renderer.
 * Collision and damage live entirely on the ground plane; this height is only where the body is
 * drawn above its ground position. A parabola over the throw line: 0 at release and at landing,
 * `arcHeight` at the midpoint.
 */
export interface ArcShape {lobbed?:boolean;originX?:number;originY?:number;landX?:number;landY?:number;arcHeight?:number;}
export function arcProgress(p:ArcShape,x:number,y:number){
 if(!p.lobbed||p.originX===undefined||p.originY===undefined||p.landX===undefined||p.landY===undefined)return 0;
 const total=Math.hypot(p.landX-p.originX,p.landY-p.originY);if(total<1e-6)return 0;
 return Math.max(0,Math.min(1,Math.hypot(x-p.originX,y-p.originY)/total));
}
/**
 * `fallback` (0..1 of the flight time) is used only for a throw whose landing point is within a few
 * units of its origin, where ground distance cannot measure progress.
 */
export function projectileHeight(p:ArcShape,x:number,y:number,fallback?:number){
 if(!p.lobbed)return 0;
 const short=p.originX===undefined||p.landX===undefined||Math.hypot(p.landX-p.originX,(p.landY??0)-(p.originY??0))<8;
 const u=short&&fallback!==undefined?Math.max(0,Math.min(1,fallback)):arcProgress(p,x,y);return 4*(p.arcHeight??0)*u*(1-u);
}
