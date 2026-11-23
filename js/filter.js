// Add a labelled dropdown to `parent`. onChange gets the chosen value, or null for "All".
function addSelect(parent, label, values, onChange) {
    const wrap = parent.appendChild(document.createElement('label'));
    wrap.style.cssText = 'display:inline-flex;align-items:center;gap:8px;font-size:14px';
    wrap.textContent = `${label}: `;

    const select = wrap.appendChild(document.createElement('select'));
    select.add(new Option('All', ''));                  // empty value = no filter
    values.forEach(v => select.add(new Option(v, v)));
    select.onchange = () => onChange(select.value || null);
}

/**
 * Create dropdown filters for a chart: one for series, and one for category
 * (only if categoryLabel is given, so line charts get just the series dropdown).
 * chart: object returned by renderBarChart() / renderLineChart(); data: the same data the chart uses.
 */
export function createChartFilter({ containerSelector, chart, data, seriesLabel, categoryLabel }) {
    const container = document.querySelector(containerSelector);
    if (!container) return console.warn(`Filter container not found: ${containerSelector}`);

    container.innerHTML = '';
    const box = container.appendChild(document.createElement('div'));
    box.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:0 0 12px';

    addSelect(box, seriesLabel, [...new Set(data.map(d => d.series))].sort(), v => chart.setFilter('series', v));
    if (categoryLabel) addSelect(box, categoryLabel, [...new Set(data.map(d => d.category))], v => chart.setFilter('category', v));
}
