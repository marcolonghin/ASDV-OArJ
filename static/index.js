// Pagina iniziale: copertura delle province.
import { h, loadData, showLoadError, addCitation, coverage, formatPercent, setupTooltip, previewArea } from './common.js';

const svg = document.querySelector('.map svg');
const links = [...document.querySelectorAll('.province-list a')];
const areas = new Map([...svg.querySelectorAll('.area')].map((a) => [a.dataset.province, a]));
const linkByProvince = new Map(links.map((a) => [a.dataset.province, a]));

function preview(province) {
  previewArea(svg, areas.get(province));
  linkByProvince.forEach((link, key) => link.classList.toggle('is-hover', key === province));
}

for (const el of [...links, ...areas.values()]) {
  const { province } = el.dataset;
  el.addEventListener('pointerenter', () => preview(province));
  el.addEventListener('pointerleave', () => preview(null));
  el.addEventListener('focus', () => preview(province));
  el.addEventListener('blur', () => preview(null));
}

function render(data) {
  let examined = 0;
  let total = 0;
  const labels = new Map();

  for (const [key, province] of Object.entries(data)) {
    const c = coverage(province);
    examined += c.examined;
    total += c.total;
    const text = `${c.examined}/${c.total} (${c.label})`;
    labels.set(key, `${province.nome} (${c.label})`);
    areas.get(key).style.setProperty('--coverage', `${c.percent}%`);
    areas.get(key).setAttribute('aria-label', `Provincia di ${province.nome}, comuni esaminati ${text}`);
    linkByProvince.get(key).append(h('span', { className: 'count' }, text));
  }

  svg.classList.add('is-choropleth');
  setupTooltip(svg, (area) => labels.get(area.dataset.province));

  document.querySelector('.layout').append(
    h('section', { className: 'panel-legend' },
      h('h2', {}, 'Comuni esaminati'),
      h('div', { className: 'scale' }),
      h('div', { className: 'scale-labels' }, h('span', {}, formatPercent(0)), h('span', {}, formatPercent(100))),
      h('p', {}, `Totale: ${examined} comuni su ${total} (${formatPercent((examined / total) * 100)})`)
    )
  );
}

addCitation();
loadData().then(render).catch(showLoadError);
