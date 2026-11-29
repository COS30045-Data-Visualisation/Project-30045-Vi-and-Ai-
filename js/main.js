// Loads the CSV files, reshapes the data and draws all charts.
import { renderLineChart } from './line-chart.js';
import { renderBarChart } from './bar-chart.js';
import { createChartFilter } from './filter.js';

const COLORS = ['#2A7B88', '#B84A39']; // First Nations, Non-Indigenous (both about 5:1 on white)
const STATUS = 'First Nations status'; // CSV column holding the status

// If a CSV fails to load, tell the user instead of leaving an empty gap (and announce it).
function showError(selector, what) {
    const el = document.querySelector(selector);
    if (!el) return;
    el.textContent = '';
    const p = document.createElement('p');
    p.setAttribute('role', 'alert');
    p.textContent = `Sorry, the ${what} could not be loaded.`;
    el.appendChild(p);
}

// Chart 1 (line): render one annual trend chart for each status.
d3.csv('./data/FirstNationsstatusoveryear.csv')
    .then(rows => {
        const statuses = rows.columns.filter(c => c !== 'Calendar year');
        const data = rows.flatMap(r => statuses.map(s => ({ series: s, x: +r['Calendar year'], y: +r[s] })));
        const [firstYear, lastYear] = d3.extent(data, d => d.x);
        const chartTargets = [
            { selector: '#first-nations-line-chart', status: 'First Nations people', color: COLORS[0], symbolIndex: 0 },
            { selector: '#non-indigenous-line-chart', status: 'Non-Indigenous', color: COLORS[1], symbolIndex: 1 }
        ];

        chartTargets.forEach(({ selector, status, color, symbolIndex }) => {
            renderLineChart(selector, data.filter(d => d.series === status), {
                xLabel: 'Calendar year',
                yLabel: 'Hospitalisations',
                colors: [color],
                symbolIndex, // circle for First Nations, square for Non-Indigenous (colour + shape)
                description: `Line chart showing annual hospitalisations for ${status} from ${firstYear} to ${lastYear}. ` +
                    'Dashed vertical lines mark breaks in the data series between 2012 and 2013, and between 2017 and 2018.'
            });
        });
    })
    .catch(err => {
        console.error('Failed to render line chart:', err);
        showError('#first-nations-line-chart', 'line chart');
        showError('#non-indigenous-line-chart', 'line chart');
    });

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
function drawBarChart({ file, chart, filter, xLabel, description, toData = wideToLong }) {
    d3.csv(file)
        .then(rows => {
            const data = toData(rows);
            const barChart = renderBarChart(chart, data, { xLabel, yLabel: 'Hospitalisations', colors: COLORS, description });
            createChartFilter({
                containerSelector: filter, chart: barChart, data,
                seriesLabel: 'Status', categoryLabel: xLabel, markNoun: 'bar'
            });
        })
        .catch(err => {
            console.error(`Failed to render ${chart}:`, err);
            showError(chart, 'bar chart');
        });
}

drawBarChart({
    file: './data/FirstNationsstatusoverrremoteness.csv',
    chart: '#indigenous-remoteness-barchart',
    filter: '#remoteness-filter',
    xLabel: 'Remoteness',
    description: 'Grouped bar chart comparing hospitalisations for First Nations people and non-Indigenous people across remoteness areas. Filters can narrow the chart by status or area.'
});
drawBarChart({
    file: './data/FirstNationsstatusoverRoadUser.csv',
    chart: '#indigenous-roaduser-barchart',
    filter: '#roaduser-filter',
    xLabel: 'Road user',
    description: 'Grouped bar chart comparing hospitalisations for First Nations people and non-Indigenous people across road-user categories. Filters can narrow the chart by status or road-user category.'
});
drawBarChart({
    file: './data/FirstNationsstatusoverAgeGroup.csv',
    chart: '#indigenous-agegroup-barchart',
    filter: '#agegroup-filter',
    xLabel: 'Age group',
    description: 'Grouped bar chart comparing total hospitalisations summed across years for First Nations people and non-Indigenous people by age group. Filters can narrow the chart by status or age group.',
    toData: ageGroupData
});
