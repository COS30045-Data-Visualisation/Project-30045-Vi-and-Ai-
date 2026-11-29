// Shared layout and helpers used by all charts.
// Everything is done in JS/SVG: no CSS file or HTML changes needed.

/* ---------- Layout ---------- */
export const MAX_WIDTH = 1000;

// Real width of the chart container (clamped). Charts are drawn at this width,
// so 14px text stays 14px on phones instead of shrinking with the viewBox (slides 17-20).
export const containerWidth = selector => {
    const node = document.querySelector(selector);
    const w = node ? Math.round(node.clientWidth) : 0;
    return Math.max(300, Math.min(w || MAX_WIDTH, MAX_WIDTH));
};

// 0 when the user asks for reduced motion.
export const motionDuration = (ms = 400) =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;

// categories: x labels (to decide if they need rotating). legendCount: legend rows.
// On wide screens the legend sits on the right; on narrow screens it goes under the chart.
export function getDims(selector, { categories = [], legendCount = 0 } = {}) {
    const W = containerWidth(selector);
    const narrow = W < 700;
    const margin = { top: 36, right: narrow ? 16 : 220, bottom: 60, left: narrow ? 74 : 84 };
    const width = W - margin.left - margin.right;

    const maxLen = d3.max(categories, c => String(c).length) || 0;
    const rotate = categories.length > 0 && maxLen * 7.5 > (width / categories.length) * 0.85;
    if (rotate) margin.bottom = Math.min(170, Math.ceil(maxLen * 7.5 * 0.58) + 60);

    const axisBottom = margin.bottom;                       // space for ticks + x label
    if (narrow) margin.bottom += legendCount * 22 + 12;     // legend under the chart
    const height = narrow ? 340 : 440;

    return {
        W, H: margin.top + height + margin.bottom, margin, width, height, narrow, rotate,
        xLabelY: height + axisBottom - 10,
        legendPos: i => (narrow ? [0, height + axisBottom + 6 + i * 22] : [width + 20, i * 22 + 10])
    };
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
// One tooltip shared by every chart. aria-hidden: screen readers use the aria-label of the mark instead.
export const tooltip = d3.select("body").append("div")
    .attr("aria-hidden", "true")
    .style("position", "absolute")
    .style("background", "rgba(0,0,0,0.9)")
    .style("color", "#fff")
    .style("padding", "8px 12px")
    .style("border-radius", "6px")
    .style("font-size", "14px")
    .style("pointer-events", "none") // don't block hover on the chart
    .style("opacity", 0);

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

// Focus outline drawn with SVG attributes (works for click AND keyboard focus, no CSS needed)
function showFocusRing(el) {
    el.dataset.stroke = el.getAttribute("stroke") || "";
    el.dataset.strokeWidth = el.getAttribute("stroke-width") || "";
    el.setAttribute("stroke", "#000");
    el.setAttribute("stroke-width", 3.5);
}
function hideFocusRing(el) {
    if (el.dataset.stroke === undefined) return;
    el.setAttribute("stroke", el.dataset.stroke);
    el.setAttribute("stroke-width", el.dataset.strokeWidth);
    delete el.dataset.stroke; delete el.dataset.strokeWidth;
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
            showFocusRing(e.target);
            showAtElement(e.target, d);
        })
        .on("blur", (e) => {
            if (focusedEl === e.target) focusedEl = null;
            hideFocusRing(e.target);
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
// Replace any old SVG in the container and return the inner <g> to draw in.
export function createBaseSvg(selector, dims, description) {
    d3.select(selector).selectAll("svg").remove();
    return d3.select(selector).append("svg")
        .attr("role", "group")
        .attr("aria-label", description)
        .attr("viewBox", `0 0 ${dims.W} ${dims.H}`)
        .attr("preserveAspectRatio", "xMidYMid meet")
        .style("width", "100%").style("max-width", `${dims.W}px`).style("height", "auto")
        .append("g")
        .attr("transform", `translate(${dims.margin.left},${dims.margin.top})`);
}

// Update the description read out for the whole chart (the summary changes with the filters).
export function setDescription(g, text) {
    d3.select(g.node().ownerSVGElement).attr("aria-label", text);
}

// Axis label; pass a transform (e.g. "rotate(-90)") for the y axis.
export function addAxisLabel(svg, text, x, y, transform) {
    svg.append("text")
        .attr("x", x).attr("y", y).attr("transform", transform)
        .attr("text-anchor", "middle")
        .attr("font-size", 14).attr("font-weight", "bold")
        .text(text);
}

// Legend drawn inside the SVG. items: [{ label, draw(g) }] (draw puts the swatch in g).
export function addLegend(svg, dims, items) {
    items.forEach((item, i) => {
        const [x, y] = dims.legendPos(i);
        const g = svg.append("g").attr("class", "legend").attr("aria-hidden", "true")
            .attr("transform", `translate(${x},${y})`);
        item.draw(g);
        g.append("text").attr("x", 28).attr("y", 13).attr("font-size", 14).text(item.label);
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

    // Axes and grid are decoration for screen readers: the marks carry the data.
    const xAxis = svg.append("g").attr("transform", `translate(0,${dims.height})`).attr("aria-hidden", "true");
    const yAxis = svg.append("g").attr("aria-hidden", "true");
    const grid = svg.append("g").attr("aria-hidden", "true")
        .attr("stroke-dasharray", "3,3").attr("opacity", 0.25);

    // d3.axis sets font-size=10 the first time it runs, so set ours after each call.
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