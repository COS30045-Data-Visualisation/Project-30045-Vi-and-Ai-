import { margin, width, height } from './config.js';
import { createScales, setupAxes } from './scaleHelper.js';
import { renderChart } from './Multilinechart.js';
import { renderAgeGroupBarChart } from './bar-chart.js';

const createSvg = selector => d3.select(selector).append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

const groupByRoadUser = (data, sortByLatest = false) => {
    const groups = Array.from(d3.group(data, d => d["Road user"]), ([key, values]) => ({
        key,
        values: values.sort((a, b) => a["Calendar year"] - b["Calendar year"])
    }));
    return sortByLatest ? groups.sort((a, b) =>
        b.values[b.values.length - 1]["Sum(Hospitalisations)"] -
        a.values[a.values.length - 1]["Sum(Hospitalisations)"]) : groups;
};

const renderLineChart = (selector, data, label, sortByLatest = false) => {
    const svg = createSvg(selector);
    const groups = groupByRoadUser(data, sortByLatest);
    const { x, y, yGlobalMax } = createScales(data);
    const { yAxisGroup, updateGrid } = setupAxes(svg, x, y);
    renderChart(svg, groups, x, y, yAxisGroup, updateGrid, yGlobalMax, label);
    return groups;
};

d3.csv("data/roaduserbyyear.csv").then(rawData => {
    rawData.forEach(d => {
        d["Calendar year"] = +d["Calendar year"];
        d["Sum(Hospitalisations)"] = +d["Sum(Hospitalisations)"];
    });

    const groups = renderLineChart("#chart", rawData, "Total Hospitalisations", true);
    console.log("Road-user chart loaded:", groups.length, "groups");
});

d3.csv("data/hospital.csv").then(rawData => {
    rawData.forEach(d => {
        d["Calendar year"] = +d["Calendar year"];
        d["Sum(Hospitalisations)"] = +d["Sum(Hospitalisations)"];
        d["Death"] = +d["Death"];
    });

    const chartData = rawData.flatMap(d => [
        { ...d, "Road user": "Hospitalisations", Metric: "Hospitalisations" },
        { ...d, "Sum(Hospitalisations)": d["Death"], "Road user": "Deaths", Metric: "Deaths" }
    ]);

    renderLineChart("#hospital-chart", chartData, "Count");
    console.log("Hospitalisation and death chart loaded:", rawData.length, "years");
});

d3.csv("data/agegroupbyyears.csv").then(rawData => {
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