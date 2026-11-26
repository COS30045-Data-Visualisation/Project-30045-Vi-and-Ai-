import {
    width, height, attachTooltip,
    createBaseSvg, addAxisLabel, setupGridAndAxes, addLegendItem
} from './shared.js';

/**
 * Grouped bar chart.
 * data: [{ category, series, value }]  (category = x group, series = bar in group)
 * Returns { setFilter(key, value) } where key is "series" or "category" (null value = show all).
 */
export function renderBarChart(selector, data, { xLabel = "Category", yLabel = "Value", colors = customColors, description } = {}) {
    const svg = createBaseSvg(selector, description);

    const x0 = d3.scaleBand().range([0, width]).padding(0.2); // category groups
    const x1 = d3.scaleBand().padding(0.08);                  // bars inside a group
    const y = d3.scaleLinear().range([height, 0]);

    const { xAxis, updateY } = setupGridAndAxes(svg, x0, y);
    const barLayer = svg.append("g");
    const labelLayer = svg.append("g");

    addAxisLabel(svg, xLabel, width / 2, height + 40);
    addAxisLabel(svg, yLabel, -height / 2, -55, "rotate(-90)");

    // Legend (drawn once; colours stay the same while filtering)
    const allSeries = [...new Set(data.map(d => d.series))];
    const color = d3.scaleOrdinal(allSeries, colors);
    allSeries.forEach((name, i) => {
        const g = svg.append("g").attr("transform", `translate(${width + 20}, ${i * 22 + 10})`);
        addLegendItem(g, color(name), name);
    });

    const filters = { series: null, category: null };
    const xPos = d => x0(d.category) + x1(d.series);

    function render() {
        // Keep only rows that match the filters
        const shown = data.filter(d =>
            (!filters.series || d.series === filters.series) &&
            (!filters.category || d.category === filters.category));

        // Update scales
        x0.domain([...new Set(shown.map(d => d.category))]);
        x1.domain([...new Set(shown.map(d => d.series))]).range([0, x0.bandwidth()]);
        y.domain([0, (d3.max(shown, d => d.value) || 0)]).nice();

        const t = d3.transition().duration(400);
        xAxis.transition(t).call(d3.axisBottom(x0));
        updateY(t);

        // Bars: new ones start flat and grow, removed ones shrink away
        barLayer.selectAll("rect")
            .data(shown, d => `${d.category}-${d.series}`)
            .join(
                enter => {
                    const rect = enter.append("rect")
                        .attr("x", xPos).attr("width", x1.bandwidth())
                        .attr("y", height).attr("height", 0)
                        .attr("stroke", "#fff").attr("stroke-width", 1.5);
                    attachTooltip(rect,
                        d => `<strong>${d.category}</strong><br/><strong>${d.series}:</strong> <b>${d.value.toLocaleString()}</b>`,
                        d => `${d.category}, ${d.series}: ${d.value.toLocaleString()}`);
                    return rect;
                },
                update => update,
                exit => exit.transition(t).attr("y", height).attr("height", 0).remove()
            )
            .transition(t)
            .attr("x", xPos).attr("width", x1.bandwidth())
            .attr("y", d => y(d.value)).attr("height", d => height - y(d.value))
            .attr("fill", d => color(d.series));

        // Write each hospitalisation value above its bar.
        labelLayer.selectAll("text")
            .data(shown, d => `${d.category}-${d.series}`)
            .join(
                enter => enter.append("text")
                    .attr("text-anchor", "middle")
                    .attr("x", d => xPos(d) + x1.bandwidth() / 2)
                    .attr("y", height)
                    .attr("opacity", 0)
                    .attr("aria-hidden", "true")
                    .style("font-size", "14px")
                    .style("font-weight", "700")
                    .style("pointer-events", "none")
                    .text(d => d3.format(",")(d.value)),
                update => update,
                exit => exit.transition(t).attr("y", height).attr("opacity", 0).remove()
            )
            .transition(t)
            .attr("x", d => xPos(d) + x1.bandwidth() / 2)
            .attr("y", d => y(d.value) - 7)
            .attr("opacity", 1)
            .text(d => d3.format(",")(d.value));
    }

    render();

    return { setFilter: (key, value) => { filters[key] = value; render(); } };
}
