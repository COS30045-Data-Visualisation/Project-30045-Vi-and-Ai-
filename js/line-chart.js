import {
    width, height, attachTooltip,
    createBaseSvg, addAxisLabel, setupGridAndAxes, addLegendItem
} from './shared.js';

/**
 * Multi-series line chart. data: [{ series, x, y }]
 * Returns { setFilter('series', value) } (null value = show all series).
 */
export function renderLineChart(selector, data, { xLabel = "Calendar Year", yLabel = "Total Hospitalisations", colors = customColors, description } = {}) {
    const svg = createBaseSvg(selector, description);

    // One entry per series, sorted by x so lines draw left to right
    const groups = Array.from(d3.group(data, d => d.series), ([key, values]) => ({
        key,
        values: values.sort((a, b) => a.x - b.x)
    }));

    const x = d3.scaleLinear().domain(d3.extent(data, d => d.x)).range([0, width]);
    const y = d3.scaleLinear().range([height, 0]);
    const color = d3.scaleOrdinal(groups.map(g => g.key), colors);

    const { updateY } = setupGridAndAxes(svg, x, y, d3.format("d")); // "d" = plain years (2020)
    const line = d3.line()
        .defined(d => d !== null)
        .curve(d3.curveLinear)
        .x(d => x(d.x))
        .y(d => y(d.y));
    const lineValues = values => values.flatMap((point, i) => {
        const previous = values[i - 1];
        const isBreak = previous &&
            ((previous.x === 2012 && point.x === 2013) || (previous.x === 2017 && point.x === 2018));
        return isBreak ? [null, point] : [point];
    });

    svg.append("g")
        .attr("class", "year-breaklines")
        .selectAll("line")
        .data([2012.5, 2017.5].filter(year => year >= x.domain()[0] && year <= x.domain()[1]))
        .join("line")
        .attr("x1", year => x(year)).attr("x2", year => x(year))
        .attr("y1", 0).attr("y2", height)
        .attr("stroke", "#ff9100").attr("stroke-dasharray", "7,3").attr("stroke-width", 2);

    addAxisLabel(svg, xLabel, width / 2, height + 40);
    addAxisLabel(svg, yLabel, -height / 2, -55, "rotate(-90)");

    // Legend (drawn once)
    groups.forEach((g, i) => {
        addLegendItem(svg.append("g").attr("transform", `translate(${width + 20}, ${i * 22 + 5})`), color(g.key), g.key);
    });

    let selected = null; // series shown (null = all)

    function render() {
        const shown = selected ? groups.filter(g => g.key === selected) : groups;

        // Rescale y to the visible series (+5% headroom)
        y.domain([0, d3.max(shown, g => d3.max(g.values, v => v.y)) * 1.05]);
        const t = d3.transition().duration(400);
        updateY(t);

        const series = svg.selectAll(".series")
            .data(shown, g => g.key)
            .join(
                // New series: a line plus a dot for each point
                enter => {
                    const g = enter.append("g").attr("class", "series");
                    g.append("path")
                        .attr("fill", "none")
                        .attr("stroke-width", 3.5)
                        .attr("stroke-linecap", "round")
                        .attr("stroke-linejoin", "round")
                        .attr("stroke", d => color(d.key))
                        .attr("d", d => line(lineValues(d.values)));
                    const dots = g.selectAll("circle").data(d => d.values).join("circle")
                        .attr("cx", d => x(d.x)).attr("cy", d => y(d.y)).attr("r", 5)
                        .attr("fill", d => color(d.series));
                    dots.attr("stroke", "#fff").attr("stroke-width", 2);
                    attachTooltip(dots,
                        d => `<strong>${d.series}</strong><br/>${xLabel}: <b>${d.x}</b><br/>${yLabel}: <b>${d.y.toLocaleString()}</b>`,
                        d => `${d.series}, ${xLabel} ${d.x}: ${d.y.toLocaleString()}`);
                    return g;
                },
                update => update,
                exit => exit.remove()
            );

        // Move existing lines and dots to the new y scale
        series.select("path").transition(t).attr("d", g => line(lineValues(g.values)));
        series.selectAll("circle").transition(t).attr("cy", d => y(d.y));
    }

    render();

    return { setFilter: (key, value) => { selected = value; render(); } };
}
