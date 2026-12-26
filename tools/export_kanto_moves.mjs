// Dumps the v0.9.0 shared move rows (data only) for the icon generator and the catalogue docs.
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const server=await createServer({root,logLevel:'silent',server:{middlewareMode:true},appType:'custom'});
try{
  const {KANTO_MOVES,KANTO_COMBAT_PROFILES,KANTO_VFX_PROFILES,KANTO_PROJECTILE_PROFILES}=await server.ssrLoadModule('/src/data/kantoMoves.ts');
  process.stdout.write(JSON.stringify(Object.values(KANTO_MOVES).map(move=>({...move,ranks:undefined,profile:KANTO_COMBAT_PROFILES[move.id],vfx:KANTO_VFX_PROFILES[move.id],projectile:KANTO_PROJECTILE_PROFILES[move.id]??null}))));
}finally{await server.close();}
