// Production builds have a static entry point for each public view. Standalone artifacts use hashes.
const { dioramaHome, dioramaRoute } = document.documentElement.dataset;

export const readRoute = () => decodeURIComponent(location.hash.slice(1)) || dioramaRoute || '';

export function routeHref(id = '', local = false) {
  if (!dioramaHome || local) return '#' + encodeURIComponent(id);
  if (!id) return dioramaHome;
  return dioramaHome + (id === 'tech' ? 'tech/' : 'models/' + encodeURIComponent(id) + '/');
}
