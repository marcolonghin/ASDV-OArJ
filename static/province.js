// Pagina di una provincia: mappa, elenco dei comuni, ricerca e schede.
import { h, loadData, showLoadError, addCitation, isExamined, setupTooltip, previewArea } from './common.js';

const layout = document.querySelector('.layout');
const svg = layout.querySelector('.map svg');
const narrow = matchMedia('(max-width: 1000px)');

const normalize = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();
const formatDate = (iso) => iso.split('-').reverse().join('/');
const toHash = (code) => code.replace(' ', '-');

// ===== Lettura dei simboli usati nell'appendice =====
function formatYear(year) {
  if (year === '+') return 'Prima del 1986';
  if (year === '−') return 'Dal 1986 in poi';
  return year;
}

function formatInformants(value, none) {
  if (value === '/') return none;
  if (value === '-') return 'età non indicata';
  return value.split(', ')
    .map((v) => (v.startsWith('*') ? `n. ${v.slice(1)}` : `${v} anni`))
    .join(', ');
}

// ===== Schede =====
function mergersOf(name, fusions) {
  const result = [];
  let current = name;
  for (const fusion of fusions) {
    if (fusion.soppressi.includes(current)) {
      result.push(fusion);
      current = fusion.istituito;
    }
  }
  return result;
}

function buildCard(comune, fusions, onClose) {
  const close = h('button', { type: 'button', className: 'card-close', onclick: onClose }, '×');
  close.setAttribute('aria-label', `Chiudi la scheda di ${comune.nome}`);

  const card = h('article', { className: 'card' },
    close,
    h('h3', {}, `${comune.nome} (${comune.codice.replace(' ', '\u00A0')})`)
  );

  if (isExamined(comune)) {
    card.append(h('ul', { className: 'surveys' }, ...comune.inchieste.map((q) =>
      h('li', {},
        h('div', { className: 'survey-head' },
          h('span', { className: 'survey-year' }, formatYear(q.anno)),
          ...(q.frazione ? [h('span', { className: 'survey-place' }, q.frazione)] : [])
        ),
        h('div', {}, `M: ${formatInformants(q.m, 'nessuno')}`),
        h('div', {}, `F: ${formatInformants(q.f, 'nessuna')}`)
      ))));
  } else {
    card.append(h('p', {}, 'Comune non esaminato.'));
  }

  for (const { istituito, data } of mergersOf(comune.nome, fusions)) {
    card.append(h('p', { className: 'card-note' }, `Parte del comune di ${istituito} dal ${formatDate(data)}`));
  }
  if (comune.nota) card.append(h('p', { className: 'card-note' }, comune.nota));
  
  return card;
}

// ===== Finestra "Fusioni e note" =====
function buildDialog({ nome, nota, fusioni }) {
  const title = h('h2', { id: 'dialog-title' },
    fusioni.length ? `Fusioni di comuni nella provincia di ${nome}` : `Note sulla provincia di ${nome}`);
  const dialog = h('dialog', {}, title);
  dialog.setAttribute('aria-labelledby', title.id);

  if (fusioni.length) {
    const headers = ['Comune istituito', 'Data di istituzione', 'Comuni soppressi'];
    dialog.append(h('div', { className: 'table-wrapper' },
      h('table', {},
        h('thead', {}, h('tr', {}, ...headers.map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, ...fusioni.map((f) => h('tr', {},
          h('td', {}, f.istituito),
          h('td', {}, formatDate(f.data)),
          h('td', {}, f.soppressi.join(', '))
        )))
      )));
  }
  if (nota) dialog.append(h('p', {}, nota));
  dialog.append(h('form', { method: 'dialog' }, h('button', { className: 'btn' }, 'Chiudi')));
  return dialog;
}

function buildLegend() {
  const entries = [
    ['', 'Comuni esaminati'],
    ['is-light', 'Comuni non esaminati'],
    ['is-dark', 'Capoluogo di provincia']
  ];
  return h('section', { className: 'panel-legend' },
    h('h2', {}, 'Legenda dei colori'),
    h('ul', { className: 'legend-key' }, ...entries.map(([className, label]) =>
      h('li', {}, h('span', { className: `swatch ${className}` }), label)))
  );
}

// ===== Pagina =====
function render(data) {
  const province = data[document.body.dataset.province];
  const { comuni, fusioni, capoluogo } = province;
  const comuneByCode = new Map(comuni.map((c) => [c.codice, c]));
  const codesByArea = new Map();
  const areaByCode = new Map();

  for (const area of svg.querySelectorAll('.area')) {
    const codes = area.dataset.codes.split(', ');
    codesByArea.set(area, codes);
    codes.forEach((code) => areaByCode.set(code, area));
    if (codes.includes(capoluogo)) area.classList.add('is-dark');
    else if (!codes.some((code) => isExamined(comuneByCode.get(code)))) area.classList.add('is-light');
  }

  // — Elenco —
  const rows = comuni
    .map((comune) => {
      const checkbox = h('input', { type: 'checkbox', value: comune.codice });
      const match = h('span', { className: 'match' });
      return {
        comune,
        checkbox,
        match,
        examined: isExamined(comune),
        text: normalize(`${comune.nome} ${comune.codice}`),
        places: [...new Set(comune.inchieste.flatMap((q) => q.frazione ?? []))]
          .map((name) => ({ name, text: normalize(name) })),
        item: h('li', {}, h('label', {}, checkbox, h('span', {}, comune.nome, match)))
      };
    })
    .sort((a, b) => a.comune.nome.localeCompare(b.comune.nome, 'it'));
  const rowByCode = new Map(rows.map((row) => [row.comune.codice, row]));
  const list = h('ul', { className: 'municipality-list' }, ...rows.map((row) => row.item));

  // — Ricerca e filtro —
  const search = h('input', {
    type: 'search', className: 'search-input', placeholder: 'Cerca comune, frazione o codice',
    autocomplete: 'off', spellcheck: false
  });
  search.setAttribute('aria-label', 'Cerca comune, frazione o codice');
  const status = h('p', { className: 'list-status', role: 'status' });

  const examinedCount = rows.filter((row) => row.examined).length;
  const filter = h('fieldset', { className: 'filter' },
    h('legend', { className: 'visually-hidden' }, 'Filtra i comuni'),
    ...[
      ['all', 'Tutti', rows.length],
      ['yes', 'Esaminati', examinedCount],
      ['no', 'Non esaminati', rows.length - examinedCount]
    ].map(([value, label, count]) => h('label', {},
      h('input', { type: 'radio', name: 'filter', value, checked: value === 'all' }),
      h('span', {}, `${label} (${count})`)))
  );

  function updateList() {
    const query = normalize(search.value);
    const wanted = filter.querySelector(':checked').value;
    let visible = 0;
    for (const row of rows) {
      const inName = row.text.includes(query);
      const place = inName ? null : row.places.find((p) => p.text.includes(query));
      const show = (inName || Boolean(place)) && (wanted === 'all' || row.examined === (wanted === 'yes'));
      row.item.hidden = !show;
      row.match.replaceChildren(...(place ? [' (', h('em', {}, place.name), ')'] : []));
      if (show) visible += 1;
    }
    status.textContent = visible ? '' : 'Nessun comune trovato.';
  }
  search.addEventListener('input', updateList);
  filter.addEventListener('change', updateList);
  search.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !search.value.trim()) return;
    const first = rows.find((row) => !row.item.hidden);
    if (!first) return;
    select([first.comune.codice], true);
    search.value = '';
    updateList();
    first.item.scrollIntoView({ block: 'nearest' });
  });

  // — Selezione: l'indirizzo della pagina la conserva —
  const selected = new Set();
  const details = h('section', { className: 'panel-details' });
  details.setAttribute('aria-label', 'Schede dei comuni selezionati');
  details.setAttribute('aria-live', 'polite');
  const clear = h('button', { type: 'button', className: 'btn btn-secondary', onclick: () => select([...selected], false) }, 'Cancella selezione');

  function renderSelection() {
    svg.querySelectorAll('.is-selected').forEach((area) => area.classList.remove('is-selected'));
    selected.forEach((code) => areaByCode.get(code).classList.add('is-selected'));
    svg.classList.toggle('has-selection', selected.size > 0);
    rows.forEach((row) => { row.checkbox.checked = selected.has(row.comune.codice); });
    clear.disabled = selected.size === 0;
    details.replaceChildren(...(selected.size
      ? [...selected].reverse().map((code) =>
        buildCard(comuneByCode.get(code), fusioni, () => select([code], false)))
      : [h('p', { className: 'hint' }, 'Seleziona un comune sulla mappa o nell\'elenco per vedere il dettaglio delle inchieste.')]));
  }

  function select(codes, on) {
    for (const code of codes) {
      selected.delete(code);
      if (on) selected.add(code);
    }
    const hash = [...selected].map(toHash).join(',');
    history.replaceState(null, '', hash ? `#${hash}` : location.pathname + location.search);
    renderSelection();
    if (on && narrow.matches) details.scrollIntoView({ block: 'nearest' });
  }

  function readHash() {
    selected.clear();
    for (const part of decodeURIComponent(location.hash.slice(1)).toUpperCase().split(',')) {
      const code = part.trim().replace(/[-_]/, ' ');
      if (comuneByCode.has(code)) selected.add(code);
    }
    renderSelection();
    const [first] = selected;
    if (first) rowByCode.get(first).item.scrollIntoView({ block: 'nearest' });
    if (first && narrow.matches) scrollTo(0, 0);
  }

  // — Eventi: un solo ascoltatore per la mappa e uno per l'elenco —
  svg.addEventListener('click', (event) => {
    const codes = codesByArea.get(event.target.closest('.area'));
    if (codes) select(codes, !codes.every((code) => selected.has(code)));
  });
  svg.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'touch') previewArea(svg, event.target.closest('.area'));
  });
  svg.addEventListener('pointerleave', () => previewArea(svg, null));

  list.addEventListener('change', (event) => select([event.target.value], event.target.checked));
  list.addEventListener('pointerover', (event) => {
    const code = event.target.closest('li')?.querySelector('input').value;
    if (event.pointerType !== 'touch') previewArea(svg, areaByCode.get(code));
  });
  list.addEventListener('pointerleave', () => previewArea(svg, null));

  setupTooltip(svg, (area) => codesByArea.get(area)
    .map((code) => `${comuneByCode.get(code).nome} (${code})`).join('\n'));
  addEventListener('hashchange', readHash);

  const dialog = buildDialog(province);
  const openDialog = h('button', { type: 'button', className: 'btn btn-secondary', onclick: () => dialog.showModal() }, 'Fusioni e note');
  openDialog.setAttribute('aria-haspopup', 'dialog');
  layout.append(
    h('div', { className: 'panel-cards' }, openDialog, details),
    buildLegend(),
    h('section', { className: 'panel-list' },
      h('h2', {}, `Comuni della provincia di ${province.nome}`),
      search, filter, status, list, clear),
    dialog
  );
  readHash();
}

addCitation();
loadData().then(render).catch(showLoadError);
