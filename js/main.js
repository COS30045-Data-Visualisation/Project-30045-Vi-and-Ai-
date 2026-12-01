// Entry point that loads CSV datasets, shapes records, and mounts all dashboard charts.
// GenAI assisted coding and documentation; the project vision and final checking are the authors' original work.

import { DEFAULT_COLORS } from './shared.js';
import { renderLineChart } from './line-chart.js';
import { renderBarChart } from './bar-chart.js';
import { createChartFilter } from './filter.js';
import { renderDumbbellChart } from './dumbell.js';
import { loadAndRenderPopulationPyramid } from './population-pyramid.js';
import { loadAndRenderStackedBar } from './stacked-bar.js';

const STATUS_COL = 'First Nations status';
const STATUSES = ['First Nations people', 'Non-Indigenous'];

// Round once before chart data is shared across scales, summaries, tooltips, and tables.
const roundToThirdDecimal = value =>
    Math.round((Number(value) + Number.EPSILON) * 1000) / 1000;

// Render an accessible alert message when a chart fails to load its data.
function showError(selector, label) {
    const el = document.querySelector(selector);
    if (!el) return;

    const p = document.createElement('p');
    p.setAttribute('role', 'alert');
    p.textContent = `Sorry, the ${label} could not be loaded.`;
    el.replaceChildren(p);
}

// Ensure a filter container exists right before a chart and bind its dropdown controls.
function mountFilter(chartSelector, chart, data, seriesLabel, categoryLabel, markNoun = 'bar') {
    const filterSelector = `${chartSelector}-filter`;
    let containerSelector = filterSelector;

    if (!document.querySelector(filterSelector)) {
        const chartEl = document.querySelector(chartSelector);
        if (!chartEl) return;

        const filterEl = document.createElement('div');
        filterEl.id = filterSelector.slice(1);
        chartEl.before(filterEl);
        containerSelector = `#${filterEl.id}`;
    }

    createChartFilter({
        containerSelector,
        chart,
        data,
        seriesLabel,
        categoryLabel,
        markNoun
    });
}

// Convert wide-format CSV rows (one column per category) into { category, series, value }.
function wideToLong(rows) {
    const categories = rows.columns.filter(col => col !== STATUS_COL);
    return rows.flatMap(row =>
        categories.map(category => ({
            category,
            series: row[STATUS_COL],
            value: +row[category]
        }))
    );
}

// Render a grouped percentage bar chart paired with a matching hospitalisation count CSV for tooltips.
function renderWidePercentageChart(
    percentageCsv,
    countCsv,
    chartSelector,
    categoryColumn,
    chartLabel,
    toCountData = wideToLong
) {
    // Load the percentage and count sources together so matching records are ready before drawing.
    Promise.all([d3.csv(percentageCsv), d3.csv(countCsv)])
        .then(([percentageRows, countRows]) => {
            const countByKey = new Map(
                toCountData(countRows).map(d => [`${d.category}|${d.series}`, d.value])
            );

            // Preserve the percentage CSV's category order while attaching the matching counts.
            const data = percentageRows.flatMap(row =>
                STATUSES.map(status => ({
                    category: row[categoryColumn],
                    series: status,
                    value: roundToThirdDecimal(row[status]),
                    tooltipValue: countByKey.get(`${row[categoryColumn]}|${status}`)
                }))
            );

            const chart = renderBarChart(chartSelector, data, {
                xLabel: chartLabel,
                yLabel: 'Percentage',
                colors: DEFAULT_COLORS,
                description: `Grouped bar chart comparing ${chartLabel.toLowerCase()} percentages by First Nations status.`
            });

            mountFilter(chartSelector, chart, data, 'Status', chartLabel, 'bar');
        })
        .catch(err => {
            console.error(`Failed to render ${chartSelector}:`, err);
            showError(chartSelector, 'bar chart');
        });
}

/* ---------- Chart Initialization ---------- */

// Chart 1: National hospitalisation trend across the whole population.
d3.csv('./data/chart1_national_trend.csv')
    .then(rows => {
        const data = rows.map(row => ({
            series: 'All people',
            x: +row['Calendar year'],
            y: +row['Sum(Hospitalisations)']
        }));

        renderLineChart('#chart1-national-trend', data, {
            xLabel: 'Calendar year',
            yLabel: 'Hospitalisations',
            colors: [DEFAULT_COLORS[0]],
            description: 'Line chart showing total hospitalisations across the whole population by calendar year.'
        });
    })
    .catch(err => {
        console.error('Failed to render chart 1:', err);
        showError('#chart1-national-trend', 'national trend chart');
    });

// Chart 2: Population index (2011 = 100%) with previous-year values and counts in tooltips.
Promise.all([
    d3.csv('./data/chart2_population_index.csv'),
    d3.csv('./data/FirstNationsstatusoveryear.csv')
])
    .then(([indexRows, countRows]) => {
        const countsByYear = new Map(
            countRows.map(row => [
                +row['Calendar year'],
                {
                    'First Nations people': +row['First Nations people'],
                    'Non-Indigenous': +row['Non-Indigenous']
                }
            ])
        );
        // Include status in the key so previous-year index values never cross population groups.
        const indexByStatusAndYear = new Map(
            indexRows.map(row => [
                `${row[STATUS_COL]}|${+row['Calendar year']}`,
                roundToThirdDecimal(row.Index)
            ])
        );

        const data = indexRows.map(row => {
            const year = +row['Calendar year'];
            const previousYear = year - 1;
            // The status-and-year lookup prevents a previous-year value from being borrowed from the other series.
            const previousIndexKey = `${row[STATUS_COL]}|${previousYear}`;
            return {
                series: row[STATUS_COL],
                x: year,
                y: roundToThirdDecimal(row.Index),
                previousYearIndex: indexByStatusAndYear.has(previousIndexKey)
                    ? { year: previousYear, value: indexByStatusAndYear.get(previousIndexKey) }
                    : null,
                tooltipCounts: countsByYear.get(year),
                previousYearCounts: countsByYear.has(previousYear)
                    ? { year: previousYear, counts: countsByYear.get(previousYear) }
                    : null
            };
        });

        renderLineChart('#chart2-population-index', data, {
            xLabel: 'Calendar year',
            yLabel: 'Population index (2011 = 100%)',
            yIsPercentage: true,
            showYearOverYearChange: true,
            colors: DEFAULT_COLORS,
            description: 'Line chart comparing the population index as a percentage of its 2011 baseline for First Nations people and Non-Indigenous people.'
        });
    })
    .catch(err => {
        console.error('Failed to render chart 2:', err);
        showError('#chart2-population-index', 'population index chart');
    });

// Chart 3: Age-group population pyramid.
loadAndRenderPopulationPyramid('#chart3-age-distribution').then(result => {
    if (!result) return;
    mountFilter('#chart3-age-distribution', result.chart, result.data, 'Status', 'Age group', 'bar');
});

// Chart 4: Road-user distribution.
renderWidePercentageChart(
    './data/chart4_road_user_distribution.csv',
    './data/FirstNationsstatusoverRoadUser.csv',
    '#chart4-road-user-distribution',
    'road_user',
    'Road user'
);

// Chart 5: 100% stacked horizontal remoteness distribution.
loadAndRenderStackedBar('#chart5-remoteness-distribution').then(result => {
    if (!result) return;
    mountFilter('#chart5-remoteness-distribution', result.chart, result.data, 'Status', 'Remoteness', 'segment');
});

// Chart 6: Counterparty percentages and hospitalisation counts.
d3.csv('./data/chart6_counterparty.csv')
    .then(rows => {
        const data = rows.map(row => ({
            category: row.Counterparty,
            series: row[STATUS_COL],
            value: roundToThirdDecimal(row.Percentage),
            tooltipValue: +row['Sum(Hospitalisations)']
        }));

        const chart = renderBarChart('#chart6-counterparty', data, {
            xLabel: 'Counterparty',
            yLabel: 'Percentage',
            colors: DEFAULT_COLORS,
            description: 'Grouped bar chart comparing the percentage of hospitalisations by counterparty and First Nations status.'
        });

        mountFilter('#chart6-counterparty', chart, data, 'Status', 'Counterparty', 'bar');
    })
    .catch(err => {
        console.error('Failed to render chart 6:', err);
        showError('#chart6-counterparty', 'counterparty chart');
    });

// Chart 7: Bed days per hospitalisation by age group.
d3.csv('./data/chart7_bed_days_by_age.csv')
    .then(rows => {
        const data = rows.map(row => ({
            category: row['Age group'],
            series: row[STATUS_COL],
            value: roundToThirdDecimal(row['new column'])
        }));

        renderDumbbellChart('#chart7-bed-days', data, {
            xLabel: 'Bed days per hospitalisation',
            yLabel: 'Age group',
            colors: DEFAULT_COLORS,
            description: 'Dumbbell chart comparing bed days per hospitalisation for First Nations people and Non-Indigenous people by age group.'
        });
    })
    .catch(err => {
        console.error('Failed to render chart 7:', err);
        showError('#chart7-bed-days', 'bed-days chart');
    });