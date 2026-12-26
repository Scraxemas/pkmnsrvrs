/**
 * v0.9.0 wild behaviour for every Kanto species. A role is a shared behaviour template; the numbers
 * come from each species' own base stats (see kantoRoster.ts), so two species with the same role still
 * differ in durability and speed.
 *
 * swarm    walks straight at the player in numbers        fast     weak but quick pursuer
 * tank     slow, durable, holds a line                    ranged   keeps its distance and shoots
 * charger  bursts of speed toward the player              lobber   drops a telegraphed hazard at the player
 * ambusher burrows or blinks next to the player           exploder closes in, winds up, then blasts
 * support  hangs back and heals nearby wild Pokémon
 */
export type EnemyRole='swarm'|'fast'|'tank'|'ranged'|'charger'|'lobber'|'ambusher'|'exploder'|'support';
const assign=(role:EnemyRole,ids:string)=>ids.split(/\s+/).filter(Boolean).map(id=>[id,role] as const);
export const ENEMY_ROLES:Readonly<Record<string,EnemyRole>>=Object.fromEntries([
 ...assign('swarm','bulbasaur caterpie ekans nidoranF oddish paras venonat poliwag machop bellsprout seel krabby exeggcute cubone magikarp ditto kabuto dratini drowzee'),
 ...assign('fast','charmander weedle rattata spearow pikachu nidoranM zubat meowth mankey doduo goldeen eevee jolteon'),
 ...assign('tank','squirtle metapod kakuna sandshrew nidorina wigglytuff slowpoke slowbro shellder onix lickitung tangela mrMime omanyte snorlax'),
 ...assign('ranged','ivysaur charmeleon charizard wartortle blastoise butterfree pidgey arbok raichu vulpix ninetales venomoth psyduck golduck poliwhirl tentacool tentacruel magnemite magneton dewgong cloyster hypno marowak horsea seadra staryu starmie jynx electabuzz magmar lapras vaporeon porygon omastar dragonair articuno zapdos moltres mewtwo'),
 ...assign('charger','beedrill pidgeotto pidgeot raticate fearow sandslash nidorino nidoking golbat persian primeape growlithe arcanine poliwrath machoke machamp ponyta rapidash farfetchd dodrio kingler hitmonlee hitmonchan rhyhorn rhydon kangaskhan seaking scyther pinsir tauros gyarados flareon kabutops aerodactyl dragonite'),
 ...assign('lobber','venusaur nidoqueen gloom vileplume parasect weepinbell victreebel grimer muk koffing weezing exeggutor'),
 ...assign('ambusher','diglett dugtrio abra kadabra alakazam gastly haunter gengar mew'),
 ...assign('exploder','geodude graveler golem voltorb electrode'),
 ...assign('support','clefairy clefable jigglypuff chansey'),
]);
