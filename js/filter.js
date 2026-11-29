// Build dropdown filter controls and a polite live region for screen reader updates.

function addSelect(parent, label, values, onChange) {
    const wrapper = parent.appendChild(document.createElement('label'));
    wrapper.className = 'chart-select-label';
    wrapper.textContent = `${label}: `;

    const select = wrapper.appendChild(document.createElement('select'));
    select.className = 'chart-select';
    select.add(new Option('All', ''));
    values.forEach(value => select.add(new Option(value, value)));

    select.onchange = () => onChange(select.value || null);
}

// Render series and optional category dropdowns connected to a chart controller.
export function createChartFilter({
    containerSelector,
    chart,
    data,
    seriesLabel,
    categoryLabel,
    markNoun = 'bar'
}) {
    const container = document.querySelector(containerSelector);
    if (!container) {
        console.warn(`Filter container not found: ${containerSelector}`);
        return;
    }

    container.innerHTML = '';

    const box = container.appendChild(document.createElement('div'));
    box.className = 'chart-filters';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Chart filters');

    // Announce filtered mark counts and summary updates to assistive technologies.
    const live = container.appendChild(document.createElement('div'));
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)';

    const selectedLabels = { series: 'All', category: 'All' };

    const handleFilterChange = (key, value) => {
        const count = chart.setFilter(key, value);
        selectedLabels[key] = value || 'All';

        const activeFilters = categoryLabel
            ? `${seriesLabel}: ${selectedLabels.series}, ${categoryLabel}: ${selectedLabels.category}.`
            : `${seriesLabel}: ${selectedLabels.series}.`;

        const summary = chart.getSummary ? ` ${chart.getSummary()}` : '';
        const plural = count === 1 ? '' : 's';
        live.textContent = `Showing ${count} ${markNoun}${plural}. ${activeFilters}${summary}`;
    };

    const seriesValues = [...new Set(data.map(d => d.series))].sort();
    addSelect(box, seriesLabel, seriesValues, value => handleFilterChange('series', value));

    if (categoryLabel) {
        const categoryValues = [...new Set(data.map(d => d.category))];
        addSelect(box, categoryLabel, categoryValues, value => handleFilterChange('category', value));
    }
}