// Add a labelled dropdown to `parent`. onChange gets the chosen value, or null for "All".
// Styling comes from classes (defined in shared.js), not inline styles, so user stylesheets still work.
function addSelect(parent, label, values, onChange) {
    const wrap = parent.appendChild(document.createElement('label'));
    wrap.className = 'chart-select-label';
    wrap.textContent = `${label}: `;

    const select = wrap.appendChild(document.createElement('select'));
    select.className = 'chart-select';
    select.add(new Option('All', ''));                  // empty value = no filter
    values.forEach(v => select.add(new Option(v, v)));
    select.onchange = () => onChange(select.value || null);
}

/**
 * Create dropdown filters for a chart: one for series, and one for category
 * (only if categoryLabel is given, so line charts get just the series dropdown).
 * chart: object returned by renderBarChart() / renderLineChart(); data: the same data the chart uses.
 * markNoun: what the chart draws ("bar", "point"), used in the screen reader announcement.
 */
export function createChartFilter({ containerSelector, chart, data, seriesLabel, categoryLabel, markNoun = 'bar' }) {
    const container = document.querySelector(containerSelector);
    if (!container) return console.warn(`Filter container not found: ${containerSelector}`);

    container.innerHTML = '';
    const box = container.appendChild(document.createElement('div'));
    box.className = 'chart-filters';
    box.setAttribute('role', 'group');                  // tell screen readers these controls belong together
    box.setAttribute('aria-label', 'Chart filters');

    // 4.1.3: visually hidden live region so screen readers hear when the chart changes
    const live = container.appendChild(document.createElement('div'));
    live.className = 'sr-only';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');

    // Track the current selection of both dropdowns to build the announcement
    const state = { series: 'All', category: 'All' };
    const update = (key, value) => {
        const count = chart.setFilter(key, value);      // chart returns how many marks are now shown
        state[key] = value || 'All';
        const chosen = categoryLabel
            ? `${seriesLabel}: ${state.series}, ${categoryLabel}: ${state.category}.`
            : `${seriesLabel}: ${state.series}.`;
        const summary = chart.getSummary ? ` ${chart.getSummary()}` : '';
        live.textContent = `Showing ${count} ${markNoun}${count === 1 ? '' : 's'}. ${chosen}${summary}`;
    };

    addSelect(box, seriesLabel, [...new Set(data.map(d => d.series))].sort(), v => update('series', v));

    if (categoryLabel) {
        addSelect(box, categoryLabel, [...new Set(data.map(d => d.category))], v => update('category', v));
    }
}
