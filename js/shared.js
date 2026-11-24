// Shared layout and helpers used by all charts.

const margin = { top: 30, right: 220, bottom: 50, left: 70 }; // right side holds the legend
export const width = 1000 - margin.left - margin.right;       // inner plot size
export const height = 550 - margin.top - margin.bottom;

export const customColors = [
    "#2563EB", "#C23B35", "#14804A", "#7C3AED", "#A65300", "#0F766E",
    "#AD3A7C", "#8A6A00", "#526B2D", "#1D6A8A", "#7A4E2D", "#4F46A5"
];

// One tooltip shared by every chart.
export const tooltip = d3.select("body").append("div")
    .style("position", "absolute")
    .style("background", "rgba(0,0,0,0.85)")
    .style("color", "#fff")
    .style("padding", "8px 12px")
    .style("border-radius", "6px")
    .style("font-size", "13px")
    .style("pointer-events", "none") // don't block hover on the chart
    .style("opacity", 0);

// Keyboard-focus state shared by all charts (there is only one tooltip).
let focusedEl = null;     // mark that currently has keyboard/click focus
let focusedD = null;      // its data
let dismissed = false;    // true after Esc, until the user hovers or focuses something new

// Show a tooltip on hover AND keyboard focus; fmt(d) returns the tooltip HTML.
// label(d) returns plain text that screen readers announce when the element is focused.
export function attachTooltip(sel, fmt, label) {
    const show = d => tooltip.style("opacity", 1).html(fmt(d));
    const hide = () => tooltip.style("opacity", 0);

    // No mouse position on focus, so anchor the tooltip next to the element
    const showAtElement = (el, d) => {
        show(d);
        const b = el.getBoundingClientRect();
        tooltip.style("left", `${b.right + window.scrollX + 8}px`)
               .style("top", `${b.top + window.scrollY}px`);
    };

    // True while a mark still has focus and the user has not pressed Esc
    const hasLiveFocus = () =>
        focusedEl && focusedEl.isConnected && document.activeElement === focusedEl && !dismissed;

    sel.attr("tabindex", 0)
        .attr("role", "img")                              // 1.1.1: expose each mark as an image with a text name
        .attr("aria-label", label ? d => label(d) : null) // read the value when focused
        .on("mouseover", (e, d) => { dismissed = false; show(d); })
        .on("mousemove", e => tooltip.style("left", `${e.pageX + 12}px`).style("top", `${e.pageY - 28}px`))
        .on("mouseout", () => {
            // Leaving with the mouse must not hide the tooltip of a mark that is still focused
            if (hasLiveFocus()) showAtElement(focusedEl, focusedD);
            else hide();
        })
        .on("focus", (e, d) => {
            focusedEl = e.target; focusedD = d; dismissed = false;
            showAtElement(e.target, d);
        })
        .on("blur", (e) => {
            if (focusedEl === e.target) focusedEl = null;
            hide();
        });
}

// 1.4.13: Esc hides the tooltip but keeps focus on the mark
document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
        dismissed = true;
        tooltip.style("opacity", 0);
    }
});

// Replace any old SVG in the container and return the inner <g> to draw in.
// Uses a viewBox so the chart scales down on small screens instead of scrolling sideways (1.4.10 Reflow).
export function createBaseSvg(selector) {
    d3.select(selector).selectAll("svg").remove();
    const W = width + margin.left + margin.right;
    const H = height + margin.top + margin.bottom;
    return d3.select(selector).append("svg")
        .attr("viewBox", `0 0 ${W} ${H}`)
        .attr("preserveAspectRatio", "xMidYMid meet")
        .style("width", "100%").style("max-width", `${W}px`).style("height", "auto")
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);
}

// Axis label; pass a transform (e.g. "rotate(-90)") for the y axis.
export function addAxisLabel(svg, text, x, y, transform) {
    svg.append("text")
        .attr("x", x).attr("y", y).attr("transform", transform)
        .attr("text-anchor", "middle")
        .style("font-size", "13px").style("font-weight", "bold")
        .text(text);
}

// One legend entry: colour square + label.
export function addLegendItem(g, color, label) {
    g.append("rect").attr("width", 14).attr("height", 14).attr("rx", 3).attr("fill", color);
    g.append("text").attr("x", 20).attr("y", 11).style("font-size", "12.5px").text(label);
}

// Draw the axes and grid. Returns xAxis and updateY(t) to redraw the y axis + grid
// after the y scale changes (pass a transition t to animate).
export function setupGridAndAxes(svg, x, y, xFmt) {
    const xAxis = svg.append("g")
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x).tickFormat(xFmt));

    const yAxis = svg.append("g");
    const grid = svg.append("g").style("stroke-dasharray", "3,3").style("opacity", 0.15);

    const updateY = t => {
        const run = (g, axis) => (t ? g.transition(t) : g).call(axis);
        run(yAxis, d3.axisLeft(y).ticks(6).tickFormat(d3.format(",")));
        run(grid, d3.axisLeft(y).ticks(6).tickSize(-width).tickFormat(""));
    };
    updateY();

    return { xAxis, updateY };
}
