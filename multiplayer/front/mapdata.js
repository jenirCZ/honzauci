// Body map potřebné i na herním serveru (multiplayer/front/mapdata.js je kopie).
// -z = sever (Osa, obránci), +z = jih (Spojenci, útočníci)
export const MAPDATA = {
  valmont: {
    name: 'Valmont', desc: 'Válkou poničené městečko', half: 50,
    spawns: {
      att: [[-6, 43], [-3, 44.5], [0, 43], [3, 44.5], [6, 43], [-9, 45], [9, 45], [-12, 42.5], [12, 42.5]],
      def: [[-4, -43], [-2, -45], [0, -43], [2, -45], [4, -43], [-4.5, -40.5], [4.5, -40.5], [0, -40], [-1.5, -47]],
    },
    sites: { A: [-33, -24], B: [32, -25] },
  },
  bocage: {
    name: 'Saint-Aubin', desc: 'Normandský venkov: živé ploty, statek a osada', half: 80,
    spawns: {
      att: [[-6, 71], [-3, 72.5], [0, 71], [3, 72.5], [6, 71], [-9, 73], [9, 73], [-12, 70.5], [12, 70.5]],
      def: [[-4, -70], [-2, -72], [0, -70], [2, -72], [4, -70], [-4.5, -67.5], [4.5, -67.5], [0, -67], [-1.5, -74]],
    },
    sites: { A: [-46, -34], B: [46, -36] },
  },
};
export const SITE_R = 4;
export let MAP_ID = 'valmont', SPAWNS = MAPDATA.valmont.spawns, SITES = MAPDATA.valmont.sites, HALF = 50;
export function selectMap(id) {
  MAP_ID = MAPDATA[id] ? id : 'valmont';
  const d = MAPDATA[MAP_ID]; SPAWNS = d.spawns; SITES = d.sites; HALF = d.half;
  return MAP_ID;
}
// v prohlížeči: mapa z adresy (?map=) nebo z uloženého nastavení
if (typeof location !== 'undefined') {
  let id = new URLSearchParams(location.search).get('map');
  try { id ||= JSON.parse(localStorage.getItem('frontline_cfg') || '{}').map; } catch (e) {}
  selectMap(id);
}
