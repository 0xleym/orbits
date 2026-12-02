// The only way either side moves dots: the AI must not bypass these.
import { world, orbitGap, maxHealth, type Planet, type Unit } from './world';
import { MAX_LEVEL, UPGRADE_COST } from './config';

export function send(group: Unit[], target: Planet) {
  for (const u of group) {
    u.planet = target;
    u.mode = target.owner === u.owner ? 'orbit' : 'attack';
    u.angle = Math.atan2(u.y - target.y, u.x - target.x);
    u.gap = orbitGap();
  }
}

export function investNeed(planet: Planet): number {
  const onTheirWay = world.units.filter((u) => u.mode === 'spend' && u.planet === planet).length;
  const repair = maxHealth(planet) - planet.health - onTheirWay;
  if (repair > 0) return repair;

  const spare = -repair;
  const upgrade =
    planet.level < MAX_LEVEL ? UPGRADE_COST[planet.level - 1] - planet.upgradeProgress : 0;
  return upgrade - spare;
}

export function spendDotsOn(planet: Planet) {
  const owner = planet.owner;
  if (owner === 'neutral') return;

  let need = investNeed(planet);

  for (const u of world.units) {
    if (need <= 0) break;
    if (u.owner === owner && u.planet === planet && u.mode !== 'spend') {
      u.mode = 'spend';
      need--;
    }
  }
}
