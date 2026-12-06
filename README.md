# First Nations Road Safety

An interactive data story about hospitalised road crash injuries in Australia, 2011–2021,
comparing First Nations and Non-Indigenous patients. Built for COS30045 Data Visualisation
(Swinburne University of Technology).

**Live site:** https://mercury.swin.edu.au/cos30045/s106391519/Project-30045-Vi-and-Ai-/
**Design Book:** submitted as PDF on Canvas

## Team
The Brain Cell: Trần Hồng Vy Ái, Hứa Triều Vĩ

## What the site shows
A scrolling story for state-level road safety policy officers, in four parts:

| Part | Chart | Data file |
|---|---|---|
| National trend | 1. Hospitalisations per year | `chart1_national_trend.csv` |
| Explore the differences | 2. Change since 2011 (index) | `chart2_population_index.csv` |
| | 3. Age groups | `chart3_age_distribution.csv` |
| | 4. Road users | `chart4_road_user.csv` |
| Where and what | 5. Remoteness | `chart5_remoteness.csv` |
| | 6. Counterparty | `chart6_counterparty.csv` |
| Time in hospital | 7. Bed days by age | `chart7_bed_days.csv` |

All charts are built with D3 (v7). A "jump to chart" button lets readers go straight to any chart.

## Project structure
```
index.html
css/style_1.css
js/main.js              # D3 charts
js/chart-jump-nav.js    # jump-to-chart menu
data/                   # CSV files exported from KNIME   [check folder name]
knime/                  # KNIME workflow (.knwf)          [if included]
```

## Data
- **Source:** Bureau of Infrastructure and Transport Research Economics (BITRE), *Hospitalised Injury*
  data (2023), compiled from Australian Institute of Health and Welfare hospital data, 2011–2021.
[  \[link to the BITRE page\]](https://www.bitre.gov.au/resource/road-safety/hospitalised-injury)
- **Processing:** the CSV files in `data/` were produced in KNIME from the raw sheets of the BITRE
  workbooks. The workflow (`[team name].knwf`) contains the source data and every step.
- **Measure:** Hospitalisations (admissions, excluding in-hospital deaths where recorded).
  Charts 3–6 show the share of each group's own hospitalisations, not injury rates.

### Limitations
- The data are counts with no population figures, so the site does not show risk or rates.
- Remoteness is where the patient lives, not where the crash happened.
- Victoria (from July 2012) and NSW (from June 2017) changed how admissions are recorded.
- Values marked "n.p." (not published) are treated as missing, not zero.
- Bed-day counting rules changed before and from 2015–16; Chart 7 compares groups, not years.

## Accessibility
- Skip link to move directly to the main content.
- Screen-reader descriptions and labels for all seven charts.
- Keyboard-accessible chart marks with roving focus, arrow-key and Tab navigation, visible focus
  rings, and Escape to dismiss tooltips.
- Accessible tooltips that expose chart values and collapsible data tables for every chart.
- Keyboard-accessible chart jump navigation and filter controls.
- Live filter status updates and reduced-motion support.

Results of the automated, keyboard and screen reader tests are in Section 6 of the Design Book.

## Credits
D3.js (https://d3js.org) · Lato font (Google Fonts) · BITRE and AIHW for the data.
