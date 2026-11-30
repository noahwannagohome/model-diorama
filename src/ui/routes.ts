// Production builds have a static entry point for each public view. Standalone artifacts use hashes.
const { atlasHome, atlasRoute } = document.documentElement.dataset;

export const readRoute = () => decodeURIComponent(location.hash.slice(1)) || atlasRoute || '';

export function routeHref(id = '', local = false) {
  if (!atlasHome || local) return '#' + encodeURIComponent(id);
  if (!id) return atlasHome;
  return atlasHome + (id === 'tech' ? 'tech/' : 'models/' + encodeURIComponent(id) + '/');
}
