import { renderLineChart } from './line-chart.js';
import { renderAgeGroupBarChart } from './bar-chart.js';

// 1. Road-user Line Chart
d3.csv("data/roaduserbyyear.csv").then(rawData => {
    rawData.forEach(d => {
        d["Calendar year"] = +d["Calendar year"];
        d["Sum(Hospitalisations)"] = +d["Sum(Hospitalisations)"];
    });

    const groups = renderLineChart("#chart", rawData, "Total Hospitalisations", true);
    console.log("Road-user chart loaded:", groups.length, "groups");
});

// 2. Hospitalisations vs Deaths Line Chart
d3.csv("data/hospital.csv").then(rawData => {
    rawData.forEach(d => {
        d["Calendar year"] = +d["Calendar year"];
        d["Sum(Hospitalisations)"] = +d["Sum(Hospitalisations)"];
        d["Death"] = +d["Death"];
    });

    const chartData = rawData.flatMap(d => [
        { ...d, "Road user": "Hospitalisations", Metric: "Hospitalisations" },
        { ...d, "Sum(Hospitalisations)": d["Death"], "Road user": "Deaths", Metric: "Deaths" }
    ]);

    renderLineChart("#hospital-chart", chartData, "Count");
    console.log("Hospitalisation and death chart loaded:", rawData.length, "years");
});

// 3. Age-group Bar Chart
d3.csv("data/agegroupbyyears.csv").then(rawData => {
    const ageGroups = rawData.columns.filter(column => column !== "Calendar year");
    const ageGroupData = rawData.flatMap(row =>
        ageGroups.map(ageGroup => ({
            year: +row["Calendar year"],
            ageGroup,
            hospitalisations: +row[ageGroup]
        }))
    );

    renderAgeGroupBarChart("#agegroup-barchart", ageGroupData, ageGroups);
    console.log("Age-group bar chart loaded:", ageGroupData.length, "observations");
}).catch(error => {
    console.error("Error loading age-group data:", error);
});