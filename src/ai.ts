import { world, claimCost, type Owner, type Planet, type Unit } from './world';
import { send, spendDotsOn, investNeed } from './commands';
import { pathIsClear } from './sky';

export interface Personality {
  thinkEvery: number; // seconds
  attackMargin: number; // 1.3 = attack with 30% more dots than needed
  commitLimit: number; // share of idle dots it sends at once
  upgradeReserve: number; // dots that must stay home after an upgrade
}

export const PERSONALITIES = {
  balanced: { thinkEvery: 1.5, attackMargin: 1.3, commitLimit: 0.8, upgradeReserve: 40 },
  aggressive: { thinkEvery: 1.0, attackMargin: 1.1, commitLimit: 0.9, upgradeReserve: 100 },
  defensive: { thinkEvery: 2.0, attackMargin: 1.8, commitLimit: 0.6, upgradeReserve: 15 },
} satisfies Record<string, Personality>;

export type AiName = keyof typeof PERSONALITIES;

const DISTANCE_COST = 1 / 20; // 20 world units of distance weigh like one defender

export function createAI(me: Owner, personality: Personality) {
  let timer = personality.thinkEvery;

  function update(dt: number) {
    timer -= dt;
    if (timer > 0) return;
    timer = personality.thinkEvery * (0.8 + Math.random() * 0.4);
    think();
  }

  function think() {
    const myPlanets = world.planets.filter((p) => p.owner === me);
    const idle = world.units.filter((u) => u.owner === me && u.mode === 'orbit');

    if (defend(myPlanets, idle)) return;
    if (attack(myPlanets, idle)) return;
    upgrade(myPlanets);
  }

  function defend(myPlanets: Planet[], idle: Unit[]): boolean {
    for (const planet of myPlanets) {
      const incoming = countAt(planet, (u) => u.owner !== me && u.mode === 'attack');
      const defenders = countAt(planet, (u) => u.owner === me && u.mode === 'orbit');
      const shortfall = incoming - defenders;
      if (shortfall <= 0) continue;

      const helpers = clearOfSuns(idle.filter((u) => u.planet !== planet), planet);
      if (helpers.length === 0) continue;
      send(closest(helpers, planet, shortfall), planet);
      return true;
    }
    return false;
  }

  function attack(myPlanets: Planet[], idle: Unit[]): boolean {
    let best: { planet: Planet; need: number; score: number; senders: Unit[] } | null = null;

    for (const planet of world.planets) {
      if (planet.owner === me) continue;
      const cost = costToTake(planet);
      if (cost <= 0) continue;

      const senders = clearOfSuns(idle, planet);
      const need = Math.ceil(cost * personality.attackMargin);
      if (need > Math.floor(senders.length * personality.commitLimit)) continue;

      const distance = myPlanets.length > 0 ? Math.min(...myPlanets.map((p) => dist(p, planet))) : 0;
      const score = cost + distance * DISTANCE_COST;
      if (!best || score < best.score) best = { planet, need, score, senders };
    }

    if (!best) return false;
    send(closest(best.senders, best.planet, best.need), best.planet);
    return true;
  }

  // Net of our dots already on the way.
  function costToTake(planet: Planet): number {
    const defenders = countAt(planet, (u) => u.owner !== me && u.mode === 'orbit');
    const onTheWay = countAt(planet, (u) => u.owner === me && u.mode === 'attack');

    let cost = defenders;
    if (planet.owner === 'neutral') {
      cost += planet.capturer === me ? claimCost(planet) - planet.health : claimCost(planet) + planet.health;
    } else {
      cost += planet.health + claimCost(planet);
    }
    return cost - onTheWay;
  }

  function upgrade(myPlanets: Planet[]) {
    for (const planet of myPlanets) {
      const need = investNeed(planet);
      if (need <= 0) continue;

      const underAttack = countAt(planet, (u) => u.owner !== me && u.mode === 'attack') > 0;
      if (underAttack) continue;

      const here = countAt(planet, (u) => u.owner === me && u.mode === 'orbit');
      if (here - need >= personality.upgradeReserve) {
        spendDotsOn(planet);
        return;
      }
    }
  }

  return { update };
}

function clearOfSuns(group: Unit[], target: Planet): Unit[] {
  const clear = new Map<Planet, boolean>();
  return group.filter((u) => {
    let ok = clear.get(u.planet);
    if (ok === undefined) {
      ok = pathIsClear(u.planet, target);
      clear.set(u.planet, ok);
    }
    return ok;
  });
}

function countAt(planet: Planet, match: (u: Unit) => boolean): number {
  let n = 0;
  for (const u of world.units) if (u.planet === planet && match(u)) n++;
  return n;
}

function closest(group: Unit[], planet: Planet, n: number): Unit[] {
  return [...group].sort((a, b) => dist(a, planet) - dist(b, planet)).slice(0, n);
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
