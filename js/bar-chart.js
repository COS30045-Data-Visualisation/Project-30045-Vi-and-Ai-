import { margin, width, height } from './config.js';
import {
    AGE_GROUP_BAR_CHART_LABELS,
    AGE_GROUP_BAR_COLOR,
    AGE_GROUP_BAR_HIGHLIGHT_COLOR,
    AGE_GROUP_BAR_VALUE_COLOR,
    addAxisLabel,
    animateAgeGroupBarChart,
    attachAgeGroupBarChartHover,
    formatYearLabel,
    setupAgeGroupYearFilter
} from './shared-constants.js';

export function renderAgeGroupBarChart(data, ageGroups) {
    const filter = d3.select("#year-filter");
    const chartBottomMargin = 100;
    const svgWidth = width + margin.left + margin.right;
    const svgHeight = height + margin.top + chartBottomMargin;

    const svg = d3.select("#agegroup-barchart")
        .append("svg")
        .attr("viewBox", `0 0 ${svgWidth} ${svgHeight}`)
        .style("max-width", `${svgWidth}px`)
        .style("width", "100%");

    const chart = svg.append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);
    const x = d3.scaleBand().domain(ageGroups).range([0, width]).padding(0.18);
    const y = d3.scaleLinear().range([height, 0]);
    const grid = chart.append("g")
        .attr("class", "grid")
        .style("stroke-dasharray", "3,3")
        .style("opacity", 0.15);
    const bars = chart.append("g").attr("class", "bars");
    const xAxis = chart.append("g")
        .attr("transform", `translate(0,${height})`);
    const yAxis = chart.append("g");

    const yearLabel = chart.append("text")
        .attr("x", width / 2)
        .attr("y", -10)
        .attr("text-anchor", "middle")
        .style("font-size", "14px")
        .style("font-weight", "bold")
        .style("font-family", "sans-serif")
        .style("fill", "#333");

    addAxisLabel(chart, AGE_GROUP_BAR_CHART_LABELS.xAxis, width / 2, height + 88);
    addAxisLabel(chart, AGE_GROUP_BAR_CHART_LABELS.yAxis, -height / 2, -52, "rotate(-90)");

    const legend = chart.append("g")
        .attr("class", "legend")
        .attr("transform", `translate(${width + 20}, 18)`);
    [
        { label: "Age groups", color: AGE_GROUP_BAR_COLOR },
        { label: "Highest", color: AGE_GROUP_BAR_HIGHLIGHT_COLOR }
    ].forEach((item, index) => {
        const entry = legend.append("g").attr("transform", `translate(0, ${index * 22})`);
        entry.append("rect")
            .attr("width", 14)
            .attr("height", 14)
            .attr("rx", 3)
            .attr("fill", item.color);
        entry.append("text")
            .attr("x", 20)
            .attr("y", 11)
            .text(item.label)
            .style("font-size", "12.5px")
            .style("font-family", "sans-serif");
    });

    function updateBarChart(selectedYear) {
        const values = ageGroups.map(ageGroup => ({
            ageGroup,
            year: selectedYear,
            hospitalisations: selectedYear === "all"
                ? d3.sum(data.filter(d => d.ageGroup === ageGroup), d => d.hospitalisations)
                : data.find(d => d.year === Number(selectedYear) && d.ageGroup === ageGroup).hospitalisations
        }));
        const maxHospitalisations = d3.max(values, d => d.hospitalisations);
        y.domain([0, d3.max(values, d => d.hospitalisations) * 1.1]).nice();

        xAxis.call(d3.axisBottom(x))
            .selectAll(".tick text")
            .attr("transform", "rotate(-30)")
            .style("text-anchor", "end");

        yearLabel.text(formatYearLabel(selectedYear));

        const rectangles = bars.selectAll("rect")
            .data(values, d => d.ageGroup)
            .join(
                enter => enter.append("rect")
                    .attr("y", height)
                    .attr("height", 0),
                update => update
            )
            .attr("x", d => x(d.ageGroup))
            .attr("width", x.bandwidth())
            .attr("fill", d => d.hospitalisations === maxHospitalisations
                ? AGE_GROUP_BAR_HIGHLIGHT_COLOR
                : AGE_GROUP_BAR_COLOR)
            .attr("stroke", "#fff")
            .attr("stroke-width", 2);

        const valueLabels = bars.selectAll(".bar-value")
            .data(values, d => d.ageGroup)
            .join(
                enter => enter.append("text")
                    .attr("y", height),
                update => update
            )
            .attr("class", "bar-value")
            .attr("x", d => x(d.ageGroup) + x.bandwidth() / 2)
            .attr("text-anchor", "middle")
            .attr("fill", AGE_GROUP_BAR_VALUE_COLOR)
            .attr("font-size", "12px")
            .attr("font-weight", "bold")
            .style("pointer-events", "none")
            .text(d => d.hospitalisations.toLocaleString());

        const chartElements = { rectangles, valueLabels, y, yAxis, grid, width, height };
        animateAgeGroupBarChart(chartElements);
        attachAgeGroupBarChartHover(rectangles);
    }

    const years = [...new Set(data.map(d => d.year))].sort((a, b) => a - b);
    setupAgeGroupYearFilter({ filter, label: d3.select("#year-filter-label"), years, onChange: updateBarChart });
}
