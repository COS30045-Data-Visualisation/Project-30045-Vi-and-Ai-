// Render a multi-series line chart with double-encoded markers, series breaklines, and filtering.

import {
    DEFAULT_COLORS,
    getDims,
    attachTooltip,
    createBaseSvg,
    addAxisLabel,
    setupGridAndAxes,
    addLegend,
    ensureTabStop,
    setDescription,
    createDataTable,
    motionDuration,
    redrawOnResize
} from './shared.js';

const SYMBOLS = [d3.symbolCircle, d3.symbolSquare, d3.symbolDiamond, d3.symbolTriangle];
const BREAK_YEARS = [2012.5, 2017.5];
const BREAK_COLOR = '#444';
const formatInteger = value => value.toLocaleString();

export function renderLineChart(selector, data, {
    xLabel = 'Calendar year',
    yLabel = 'Total Hospitalisations',
    colors = DEFAULT_COLORS,
    description = '',
    symbolIndex = 0,
    yIsPercentage = false
} = {}) {
    const formatY = yIsPercentage
        ? value => `${d3.format('.3f')(value)}%`
        : formatInteger;

    const groups = Array.from(d3.group(data, d => d.series), ([key, values]) => ({
        key,
        values: [...values].sort((a, b) => a.x - b.x)
    }));

    const colorScale = d3.scaleOrdinal(groups.map(g => g.key), colors);
    const symbolPath = key => d3.symbol()
        .type(SYMBOLS[(symbolIndex + groups.findIndex(g => g.key === key)) % SYMBOLS.length])
        .size(110)();

    const xDomain = d3.extent(data, d => d.x);
    const breaks = BREAK_YEARS.filter(year => year >= xDomain[0] && year <= xDomain[1]);

    let selectedSeries = null;
    const getShownGroups = () => (selectedSeries ? groups.filter(g => g.key === selectedSeries) : groups);
    const hasHospitalisationCounts = data.some(point => point.tooltipCounts !== undefined);

    const tableHeaders = [xLabel, 'Status', yLabel];
    const numericColumns = [2];
    if (hasHospitalisationCounts) {
        tableHeaders.push('Current-year hospitalisations');
        numericColumns.push(3);
    }
    const table = createDataTable(selector, {
        caption: `${yLabel} by ${xLabel.toLowerCase()} and status`,
        headers: tableHeaders,
        numericCols: numericColumns
    });

    function summarise(shownGroups) {
        if (!shownGroups.length) return 'No data to show.';

        return shownGroups.map(group => {
            const first = group.values[0];
            const last = group.values[group.values.length - 1];
            const peak = d3.greatest(group.values, v => v.y);
            const pctChange = first.y ? Math.round(((last.y - first.y) / first.y) * 100) : null;
            const trendText = pctChange === null
                ? ''
                : ` a ${Math.abs(pctChange)}% ${pctChange >= 0 ? 'increase' : 'decrease'},`;

            return `${group.key}: ${formatY(first.y)} in ${first.x} and ${formatY(last.y)} in ${last.x},${trendText} ` +
                `with a peak of ${formatY(peak.y)} in ${peak.x}.`;
        }).join(' ');
    }

    function build() {
        const dims = getDims(selector);
        const { width, height, margin } = dims;

        const svg = createBaseSvg(selector, dims, {
            description,
            instructions: 'Hover over a point to see its value. With a keyboard, press Tab to reach the chart, ' +
                'then use Tab, Shift+Tab, or the arrow keys to move between points. Press Esc to hide the tooltip.'
        });

        const x = d3.scaleLinear().domain(xDomain).range([0, width]);
        const y = d3.scaleLinear().range([height, 0]);
        const yearSpan = xDomain[1] - xDomain[0];

        const axes = setupGridAndAxes(svg, x, y, dims, {
            xFmt: d3.format('d'),
            xTicks: dims.narrow ? 5 : Math.max(2, yearSpan + 1),
            yFmt: yIsPercentage ? value => `${d3.format('.3f')(value)}%` : d3.format(',')
        });

        const lineGenerator = d3.line()
            .defined(d => d !== null)
            .curve(d3.curveLinear)
            .x(d => x(d.x))
            .y(d => y(d.y));

        // Insert null sentinels at known series break boundaries so lines do not bridge across them.
        const withBreakSentinels = values => values.flatMap((point, i) => {
            const prev = values[i - 1];
            const isBreak = prev && (
                (prev.x === 2012 && point.x === 2013) ||
                (prev.x === 2017 && point.x === 2018)
            );
            return isBreak ? [null, point] : [point];
        });

        const breakLayer = svg.append('g').attr('class', 'year-breaklines').attr('aria-hidden', 'true');
        breakLayer.selectAll('line')
            .data(breaks)
            .join('line')
            .attr('x1', year => x(year))
            .attr('x2', year => x(year))
            .attr('y1', 0)
            .attr('y2', height)
            .attr('stroke', BREAK_COLOR)
            .attr('stroke-dasharray', '7,3')
            .attr('stroke-width', 2);

        breakLayer.selectAll('text')
            .data(breaks)
            .join('text')
            .attr('x', year => x(year))
            .attr('y', -10)
            .attr('text-anchor', 'middle')
            .attr('font-size', 13)
            .text('Series break');

        addAxisLabel(svg, xLabel, width / 2, height + margin.bottom - 10);
        addAxisLabel(svg, yLabel, -height / 2, -(margin.left - 16), 'rotate(-90)');

        const legendItems = groups.map(group => ({
            label: group.key,
            draw: swatch => {
                swatch.append('line')
                    .attr('x1', 0)
                    .attr('x2', 22)
                    .attr('y1', 9)
                    .attr('y2', 9)
                    .attr('stroke', colorScale(group.key))
                    .attr('stroke-width', 3.5);

                swatch.append('path')
                    .attr('d', symbolPath(group.key))
                    .attr('transform', 'translate(11,9)')
                    .attr('fill', colorScale(group.key))
                    .attr('stroke', '#fff')
                    .attr('stroke-width', 1.5);
            }
        }));

        if (breaks.length) {
            legendItems.push({
                label: 'Dashed vertical line: break in the data series',
                draw: swatch => swatch.append('line')
                    .attr('x1', 11)
                    .attr('x2', 11)
                    .attr('y1', 0)
                    .attr('y2', 18)
                    .attr('stroke', BREAK_COLOR)
                    .attr('stroke-width', 2)
                    .attr('stroke-dasharray', '4,2')
            });
        }

        addLegend(selector, legendItems);

        function render(duration) {
            const shown = getShownGroups();
            const maxY = d3.max(shown, g => d3.max(g.values, v => v.y)) || 1;
            y.domain([0, maxY * 1.05]);

            const transition = d3.transition().duration(duration);
            axes.updateY(transition);

            const series = svg.selectAll('.series')
                .data(shown, g => g.key)
                .join(
                    enter => {
                        const group = enter.append('g').attr('class', 'series');

                        group.append('path')
                            .attr('class', 'line')
                            .attr('fill', 'none')
                            .attr('stroke-width', 3.5)
                            .attr('stroke-linecap', 'round')
                            .attr('stroke-linejoin', 'round')
                            .attr('stroke', d => colorScale(d.key))
                            .attr('d', d => lineGenerator(withBreakSentinels(d.values)));

                        const dots = group.selectAll('path.dot')
                            .data(d => d.values)
                            .join('path')
                            .attr('class', 'dot')
                            .attr('d', d => symbolPath(d.series))
                            .attr('transform', d => `translate(${x(d.x)},${y(d.y)})`)
                            .attr('fill', d => colorScale(d.series))
                            .attr('stroke', '#fff')
                            .attr('stroke-width', 2);

                        attachTooltip(
                            dots,
                            d => {
                                const previousIndexHtml = d.previousYearIndex !== undefined
                                    ? d.previousYearIndex
                                        ? `<br/>Population index (${d.previousYearIndex.year}): <b>${formatY(d.previousYearIndex.value)}</b>`
                                        : '<br/>Previous year population index: unavailable'
                                    : '';
                                const currentCountsHtml = d.tooltipCounts && d.tooltipCounts[d.series] !== undefined
                                    ? `<br/>${d.series} hospitalisations in ${d.x}: <b>${formatInteger(d.tooltipCounts[d.series])}</b>`
                                    : '';
                                const previousCountsHtml = d.previousYearCounts !== undefined
                                    ? d.previousYearCounts
                                        ? `<br/>${d.series} hospitalisations in ${d.previousYearCounts.year}: <b>${formatInteger(d.previousYearCounts.counts[d.series])}</b>`
                                        : '<br/>Previous year hospitalisations: unavailable'
                                    : '';
                                return `<strong>${d.series}</strong><br/>${xLabel}: <b>${d.x}</b><br/>${yLabel}: <b>${formatY(d.y)}</b>${previousIndexHtml}${currentCountsHtml}${previousCountsHtml}`;
                            },
                            d => {
                                const previousIndexAria = d.previousYearIndex !== undefined
                                    ? d.previousYearIndex
                                        ? `, population index in ${d.previousYearIndex.year} ${formatY(d.previousYearIndex.value)}`
                                        : ', previous year population index unavailable'
                                    : '';
                                const currentCountsAria = d.tooltipCounts && d.tooltipCounts[d.series] !== undefined
                                    ? `, ${d.series} hospitalisations in ${d.x} ${formatInteger(d.tooltipCounts[d.series])}`
                                    : '';
                                const previousCountsAria = d.previousYearCounts !== undefined
                                    ? d.previousYearCounts
                                        ? `, ${d.series} hospitalisations in ${d.previousYearCounts.year} ${formatInteger(d.previousYearCounts.counts[d.series])}`
                                        : ', previous year hospitalisations unavailable'
                                    : '';
                                return `${d.series}, ${xLabel} ${d.x}: ${formatY(d.y)}${previousIndexAria}${currentCountsAria}${previousCountsAria}`;
                            }
                        );

                        return group;
                    },
                    update => update,
                    exit => exit.remove()
                );

            series.order();
            series.select('path.line')
                .transition(transition)
                .attr('d', g => lineGenerator(withBreakSentinels(g.values)));

            series.selectAll('path.dot')
                .transition(transition)
                .attr('transform', d => `translate(${x(d.x)},${y(d.y)})`);

            ensureTabStop(svg);
            setDescription(svg, [description, summarise(shown)].filter(Boolean).join(' '));
            table.update(shown.flatMap(g => g.values.map(v => {
                const row = [String(v.x), v.series, formatY(v.y)];
                if (hasHospitalisationCounts) {
                    const currentCount = v.tooltipCounts && v.tooltipCounts[v.series];
                    row.push(currentCount === undefined ? 'Unavailable' : formatInteger(currentCount));
                }
                return row;
            })));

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
        setFilter: (_, value) => {
            selectedSeries = value;
            return d3.sum(current.render(motionDuration()), g => g.values.length);
        },
        getSummary: () => summarise(getShownGroups())
    };
}