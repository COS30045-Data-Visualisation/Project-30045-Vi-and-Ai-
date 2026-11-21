import {
    width,
    height,
    customColors,
    tooltip,
    attachTooltip,
    createBaseSvg,
    addAxisLabel,
    setupGridAndAxes
} from './shared.js';

const LEGEND_HINT = "💡 Click a category below to focus:";
const toSafeClass = str => "group-" + str.replace(/[^a-zA-Z0-9]/g, "_");

// --- DATA & SCALE HELPERS ---
function groupByRoadUser(data, sortByLatest = false) {
    const groups = Array.from(d3.group(data, d => d["Road user"]), ([key, values]) => ({
        key,
        values: values.sort((a, b) => a["Calendar year"] - b["Calendar year"])
    }));

    return sortByLatest
        ? groups.sort((a, b) =>
            b.values[b.values.length - 1]["Sum(Hospitalisations)"] -
            a.values[a.values.length - 1]["Sum(Hospitalisations)"])
        : groups;
}

function createLineScales(data) {
    const x = d3.scaleLinear()
        .domain(d3.extent(data, d => d["Calendar year"]))
        .range([0, width]);

    const yGlobalMax = d3.max(data, d => d["Sum(Hospitalisations)"]) * 1.05;
    const y = d3.scaleLinear()
        .domain([0, yGlobalMax])
        .range([height, 0]);

    return { x, y, yGlobalMax };
}

// --- TOOLTIP & INTERACTIONS ---
function formatPointTooltip(d) {
    return `
        <div style="margin-bottom: 4px; color: #ffd166;"><strong>${d["Road user"]}</strong></div>
        <div>📅 Year: <b>${d["Calendar year"]}</b></div>
        <div>📊 ${d["Metric"] || "Hospitalisations"}: <b>${d["Sum(Hospitalisations)"].toLocaleString()}</b></div>
    `;
}

function formatLegendTooltip(key, isFocused) {
    const message = isFocused
        ? "🔄 Currently focused — <b>Click again</b> to reset view"
        : "🔍 <b>Click</b> to focus & auto-scale Y-axis for this group";
    return `<strong>${key}</strong><br/><span style="color: #a8dadc; font-size: 12px;">${message}</span>`;
}

function attachLineInteractions({ svg, groups, y, yAxisGroup, updateGrid, yGlobalMax, lineGenerator }) {
    let focusedKey = null;
    const series = svg.selectAll(".series");

    series.selectAll("path.line")
        .on("mouseover", function (event, d) {
            if (!focusedKey || focusedKey === d.key) d3.select(this).attr("stroke-width", 4.5);
        })
        .on("mouseout", function (event, d) {
            d3.select(this).attr("stroke-width", focusedKey === d.key ? 4 : 2.5);
        });

    const points = series.selectAll("circle")
        .style("cursor", "pointer")
        .on("mouseover", function () { d3.select(this).attr("r", 6.5); })
        .on("mouseout", function () { d3.select(this).attr("r", 4); });

    attachTooltip(points, formatPointTooltip);

    function redrawLinesAndPoints() {
        svg.selectAll(".series path.line")
            .transition().duration(500)
            .attr("d", d => lineGenerator(y)(d.values));

        svg.selectAll(".series").each(function () {
            d3.select(this).selectAll("circle")
                .transition().duration(500)
                .attr("cy", d => y(d["Sum(Hospitalisations)"]));
        });
    }

    function focusGroup(selectedKey) {
        focusedKey = selectedKey;
        svg.selectAll(".legend").transition().duration(300).style("opacity", d => d.key === selectedKey ? 1 : 0.35);
        svg.selectAll(".legend text").style("font-weight", d => d.key === selectedKey ? "bold" : "normal");
        svg.selectAll(".series").transition().duration(300).style("opacity", d => d.key === selectedKey ? 1 : 0.15);
        svg.selectAll(".line").attr("stroke-width", 2.5);
        svg.selectAll(`.${toSafeClass(selectedKey)} .line`).attr("stroke-width", 4);

        const targetGroup = groups.find(d => d.key === selectedKey);
        if (!targetGroup) return;

        const valMin = d3.min(targetGroup.values, d => d["Sum(Hospitalisations)"]);
        const valMax = d3.max(targetGroup.values, d => d["Sum(Hospitalisations)"]);
        const padding = (valMax - valMin) * 0.2 || valMax * 0.2;
        y.domain([Math.max(0, valMin - padding), valMax + padding]);

        yAxisGroup.transition().duration(500).call(d3.axisLeft(y));
        updateGrid(y);
        redrawLinesAndPoints();
    }

    function resetFocus() {
        focusedKey = null;
        svg.selectAll(".legend").transition().duration(300).style("opacity", 1);
        svg.selectAll(".legend text").style("font-weight", "normal");
        svg.selectAll(".series").transition().duration(300).style("opacity", 1);
        svg.selectAll(".line").attr("stroke-width", 2.5);

        y.domain([0, yGlobalMax]);
        yAxisGroup.transition().duration(500).call(d3.axisLeft(y));
        updateGrid(y);
        redrawLinesAndPoints();
    }

    const legend = svg.selectAll(".legend")
        .style("cursor", "pointer")
        .on("click", (event, d) => {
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

// --- MAIN EXPORTED RENDER FUNCTION ---
export function renderLineChart(selector, data, yAxisLabel = "Total Hospitalisations", sortByLatest = false) {
    const svg = createBaseSvg(selector);
    const groups = groupByRoadUser(data, sortByLatest);
    const { x, y, yGlobalMax } = createLineScales(data);
    const { yAxisGroup, updateGrid } = setupGridAndAxes(svg, x, y, d3.format("d"));

    const color = d3.scaleOrdinal().domain(groups.map(d => d.key)).range(customColors);
    const lineGenerator = scaleY => d3.line()
        .x(v => x(v["Calendar year"]))
        .y(v => scaleY(v["Sum(Hospitalisations)"]));

    addAxisLabel(svg, "Calendar Year", width / 2, height + 40);
    addAxisLabel(svg, yAxisLabel, -height / 2, -52, "rotate(-90)");

    svg.append("text")
        .attr("x", width + 20)
        .attr("y", -12)
        .style("font-size", "11.5px")
        .style("font-style", "italic")
        .style("font-family", "sans-serif")
        .style("fill", "#555")
        .text(LEGEND_HINT);

    const series = svg.selectAll(".series")
        .data(groups)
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
        .data(groups)
        .join("g")
        .attr("class", "legend")
        .attr("transform", (d, i) => `translate(${width + 20}, ${i * 24 + 5})`);

    legend.append("rect").attr("width", 14).attr("height", 14).attr("rx", 3).attr("fill", d => color(d.key));
    legend.append("text")
        .attr("x", 20)
        .attr("y", 11)
        .text(d => d.key)
        .style("font-size", "12.5px")
        .style("font-family", "sans-serif")
        .style("user-select", "none");

    attachLineInteractions({ svg, groups, y, yAxisGroup, updateGrid, yGlobalMax, lineGenerator });
    return groups;
}