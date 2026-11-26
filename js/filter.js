// Add a labelled dropdown to `parent`. onChange gets the chosen value, or null for "All".
function addSelect(parent, label, values, onChange) {
    const wrap = parent.appendChild(document.createElement('label'));
    wrap.style.cssText = 'display:inline-flex;align-items:center;gap:8px;font-size:20px';
    wrap.textContent = `${label}: `;

    const select = wrap.appendChild(document.createElement('select'));
    select.style.fontSize = '14px';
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

    // 4.1.3: visually hidden live region so screen readers hear when the chart changes
    const live = container.appendChild(document.createElement('div'));
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)';

    // Track the current selection of both dropdowns to build the announcement
    const state = { series: 'All', category: 'All' };
    const announce = () => {
        live.textContent = categoryLabel
            ? `Showing ${seriesLabel}: ${state.series}, ${categoryLabel}: ${state.category}`
            : `Showing ${seriesLabel}: ${state.series}`;
    };

    addSelect(box, seriesLabel, [...new Set(data.map(d => d.series))].sort(), v => {
        chart.setFilter('series', v);
        state.series = v || 'All';
        announce();
    });

    if (categoryLabel) {
        addSelect(box, categoryLabel, [...new Set(data.map(d => d.category))], v => {
            chart.setFilter('category', v);
            state.category = v || 'All';
            announce();
        });
    }
}