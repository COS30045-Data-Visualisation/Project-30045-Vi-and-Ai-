// Load remoteness datasets and render a 100% stacked horizontal bar chart.
// GenAI assisted coding and documentation; the project vision and final checking are the authors' original work.

import {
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

const STATUS_COLUMN = 'First Nations status';
const STATUSES = ['First Nations people', 'Non-Indigenous'];
const STACK_COLORS = ['#2A7B88', '#B84A39', '#6A4C93'];
const formatNumber = d3.format(',');
const formatPercentage = value => `${d3.format('.3f')(value)}%`;

// Log the load failure and show an accessible alert in place of the unavailable chart.
function showLoadError(selector, error) {
    console.error('Failed to render chart 5:', error);
    const container = document.querySelector(selector);
    if (!container) return;

    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent = 'Sorry, the 100% stacked remoteness chart could not be loaded.';
    container.replaceChildren(message);
}

// Load both source tables, join counts onto percentages, and return chart data for the filter controls.
export function loadAndRenderStackedBar(selector) {
    return Promise.all([
        d3.csv('./data/chart5_remoteness_distribution.csv'),
        d3.csv('./data/FirstNationsstatusoverrremoteness.csv')
    ])
        .then(([percentageRows, countRows]) => {
            const categories = percentageRows.map(row => row.remoteness);
            const counts = new Map();

            countRows.forEach(row => {
                Object.entries(row)
                    .filter(([key]) => key !== STATUS_COLUMN)
                    .forEach(([category, value]) => {
                        counts.set(`${row[STATUS_COLUMN]}|${category}`, +value);
                    });
            });

            const rows = STATUSES.map(status => ({
                status,
                values: categories.map(category => {
                    const matchedRow = percentageRows.find(d => d.remoteness === category);
                    return {
                        category,
                        percentage: +(matchedRow && matchedRow[status]),
                        count: counts.get(`${status}|${category}`)
                    };
                })
            }));

            const chart = renderStackedBar(selector, categories, rows);
            const filterData = rows.flatMap(row =>
                row.values.map(v => ({ series: row.status, category: v.category }))
            );

            return { chart, data: filterData };
        })
        .catch(error => {
            showLoadError(selector, error);
            return null;
        });
}

// Convert each status row into cumulative segments, then expose rendering and filtering controls.
function renderStackedBar(selector, categories, rows) {
    const patternPrefix = `pat-${toSafeId(selector)}`;

    // Normalize each status row so segments sum cleanly to 100%.
    const segments = rows.flatMap(row => {
        let cursor = 0;
        const total = d3.sum(row.values, v => v.percentage);

        return row.values.map(v => {
            const percentage = (v.percentage * 100) / total;
            // Start/end coordinates are cumulative, allowing each category to occupy its portion of the full bar.
            const segment = {
                status: row.status,
                category: v.category,
                start: cursor,
                end: cursor + percentage,
                percentage,
                count: v.count
            };
            cursor = segment.end;
            return segment;
        });
    });

    const filters = { series: null, category: null };
    // Select visible segments without changing their precomputed start/end positions in the original 100% stack.
    const getFilteredSegments = () => segments.filter(d =>
        (!filters.series || d.status === filters.series) &&
        (!filters.category || d.category === filters.category)
    );

    const table = createDataTable(selector, {
        caption: 'Hospitalisation distribution by status and remoteness',
        headers: ['Status', 'Remoteness', 'Percentage', 'Hospitalisations'],
        numericCols: [2, 3]
    });

    // Convert the visible segments into a status-by-remoteness description for assistive technology.
    function summarise(shown) {
        if (!shown.length) return 'No data to show.';

        return [...d3.group(shown, d => d.status)].map(([status, values]) =>
            `${status}: ${values.map(d => `${d.category} ${formatPercentage(d.percentage)}`).join(', ')}.`
        ).join(' ');
    }

    // Construct the fixed 0-100 axis, status rows, category legend, and SVG layers for this container size.
    function build() {
        const dims = getDims(selector, { categories: STATUSES });
        dims.margin.left = Math.max(dims.margin.left, 150);
        dims.width = dims.W - dims.margin.left - dims.margin.right;
        const { width, height, margin } = dims;

        const svg = createBaseSvg(selector, dims, {
            description: '100% stacked horizontal bars comparing remoteness percentages for First Nations people and Non-Indigenous people.',
            instructions: 'Each bar totals 100%. Hover over a segment to see its percentage and hospitalisation count. Use Tab, Shift+Tab, or the arrow keys to explore segments.'
        });

        const x = d3.scaleLinear().domain([0, 100]).range([0, width]);
        const y = d3.scaleBand().range([0, height]).padding(0.28);

        svg.append('g')
            .attr('transform', `translate(0,${height})`)
            .attr('aria-hidden', 'true')
            .call(d3.axisBottom(x).ticks(5).tickSize(-height).tickFormat(''))
            .call(g => g.select('.domain').remove())
            .attr('stroke-dasharray', '3,3')
            .attr('opacity', 0.25);

        svg.append('g')
            .attr('class', 'x-axis')
            .attr('transform', `translate(0,${height})`)
            .attr('aria-hidden', 'true')
            .call(d3.axisBottom(x).ticks(5).tickFormat(v => `${v}%`))
            .attr('font-size', 14);

        const yAxis = svg.append('g')
            .attr('class', 'y-axis')
            .attr('aria-hidden', 'true')
            .call(d3.axisLeft(y).tickSize(0))
            .call(g => g.select('.domain').remove())
            .attr('font-size', 14);

        addAxisLabel(svg, 'Percentage', width / 2, height + margin.bottom - 10);
        addAxisLabel(svg, 'First Nations status', -height / 2, -(margin.left - 16), 'rotate(-90)');

        const { fill } = addPatterns(svg, patternPrefix, categories, STACK_COLORS);
        addLegend(selector, categories.map(category => ({
            label: category,
            draw: swatch => swatch.append('rect')
                .attr('x', 2)
                .attr('y', 2)
                .attr('width', 18)
                .attr('height', 14)
                .attr('fill', fill(category))
                .attr('stroke', '#000')
                .attr('stroke-opacity', 0.4)
        })));

        const segmentLayer = svg.append('g');
        const labelLayer = svg.append('g').attr('aria-hidden', 'true');

        // Reposition visible segments, remove filtered marks, and keep labels, table, and description in sync.
        function render(duration) {
            const shown = getFilteredSegments();
            const shownStatuses = STATUSES.filter(status => !filters.series || status === filters.series);
            // Keep both rows on the same 0-100 scale so segment widths remain directly comparable.
            y.domain(shownStatuses);

            yAxis.call(d3.axisLeft(y).tickSize(0))
                .call(g => g.select('.domain').remove())
                .attr('font-size', 14);

            const transition = d3.transition().duration(duration);
            const bars = segmentLayer.selectAll('.stacked-segment')
                .data(shown, d => `${d.status}|${d.category}`)
                .join(
                    enter => {
                        const marks = enter.append('rect')
                            .attr('class', 'stacked-segment')
                            .attr('x', d => x(d.start))
                            .attr('y', d => y(d.status))
                            .attr('width', 0)
                            .attr('height', y.bandwidth())
                            .attr('fill', d => fill(d.category))
                            .attr('stroke', '#fff')
                            .attr('stroke-width', 1);

                        attachTooltip(
                            marks,
                            d => `<strong>${d.status} · ${d.category}</strong><br/>Percentage: <b>${formatPercentage(d.percentage)}</b>` +
                                `<br/>Hospitalisations: <b>${formatNumber(d.count)}</b>`,
                            d => `${d.status}, ${d.category}: ${formatPercentage(d.percentage)}, ${formatNumber(d.count)} hospitalisations`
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
                .attr('x', d => x(d.start))
                .attr('y', d => y(d.status))
                .attr('width', d => x(d.end) - x(d.start))
                .attr('height', y.bandwidth());

            labelLayer.selectAll('text')
                .data(shown, d => `${d.status}|${d.category}`)
                .join('text')
                .attr('x', d => x((d.start + d.end) / 2))
                .attr('y', d => y(d.status) - 7)
                .attr('text-anchor', 'middle')
                .attr('font-size', 14)
                .attr('font-weight', 700)
                .text(d => formatPercentage(d.percentage));

            ensureTabStop(svg);
            setDescription(
                svg,
                `${summarise(shown)} 100% stacked horizontal bars split by Major Cities, Regional, and Remote for each status.`
            );
            table.update(shown.map(d => [
                d.status,
                d.category,
                formatPercentage(d.percentage),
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
        // Update one filter, redraw the stack, and report how many segments remain visible.
        setFilter: (key, value) => {
            filters[key] = value;
            return current.render(motionDuration()).length;
        },
        // Generate the summary from the same segment subset currently shown in the chart.
        getSummary: () => summarise(getFilteredSegments())
    };
}