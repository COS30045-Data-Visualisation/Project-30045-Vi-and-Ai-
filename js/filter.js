// Build dropdown filter controls and a polite live region for screen reader updates.
// GenAI assisted coding and documentation; the project vision and final checking are the authors' original work.

// Create one labeled select and convert its empty "All" option to a null filter value.
function addSelect(parent, label, values, onChange) {
    const wrapper = parent.appendChild(document.createElement('label'));
    wrapper.className = 'chart-select-label';
    wrapper.textContent = `${label}: `;

    const select = wrapper.appendChild(document.createElement('select'));
    select.className = 'chart-select';
    // An empty value maps to clearing the filter in the chart controller.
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
    // Polite announcements keep filter feedback available to screen readers without interrupting current speech.
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)';

    const selectedLabels = { series: 'All', category: 'All' };

    // Apply each selection, remember its label, then announce the visible mark count and current summary.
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
    // Build choices from the full dataset so applying one filter does not remove other available options.
    addSelect(box, seriesLabel, seriesValues, value => handleFilterChange('series', value));

    if (categoryLabel) {
        // Keep category options in source order, which often carries a meaningful age or remoteness sequence.
        const categoryValues = [...new Set(data.map(d => d.category))];
        addSelect(box, categoryLabel, categoryValues, value => handleFilterChange('category', value));
    }
}