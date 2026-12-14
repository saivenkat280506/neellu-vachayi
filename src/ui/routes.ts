/** The views the game shell can show. */
export type Route = 'home' | 'story' | 'lessons' | 'returns' | 'batch' | 'town';

/**
 * Turn a location hash into a route.
 *
 * '#/story' -> story, '#/lessons' -> lessons, '#/lessons/returns' -> returns,
 * '#/town' -> town,
 * anything else -> home.
 */
export function parseRoute(hash: string): Route {
  const path = hash
    .replace(/^#/, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');

  if (path === 'story') return 'story';
  if (path === 'lessons') return 'lessons';
  if (path === 'lessons/returns') return 'returns';
  if (path === 'lessons/batch') return 'batch';
  if (path === 'town') return 'town';
  return 'home';
}
