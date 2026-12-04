// Shared layout, accessibility, tooltip, and D3 rendering helpers used across all charts.
// GenAI assisted coding and documentation; the project vision and final checking are the authors' original work.

export const MAX_WIDTH = 1000;
export const MIN_WIDTH = 600; // below this the chart keeps its size and scrolls sideways
export const DEFAULT_COLORS = ['#2A7B88', '#B84A39'];

// Clamp chart width to container bounds so 14px typography stays legible on mobile screens.
export const containerWidth = selector => {
    const node = document.querySelector(selector);
    const width = node ? Math.round(node.clientWidth) : 0;
    // A zero-width container can occur during initial layout; use the standard width until it is measurable.
    return Math.max(MIN_WIDTH, Math.min(width || MAX_WIDTH, MAX_WIDTH));
};

// Return 0ms when the user prefers reduced motion.
export const motionDuration = (ms = 400) =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms;

// Create a sanitized DOM ID suffix from a CSS selector.
export const toSafeId = selector => selector.replace(/[^a-z0-9]/gi, '-');

// Compute responsive margins, inner chart dimensions, and whether x-axis labels need rotation.
export function getDims(selector, { categories = [] } = {}) {
    const W = containerWidth(selector);
    const narrow = W < 560;
    // Medium screens (tablet) need a wider left margin for long tick labels
    const medium = !narrow && W < 900;
    const margin = {
        top: 36,
        right: narrow ? 16 : 84,
        bottom: 60,
        left: narrow ? 74 : medium ? 110 : 96
    };
    const width = W - margin.left - margin.right;

    // Long category names wrap onto several lines instead of rotating.
    // Rotation is only used on narrow screens, where wrapping would not fit.
    const maxLen = d3.max(categories, c => String(c).length) || 0;
    const rotate = narrow && categories.length > 0 && maxLen * 7.5 > (width / categories.length) * 0.85;
    if (rotate) {
        margin.bottom = Math.min(170, Math.ceil(maxLen * 7.5 * 0.58) + 60);
    } else if (categories.length > 0 && maxLen * 7.5 > (width / categories.length) * 0.85) {
        margin.bottom = 100; // room for up to 3 wrapped lines
    }

    const H = (narrow ? 420 : 500) + (margin.bottom - 60);
    return { W, H, margin, width, height: H - margin.top - margin.bottom, narrow, rotate };
}

// Debounce chart redraws when the container width changes.
export function redrawOnResize(selector, redraw) {
    const node = document.querySelector(selector);
    if (!node || !('ResizeObserver' in window)) return;

    let lastWidth = containerWidth(selector);
    let timer;

    new ResizeObserver(() => {
        const nextWidth = containerWidth(selector);
        // Height-only changes do not affect these charts' width-based scales, so they need no rebuild.
        if (nextWidth === lastWidth) return;
        lastWidth = nextWidth;
        clearTimeout(timer);
        timer = setTimeout(redraw, 150);
    }).observe(node);
}

/* ---------- Tooltip & Keyboard Navigation ---------- */

// Shared visual tooltip; hidden from screen readers because marks expose an aria-label.
export const tooltip = d3.select('body')
    .append('div')
    .attr('class', 'chart-tooltip')
    .attr('aria-hidden', 'true');

let focusedEl = null;
let focusedData = null;
let dismissed = false;

// Apply roving tabindex so a chart has a single tab stop and arrow keys move between marks.
function setTabStop(el) {
    el.ownerSVGElement.querySelectorAll('.chart-mark').forEach(m => m.setAttribute('tabindex', '-1'));
    el.setAttribute('tabindex', '0');
}

// Ensure at least one chart mark holds a tab stop after updates or filters.
export function ensureTabStop(g) {
    const marks = [...g.node().ownerSVGElement.querySelectorAll('.chart-mark')];
    // Filtering may remove the current tab stop; restore one so keyboard access never disappears.
    if (marks.length && !marks.some(m => m.getAttribute('tabindex') === '0')) {
        marks[0].setAttribute('tabindex', '0');
    }
}

// Handle arrow, Home, and End navigation across interactive chart marks.
function onArrowKey(e) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    const marks = [...e.currentTarget.ownerSVGElement.querySelectorAll('.chart-mark')];
    const index = marks.indexOf(e.currentTarget);

    let next;
    if (e.key in step) next = marks[index + step[e.key]];
    else if (e.key === 'Home') next = marks[0];
    else if (e.key === 'End') next = marks[marks.length - 1];
    else return;

    e.preventDefault();
    if (next) next.focus();
}

// Tab traverses marks while one remains; at either end, normal page navigation continues.
function onTabKey(e) {
    const marks = [...e.currentTarget.ownerSVGElement.querySelectorAll('.chart-mark')];
    const index = marks.indexOf(e.currentTarget);
    const next = marks[index + (e.shiftKey ? -1 : 1)];
    if (!next) return;

    e.preventDefault();
    next.focus();
}

function onChartKeydown(e) {
    // Route Tab separately so traversal can stop at chart boundaries; all other supported keys use arrow navigation.
    if (e.key === 'Tab') onTabKey(e);
    else onArrowKey(e);
}

const FOCUS_RING_ATTR = 'data-prev-stroke';

// Highlight the currently focused chart mark without breaking its existing stroke.
function showFocusRing(el) {
    if (!el || el.hasAttribute(FOCUS_RING_ATTR)) return;
    el.setAttribute(FOCUS_RING_ATTR, el.getAttribute('stroke') || '');
    el.setAttribute('stroke', '#111111');
    el.setAttribute('stroke-width', '3');
}

// Restore the original stroke when focus leaves a chart mark.
function hideFocusRing(el) {
    if (!el || !el.hasAttribute(FOCUS_RING_ATTR)) return;
    const prevStroke = el.getAttribute(FOCUS_RING_ATTR);
    el.removeAttribute(FOCUS_RING_ATTR);
    if (prevStroke) {
        el.setAttribute('stroke', prevStroke);
    } else {
        el.removeAttribute('stroke');
    }
}

// Keep the tooltip inside the visible screen width
function placeTooltip(x, y) {
    const w = tooltip.node().offsetWidth;
    const maxLeft = window.scrollX + document.documentElement.clientWidth - w - 8;
    tooltip
        .style('left', `${Math.max(8, Math.min(x, maxLeft))}px`)
        .style('top', `${y}px`);
}

// Attach hover, focus, and keyboard navigation handlers to chart marks.
// Attach hover, focus, and keyboard navigation handlers to chart marks.
export function attachTooltip(sel, fmtHtml, fmtAriaLabel) {
    const show = d => tooltip.style('opacity', 1).html(fmtHtml(d));
    const hide = () => tooltip.style('opacity', 0);

    // Anchor tooltip next to the focused element when no pointer coordinates are available.
    const showAtElement = (el, d) => {
        show(d);
        const rect = el.getBoundingClientRect();
        placeTooltip(rect.right + window.scrollX + 8, rect.top + window.scrollY);
    };

    const hasLiveFocus = () =>
        focusedEl && focusedEl.isConnected && document.activeElement === focusedEl && !dismissed;

    sel
        .classed('chart-mark', true)
        .attr('tabindex', -1)
        .attr('role', 'img')
        .attr('aria-label', fmtAriaLabel ? d => fmtAriaLabel(d) : null)
        .on('mouseover', (e, d) => {
            dismissed = false;
            show(d);
        })
        .on('mousemove', e => {
            placeTooltip(e.pageX + 12, e.pageY - 28);
        })
        .on('mouseout', () => {
            if (hasLiveFocus()) showAtElement(focusedEl, focusedData);
            else hide();
        })
        .on('focus', (e, d) => {
            focusedEl = e.target;
            focusedData = d;
            dismissed = false;
            setTabStop(e.target);
            showFocusRing(e.target);
            showAtElement(e.target, d);
        })
        .on('blur', e => {
            if (focusedEl === e.target) focusedEl = null;
            hideFocusRing(e.target);
            hide();
        })
        .on('keydown', onChartKeydown);
}

// Allow Escape to dismiss the tooltip while preserving keyboard focus on the active mark.
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        // Dismiss only the visual tooltip; focus stays on its mark for uninterrupted keyboard navigation.
        dismissed = true;
        tooltip.style('opacity', 0);
    }
});

/* ---------- SVG Scaffold, Legend & Patterns ---------- */

// Reset chart UI elements and return the translated inner <g> drawing group.
export function createBaseSvg(selector, dims, { description, instructions } = {}) {
    const container = d3.select(selector);
    container.selectAll('svg, .chart-ui').remove();

    if (instructions) {
        container.append('p')
            .attr('class', 'chart-instructions chart-ui')
            .text(instructions);
    }

    return container.append('svg')
        .attr('class', 'chart-svg')
        .attr('role', 'group')
        .attr('aria-label', description)
        .attr('viewBox', `0 0 ${dims.W} ${dims.H}`)
        .attr('width', dims.W)
        .attr('height', dims.H)
        .append('g')
        .attr('transform', `translate(${dims.margin.left},${dims.margin.top})`);
}

// Update the accessible label describing the current chart state.
export function setDescription(g, text) {
    d3.select(g.node().ownerSVGElement).attr('aria-label', text);
}

// Add an x or y axis label using presentation attributes rather than inline styles.
export function addAxisLabel(svg, text, x, y, transform) {
    svg.append('text')
        .attr('x', x)
        .attr('y', y)
        .attr('transform', transform)
        .attr('text-anchor', 'middle')
        .attr('font-size', 14)
        .attr('font-weight', 'bold')
        .text(text);
}

// Render a semantic HTML legend list above the chart SVG.
export function addLegend(selector, items) {
    const ul = d3.select(selector)
        .insert('ul', 'svg')
        .attr('class', 'chart-legend chart-ui')
        .attr('aria-label', 'Legend');

    items.forEach(item => {
        const li = ul.append('li');
        const swatch = li.append('svg')
            .attr('width', 22)
            .attr('height', 18)
            .attr('viewBox', '0 0 22 18')
            .attr('aria-hidden', 'true')
            .attr('focusable', 'false');

        item.draw(swatch);
        li.append('span').text(item.label);
    });
}

// Pattern generators for double encoding series alongside color.
const PATTERNS = [
    // Diagonal stripes
    (p, color) => {
        p.append('rect').attr('width', 8).attr('height', 8).attr('fill', color);
        p.append('path')
            .attr('d', 'M-2,2 l4,-4 M0,8 l8,-8 M6,10 l4,-4')
            .attr('stroke', '#fff')
            .attr('stroke-width', 2)
            .attr('stroke-opacity', 0.6);
    },
    // Polka dots
    (p, color) => {
        p.append('rect').attr('width', 8).attr('height', 8).attr('fill', color);
        p.append('circle')
            .attr('cx', 4)
            .attr('cy', 4)
            .attr('r', 1.9)
            .attr('fill', '#fff')
            .attr('fill-opacity', 0.7);
    },
    // Crosshatch grid
    (p, color) => {
        p.append('rect').attr('width', 8).attr('height', 8).attr('fill', color);
        p.append('path')
            .attr('d', 'M0,4 h8 M4,0 v8')
            .attr('stroke', '#fff')
            .attr('stroke-width', 1.5)
            .attr('stroke-opacity', 0.6);
    }
];

// Register SVG <pattern> definitions and return a fill(name) lookup helper.
export function addPatterns(g, prefix, names, colors) {
    const defs = d3.select(g.node().ownerSVGElement).append('defs');

    names.forEach((name, i) => {
        const pattern = defs.append('pattern')
            .attr('id', `${prefix}-${i}`)
            .attr('width', 8)
            .attr('height', 8)
            .attr('patternUnits', 'userSpaceOnUse');

        PATTERNS[i % PATTERNS.length](pattern, colors[i % colors.length]);
    });

    return { fill: name => `url(#${prefix}-${names.indexOf(name)})` };
}
// Wrap long x-axis labels onto multiple lines, centred under each tick.
export function wrapTickLabels(axisGroup, maxWidth) {
    axisGroup.selectAll('.tick text').each(function () {
        const text = d3.select(this);
        const words = text.text().split(/\s+/).reverse();
        const dy = parseFloat(text.attr('dy')) || 0.71;
        let line = [];
        let word;

        // The tspans carry the vertical offset, so clear it from the <text> itself
        text.text(null).attr('dy', null);
        let tspan = text.append('tspan').attr('x', 0).attr('dy', `${dy}em`);

        while ((word = words.pop())) {
            line.push(word);
            tspan.text(line.join(' '));
            if (tspan.node().getComputedTextLength() > maxWidth && line.length > 1) {
                line.pop();
                tspan.text(line.join(' '));
                line = [word];
                tspan = text.append('tspan')
                    .attr('x', 0)
                    .attr('dy', '1.1em')
                    .text(word);
            }
        }
    });
}

// Initialize x/y axes and horizontal gridlines; returns updateX() and updateY(transition).
export function setupGridAndAxes(svg, x, y, dims, { xFmt, xTicks, yFmt, rotate = false } = {}) {
    const makeXAxis = () => {
        const axis = d3.axisBottom(x);
        if (xFmt) axis.tickFormat(xFmt);
        if (xTicks) axis.ticks(xTicks);
        return axis;
    };

    const xAxis = svg.append('g')
        .attr('class', 'x-axis')
        .attr('transform', `translate(0,${dims.height})`)
        .attr('aria-hidden', 'true');

    const yAxis = svg.append('g')
        .attr('class', 'y-axis')
        .attr('aria-hidden', 'true');

    const grid = svg.append('g')
        .attr('class', 'grid')
        .attr('aria-hidden', 'true')
        .attr('stroke-dasharray', '3,3')
        .attr('opacity', 0.25);

    const updateX = () => {
        xAxis.call(makeXAxis()).attr('font-size', 14);

        // Band scales (bar charts): wrap long labels to the width of one group
        if (!rotate && typeof x.step === 'function') {
            wrapTickLabels(xAxis, x.step() - 10);
        }

        if (rotate) {
            xAxis.selectAll('text')
                .attr('transform', 'rotate(-35)')
                .attr('text-anchor', 'end')
                .attr('dx', '-0.4em')
                .attr('dy', '0.3em');
        }
    };

    const updateY = transition => {
        // Reuse the caller's transition when supplied, keeping axis motion in sync with mark updates.
        const run = (group, axis) => (transition ? group.transition(transition) : group).call(axis);
        run(yAxis, d3.axisLeft(y).ticks(6).tickFormat(yFmt || d3.format(',')));
        run(grid, d3.axisLeft(y).ticks(6).tickSize(-dims.width).tickFormat(''));
        yAxis.attr('font-size', 14);
    };

    updateX();
    updateY();
    return { updateX, updateY };
}

/* ---------- Accessible Data Table ---------- */

// Create a collapsible data table below a chart and return { update(rows) }.
export function createDataTable(selector, { caption, headers, numericCols = [] }) {
    const container = document.querySelector(selector);
    const id = `table-${toSafeId(selector)}`;
    document.getElementById(id)?.remove();

    const details = d3.create('details')
        .attr('class', 'chart-table-wrap')
        .attr('id', id);

    details.append('summary').text('View this chart’s data as a table');

    const scroll = details.append('div')
        .attr('class', 'chart-table-scroll')
        .attr('tabindex', -1)
        .attr('role', 'region')
        .attr('aria-label', `${caption} (table)`);

    const table = scroll.append('table').attr('class', 'chart-table');
    table.append('caption').text(caption);
    table.append('thead')
        .append('tr')
        .selectAll('th')
        .data(headers)
        .join('th')
        .attr('scope', 'col')
        .attr('class', (_, colIndex) => (numericCols.includes(colIndex) ? 'num' : null))
        .text(h => h);

    const tbody = table.append('tbody');
    tbody.on('keydown', event => {
        const row = event.target.closest('tr');
        if (!row) return;

        const rows = [...tbody.node().querySelectorAll('tr')];
        const index = rows.indexOf(row);
        let nextIndex;

        if (event.key === 'ArrowDown') nextIndex = index + 1;
        else if (event.key === 'ArrowUp') nextIndex = index - 1;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = rows.length - 1;
        else return;

        event.preventDefault();
        const nextRow = rows[Math.max(0, Math.min(nextIndex, rows.length - 1))];
        if (!nextRow || nextRow === row) return;

        row.setAttribute('tabindex', '-1');
        nextRow.setAttribute('tabindex', '0');
        nextRow.focus();
    });

    if (container) container.after(details.node());

    return {
        update(rows) {
            // Rebinding the complete row set removes stale cells after filters change the visible data.
            const activeRow = tbody.node().contains(document.activeElement)
                ? document.activeElement.closest('tr')
                : null;
            tbody.selectAll('tr')
                .data(rows)
                .join('tr')
                .selectAll('td')
                .data(row => row)
                .join('td')
                .attr('class', (_, colIndex) => (numericCols.includes(colIndex) ? 'num' : null))
                .text(cell => cell);

            const tableRows = [...tbody.node().querySelectorAll('tr')];
            const tabStop = tableRows.includes(activeRow) ? activeRow : tableRows[0];
            tableRows.forEach(row => row.setAttribute('tabindex', row === tabStop ? '0' : '-1'));
        }
    };
}