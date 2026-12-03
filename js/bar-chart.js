// Render a responsive, accessible grouped bar chart with filtering and summary generation.
// GenAI assisted coding and documentation; the project vision and final checking are the authors' original work.

import {
    DEFAULT_COLORS,
    getDims,
    attachTooltip,
    createBaseSvg,
    addAxisLabel,
    setupGridAndAxes,
    addLegend,
    addPatterns,
    ensureTabStop,
    setDescription,
    createDataTable,
    motionDuration,
    redrawOnResize,
    toSafeId
} from './shared.js';

const formatInteger = v => v.toLocaleString();

// Prepare chart data and shared controls, then expose filtering and summary methods to the dashboard.
export function renderBarChart(selector, data, {
    xLabel = 'Category',
    yLabel = 'Value',
    colors = DEFAULT_COLORS,
    description = ''
} = {}) {
    const categories = [...new Set(data.map(d => d.category))];
    const allSeries = [...new Set(data.map(d => d.series))];
    // Values are already percentages in the source; formatting adds the unit without rescaling them.
    const isPercentage = yLabel.toLowerCase() === 'percentage';

    const formatValue = v => isPercentage
        ? `${v.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%`
        : formatInteger(v);

    // Keep DOM order aligned with visual left-to-right order for predictable keyboard navigation.
    const sortedData = [...data].sort((a, b) =>
        categories.indexOf(a.category) - categories.indexOf(b.category) ||
        allSeries.indexOf(a.series) - allSeries.indexOf(b.series)
    );

    const patternPrefix = `pat-${toSafeId(selector)}`;
    const filters = { series: null, category: null };
    // Stable keys let D3 update the same bar when filtering or resizing instead of replacing its DOM node.
    const markKey = d => `${d.category}-${d.series}`;

    // Apply the active series and category constraints together to produce the chart's current rows.
    const getFilteredData = () => sortedData.filter(d =>
        (!filters.series || d.series === filters.series) &&
        (!filters.category || d.category === filters.category)
    );

    const hasHospitalisationCounts = data.some(d => d.tooltipValue !== undefined);

    const tableHeaders = [xLabel, 'Status', yLabel];
    const numericColumns = [2];

    if (hasHospitalisationCounts) {
        tableHeaders.push('Hospitalisations');
        numericColumns.push(3);
    }

    const table = createDataTable(selector, {
        caption: `${yLabel} by ${xLabel.toLowerCase()} and status`,
        headers: tableHeaders,
        numericCols: numericColumns
    });

    // Describe each visible series using its total and extremes, with a special message for a single category.
    function summarise(rows) {
        if (!rows.length) return 'No data to show.';

        return [...d3.group(rows, d => d.series)].map(([seriesName, items]) => {
            if (items.length === 1) {
                return `${seriesName}: ${formatValue(items[0].value)} ${yLabel.toLowerCase()} for ${items[0].category}.`;
            }
            const highest = d3.greatest(items, d => d.value);
            const lowest = d3.least(items, d => d.value);
            const total = formatValue(d3.sum(items, d => d.value));

            return `${seriesName}: ${total} ${yLabel.toLowerCase()} in total. ` +
                `Highest for ${highest.category} (${formatValue(highest.value)}), ` +
                `lowest for ${lowest.category} (${formatValue(lowest.value)}).`;
        }).join(' ');
    }

    // Recreate the SVG scaffold and layers using dimensions measured from the current container.
    function build() {
        const dims = getDims(selector, { categories, legendCount: allSeries.length });
        const { width, height, margin } = dims;

        const svg = createBaseSvg(selector, dims, {
            description,
            instructions: 'Hover over a bar to see its value. With a keyboard, press Tab to reach the chart, ' +
                'then use Tab, Shift+Tab, or the arrow keys to move between bars. Press Esc to hide the tooltip.'
        });

        const x0 = d3.scaleBand().range([0, width]).padding(0.2);
        const x1 = d3.scaleBand().padding(0.08);
        const y = d3.scaleLinear().range([height, 0]);

        const axes = setupGridAndAxes(svg, x0, y, dims, {
            rotate: dims.rotate,
            yFmt: isPercentage ? v => `${d3.format('.2~f')(v)}%` : d3.format(',')
        });

        const barLayer = svg.append('g');
        const labelLayer = svg.append('g').attr('aria-hidden', 'true');

        addAxisLabel(svg, xLabel, width / 2, height + margin.bottom - 10);
        addAxisLabel(svg, yLabel, -height / 2, -(margin.left - 16), 'rotate(-90)');

        // Pair series colors with patterns so status remains identifiable without color alone.
        const { fill } = addPatterns(svg, patternPrefix, allSeries, colors);
        addLegend(selector, allSeries.map(name => ({
            label: name,
            draw: swatch => swatch.append('rect')
                .attr('width', 18)
                .attr('height', 18)
                .attr('y', 0)
                .attr('rx', 3)
                .attr('fill', fill(name))
                .attr('stroke', '#000')
                .attr('stroke-opacity', 0.4)
        })));

        const xPos = d => x0(d.category) + x1(d.series);

        // Update domains, join bars by stable key, animate labels, and refresh the table and accessible summary.
        function render(duration) {
            const shown = getFilteredData();

            x0.domain([...new Set(shown.map(d => d.category))]);
            x1.domain([...new Set(shown.map(d => d.series))]).range([0, x0.bandwidth()]);
            y.domain([0, d3.max(shown, d => d.value) || 1]).nice();

            const transition = d3.transition().duration(duration);
            axes.updateX();
            axes.updateY(transition);

            const bars = barLayer.selectAll('rect')
                .data(shown, markKey)
                .join(
                    enter => {
                        const rect = enter.append('rect')
                            .attr('x', xPos)
                            .attr('width', x1.bandwidth())
                            .attr('y', height)
                            .attr('height', 0)
                            .attr('fill', d => fill(d.series))
                            .attr('stroke', '#fff')
                            .attr('stroke-width', 1.5);

                        attachTooltip(
                            rect,
                            d => `<strong>${d.category}</strong><br/><strong>${d.series}:</strong> <b>${formatValue(d.value)}</b>` +
                                (d.tooltipValue === undefined ? '' : `<br/>Hospitalisations: <b>${formatInteger(d.tooltipValue)}</b>`),
                            d => `${d.category}, ${d.series}: ${formatValue(d.value)}` +
                                (d.tooltipValue === undefined ? '' : `, ${formatInteger(d.tooltipValue)} hospitalisations`)
                        );
                        return rect;
                    },
                    update => update,
                    exit => exit
                        .classed('chart-mark', false)
                        .attr('tabindex', null)
                        .attr('aria-hidden', 'true')
                        .attr('pointer-events', 'none')
                        .transition(transition)
                        .attr('y', height)
                        .attr('height', 0)
                        .remove()
                );

            bars.order();
            bars.transition(transition)
                .attr('x', xPos)
                .attr('width', x1.bandwidth())
                .attr('y', d => y(d.value))
                .attr('height', d => height - y(d.value));

            // Hide direct bar labels when bars are too narrow to avoid overlap.
            const labelData = x1.bandwidth() >= 44 ? shown : [];
            labelLayer.selectAll('text')
                .data(labelData, markKey)
                .join(
                    enter => enter.append('text')
                        .attr('text-anchor', 'middle')
                        .attr('x', d => xPos(d) + x1.bandwidth() / 2)
                        .attr('y', height)
                        .attr('opacity', 0)
                        .attr('font-size', 14)
                        .attr('font-weight', 700)
                        .attr('pointer-events', 'none')
                        .text(d => isPercentage ? formatValue(d.value) : d3.format(',')(d.value)),
                    update => update,
                    exit => exit.transition(transition).attr('y', height).attr('opacity', 0).remove()
                )
                .transition(transition)
                .attr('x', d => xPos(d) + x1.bandwidth() / 2)
                .attr('y', d => y(d.value) - 7)
                .attr('opacity', 1)
                .text(d => isPercentage ? formatValue(d.value) : d3.format(',')(d.value));

            ensureTabStop(svg);
            setDescription(svg, [description, summarise(shown)].filter(Boolean).join(' '));
            table.update(shown.map(d => {
                const row = [d.category, d.series, formatValue(d.value)];

                if (hasHospitalisationCounts) {
                    row.push(d.tooltipValue === undefined ? '' : formatInteger(d.tooltipValue));
                }

                return row;
            }));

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
        // Store the new filter, render the resulting subset, and return its number of bars.
        setFilter: (key, value) => {
            filters[key] = value;
            return current.render(motionDuration()).length;
        },
        // Generate the same summary text used by the chart description for the current subset.
        getSummary: () => summarise(getFilteredData())
    };
}