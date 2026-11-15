// scaleHelper.js
import { width, height } from './config.js';

export function createScales(data) {
    const x = d3.scaleLinear()
        .domain(d3.extent(data, d => d["Calendar year"]))
        .range([0, width]);

    const yGlobalMax = d3.max(data, d => d["Sum(Hospitalisations)"]) * 1.05;
    const y = d3.scaleLinear()
        .domain([0, yGlobalMax])
        .range([height, 0]);

    return { x, y, yGlobalMax };
}

export function setupAxes(svg, x, y) {
    // X-axis
    svg.append("g")
        .attr("transform", `translate(0, ${height})`)
        .call(d3.axisBottom(x).tickFormat(d3.format("d")));

    // Y-axis
    const yAxisGroup = svg.append("g").attr("class", "y-axis");
    yAxisGroup.call(d3.axisLeft(y));

    // Horizontal gridlines
    const gridGroup = svg.append("g")
        .attr("class", "grid")
        .style("stroke-dasharray", "3,3")
        .style("opacity", 0.15);

    function updateGrid(scaleY) {
        gridGroup.call(d3.axisLeft(scaleY).tickSize(-width).tickFormat(""));
    }
    updateGrid(y);

    return { yAxisGroup, updateGrid };
}