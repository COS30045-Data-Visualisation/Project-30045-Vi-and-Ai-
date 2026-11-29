// Shared layout and helpers used by all charts.
// Accessibility notes (COS30045 W8): see comments marked with the WCAG / Chartability idea they cover.

/* ---------- Styles (injected once, so no extra <link> is needed) ---------- */
// Classes instead of inline .style() so a user's own stylesheet can override them (slide 51).
const STYLE_ID = "chart-a11y-styles";
const CSS = `
.chart-svg { display: block; max-width: 100%; height: auto; }
.chart-tooltip { position: absolute; background: rgba(0,0,0,0.9); color: #fff; padding: 8px 12px;
  border-radius: 6px; font-size: 14px; pointer-events: none; opacity: 0; z-index: 10; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden;
  clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.chart-instructions { font-size: 1rem; margin: 0 0 8px; padding: 10px 14px; max-width: 60ch;
  background: #eef3f4; border-left: 4px solid #2A7B88; border-radius: 4px; }
.chart-legend { list-style: none; display: flex; flex-wrap: wrap; gap: 8px 20px; margin: 0 0 8px;
  padding: 0; font-size: 1rem; }
.chart-legend li { display: inline-flex; align-items: center; gap: 8px; }
.chart-filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin: 0 0 12px; }
.chart-select-label { display: inline-flex; align-items: center; gap: 8px; font-size: 1rem; }
.chart-select { font-size: 1rem; padding: 4px 8px; }
.chart-table-wrap { margin: 8px 0 24px; }
.chart-table-wrap summary { cursor: pointer; font-size: 1rem; padding: 4px 0; }
.chart-table-scroll { overflow: auto; max-height: 360px; }
.chart-table { border-collapse: collapse; font-size: 1rem; min-width: 320px; }
.chart-table caption { text-align: left; font-weight: bold; padding: 4px 0; }
.chart-table th, .chart-table td { border: 1px solid #767676; padding: 6px 10px; text-align: left; }
.chart-table td.num { text-align: right; }
.chart-mark:focus { outline: 3px solid #000; outline-offset: 2px; stroke: #000; stroke-width: 3px; }
.chart-select:focus-visible, .chart-table-wrap summary:focus-visible, .chart-table-scroll:focus-visible
  { outline: 3px solid #000; outline-offset: 2px; }
`;
if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
}

/* ---------- Layout ---------- */
export const MAX_WIDTH = 1000;

// Width of the container, clamped. The chart is drawn at this real pixel width,
// so 14px text stays 14px on phones (slides 17-20) instead of shrinking with the viewBox.
export const containerWidth = selector => {
    const node = document.querySelector(selector);
    const w = node ? Math.round(node.clientWidth) : 0;
    return Math.max(300, Math.min(w || MAX_WIDTH, MAX_WIDTH));
};

// 0 when the user asks for reduced motion.
export const motionDuration = (ms = 400) =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;

// categories (optional): x labels, used to decide if tick labels need rotating.
export function getDims(selector, { categories = [] } = {}) {
    const W = containerWidth(selector);
    const narrow = W < 600;
    const margin = { top: 36, right: narrow ? 16 : 30, bottom: 60, left: narrow ? 74 : 84 };
    const width = W - margin.left - margin.right;
    const maxLen = d3.max(categories, c => String(c).length) || 0;
    const rotate = categories.length > 0 && maxLen * 7.5 > (width / categories.length) * 0.85;
    if (rotate) margin.bottom = Math.min(170, Math.ceil(maxLen * 7.5 * 0.58) + 60);
    const H = (narrow ? 420 : 500) + (margin.bottom - 60);
    return { W, H, margin, width, height: H - margin.top - margin.bottom, narrow, rotate };
}

// Call redraw() (debounced) when the container width changes.
export function redrawOnResize(selector, redraw) {
    const node = document.querySelector(selector);
    if (!node || !("ResizeObserver" in window)) return;
    let last = containerWidth(selector), timer;
    new ResizeObserver(() => {
        const w = containerWidth(selector);
        if (w === last) return;
        last = w;
        clearTimeout(timer);
        timer = setTimeout(redraw, 150);
    }).observe(node);
}

/* ---------- Tooltip + keyboard ---------- */
// One tooltip shared by every chart. aria-hidden: screen readers get the aria-label of the mark instead.
export const tooltip = d3.select("body").append("div")
    .attr("class", "chart-tooltip")
    .attr("aria-hidden", "true");

// Keyboard-focus state shared by all charts (there is only one tooltip).
let focusedEl = null;     // mark that currently has keyboard/click focus
let focusedD = null;      // its data
let dismissed = false;    // true after Esc, until the user hovers or focuses something new

// Roving tabindex: the chart has ONE tab stop; arrow keys move between marks (slides 43, 49).
function setTabStop(el) {
    el.ownerSVGElement.querySelectorAll(".chart-mark").forEach(m => m.setAttribute("tabindex", "-1"));
    el.setAttribute("tabindex", "0");
}

// Make sure there is always one tab stop after marks were added or removed.
export function ensureTabStop(g) {
    const marks = [...g.node().ownerSVGElement.querySelectorAll(".chart-mark")];
    if (marks.length && !marks.some(m => m.getAttribute("tabindex") === "0")) {
        marks[0].setAttribute("tabindex", "0");
    }
}

function onArrowKey(e) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    const marks = [...e.currentTarget.ownerSVGElement.querySelectorAll(".chart-mark")];
    const i = marks.indexOf(e.currentTarget);
    let next;
    if (e.key in step) next = marks[i + step[e.key]];
    else if (e.key === "Home") next = marks[0];
    else if (e.key === "End") next = marks[marks.length - 1];
    else return;
    e.preventDefault();
    if (next) next.focus();
}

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

    sel.classed("chart-mark", true)
        .attr("tabindex", -1)                             // becomes 0 for the current mark (roving tabindex)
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
            setTabStop(e.target);
            showAtElement(e.target, d);
        })
        .on("blur", (e) => {
            if (focusedEl === e.target) focusedEl = null;
            hide();
        })
        .on("keydown", onArrowKey);
}

// 1.4.13: Esc hides the tooltip but keeps focus on the mark
document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
        dismissed = true;
        tooltip.style("opacity", 0);
    }
});

/* ---------- SVG building blocks ---------- */
// Replace the old SVG (and our legend / instructions) in the container; return the inner <g> to draw in.
export function createBaseSvg(selector, dims, { description, instructions } = {}) {
    const container = d3.select(selector);
    container.selectAll("svg, .chart-ui").remove();
    // Interaction cue (Chartability: "no interaction cues or instructions")
    if (instructions) container.append("p").attr("class", "chart-instructions chart-ui").text(instructions);
    return container.append("svg")
        .attr("class", "chart-svg")
        .attr("role", "group")
        .attr("aria-label", description)
        .attr("viewBox", `0 0 ${dims.W} ${dims.H}`)
        .attr("width", dims.W).attr("height", dims.H)
        .append("g")
        .attr("transform", `translate(${dims.margin.left},${dims.margin.top})`);
}

// Update the text description read out for the whole chart.
export function setDescription(g, text) {
    d3.select(g.node().ownerSVGElement).attr("aria-label", text);
}

// Axis label; pass a transform (e.g. "rotate(-90)") for the y axis.
// Presentation attributes (not inline style) so user stylesheets can override them.
export function addAxisLabel(svg, text, x, y, transform) {
    svg.append("text")
        .attr("x", x).attr("y", y).attr("transform", transform)
        .attr("text-anchor", "middle")
        .attr("font-size", 14).attr("font-weight", "bold")
        .text(text);
}

// HTML legend (a real <ul>, slide 31). items: [{ label, draw(svgSelection) }]
export function addLegend(selector, items) {
    const ul = d3.select(selector).insert("ul", "svg")
        .attr("class", "chart-legend chart-ui")
        .attr("aria-label", "Legend");
    items.forEach(item => {
        const li = ul.append("li");
        const sw = li.append("svg").attr("width", 22).attr("height", 18).attr("viewBox", "0 0 22 18")
            .attr("aria-hidden", "true").attr("focusable", "false");
        item.draw(sw);
        li.append("span").text(item.label);
    });
}

// Double encoding (slide 26): each series gets a colour AND a pattern.
const PATTERNS = [
    // diagonal stripes
    (p, c) => {
        p.append("rect").attr("width", 8).attr("height", 8).attr("fill", c);
        p.append("path").attr("d", "M-2,2 l4,-4 M0,8 l8,-8 M6,10 l4,-4")
            .attr("stroke", "#fff").attr("stroke-width", 2).attr("stroke-opacity", 0.6);
    },
    // dots
    (p, c) => {
        p.append("rect").attr("width", 8).attr("height", 8).attr("fill", c);
        p.append("circle").attr("cx", 4).attr("cy", 4).attr("r", 1.9)
            .attr("fill", "#fff").attr("fill-opacity", 0.7);
    },
    // crosshatch
    (p, c) => {
        p.append("rect").attr("width", 8).attr("height", 8).attr("fill", c);
        p.append("path").attr("d", "M0,4 h8 M4,0 v8")
            .attr("stroke", "#fff").attr("stroke-width", 1.5).attr("stroke-opacity", 0.6);
    }
];

// Adds <pattern> definitions to the chart's SVG. Returns fill(name) -> "url(#...)".
export function addPatterns(g, prefix, names, colors) {
    const defs = d3.select(g.node().ownerSVGElement).append("defs");
    names.forEach((name, i) => {
        const p = defs.append("pattern").attr("id", `${prefix}-${i}`)
            .attr("width", 8).attr("height", 8).attr("patternUnits", "userSpaceOnUse");
        PATTERNS[i % PATTERNS.length](p, colors[i % colors.length]);
    });
    return { fill: name => `url(#${prefix}-${names.indexOf(name)})` };
}

// Draw the axes and grid. Returns updateX() and updateY(t).
// xFmt / xTicks: optional x tick format and count. rotate: tilt x tick labels.
export function setupGridAndAxes(svg, x, y, dims, { xFmt, xTicks, rotate = false } = {}) {
    const makeXAxis = () => {
        const a = d3.axisBottom(x);
        if (xFmt) a.tickFormat(xFmt);
        if (xTicks) a.ticks(xTicks);
        return a;
    };

    // Axis, tick text and grid are decoration for screen readers: the marks carry the data.
    const xAxis = svg.append("g").attr("class", "x-axis")
        .attr("transform", `translate(0,${dims.height})`).attr("aria-hidden", "true");
    const yAxis = svg.append("g").attr("class", "y-axis").attr("aria-hidden", "true");
    const grid = svg.append("g").attr("class", "grid").attr("aria-hidden", "true")
        .attr("stroke-dasharray", "3,3").attr("opacity", 0.25);

    // d3.axis sets font-size=10 the first time it is called, so set ours after each call.
    const updateX = () => {
        xAxis.call(makeXAxis()).attr("font-size", 14);
        if (rotate) {
            xAxis.selectAll("text")
                .attr("transform", "rotate(-35)")
                .attr("text-anchor", "end")
                .attr("dx", "-0.4em").attr("dy", "0.3em");
        }
    };

    const updateY = t => {
        const run = (g, axis) => (t ? g.transition(t) : g).call(axis);
        run(yAxis, d3.axisLeft(y).ticks(6).tickFormat(d3.format(",")));
        run(grid, d3.axisLeft(y).ticks(6).tickSize(-dims.width).tickFormat(""));
        yAxis.attr("font-size", 14);
    };

    updateX();
    updateY();
    return { updateX, updateY };
}

/* ---------- Data table (Chartability: "No table"; slide 7: access to underlying data) ---------- */
// Creates a collapsible table right after the chart container. Returns { update(rows) }.
// rows: array of arrays of strings. numericCols: column indexes to right-align.
export function createDataTable(selector, { caption, headers, numericCols = [] }) {
    const container = document.querySelector(selector);
    const id = `table-${selector.replace(/[^a-z0-9]/gi, "-")}`;
    document.getElementById(id)?.remove();

    const details = d3.create("details").attr("class", "chart-table-wrap").attr("id", id);
    details.append("summary").text("View this chart’s data as a table");
    const scroll = details.append("div").attr("class", "chart-table-scroll")
        .attr("tabindex", 0).attr("role", "region").attr("aria-label", `${caption} (table)`);
    const table = scroll.append("table").attr("class", "chart-table");
    table.append("caption").text(caption);
    table.append("thead").append("tr").selectAll("th").data(headers).join("th")
        .attr("scope", "col").text(h => h);
    const tbody = table.append("tbody");
    if (container) container.after(details.node());

    return {
        update(rows) {
            tbody.selectAll("tr").data(rows).join("tr")
                .selectAll("td").data(r => r).join("td")
                .attr("class", (v, i) => (numericCols.includes(i) ? "num" : null))
                .text(v => v);
        }
    };
}
