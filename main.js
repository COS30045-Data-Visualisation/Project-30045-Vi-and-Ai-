// main.js
import { margin, width, height } from './config.js';
import { createScales, setupAxes } from './scaleHelper.js';
import { renderChart } from './Multichart.js';

// Initialize SVG container
const svg = d3.select("#chart")
              .append("svg")
              .attr("width", width + margin.left + margin.right)
              .attr("height", height + margin.top + margin.bottom)
              .append("g")
              .attr("transform", `translate(${margin.left},${margin.top})`);

// Load CSV data and render chart
d3.csv("roaduserbyyear.csv").then(function(rawData) {
    rawData.forEach(d => {
        d["Calendar year"] = +d["Calendar year"];
        d["Sum(Hospitalisations)"] = +d["Sum(Hospitalisations)"];
    });

    const groupedData = Array.from(d3.group(rawData, d => d["Road user"]), ([key, values]) => ({
        key,
        values: values.sort((a, b) => a["Calendar year"] - b["Calendar year"])
    })).sort((a, b) => {
        const lastA = a.values[a.values.length - 1]["Sum(Hospitalisations)"];
        const lastB = b.values[b.values.length - 1]["Sum(Hospitalisations)"];
        return lastB - lastA;
    });

    // 1. Create Scales
    const { x, y, yGlobalMax } = createScales(rawData);

    // 2. Setup Axes & Gridlines
    const { yAxisGroup, updateGrid } = setupAxes(svg, x, y);

    // 3. Render Chart & Interactive Events
    renderChart(svg, groupedData, x, y, yAxisGroup, updateGrid, yGlobalMax);
});