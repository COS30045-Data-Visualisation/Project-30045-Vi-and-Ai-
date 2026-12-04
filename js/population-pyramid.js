// Load age-distribution datasets and render a mirrored population pyramid chart.
// GenAI assisted coding and documentation; the project vision and final checking are the authors' original work.

import {
    DEFAULT_COLORS,
    getDims,
    attachTooltip,
    createBaseSvg,
    addAxisLabel,
    addLegend,
    addPatterns,
    ensureTabStop,
    setDescription,
    createDataTable,
    motionDuration,
    redrawOnResize,
    toSafeId
} from './shared.js';

const STATUS_COL = 'First Nations status';
const STATUSES = ['First Nations people', 'Non-Indigenous'];
const AGE_ORDER = ['65+', '40-64', '26-39', '17-25', '8-16', '0-7'];
const formatNumber = d3.format(',');
const formatPercentage = value => `${d3.format('.3f')(value)}%`;

// Extract parenthesized age ranges (e.g., "0-7 years (0-7)" -> "0-7") to match CSV categories.
function normalizeAgeGroup(label) {
    return label.match(/\(([^)]+)\)$/)?.[1] || label;
}

// Log the load failure and replace chart contents with an alert that is announced by assistive technology.
function showLoadError(selector, error) {
    console.error('Failed to render chart 3:', error);
    const container = document.querySelector(selector);
    if (!container) return;

    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent = 'Sorry, the population pyramid could not be loaded.';
    container.replaceChildren(message);
}

// Load percentage and count tables, join counts by normalized age/status, and pass the combined rows to the renderer.
export function loadAndRenderPopulationPyramid(selector) {
    return Promise.all([
        d3.csv('./data/chart3_age_distribution.csv'),
        d3.csv('./data/FirstNationsstatusoverAgeGroup.csv')
    ])
        .then(([percentageRows, countRows]) => {
            const counts = new Map();
            // Flatten the wide count table into age/status keys for direct matching with percentage rows.
            countRows.forEach(row => {
                Object.entries(row)
                    .filter(([key]) => key !== STATUS_COL)
                    .forEach(([ageLabel, value]) => {
                        counts.set(`${normalizeAgeGroup(ageLabel)}|${row[STATUS_COL]}`, +value);
                    });
            });

            const data = percentageRows.flatMap(row =>
                STATUSES.map(status => ({
                    category: row.age_group,
                    series: status,
                    value: +row[status],
                    count: counts.get(`${row.age_group}|${status}`)
                }))
            );

            return { chart: renderPopulationPyramid(selector, data), data };
        })
        .catch(error => {
            showLoadError(selector, error);
            return null;
        });
}

// Build a filterable chart controller from percentage/count rows and render the two statuses on opposite sides.
function renderPopulationPyramid(selector, data) {
    const categories = [...new Set(data.map(d => d.category))]
        .sort((a, b) => AGE_ORDER.indexOf(a) - AGE_ORDER.indexOf(b));

    const patternPrefix = `pat-${toSafeId(selector)}`;
    const filters = { series: null, category: null };

    // Keep filters composable so a selected status and age group can be applied at the same time.
    const getFilteredData = () => data.filter(d =>
        (!filters.series || d.series === filters.series) &&
        (!filters.category || d.category === filters.category)
    );

    const table = createDataTable(selector, {
        caption: 'Hospitalisation distribution by age group and status',
        headers: ['Age group', 'Status', 'Percentage', 'Hospitalisations'],
        numericCols: [2, 3]
    });

    // Find the highest percentage per visible status to describe the filtered pyramid succinctly.
    function summarise(rows) {
        if (!rows.length) return 'No data to show.';

        return [...d3.group(rows, d => d.series)].map(([status, values]) => {
            const highest = d3.greatest(values, d => d.value);
            return `${status}: highest percentage is ${formatPercentage(highest.value)} for ${highest.category}.`;
        }).join(' ');
    }

    // Create the mirrored axes and chart layers; rendering then places one status on each side of zero.
    function build() {
        const dims = getDims(selector, { categories });
        const { width, height, margin } = dims;

        const svg = createBaseSvg(selector, dims, {
            description: 'Population pyramid comparing age-group hospitalisation percentages for First Nations people and Non-Indigenous people.',
            instructions: 'Hover over a bar to see its percentage and hospitalisation count. Use Tab, Shift+Tab, or the arrow keys to explore bars.'
        });

        const x = d3.scaleLinear().range([0, width]);
        const y = d3.scaleBand().range([0, height]).padding(0.12);

        const grid = svg.append('g')
            .attr('class', 'grid')
            .attr('transform', `translate(0,${height})`)
            .attr('aria-hidden', 'true')
            .attr('stroke-dasharray', '3,3')
            .attr('opacity', 0.25);

        const xAxis = svg.append('g')
            .attr('class', 'x-axis')
            .attr('transform', `translate(0,${height})`)
            .attr('aria-hidden', 'true');

        const yAxis = svg.append('g')
            .attr('class', 'y-axis')
            .attr('aria-hidden', 'true')
            .call(g => g.select('.domain').remove());

        const centerLine = svg.append('line')
            .attr('y1', 0)
            .attr('y2', height)
            .attr('stroke', '#444')
            .attr('stroke-width', 1.5)
            .attr('aria-hidden', 'true');

        addAxisLabel(svg, 'Percentage', width / 2, height + margin.bottom - 10);
        addAxisLabel(svg, 'Age group', -height / 2, -(margin.left - 16), 'rotate(-90)');

        const { fill } = addPatterns(svg, patternPrefix, STATUSES, DEFAULT_COLORS);
        addLegend(selector, STATUSES.map(status => ({
            label: status,
            draw: swatch => swatch.append('rect')
                .attr('x', 2)
                .attr('y', 2)
                .attr('width', 18)
                .attr('height', 14)
                .attr('fill', fill(status))
                .attr('stroke', '#000')
                .attr('stroke-opacity', 0.4)
        })));

        const barLayer = svg.append('g');
        const labelLayer = svg.append('g').attr('aria-hidden', 'true');

        // Apply current filters, resize the mirrored scale, join bars, and synchronize accessibility outputs.
        function render(duration) {
            const shown = getFilteredData();
            const shownCategories = categories.filter(category =>
                !filters.category || category === filters.category
            );

            const maxValue = d3.max(shown, d => d.value) || 1;
            // A symmetric domain gives both statuses the same visual scale on either side of the center line.
            // Leave ~80px at each end so the outside value labels never reach the age-group labels.
            const half = width / 2;
            const k = half / Math.max(half - 80, half * 0.5);
            x.domain([-maxValue * k, maxValue * k]);
            y.domain(shownCategories);

            grid.call(d3.axisBottom(x).ticks(6).tickSize(-height).tickFormat(''))
                .call(g => g.select('.domain').remove());

            xAxis.call(d3.axisBottom(x).ticks(6).tickFormat(v => `${Math.abs(v).toFixed(0)}%`))
                .attr('font-size', 14);

            yAxis.call(d3.axisLeft(y).tickSize(0))
                .call(g => g.select('.domain').remove())
                .attr('font-size', 14);

            centerLine.attr('x1', x(0)).attr('x2', x(0));

            const transition = d3.transition().duration(duration);
            const bars = barLayer.selectAll('.population-bar')
                .data(shown, d => `${d.category}|${d.series}`)
                .join(
                    enter => {
                        const marks = enter.append('rect')
                            .attr('class', 'population-bar')
                            .attr('x', x(0))
                            .attr('y', d => y(d.category))
                            .attr('width', 0)
                            .attr('height', y.bandwidth())
                            .attr('fill', d => fill(d.series))
                            .attr('stroke', '#fff')
                            .attr('stroke-width', 1);

                        attachTooltip(
                            marks,
                            d => `<strong>${d.category} · ${d.series}</strong><br/>Percentage: <b>${formatPercentage(d.value)}</b>` +
                                `<br/>Hospitalisations: <b>${formatNumber(d.count)}</b>`,
                            d => `${d.category}, ${d.series}: ${formatPercentage(d.value)}, ${formatNumber(d.count)} hospitalisations`
                        );
                        return marks;
                    },
                    update => update,
                    exit => exit
                        .classed('chart-mark', false)
                        .attr('tabindex', null)
                        .attr('aria-hidden', 'true')
                        .attr('pointer-events', 'none')
                        .transition(transition)
                        .attr('width', 0)
                        .remove()
                );

            bars.classed('chart-mark', true).attr('aria-hidden', null).attr('pointer-events', null);
            bars.order().transition(transition)
                .attr('x', d => (d.series === STATUSES[0] ? x(-d.value) : x(0)))
                .attr('y', d => y(d.category))
                .attr('width', d => Math.abs(x(d.value) - x(0)))
                .attr('height', y.bandwidth());

            labelLayer.selectAll('text')
                .data(shown, d => `${d.category}|${d.series}`)
                .join('text')
                .attr('x', d => (d.series === STATUSES[0] ? x(-d.value) - 8 : x(d.value) + 8))
                .attr('y', d => y(d.category) + y.bandwidth() / 2 + 5)
                .attr('text-anchor', d => (d.series === STATUSES[0] ? 'end' : 'start'))
                .attr('font-size', 14)
                .attr('font-weight', 700)
                .text(d => formatPercentage(d.value));

            ensureTabStop(svg);
            setDescription(
                svg,
                `${summarise(shown)} Population pyramid showing age-group percentages, ` +
                'with First Nations people on the left and Non-Indigenous people on the right.'
            );
            table.update(shown.map(d => [
                // Keep the accessible table in the same order and units as the currently visible bars.
                d.category,
                d.series,
                formatPercentage(d.value),
                formatNumber(d.count)
            ]));

            return shown;
        }

        return { render };
    }

    let current = build();
    current.render(motionDuration());
    redrawOnResize(selector, () => {
        current = build();
        current.render(0);
    });

    return {
        // Save the requested filters, redraw with the shared motion preference, and return the visible bar count.
        setFilter: (key, value) => {
            filters[key] = value;
            return current.render(motionDuration()).length;
        },
        // Reuse the current filtered rows so screen-reader summaries match the visible bars.
        getSummary: () => summarise(getFilteredData())
    };
}