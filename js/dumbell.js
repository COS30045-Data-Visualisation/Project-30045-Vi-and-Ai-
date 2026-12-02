// Render a horizontal dumbbell chart comparing values and differences across categories.
// GenAI assisted coding and documentation; the project vision and final checking are the authors' original work.

import {
    DEFAULT_COLORS,
    getDims,
    attachTooltip,
    createBaseSvg,
    addAxisLabel,
    addLegend,
    ensureTabStop,
    setDescription,
    createDataTable,
    redrawOnResize
} from './shared.js';

const formatDecimal = value => value.toLocaleString(undefined, {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
});

// Build paired points and connectors for each category, then publish the same values accessibly.
export function renderDumbbellChart(selector, data, {
    xLabel = 'Value',
    yLabel = 'Category',
    colors = DEFAULT_COLORS,
    description = ''
} = {}) {
    const categories = [...new Set(data.map(d => d.category))];
    const allSeries = [...new Set(data.map(d => d.series))];
    const colorScale = d3.scaleOrdinal(allSeries, colors);

    const table = createDataTable(selector, {
        caption: `${xLabel} by ${yLabel.toLowerCase()} and status`,
        headers: [yLabel, 'Status', xLabel],
        numericCols: [2]
    });

    // Create the scales, category rows, connectors, points, tooltips, and data table for one chart size.
    function build() {
        const dims = getDims(selector, { categories });
        const { width, height, margin } = dims;

        const svg = createBaseSvg(selector, dims, {
            description,
            instructions: 'Hover over a point to see its value. With a keyboard, press Tab to reach the chart, ' +
                'then use Tab, Shift+Tab, or the arrow keys to move between points. Press Esc to hide the tooltip.'
        });

        const x = d3.scaleLinear()
            // Start at zero to keep distances visually comparable across age groups.
            .domain([0, (d3.max(data, d => d.value) || 1) * 1.08])
            .range([0, width]);

        const y = d3.scaleBand()
            .domain(categories)
            .range([0, height])
            .padding(0.38);

        svg.append('g')
            .attr('class', 'grid')
            .attr('aria-hidden', 'true')
            .attr('transform', `translate(0,${height})`)
            .call(d3.axisBottom(x).ticks(dims.narrow ? 5 : 8).tickSize(-height).tickFormat(''))
            .call(g => g.select('.domain').remove())
            .attr('stroke-dasharray', '3,3')
            .attr('opacity', 0.25);

        svg.append('g')
            .attr('class', 'x-axis')
            .attr('transform', `translate(0,${height})`)
            .attr('aria-hidden', 'true')
            .call(d3.axisBottom(x).ticks(dims.narrow ? 5 : 8).tickFormat(d3.format('.3f')))
            .attr('font-size', 14);

        svg.append('g')
            .attr('class', 'y-axis')
            .attr('aria-hidden', 'true')
            .call(d3.axisLeft(y).tickSize(0))
            .call(g => g.select('.domain').remove())
            .attr('font-size', 14);

        addAxisLabel(svg, xLabel, width / 2, height + margin.bottom - 10);
        addAxisLabel(svg, yLabel, -height / 2, -(margin.left - 16), 'rotate(-90)');

        const groupedRows = categories.map(category => {
            const values = allSeries
                .map(series => {
                    const match = data.find(d => d.category === category && d.series === series);
                    return { category, series, value: match ? match.value : null };
                })
                // Missing observations should not create endpoints for the connector.
                .filter(d => d.value !== null);

            return { category, values };
        });


        const summaries = category => {
            if (allSeries.length < 2) return '';

            const values = groupedRows.find(row => row.category === category)?.values || [];
            const first = values.find(value => value.series === allSeries[0]);
            const second = values.find(value => value.series === allSeries[1]);

            if (!first || !second) {
                return ' Difference is unavailable because a comparison value is missing.';
            }

            const difference = first.value - second.value;

            const signedDifference = difference > 0
                ? `+${formatDecimal(difference)}`
                : formatDecimal(difference);

            const trendText = difference === 0
                ? ' no increase or decrease'
                : ` a ${formatDecimal(Math.abs(difference))} ${difference > 0 ? 'increase' : 'decrease'}`;

            return ` Difference: ${signedDifference},${trendText} from ${second.series} to ${first.series}.`;
        };


        addLegend(selector, allSeries.map(name => ({
            label: name,
            draw: swatch => swatch.append('circle')
                .attr('cx', 11)
                .attr('cy', 9)
                .attr('r', 6)
                .attr('fill', colorScale(name))
                .attr('stroke', '#fff')
                .attr('stroke-width', 1.5)
        })));

        const lineLayer = svg.append('g').attr('class', 'dumbbell-lines').attr('aria-hidden', 'true');
        lineLayer.selectAll('line')
            .data(groupedRows)
            .join('line')
            .attr('x1', d => (d.values[0] ? x(d.values[0].value) : 0))
            .attr('x2', d => (d.values.length ? x(d.values[d.values.length - 1].value) : 0))
            .attr('y1', d => y(d.category) + y.bandwidth() / 2)
            .attr('y2', d => y(d.category) + y.bandwidth() / 2)
            .attr('stroke', '#767676')
            .attr('stroke-width', 3);

        if (allSeries.length >= 2) {
            // The difference is descriptive only; each endpoint remains the primary value and keeps its own tooltip.
            svg.append('g')
                .attr('class', 'dumbbell-difference-labels')
                .attr('aria-hidden', 'true')
                .selectAll('text')
                .data(groupedRows)
                .join('text')
                .attr('x', d => {
                    const positions = d.values.map(v => x(v.value));
                    return (Math.min(...positions) + Math.max(...positions)) / 2;
                })
                .attr('y', d => y(d.category) + y.bandwidth() / 2 - 7)
                .attr('text-anchor', 'middle')
                .attr('font-size', 14)
                .attr('font-weight', 700)
                .text(d => {
                    const first = d.values.find(v => v.series === allSeries[0]);
                    const second = d.values.find(v => v.series === allSeries[1]);
                    if (!first || !second) return '';
                    // Keep the sign tied to the legend's series order to make group comparisons consistent.
                    const diff = first.value - second.value;
                    return `${diff > 0 ? '+' : ''}${formatDecimal(diff)}`;
                });
        }

        const pointLayer = svg.append('g').attr('class', 'dumbbell-points');
        const circles = pointLayer.selectAll('circle')
            .data(groupedRows.flatMap(d => d.values), d => `${d.category}-${d.series}`)
            .join('circle')
            .attr('cx', d => x(d.value))
            .attr('cy', d => y(d.category) + y.bandwidth() / 2)
            .attr('r', 7)
            .attr('fill', d => colorScale(d.series))
            .attr('stroke', '#fff')
            .attr('stroke-width', 2);

        attachTooltip(
            circles,
            d => `<strong>${d.category}</strong><br/><strong>${d.series}:</strong> <b>${formatDecimal(d.value)}</b>`,
            d => {
                const firstPoint = groupedRows.find(row => row.category === d.category)?.values[0];
                const differenceText = firstPoint?.series === d.series ? summaries(d.category) : '';

                return `${d.category}, ${d.series}: ${formatDecimal(d.value)} ${xLabel.toLowerCase()}.${differenceText}`;
            }
        );

        ensureTabStop(svg);
        table.update(data.map(d => [d.category, d.series, formatDecimal(d.value)]));

        // Describe each category by its available series values for the chart's accessible SVG label.
        const summary = categories.map(category => {
            const pair = data.filter(d => d.category === category);
            const parts = pair.map(d => `${d.series} ${formatDecimal(d.value)}`);
            return `${category}: ${parts.join(', ')}`;
        }).join('. ');

        setDescription(svg, `${description} ${summary}.`);
    }

    build();
    redrawOnResize(selector, () => build());
}