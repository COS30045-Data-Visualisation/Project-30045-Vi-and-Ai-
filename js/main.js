// main.js
import { margin, width, height } from './config.js';
import { createScales, setupAxes } from './scaleHelper.js';
import { renderChart } from './Multilinechart.js';
import { renderAgeGroupBarChart } from './bar-chart.js';

// Initialize SVG container
const svg = d3.select("#chart")
              .append("svg")
              .attr("width", width + margin.left + margin.right)
              .attr("height", height + margin.top + margin.bottom)
              .append("g")
              .attr("transform", `translate(${margin.left},${margin.top})`);

// Load CSV data and render chart
d3.csv("data/roaduserbyyear.csv").then(function(rawData) {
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

    console.log("Road-user chart loaded:", groupedData.length, "groups");
});

// ----------------------------------------------------------------------------

const hospitalSvg = d3.select("#hospital-chart")
              .append("svg")
              .attr("width", width + margin.left + margin.right)
              .attr("height", height + margin.top + margin.bottom)
              .append("g")
              .attr("transform", `translate(${margin.left},${margin.top})`);

// Load CSV data and render the hospitalisation and death chart
d3.csv("data/hospital.csv").then(function(rawData) {
    rawData.forEach(d => {
        d["Calendar year"] = +d["Calendar year"];
        d["Sum(Hospitalisations)"] = +d["Sum(Hospitalisations)"];
        d["Death"] = +d["Death"];
    });

    const chartData = rawData.flatMap(d => [
        {
            ...d,
            "Road user": "Hospitalisations",
            "Metric": "Hospitalisations"
        },
        {
            ...d,
            "Sum(Hospitalisations)": d["Death"],
            "Road user": "Deaths",
            "Metric": "Deaths"
        }
    ]);

    const groupedData = Array.from(d3.group(chartData, d => d["Road user"]), ([key, values]) => ({
        key,
        values: values.sort((a, b) => a["Calendar year"] - b["Calendar year"])
    }));

    // 1. Create Scales
    const { x, y, yGlobalMax } = createScales(chartData);

    // 2. Setup Axes & Gridlines
    const { yAxisGroup, updateGrid } = setupAxes(hospitalSvg, x, y);

    // 3. Render Chart & Interactive Events
    renderChart(hospitalSvg, groupedData, x, y, yAxisGroup, updateGrid, yGlobalMax, "Count");

    console.log("Hospitalisation and death chart loaded:", rawData.length, "years");
});

// Load age-group data and render a year-filtered bar chart
d3.csv("data/agegroupbyyears.csv").then(function(rawData) {
    const ageGroups = rawData.columns.filter(column => column !== "Calendar year");
    const ageGroupData = rawData.flatMap(row =>
        ageGroups.map(ageGroup => ({
            year: +row["Calendar year"],
            ageGroup,
            hospitalisations: +row[ageGroup]
        }))
    );

    renderAgeGroupBarChart(ageGroupData, ageGroups);
    console.log("Age-group bar chart loaded:", ageGroupData.length, "observations");
}).catch(error => {
    console.error("Error loading age-group data:", error);
});