import { width, height, customColors } from './config.js';
import { attachLineChartInteractions, LINE_CHART_LEGEND_HINT } from './shared-constants.js';

export function renderChart(svg, data, x, y, yAxisGroup, updateGrid, yGlobalMax, yAxisLabel = "Total Hospitalisations") {
    const color = d3.scaleOrdinal()
        .domain(data.map(d => d.key))
        .range(customColors);

    const toSafeClass = str => "group-" + str.replace(/[^a-zA-Z0-9]/g, "_");
    const lineGenerator = scaleY => d3.line()
        .x(v => x(v["Calendar year"]))
        .y(v => scaleY(v["Sum(Hospitalisations)"]));

    svg.append("text")
        .attr("x", width / 2)
        .attr("y", height + 40)
        .attr("text-anchor", "middle")
        .style("font-size", "13px")
        .style("font-weight", "bold")
        .style("font-family", "sans-serif")
        .style("fill", "#333")
        .text("Calendar Year");

    svg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -height / 2)
        .attr("y", -52)
        .attr("text-anchor", "middle")
        .style("font-size", "13px")
        .style("font-weight", "bold")
        .style("font-family", "sans-serif")
        .style("fill", "#333")
        .text(yAxisLabel);

    svg.append("text")
        .attr("x", width + 20)
        .attr("y", -12)
        .style("font-size", "11.5px")
        .style("font-style", "italic")
        .style("font-family", "sans-serif")
        .style("fill", "#555")
        .text(LINE_CHART_LEGEND_HINT);

    const series = svg.selectAll(".series")
        .data(data)
        .join("g")
        .attr("class", d => `series ${toSafeClass(d.key)}`);

    series.append("path")
        .attr("class", "line")
        .attr("fill", "none")
        .attr("stroke", d => color(d.key))
        .attr("stroke-width", 2.5)
        .attr("d", d => lineGenerator(y)(d.values));

    series.selectAll("circle")
        .data(d => d.values)
        .join("circle")
        .attr("cx", d => x(d["Calendar year"]))
        .attr("cy", d => y(d["Sum(Hospitalisations)"]))
        .attr("r", 4)
        .attr("fill", d => color(d["Road user"]));

    const legend = svg.selectAll(".legend")
        .data(data)
        .join("g")
        .attr("class", "legend")
        .attr("transform", (d, i) => `translate(${width + 20}, ${i * 24 + 5})`);

    legend.append("rect")
        .attr("width", 14)
        .attr("height", 14)
        .attr("rx", 3)
        .attr("fill", d => color(d.key));

    legend.append("text")
        .attr("x", 20)
        .attr("y", 11)
        .text(d => d.key)
        .style("font-size", "12.5px")
        .style("font-family", "sans-serif")
        .style("user-select", "none");

    attachLineChartInteractions({
        svg,
        data,
        y,
        yAxisGroup,
        updateGrid,
        yGlobalMax,
        lineGenerator,
        toSafeClass
    });
}
