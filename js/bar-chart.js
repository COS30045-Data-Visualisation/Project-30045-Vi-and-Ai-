import {
    getDims, attachTooltip, createBaseSvg, addAxisLabel, setupGridAndAxes, addLegend,
    addPatterns, ensureTabStop, setDescription, createDataTable, motionDuration, redrawOnResize
} from './shared.js';

const DEFAULT_COLORS = ['#2A7B88', '#B84A39'];
const num = v => v.toLocaleString();

/**
 * Grouped bar chart.
 * data: [{ category, series, value }]  (category = x group, series = bar in group)
 * Returns { setFilter(key, value) -> number of bars shown, getSummary() }.
 * key is "series" or "category" (null value = show all).
 */
export function renderBarChart(selector, data, { xLabel = "Category", yLabel = "Value", colors = DEFAULT_COLORS, description = "" } = {}) {
    const categories = [...new Set(data.map(d => d.category))];
    const allSeries = [...new Set(data.map(d => d.series))];
    // Sort so DOM order = visual order (left to right), which makes arrow-key navigation logical
    const sorted = [...data].sort((a, b) =>
        categories.indexOf(a.category) - categories.indexOf(b.category) ||
        allSeries.indexOf(a.series) - allSeries.indexOf(b.series));

    const prefix = `pat-${selector.replace(/[^a-z0-9]/gi, "-")}`;
    const filters = { series: null, category: null };
    const key = d => `${d.category}-${d.series}`;
    const filtered = () => sorted.filter(d =>
        (!filters.series || d.series === filters.series) &&
        (!filters.category || d.category === filters.category));

    // Underlying data as a table (updates with the filters)
    const table = createDataTable(selector, {
        caption: `${yLabel} by ${xLabel.toLowerCase()} and status`,
        headers: [xLabel, "Status", yLabel],
        numericCols: [2]
    });

    // Plain-language summary of what is currently shown (the "main conclusions", slide 7)
    function summarise(rows) {
        if (!rows.length) return "No data to show.";
        return [...d3.group(rows, d => d.series)].map(([s, v]) => {
            if (v.length === 1) return `${s}: ${num(v[0].value)} ${yLabel.toLowerCase()} for ${v[0].category}.`;
            const top = d3.greatest(v, d => d.value);
            const low = d3.least(v, d => d.value);
            return `${s}: ${num(d3.sum(v, d => d.value))} ${yLabel.toLowerCase()} in total. ` +
                `Highest for ${top.category} (${num(top.value)}), lowest for ${low.category} (${num(low.value)}).`;
        }).join(" ");
    }

    // Draws the SVG scaffold at the current container width; returns { render }
    function build() {
        const dims = getDims(selector, { categories });
        const { width, height, margin } = dims;
        const svg = createBaseSvg(selector, dims, {
            description,
            instructions: "Hover over a bar to see its value. With a keyboard, press Tab to reach the chart, " +
                "then use the arrow keys to move between bars. Press Esc to hide the tooltip."
        });

        const x0 = d3.scaleBand().range([0, width]).padding(0.2); // category groups
        const x1 = d3.scaleBand().padding(0.08);                  // bars inside a group
        const y = d3.scaleLinear().range([height, 0]);

        const axes = setupGridAndAxes(svg, x0, y, dims, { rotate: dims.rotate });
        const barLayer = svg.append("g");
        const labelLayer = svg.append("g").attr("aria-hidden", "true");

        addAxisLabel(svg, xLabel, width / 2, height + margin.bottom - 10);
        addAxisLabel(svg, yLabel, -height / 2, -(margin.left - 16), "rotate(-90)");

        // Colour + pattern (double encoding); legend is a real HTML list
        const { fill } = addPatterns(svg, prefix, allSeries, colors);
        addLegend(selector, allSeries.map(name => ({
            label: name,
            draw: sw => sw.append("rect").attr("width", 18).attr("height", 18).attr("y", 0).attr("rx", 3)
                .attr("fill", fill(name)).attr("stroke", "#000").attr("stroke-opacity", 0.4)
        })));

        const xPos = d => x0(d.category) + x1(d.series);

        function render(dur) {
            const shown = filtered();

            // Update scales
            x0.domain([...new Set(shown.map(d => d.category))]);
            x1.domain([...new Set(shown.map(d => d.series))]).range([0, x0.bandwidth()]);
            y.domain([0, (d3.max(shown, d => d.value) || 1)]).nice();

            const t = d3.transition().duration(dur);
            axes.updateX();
            axes.updateY(t);

            // Bars: new ones start flat and grow, removed ones shrink away
            const bars = barLayer.selectAll("rect")
                .data(shown, key)
                .join(
                    enter => {
                        const rect = enter.append("rect")
                            .attr("x", xPos).attr("width", x1.bandwidth())
                            .attr("y", height).attr("height", 0)
                            .attr("fill", d => fill(d.series))
                            .attr("stroke", "#fff").attr("stroke-width", 1.5);
                        attachTooltip(rect,
                            d => `<strong>${d.category}</strong><br/><strong>${d.series}:</strong> <b>${num(d.value)}</b>`,
                            d => `${d.category}, ${d.series}: ${num(d.value)}`);
                        return rect;
                    },
                    update => update,
                    exit => exit
                        // leaving bars must not stay in the keyboard / screen reader flow
                        .classed("chart-mark", false).attr("tabindex", null).attr("aria-hidden", "true")
                        .attr("pointer-events", "none")
                        .transition(t).attr("y", height).attr("height", 0).remove()
                );
            bars.order(); // DOM order = visual order
            bars.transition(t)
                .attr("x", xPos).attr("width", x1.bandwidth())
                .attr("y", d => y(d.value)).attr("height", d => height - y(d.value));

            // Value labels above bars. Hidden when bars are too narrow (values are still in tooltip + table).
            const labelData = x1.bandwidth() >= 44 ? shown : [];
            labelLayer.selectAll("text")
                .data(labelData, key)
                .join(
                    enter => enter.append("text")
                        .attr("text-anchor", "middle")
                        .attr("x", d => xPos(d) + x1.bandwidth() / 2)
                        .attr("y", height)
                        .attr("opacity", 0)
                        .attr("font-size", 14).attr("font-weight", 700)
                        .attr("pointer-events", "none")
                        .text(d => d3.format(",")(d.value)),
                    update => update,
                    exit => exit.transition(t).attr("y", height).attr("opacity", 0).remove()
                )
                .transition(t)
                .attr("x", d => xPos(d) + x1.bandwidth() / 2)
                .attr("y", d => y(d.value) - 7)
                .attr("opacity", 1)
                .text(d => d3.format(",")(d.value));

            ensureTabStop(svg);
            setDescription(svg, [description, summarise(shown)].filter(Boolean).join(" "));
            table.update(shown.map(d => [d.category, d.series, num(d.value)]));
            return shown;
        }

        return { render };
    }

    let current = build();
    current.render(motionDuration());

    // Redraw at the new width when the container is resized (keeps text readable on small screens)
    redrawOnResize(selector, () => { current = build(); current.render(0); });

    return {
        // Returns how many bars are now shown (used for the screen reader announcement)
        setFilter: (k, value) => { filters[k] = value; return current.render(motionDuration()).length; },
        getSummary: () => summarise(filtered())
    };
}
