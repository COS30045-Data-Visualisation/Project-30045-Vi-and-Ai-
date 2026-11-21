import {
    width,
    height,
    attachTooltip,
    createBaseSvg,
    addAxisLabel,
    setupGridAndAxes
} from './shared.js';

const LABELS = Object.freeze({
    filter: "Filter by year:",
    allYears: "All years",
    xAxis: "Age group",
    yAxis: "Hospitalisations"
});

const BAR_COLOR = "#004C8C";
const BAR_HIGHLIGHT_COLOR = "#D32F2F";
const BAR_VALUE_COLOR = "#FFFFFF";

const formatYearLabel = year => (year === "all" ? LABELS.allYears : year);

function formatBarTooltip(bin) {
    return `<strong>${bin.ageGroup}</strong><br/>${formatYearLabel(bin.year)}<br/>Hospitalisations: ${bin.hospitalisations.toLocaleString()}`;
}

function attachBarHover(rectangles) {
    rectangles
        .on("mouseover", function () {
            d3.select(this).transition().duration(150).attr("stroke", "#000").attr("stroke-width", 3);
        })
        .on("mouseout", function () {
            d3.select(this).transition().duration(150).attr("stroke", "#fff").attr("stroke-width", 2);
        });
    attachTooltip(rectangles, formatBarTooltip);
}

function animateBarUpdate({ rectangles, valueLabels, y, yAxisGroup, updateGrid }) {
    const labelFits = d => height - y(d.hospitalisations) >= 24;
    const t = d3.transition().duration(500).ease(d3.easeCubicInOut);

    yAxisGroup.transition(t).call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(",")));
    updateGrid(y, t);

    rectangles.transition(t)
        .style("opacity", 1)
        .attr("y", d => y(d.hospitalisations))
        .attr("height", d => height - y(d.hospitalisations));

    valueLabels.transition(t)
        .style("opacity", 1)
        .attr("y", d => Math.max(14, y(d.hospitalisations) + (labelFits(d) ? 20 : -5)))
        .attr("fill", d => (labelFits(d) ? BAR_VALUE_COLOR : "#333"));
}

function setupYearFilter({ filter, label, years, onChange }) {
    label.text(LABELS.filter);
    filter.selectAll("option")
        .data(["all", ...years])
        .join("option")
        .attr("value", d => d)
        .text(formatYearLabel);

    filter.on("change", () => onChange(filter.property("value")));
    onChange(filter.property("value") || "all");
}

// --- MAIN EXPORTED RENDER FUNCTION ---
export function renderAgeGroupBarChart(selector, data, ageGroups) {
    const chart = createBaseSvg(selector, 100, true);
    const x = d3.scaleBand().domain(ageGroups).range([0, width]).padding(0.18);
    const y = d3.scaleLinear().range([height, 0]);
    const { xAxisGroup, yAxisGroup, updateGrid } = setupGridAndAxes(chart, x, y);

    const bars = chart.append("g").attr("class", "bars");

    const yearLabel = chart.append("text")
        .attr("x", width / 2)
        .attr("y", -10)
        .attr("text-anchor", "middle")
        .style("font-size", "14px")
        .style("font-weight", "bold")
        .style("font-family", "sans-serif")
        .style("fill", "#333");

    addAxisLabel(chart, LABELS.xAxis, width / 2, height + 88);
    addAxisLabel(chart, LABELS.yAxis, -height / 2, -52, "rotate(-90)");

    const legend = chart.append("g")
        .attr("class", "legend")
        .attr("transform", `translate(${width + 20}, 18)`);

    [
        { label: "Age groups", color: BAR_COLOR },
        { label: "Highest", color: BAR_HIGHLIGHT_COLOR }
    ].forEach((item, index) => {
        const entry = legend.append("g").attr("transform", `translate(0, ${index * 22})`);
        entry.append("rect").attr("width", 14).attr("height", 14).attr("rx", 3).attr("fill", item.color);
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
        y.domain([0, maxHospitalisations * 1.1]).nice();

        xAxisGroup.call(d3.axisBottom(x))
            .selectAll(".tick text")
            .attr("transform", "rotate(-30)")
            .style("text-anchor", "end");

        yearLabel.text(formatYearLabel(selectedYear));

        const rectangles = bars.selectAll("rect")
            .data(values, d => d.ageGroup)
            .join(
                enter => enter.append("rect").attr("y", height).attr("height", 0),
                update => update
            )
            .attr("x", d => x(d.ageGroup))
            .attr("width", x.bandwidth())
            .attr("fill", d => (d.hospitalisations === maxHospitalisations ? BAR_HIGHLIGHT_COLOR : BAR_COLOR))
            .attr("stroke", "#fff")
            .attr("stroke-width", 2);

        const valueLabels = bars.selectAll(".bar-value")
            .data(values, d => d.ageGroup)
            .join(
                enter => enter.append("text").attr("y", height),
                update => update
            )
            .attr("class", "bar-value")
            .attr("x", d => x(d.ageGroup) + x.bandwidth() / 2)
            .attr("text-anchor", "middle")
            .attr("fill", BAR_VALUE_COLOR)
            .attr("font-size", "12px")
            .attr("font-weight", "bold")
            .style("pointer-events", "none")
            .text(d => d.hospitalisations.toLocaleString());

        animateBarUpdate({ rectangles, valueLabels, y, yAxisGroup, updateGrid });
        attachBarHover(rectangles);
    }

    const years = [...new Set(data.map(d => d.year))].sort((a, b) => a - b);
    setupYearFilter({
        filter: d3.select("#year-filter"),
        label: d3.select("#year-filter-label"),
        years,
        onChange: updateBarChart
    });
}