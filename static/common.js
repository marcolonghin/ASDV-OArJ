// Funzioni condivise da tutte le pagine.

const DATA_URL = new URL('../data/asdv.json', import.meta.url);

const CITATION = `
  Longhin, Marco. 2026. Per una sistematizzazione dell'<em>Archivio sonoro dei dialetti veneti</em>.
  <em>Oral Archives Journal</em> 2. 27-39. <a href="https://doi.org/10.36253/oar-3352">https://doi.org/10.36253/oar-3352</a>`;

export function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

export async function loadData() {
  const response = await fetch(DATA_URL);
  if (!response.ok) throw new Error(`${response.status} ${DATA_URL}`);
  return response.json();
}

export function showLoadError(error) {
  console.error('ASDV: dati non disponibili', error);
  document.querySelector('.layout').append(
    h('p', { className: 'panel-details load-error', role: 'alert' },
      'Non è stato possibile caricare i dati. Prova a ricaricare la pagina.')
  );
}

export function addCitation() {
  document.querySelector('.layout').append(
    h('footer', { className: 'panel-note', innerHTML: CITATION })
  );
}

export const isExamined = (comune) => comune.inchieste.length > 0;

export const formatPercent = (value) => `${value.toLocaleString('it', {
  minimumFractionDigits: 1, maximumFractionDigits: 1
})}%`;

export function coverage({ comuni }) {
  const examined = comuni.filter(isExamined).length;
  const total = comuni.length;
  const percent = (examined / total) * 100;
  return {
    examined,
    total,
    percent,
    label: formatPercent(percent)
  };
}

export function setupTooltip(svg, getText) {
  const tooltip = h('div', { className: 'tooltip', hidden: true });
  tooltip.setAttribute('aria-hidden', 'true');
  document.body.append(tooltip);
  let current = null;

  svg.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const area = event.target.closest('.area');
    if (area !== current) {
      current = area;
      tooltip.hidden = !area;
      if (area) tooltip.textContent = getText(area);
    }
    if (!area) return;
    const gap = 12;
    const { offsetWidth: w, offsetHeight: height } = tooltip;
    const x = event.clientX + gap + w > innerWidth ? event.clientX - gap - w : event.clientX + gap;
    const y = event.clientY + gap + height > innerHeight ? event.clientY - gap - height : event.clientY + gap;
    tooltip.style.transform = `translate(${Math.max(0, x)}px, ${Math.max(0, y)}px)`;
  });

  svg.addEventListener('pointerleave', () => {
    current = null;
    tooltip.hidden = true;
  });
}

export function previewArea(svg, area) {
  svg.querySelector('.is-hover')?.classList.remove('is-hover');
  svg.classList.toggle('has-preview', Boolean(area));
  area?.classList.add('is-hover');
}
