// config.js
export const margin = { top: 30, right: 240, bottom: 50, left: 70 };
export const width = 1000 - margin.left - margin.right;
export const height = 550 - margin.top - margin.bottom;

export const customColors = [
    "#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", 
    "#9467bd", "#8c564b", "#e377c2", "#17becf", 
    "#bcbd22", "#393b79", "#ad494a", "#636363"
];

// Shared floating tooltip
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