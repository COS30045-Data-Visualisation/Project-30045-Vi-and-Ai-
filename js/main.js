// Loads the CSV files, reshapes the data and draws all charts.
import { renderLineChart } from './line-chart.js';
import { renderBarChart } from './bar-chart.js';
import { createChartFilter } from './filter.js';

const COLORS = ['#0F766E', '#2563EB'];
const STATUS = 'First Nations status'; // CSV column holding the status

// Chart 1 (line): one row per year, one column per status -> { series, x, y } points, plus a status filter
d3.csv('./data/FirstNationsstatusoveryear.csv')
    .then(rows => {
        const statuses = rows.columns.filter(c => c !== 'Calendar year');
        const data = rows.flatMap(r => statuses.map(s => ({ series: s, x: +r['Calendar year'], y: +r[s] })));
        const lineChart = renderLineChart('#indigenous-barchart', data, { xLabel: 'Calendar year', yLabel: 'Hospitalisations', colors: COLORS });
        createChartFilter({ containerSelector: '#line-filter', chart: lineChart, data, seriesLabel: 'Status' });
    })
    .catch(err => console.error('Failed to render line chart:', err));

// Default reshape: one row per status, one column per category -> { category, series, value }
function wideToLong(rows) {
    const categories = rows.columns.filter(c => c !== STATUS);
    return rows.flatMap(r => categories.map(c => ({ category: c, series: r[STATUS], value: +r[c] })));
}

// Age groups: rows are per year, so sum all years for each (age group, status)
function ageGroupData(rows) {
    const ages = rows.columns.filter(c => c !== 'Calendar year' && c !== STATUS);
    const statuses = [...new Set(rows.map(r => r[STATUS]))];
    return ages.flatMap(age => statuses.map(status => ({
        category: age,
        series: status,
        value: d3.sum(rows.filter(r => r[STATUS] === status), r => +r[age])
    })));
}

// Load a CSV, draw a bar chart and add its filter dropdowns
function drawBarChart({ file, chart, filter, xLabel, toData = wideToLong }) {
    d3.csv(file)
        .then(rows => {
            const data = toData(rows);
            const barChart = renderBarChart(chart, data, { xLabel, yLabel: 'Hospitalisations', colors: COLORS });
            createChartFilter({ containerSelector: filter, chart: barChart, data, seriesLabel: 'Status', categoryLabel: xLabel });
        })
        .catch(err => console.error(`Failed to render ${chart}:`, err));
}

drawBarChart({ file: './data/FirstNationsstatusoverrremoteness.csv', chart: '#indigenous-remoteness-barchart', filter: '#remoteness-filter', xLabel: 'Remoteness' });
drawBarChart({ file: './data/FirstNationsstatusoverRoadUser.csv', chart: '#indigenous-roaduser-barchart', filter: '#roaduser-filter', xLabel: 'Road user' });
drawBarChart({ file: './data/FirstNationsstatusoverAgeGroup.csv', chart: '#indigenous-agegroup-barchart', filter: '#agegroup-filter', xLabel: 'Age group', toData: ageGroupData });
