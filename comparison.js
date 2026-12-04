
/* =====================================================
   DRHRoadHazards Archival Project
   MULTI-VIDEO VIEW COUNT COMPARISON

   Features:
   - Multiple video histories
   - Vertical video selection list
   - Individual video checkboxes
   - Select all / Deselect all
   - Automatic axis adjustment
   - UTC timestamps
   - Individual loading error reporting
   ===================================================== */


// =====================================================
// 1. ELEMENTS
// =====================================================

const chartCanvas = document.getElementById("comparisonChart");
const statusElement = document.getElementById("comparisonStatus");
const comparisonTable = document.getElementById("comparisonTable");
const selectorContainer = document.getElementById("videoSelector");

document.getElementById("comparisonTitle").textContent =
    comparisonSettings.title;

let comparisonChart = null;
let loadedVideos = [];


// =====================================================
// 2. VIDEO COLOURS
// =====================================================

const videoColors = [
    "#ff4545",
    "#42a5f5",
    "#66bb6a",
    "#ffca28",
    "#ab47bc",
    "#26c6da",
    "#ff7043",
    "#ec407a",
    "#9ccc65",
    "#7e57c2"
];


// =====================================================
// 3. DATE CONVERSION
// =====================================================

function parseUTCDate(dateText) {

    dateText = dateText.trim();

    let isoDate;

    if (/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {

        isoDate = dateText + "T00:00:00Z";

    } else {

        isoDate = dateText.replace(" ", "T");

        if (!/(Z|[+-]\d{2}:\d{2})$/i.test(isoDate)) {
            isoDate += "Z";
        }

    }

    return Date.parse(isoDate);

}


function formatDate(timestamp) {

    return new Date(timestamp)
        .toISOString()
        .replace("T", " ")
        .replace(".000Z", " UTC");

}


// =====================================================
// 4. LOAD VIDEO HTML
// =====================================================

async function loadVideo(video, index) {

    const response = await fetch(video.file);

    if (!response.ok) {
        throw new Error(
            `HTTP ${response.status}: ${video.file}`
        );
    }

    const html = await response.text();

    const parser = new DOMParser();

    const documentPage = parser.parseFromString(
        html,
        "text/html"
    );

    const table = documentPage.getElementById("viewHistory");

    if (!table) {
        throw new Error(
            `No viewHistory table found in ${video.file}`
        );
    }

    const data = [];

    table.querySelectorAll("tr").forEach(row => {

        const cells = row.querySelectorAll("td");

        if (cells.length !== 3) return;

        const timestamp = parseUTCDate(
            cells[0].textContent
        );

        const views = Number(
            cells[1].textContent
                .replace(/,/g, "")
                .trim()
        );

        if (
            Number.isFinite(timestamp) &&
            Number.isFinite(views) &&
            views >= 0
        ) {

            data.push({
                x: timestamp,
                y: views,
                source: cells[2].textContent.trim()
            });

        }

    });

    data.sort((a, b) => a.x - b.x);

    if (data.length === 0) {
        throw new Error(
            `No valid measurements in ${video.file}`
        );
    }

    return {

        name: video.name,
        file: video.file,
        color: videoColors[index % videoColors.length],
        data: data,

        firstDate: data[0].x,
        lastDate: data[data.length - 1].x,

        highestViews: Math.max(
            ...data.map(point => point.y)
        )

    };

}


// =====================================================
// 5. COMPARISON TABLE
// =====================================================

function updateComparisonTable(videos) {

    comparisonTable.innerHTML = "";

    videos.forEach(video => {

        const row = document.createElement("tr");

        const values = [

            video.name,
            formatDate(video.firstDate),
            formatDate(video.lastDate),
            video.highestViews.toLocaleString(),
            video.data.length

        ];

        values.forEach(value => {

            const cell = document.createElement("td");

            cell.textContent = value;

            row.appendChild(cell);

        });

        row.cells[0].style.borderLeft =
            `5px solid ${video.color}`;

        comparisonTable.appendChild(row);

    });

}


// =====================================================
// 6. VIDEO SELECTION
// =====================================================

function createVideoSelectors(videos) {

    selectorContainer.innerHTML = "";

    videos.forEach((video, index) => {

        const label = document.createElement("label");
        label.htmlFor = `video-toggle-${index}`;

        const checkbox = document.createElement("input");

        checkbox.type = "checkbox";
        checkbox.id = `video-toggle-${index}`;
        checkbox.checked = true;
        checkbox.dataset.videoIndex = index;

        checkbox.addEventListener("change", updateComparison);

        // Video colour indicator

        const color = document.createElement("span");

        color.className = "video-color";
        color.style.backgroundColor = video.color;
        color.setAttribute("aria-hidden", "true");

        // Video title

        const name = document.createElement("span");

        name.className = "video-name";
        name.textContent = video.name;

        label.appendChild(checkbox);
        label.appendChild(color);
        label.appendChild(name);

        selectorContainer.appendChild(label);

    });


    // SELECT ALL

    const selectAllButton =
        document.getElementById("selectAllVideos");

    if (selectAllButton) {

        selectAllButton.addEventListener("click", () => {

            selectorContainer
                .querySelectorAll('input[type="checkbox"]')
                .forEach(checkbox => {
                    checkbox.checked = true;
                });

            updateComparison();

        });

    }


    // DESELECT ALL

    const deselectAllButton =
        document.getElementById("deselectAllVideos");

    if (deselectAllButton) {

        deselectAllButton.addEventListener("click", () => {

            selectorContainer
                .querySelectorAll('input[type="checkbox"]')
                .forEach(checkbox => {
                    checkbox.checked = false;
                });

            updateComparison();

        });

    }

}


// =====================================================
// 7. GET SELECTED VIDEOS
// =====================================================

function getSelectedVideos() {

    const selectedIndexes = new Set(

        Array.from(
            selectorContainer.querySelectorAll(
                'input[type="checkbox"]:checked'
            )
        ).map(checkbox => Number(checkbox.dataset.videoIndex))

    );

    return loadedVideos.filter((video, index) =>
        selectedIndexes.has(index)
    );

}


// =====================================================
// 8. CALCULATE AXIS LIMITS
// =====================================================

function calculateLimits(videos) {

    const allDates = videos.flatMap(video =>
        video.data.map(point => point.x)
    );

    const allViews = videos.flatMap(video =>
        video.data.map(point => point.y)
    );

    const earliestDate = Math.min(...allDates);
    const latestDate = Math.max(...allDates);

    const highestViews = Math.max(...allViews);

    return {

        xMin: earliestDate,

        xMax: latestDate === earliestDate
            ? latestDate + 86400000
            : latestDate,

        yMax: highestViews === 0
            ? 100
            : Math.ceil(highestViews * 1.05)

    };

}


// =====================================================
// 9. CREATE DATASETS
// =====================================================

function createDatasets(videos) {

    return videos.map(video => ({

        label: video.name,

        data: video.data,

        borderColor: video.color,
        backgroundColor: video.color,

        pointBackgroundColor: video.color,
        pointBorderColor: video.color,

        pointRadius: 4,
        pointHoverRadius: 8,

        borderWidth: 2,

        tension: 0,
        fill: false,
        spanGaps: false

    }));

}


// =====================================================
// 10. CREATE CHART
// =====================================================

function createChart() {

    comparisonChart = new Chart(chartCanvas, {

        type: "line",

        data: {
            datasets: []
        },

        options: {

            responsive: true,
            maintainAspectRatio: false,

            parsing: true,

            interaction: {
                mode: "nearest",
                intersect: false
            },

            scales: {

                x: {

                    type: "time",

                    adapters: {
                        date: {
                            zone: "utc"
                        }
                    },

                    time: {

                        unit: "month",

                        displayFormats: {
                            month: "MMM yyyy"
                        }

                    },

                    title: {
                        display: true,
                        text: "Date (UTC)",
                        color: "white"
                    },

                    ticks: {
                        color: "white"
                    },

                    grid: {
                        color: "#555"
                    }

                },

                y: {

                    beginAtZero: true,

                    title: {
                        display: true,
                        text: "Views",
                        color: "white"
                    },

                    ticks: {

                        color: "white",

                        callback: function(value) {
                            return value.toLocaleString();
                        }

                    },

                    grid: {
                        color: "#555"
                    }

                }

            },

            plugins: {

                legend: {

                    position: "top",

                    labels: {
                        color: "white",
                        usePointStyle: true
                    }

                },

                tooltip: {

                    callbacks: {

                        title: function(items) {

                            return formatDate(
                                items[0].parsed.x
                            );

                        },

                        label: function(context) {

                            return context.dataset.label +
                                ": " +
                                context.parsed.y.toLocaleString() +
                                " views";

                        },

                        afterLabel: function(context) {

                            return "Source: " +
                                context.raw.source;

                        }

                    }

                }

            }

        }

    });

}


// =====================================================
// 11. UPDATE GRAPH
// =====================================================

function updateComparison() {

    const selectedVideos = getSelectedVideos();

    if (selectedVideos.length === 0) {

        comparisonChart.data.datasets = [];

        comparisonChart.options.scales.x.min = undefined;
        comparisonChart.options.scales.x.max = undefined;
        comparisonChart.options.scales.y.max = undefined;

        comparisonChart.update();

        statusElement.textContent =
            "No videos selected.";

        return;

    }

    const limits = calculateLimits(selectedVideos);

    comparisonChart.data.datasets =
        createDatasets(selectedVideos);

    // Recalculate the X-axis

    comparisonChart.options.scales.x.min =
        limits.xMin;

    comparisonChart.options.scales.x.max =
        limits.xMax;

    // Recalculate the Y-axis

    comparisonChart.options.scales.y.max =
        limits.yMax;

    comparisonChart.update();

    statusElement.textContent =
        `${selectedVideos.length} of ${loadedVideos.length} videos selected.`;

}


// =====================================================
// 12. LOAD ALL VIDEOS
// =====================================================

async function startComparison() {

    statusElement.textContent =
        "Loading video histories...";

    try {

        const results = await Promise.allSettled(

            comparisonSettings.videos.map((video, index) =>
                loadVideo(video, index)
            )

        );

        const errors = [];

        results.forEach((result, index) => {

            if (result.status === "fulfilled") {

                loadedVideos.push(result.value);

            } else {

                errors.push(
                    comparisonSettings.videos[index].name +
                    ": " +
                    result.reason.message
                );

            }

        });

        if (loadedVideos.length === 0) {

            throw new Error(
                errors.join(" | ") ||
                "No video histories could be loaded."
            );

        }

        // Build page

        updateComparisonTable(loadedVideos);

        createVideoSelectors(loadedVideos);

        createChart();

        updateComparison();

        if (errors.length > 0) {

            statusElement.textContent +=
                " | Failed: " + errors.join(" | ");

            console.warn("Video loading errors:", errors);

        }

    }

    catch (error) {

        statusElement.textContent =
            "Comparison error: " + error.message;

        console.error(error);

    }

}


// =====================================================
// 13. START
// =====================================================

startComparison();
