// chartRenderer.js
import { width, height, customColors, tooltip } from './config.js';

export function renderChart(svg, data, x, y, yAxisGroup, updateGrid, yGlobalMax, yAxisLabel = "Total Hospitalisations") {
    const color = d3.scaleOrdinal()
        .domain(data.map(d => d.key))
        .range(customColors);

    const toSafeClass = str => "group-" + str.replace(/[^a-zA-Z0-9]/g, "_");

    const lineGenerator = (scaleY) => d3.line()
        .x(v => x(v["Calendar year"]))
        .y(v => scaleY(v["Sum(Hospitalisations)"]));

    // 1. Axis Labels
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

    // 2. Interactive instruction hint above Legend
    svg.append("text")
        .attr("x", width + 20)
        .attr("y", -12)
        .style("font-size", "11.5px")
        .style("font-style", "italic")
        .style("font-family", "sans-serif")
        .style("fill", "#666")
        .text("💡 Click a category below to focus:");

    // Draw line groups and data points
    const series = svg.selectAll(".series")
        .data(data)
        .join("g")
        .attr("class", d => `series ${toSafeClass(d.key)}`);

    series.append("path")
        .attr("class", "line")
        .attr("fill", "none")
        .attr("stroke", d => color(d.key))
        .attr("stroke-width", 2.5)
        .attr("d", d => lineGenerator(y)(d.values))
        .on("mouseover", function(event, d) {
            if (!focusedKey || focusedKey === d.key) {
                d3.select(this).attr("stroke-width", 4.5);
            }
        })
        .on("mouseout", function(event, d) {
            d3.select(this).attr("stroke-width", focusedKey === d.key ? 4 : 2.5);
        });

    // Draw data point dots (Hover shows detailed figures)
    series.selectAll("circle")
        .data(d => d.values)
        .join("circle")
        .attr("cx", d => x(d["Calendar year"]))
        .attr("cy", d => y(d["Sum(Hospitalisations)"]))
        .attr("r", 4)
        .attr("fill", d => color(d["Road user"]))
        .style("cursor", "pointer")
        .on("mouseover", function(event, d) {
            d3.select(this).attr("r", 6.5);
            tooltip.style("opacity", 1)
                   .html(`
                       <div style="margin-bottom: 4px; color: #ffd166;"><strong>${d["Road user"]}</strong></div>
                       <div>📅 Year: <b>${d["Calendar year"]}</b></div>
                       <div>🏥 ${d["Metric"] || "Hospitalisations"}: <b>${d["Sum(Hospitalisations)"].toLocaleString()}</b></div>
                   `);
        })
        .on("mousemove", function(event) {
            tooltip.style("left", (event.pageX + 12) + "px")
                   .style("top", (event.pageY - 28) + "px");
        })
        .on("mouseout", function() {
            d3.select(this).attr("r", 4);
            tooltip.style("opacity", 0);
        });

    let focusedKey = null;

    function focusGroup(selectedKey) {
        focusedKey = selectedKey;

        svg.selectAll(".legend")
           .transition().duration(300)
           .style("opacity", d => d.key === selectedKey ? 1 : 0.35);

        svg.selectAll(".legend text")
           .style("font-weight", d => d.key === selectedKey ? "bold" : "normal");

        svg.selectAll(".series")
           .transition().duration(300)
           .style("opacity", d => d.key === selectedKey ? 1 : 0.1);

        svg.selectAll(".line").attr("stroke-width", 2.5);
        svg.selectAll(`.${toSafeClass(selectedKey)} .line`).attr("stroke-width", 4);

        const targetGroup = data.find(d => d.key === selectedKey);
        if (!targetGroup) return;

        const valMin = d3.min(targetGroup.values, d => d["Sum(Hospitalisations)"]);
        const valMax = d3.max(targetGroup.values, d => d["Sum(Hospitalisations)"]);
        
        const padding = (valMax - valMin) * 0.2 || valMax * 0.2;
        const newYMin = Math.max(0, valMin - padding);
        const newYMax = valMax + padding;

        y.domain([newYMin, newYMax]);

        yAxisGroup.transition().duration(500).call(d3.axisLeft(y));
        updateGrid(y);

        svg.selectAll(".series path.line")
           .transition().duration(500)
           .attr("d", d => lineGenerator(y)(d.values));

        svg.selectAll(".series").each(function() {
            d3.select(this).selectAll("circle")
              .transition().duration(500)
              .attr("cy", v => y(v["Sum(Hospitalisations)"]));
        });
    }

    function resetFocus() {
        focusedKey = null;

        svg.selectAll(".legend")
           .transition().duration(300)
           .style("opacity", 1);

        svg.selectAll(".legend text")
           .style("font-weight", "normal");

        svg.selectAll(".series")
           .transition().duration(300)
           .style("opacity", 1);

        svg.selectAll(".line").attr("stroke-width", 2.5);

        y.domain([0, yGlobalMax]);

        yAxisGroup.transition().duration(500).call(d3.axisLeft(y));
        updateGrid(y);

        svg.selectAll(".series path.line")
           .transition().duration(500)
           .attr("d", d => lineGenerator(y)(d.values));

        svg.selectAll(".series").each(function() {
            d3.select(this).selectAll("circle")
              .transition().duration(500)
              .attr("cy", v => y(v["Sum(Hospitalisations)"]));
        });
    }

    // 3. Legend with interactive tooltip guidance on hover
    const legend = svg.selectAll(".legend")
        .data(data)
        .join("g")
        .attr("class", "legend")
        .attr("transform", (d, i) => `translate(${width + 20}, ${i * 24 + 5})`)
        .style("cursor", "pointer")
        .on("mouseover", function(event, d) {
            const isSelected = focusedKey === d.key;
            const hintText = isSelected 
                ? "🔄 Currently focused — <b>Click again</b> to reset view" 
                : "🔍 <b>Click</b> to focus & auto-scale Y-axis for this group";

            tooltip.style("opacity", 1)
                   .html(`<strong>${d.key}</strong><br/><span style="color: #a8dadc; font-size: 12px;">${hintText}</span>`);
        })
        .on("mousemove", function(event) {
            tooltip.style("left", (event.pageX + 12) + "px")
                   .style("top", (event.pageY - 28) + "px");
        })
        .on("mouseout", function() {
            tooltip.style("opacity", 0);
        })
        .on("click", function(event, d) {
            if (focusedKey === d.key) {
                resetFocus();
                tooltip.html(`<strong>${d.key}</strong><br/><span style="color: #a8dadc; font-size: 12px;">🔍 <b>Click</b> to focus & auto-scale Y-axis for this group</span>`);
            } else {
                focusGroup(d.key);
                tooltip.html(`<strong>${d.key}</strong><br/><span style="color: #a8dadc; font-size: 12px;">🔄 Currently focused — <b>Click again</b> to reset view</span>`);
            }
        });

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
}