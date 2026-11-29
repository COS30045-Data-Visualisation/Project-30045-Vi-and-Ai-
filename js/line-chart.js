import {
    getDims, attachTooltip, createBaseSvg, addAxisLabel, setupGridAndAxes, addLegend,
    ensureTabStop, setDescription, createDataTable, motionDuration, redrawOnResize
} from './shared.js';

const DEFAULT_COLORS = ['#2A7B88', '#B84A39'];
const SYMBOLS = [d3.symbolCircle, d3.symbolSquare, d3.symbolDiamond, d3.symbolTriangle];
const BREAK_YEARS = [2012.5, 2017.5];   // gaps between 2012|2013 and 2017|2018
const BREAK_COLOR = '#444';             // about 9:1 on white (the old orange was about 2.3:1)
const num = v => v.toLocaleString();

/**
 * Multi-series line chart. data: [{ series, x, y }]
 * Each series gets a colour AND a marker shape (double encoding). symbolIndex picks the first shape,
 * so two single-series charts can still use different shapes.
 * Returns { setFilter('series', value) -> number of points shown, getSummary() } (null value = show all).
 */
export function renderLineChart(selector, data, {
    xLabel = "Calendar year", yLabel = "Total Hospitalisations",
    colors = DEFAULT_COLORS, description = "", symbolIndex = 0
} = {}) {
    // One entry per series, sorted by x so lines draw left to right
    const groups = Array.from(d3.group(data, d => d.series), ([key, values]) => ({
        key,
        values: values.sort((a, b) => a.x - b.x)
    }));
    const color = d3.scaleOrdinal(groups.map(g => g.key), colors);
    const symbolPath = key => d3.symbol()
        .type(SYMBOLS[(symbolIndex + groups.findIndex(g => g.key === key)) % SYMBOLS.length])
        .size(110)();

    const xDomain = d3.extent(data, d => d.x);
    const breaks = BREAK_YEARS.filter(year => year >= xDomain[0] && year <= xDomain[1]);

    let selected = null; // series shown (null = all)
    const currentGroups = () => (selected ? groups.filter(g => g.key === selected) : groups);

    const table = createDataTable(selector, {
        caption: `${yLabel} by ${xLabel.toLowerCase()}`,
        headers: [xLabel, "Status", yLabel],
        numericCols: [2]
    });

    // Plain-language summary of the trend (the "main conclusions", slide 7)
    function summarise(shownGroups) {
        if (!shownGroups.length) return "No data to show.";
        return shownGroups.map(g => {
            const first = g.values[0], last = g.values[g.values.length - 1];
            const peak = d3.greatest(g.values, v => v.y);
            const change = first.y ? Math.round(((last.y - first.y) / first.y) * 100) : null;
            const trend = change === null ? "" : ` a ${Math.abs(change)}% ${change >= 0 ? "increase" : "decrease"},`;
            return `${g.key}: ${num(first.y)} in ${first.x} and ${num(last.y)} in ${last.x},${trend} ` +
                `with a peak of ${num(peak.y)} in ${peak.x}.`;
        }).join(" ");
    }

    // Draws the SVG scaffold at the current container width; returns { render }
    function build() {
        const dims = getDims(selector);
        const { width, height } = dims;
        const svg = createBaseSvg(selector, dims, {
            description,
            instructions: "Hover over a point to see its value. With a keyboard, press Tab to reach the chart, " +
                "then use the arrow keys to move between points. Press Esc to hide the tooltip."
        });

        const x = d3.scaleLinear().domain(xDomain).range([0, width]);
        const y = d3.scaleLinear().range([height, 0]);
        const span = xDomain[1] - xDomain[0];
        const axes = setupGridAndAxes(svg, x, y, dims, {
            xFmt: d3.format("d"),                                  // "d" = plain years (2020)
            xTicks: dims.narrow ? 5 : Math.max(2, span + 1)
        });

        const line = d3.line()
            .defined(d => d !== null)
            .curve(d3.curveLinear)
            .x(d => x(d.x))
            .y(d => y(d.y));
        const lineValues = values => values.flatMap((point, i) => {
            const previous = values[i - 1];
            const isBreak = previous &&
                ((previous.x === 2012 && point.x === 2013) || (previous.x === 2017 && point.x === 2018));
            return isBreak ? [null, point] : [point];
        });

        // Break lines + a visible label (the meaning used to exist only in the aria-label)
        const breakLayer = svg.append("g").attr("class", "year-breaklines").attr("aria-hidden", "true");
        breakLayer.selectAll("line").data(breaks).join("line")
            .attr("x1", year => x(year)).attr("x2", year => x(year))
            .attr("y1", 0).attr("y2", height)
            .attr("stroke", BREAK_COLOR).attr("stroke-dasharray", "7,3").attr("stroke-width", 2);
        breakLayer.selectAll("text").data(breaks).join("text")
            .attr("x", year => x(year)).attr("y", -10)
            .attr("text-anchor", "middle").attr("font-size", 13)
            .text("Series break");

        addAxisLabel(svg, xLabel, width / 2, height + dims.margin.bottom - 10);
        addAxisLabel(svg, yLabel, -height / 2, -(dims.margin.left - 16), "rotate(-90)");

        // HTML legend: colour + marker shape for each series, plus the break line
        const items = groups.map(g => ({
            label: g.key,
            draw: sw => {
                sw.append("line").attr("x1", 0).attr("x2", 22).attr("y1", 9).attr("y2", 9)
                    .attr("stroke", color(g.key)).attr("stroke-width", 3.5);
                sw.append("path").attr("d", symbolPath(g.key)).attr("transform", "translate(11,9)")
                    .attr("fill", color(g.key)).attr("stroke", "#fff").attr("stroke-width", 1.5);
            }
        }));
        if (breaks.length) {
            items.push({
                label: "Dashed vertical line: break in the data series",
                draw: sw => sw.append("line").attr("x1", 11).attr("x2", 11).attr("y1", 0).attr("y2", 18)
                    .attr("stroke", BREAK_COLOR).attr("stroke-width", 2).attr("stroke-dasharray", "4,2")
            });
        }
        addLegend(selector, items);

        function render(dur) {
            const shown = currentGroups();

            // Rescale y to the visible series (+5% headroom)
            y.domain([0, (d3.max(shown, g => d3.max(g.values, v => v.y)) || 1) * 1.05]);
            const t = d3.transition().duration(dur);
            axes.updateY(t);

            const series = svg.selectAll(".series")
                .data(shown, g => g.key)
                .join(
                    // New series: a line plus a marker for each point
                    enter => {
                        const g = enter.append("g").attr("class", "series");
                        g.append("path").attr("class", "line")
                            .attr("fill", "none")
                            .attr("stroke-width", 3.5)
                            .attr("stroke-linecap", "round")
                            .attr("stroke-linejoin", "round")
                            .attr("stroke", d => color(d.key))
                            .attr("d", d => line(lineValues(d.values)));
                        const dots = g.selectAll("path.dot").data(d => d.values).join("path")
                            .attr("class", "dot")
                            .attr("d", d => symbolPath(d.series))
                            .attr("transform", d => `translate(${x(d.x)},${y(d.y)})`)
                            .attr("fill", d => color(d.series))
                            .attr("stroke", "#fff").attr("stroke-width", 2);
                        attachTooltip(dots,
                            d => `<strong>${d.series}</strong><br/>${xLabel}: <b>${d.x}</b><br/>${yLabel}: <b>${num(d.y)}</b>`,
                            d => `${d.series}, ${xLabel} ${d.x}: ${num(d.y)}`);
                        return g;
                    },
                    update => update,
                    exit => exit.remove()
                );
            series.order();

            // Move existing lines and markers to the new y scale
            series.select("path.line").transition(t).attr("d", g => line(lineValues(g.values)));
            series.selectAll("path.dot").transition(t)
                .attr("transform", d => `translate(${x(d.x)},${y(d.y)})`);

            ensureTabStop(svg);
            setDescription(svg, [description, summarise(shown)].filter(Boolean).join(" "));
            table.update(shown.flatMap(g => g.values.map(v => [String(v.x), v.series, num(v.y)])));
            return shown;
        }

        return { render };
    }

    let current = build();
    current.render(motionDuration());
    redrawOnResize(selector, () => { current = build(); current.render(0); });

    return {
        // Returns how many points are now shown
        setFilter: (key, value) => {
            selected = value;
            return d3.sum(current.render(motionDuration()), g => g.values.length);
        },
        getSummary: () => summarise(currentGroups())
    };
}
