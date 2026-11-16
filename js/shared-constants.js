export const AGE_GROUP_BAR_CHART_LABELS = Object.freeze({
    filter: "Filter by year:",
    allYears: "All years",
    xAxis: "Age group",
    yAxis: "Hospitalisations"
});
export const AGE_GROUP_BAR_COLOR = "#004C8C";
export const AGE_GROUP_BAR_HIGHLIGHT_COLOR = "#D32F2F";
export const AGE_GROUP_BAR_VALUE_COLOR = "#FFFFFF";
export const LINE_CHART_LEGEND_HINT = "💡 Click a category below to focus:";

export const tooltip = d3.select("body")
    .append("div")
    .style("position", "absolute")
    .style("background", "rgba(0, 0, 0, 0.85)")
    .style("color", "#fff")
    .style("padding", "8px 12px")
    .style("border-radius", "6px")
    .style("font-size", "13px")
    .style("font-family", "sans-serif")
    .style("pointer-events", "none")
    .style("opacity", 0);

export function addAxisLabel(svg, text, x, y, transform) {
    const label = svg.append("text")
        .attr("x", x)
        .attr("y", y)
        .attr("text-anchor", "middle")
        .style("font-size", "13px")
        .style("font-weight", "bold")
        .style("font-family", "sans-serif")
        .style("fill", "#333");
    if (transform) label.attr("transform", transform);
    return label.text(text);
}

function positionTooltip(event) {
    tooltip.style("left", `${event.pageX + 12}px`)
        .style("top", `${event.pageY - 28}px`);
}

function attachTooltip(selection, format) {
    selection
        .on("mouseover.tooltip", (event, d) => tooltip.style("opacity", 1).html(format(d)))
        .on("mousemove.tooltip", positionTooltip)
        .on("mouseout.tooltip", () => tooltip.style("opacity", 0));
}

export const formatYearLabel = year =>
    year === "all" ? AGE_GROUP_BAR_CHART_LABELS.allYears : year;

export function formatAgeGroupBarTooltip(bin) {
    return `<strong>${bin.ageGroup}</strong><br/>${formatYearLabel(bin.year)}<br/>Hospitalisations: ${bin.hospitalisations.toLocaleString()}`;
}

function formatLinePointTooltip(d) {
    return `
        <div style="margin-bottom: 4px; color: #ffd166;"><strong>${d["Road user"]}</strong></div>
        <div>📅 Year: <b>${d["Calendar year"]}</b></div>
        <div>🏥 ${d["Metric"] || "Hospitalisations"}: <b>${d["Sum(Hospitalisations)"].toLocaleString()}</b></div>
    `;
}

function formatLegendTooltip(key, isFocused) {
    const message = isFocused
        ? "🔄 Currently focused — <b>Click again</b> to reset view"
        : "🔍 <b>Click</b> to focus & auto-scale Y-axis for this group";
    return `<strong>${key}</strong><br/><span style="color: #a8dadc; font-size: 12px;">${message}</span>`;
}

export function setupAgeGroupYearFilter({ filter, label, years, onChange }) {
    label.text(AGE_GROUP_BAR_CHART_LABELS.filter);
    filter.selectAll("option")
        .data(["all", ...years])
        .join("option")
        .attr("value", d => d)
        .text(d => d === "all" ? AGE_GROUP_BAR_CHART_LABELS.allYears : d);

    filter.on("change", () => onChange(filter.property("value")));
    onChange(filter.property("value") || "all");
}

export function attachAgeGroupBarChartHover(rectangles) {
    rectangles
        .on("mouseover", function() {
            d3.select(this).transition().duration(150)
                .attr("stroke", "#000").attr("stroke-width", 3);
        })
        .on("mouseout", function() {
            d3.select(this).transition().duration(150)
                .attr("stroke", "#fff").attr("stroke-width", 2);
        });
    attachTooltip(rectangles, formatAgeGroupBarTooltip);
}

export function animateAgeGroupBarChart({
    rectangles,
    valueLabels,
    y,
    yAxis,
    grid,
    width,
    height
}) {
    const labelFits = d => height - y(d.hospitalisations) >= 24;

    yAxis.transition().duration(500).ease(d3.easeCubicInOut)
        .call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(",")));
    grid.transition().duration(500).ease(d3.easeCubicInOut)
        .call(d3.axisLeft(y).tickSize(-width).tickFormat(""));
    rectangles.transition().duration(500).ease(d3.easeCubicInOut)
        .style("opacity", 1)
        .attr("y", d => y(d.hospitalisations))
        .attr("height", d => height - y(d.hospitalisations));
    valueLabels.transition().duration(500).ease(d3.easeCubicInOut)
        .style("opacity", 1)
        .attr("y", d => Math.max(14, y(d.hospitalisations) + (labelFits(d) ? 20 : -5)))
        .attr("fill", d => labelFits(d) ? AGE_GROUP_BAR_VALUE_COLOR : "#333");
}

export function attachLineChartInteractions({
    svg,
    data,
    y,
    yAxisGroup,
    updateGrid,
    yGlobalMax,
    lineGenerator,
    toSafeClass
}) {
    let focusedKey = null;
    const series = svg.selectAll(".series");

    series.selectAll("path.line")
        .on("mouseover", function(event, d) {
            if (!focusedKey || focusedKey === d.key) {
                d3.select(this).attr("stroke-width", 4.5);
            }
        })
        .on("mouseout", function(event, d) {
            d3.select(this).attr("stroke-width", focusedKey === d.key ? 4 : 2.5);
        });

    const points = series.selectAll("circle");
    points
        .style("cursor", "pointer")
        .on("mouseover", function() {
            d3.select(this).attr("r", 6.5);
        })
        .on("mouseout", function() {
            d3.select(this).attr("r", 4);
        });
    attachTooltip(points, formatLinePointTooltip);

    function updateSeries() {
        svg.selectAll(".series path.line")
            .transition().duration(500)
            .attr("d", d => lineGenerator(y)(d.values));

        svg.selectAll(".series").each(function() {
            d3.select(this).selectAll("circle")
                .transition().duration(500)
                .attr("cy", d => y(d["Sum(Hospitalisations)"]));
        });
    }

    function focusGroup(selectedKey) {
        focusedKey = selectedKey;

        svg.selectAll(".legend")
            .transition().duration(300)
            .style("opacity", d => d.key === selectedKey ? 1 : 0.35);
        svg.selectAll(".legend text")
            .style("font-weight", d => d.key === selectedKey ? "bold" : "normal");
        svg.selectAll(".series")
            .transition().duration(300)
            .style("opacity", d => d.key === selectedKey ? 1 : 0.15);
        svg.selectAll(".line").attr("stroke-width", 2.5);
        svg.selectAll(`.${toSafeClass(selectedKey)} .line`).attr("stroke-width", 4);

        const targetGroup = data.find(d => d.key === selectedKey);
        if (!targetGroup) return;

        const valMin = d3.min(targetGroup.values, d => d["Sum(Hospitalisations)"]);
        const valMax = d3.max(targetGroup.values, d => d["Sum(Hospitalisations)"]);
        const padding = (valMax - valMin) * 0.2 || valMax * 0.2;
        y.domain([Math.max(0, valMin - padding), valMax + padding]);

        yAxisGroup.transition().duration(500).call(d3.axisLeft(y));
        updateGrid(y);
        updateSeries();
    }

    function resetFocus() {
        focusedKey = null;

        svg.selectAll(".legend")
            .transition().duration(300)
            .style("opacity", 1);
        svg.selectAll(".legend text").style("font-weight", "normal");
        svg.selectAll(".series")
            .transition().duration(300)
            .style("opacity", 1);
        svg.selectAll(".line").attr("stroke-width", 2.5);

        y.domain([0, yGlobalMax]);
        yAxisGroup.transition().duration(500).call(d3.axisLeft(y));
        updateGrid(y);
        updateSeries();
    }

    const legend = svg.selectAll(".legend");
    legend
        .style("cursor", "pointer")
        .on("click", function(event, d) {
            if (focusedKey === d.key) {
                resetFocus();
                tooltip.html(formatLegendTooltip(d.key, false));
            } else {
                focusGroup(d.key);
                tooltip.html(formatLegendTooltip(d.key, true));
            }
        });
    attachTooltip(legend, d => formatLegendTooltip(d.key, focusedKey === d.key));
}
