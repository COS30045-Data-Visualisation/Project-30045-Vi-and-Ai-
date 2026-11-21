export const margin = { top: 30, right: 240, bottom: 50, left: 70 };
export const width = 1000 - margin.left - margin.right;
export const height = 550 - margin.top - margin.bottom;

// Saturated palette chosen to meet at least 4.5:1 contrast against white.
export const customColors = [
    "#2563EB", "#C23B35", "#14804A", "#7C3AED", "#A65300", "#0F766E",
    "#AD3A7C", "#8A6A00", "#526B2D", "#1D6A8A", "#7A4E2D", "#4F46A5"
];

// --- SHARED TOOLTIP ---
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

export function attachTooltip(selection, formatHtml) {
    selection
        .on("mouseover.tooltip", (event, d) => tooltip.style("opacity", 1).html(formatHtml(d)))
        .on("mousemove.tooltip", event => {
            tooltip
                .style("left", `${event.pageX + 12}px`)
                .style("top", `${event.pageY - 28}px`);
        })
        .on("mouseout.tooltip", () => tooltip.style("opacity", 0));
}

// --- SHARED SVG & AXES HELPERS ---
export function createBaseSvg(selector, customBottomMargin = margin.bottom, responsive = false) {
    const svgWidth = width + margin.left + margin.right;
    const svgHeight = height + margin.top + customBottomMargin;
    const svg = d3.select(selector).append("svg");

    if (responsive) {
        svg.attr("viewBox", `0 0 ${svgWidth} ${svgHeight}`)
           .style("max-width", `${svgWidth}px`)
           .style("width", "100%");
    } else {
        svg.attr("width", svgWidth)
           .attr("height", svgHeight);
    }

    return svg.append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);
}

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

export function setupGridAndAxes(svg, x, y, xTickFormat = null) {
    const xAxisCall = d3.axisBottom(x);
    if (xTickFormat) xAxisCall.tickFormat(xTickFormat);

    const xAxisGroup = svg.append("g")
        .attr("class", "x-axis")
        .attr("transform", `translate(0, ${height})`)
        .call(xAxisCall);

    const yAxisGroup = svg.append("g").attr("class", "y-axis");
    if (y.domain().length === 2 && y.domain()[1] > 0) {
        yAxisGroup.call(d3.axisLeft(y));
    }

    const gridGroup = svg.append("g")
        .attr("class", "grid")
        .style("stroke-dasharray", "3,3")
        .style("opacity", 0.15);

    const updateGrid = (scaleY, transition = null) => {
        const target = transition ? gridGroup.transition(transition) : gridGroup;
        target.call(d3.axisLeft(scaleY).tickSize(-width).tickFormat(""));
    };

    if (y.domain().length === 2 && y.domain()[1] > 0) {
        updateGrid(y);
    }

    return { xAxisGroup, yAxisGroup, gridGroup, updateGrid };
}