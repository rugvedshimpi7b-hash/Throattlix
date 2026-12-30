

// API Endpoint
const API_URL = "/api/test";

// Statistics
let totalRequests = 0;
let allowedRequests = 0;
let blockedRequests = 0;

let maxRequests = 0;
let remainingRequests = 0;

let resetTime = null;
let isRunning = false;

// SELECT HTML ELEMENTS

const totalElement =
    document.getElementById("totalRequests");

const allowedElement =
    document.getElementById("allowedRequests");

const blockedElement =
    document.getElementById("blockedRequests");

const remainingElement =
    document.getElementById("remainingRequests");

const countdownElement =
    document.getElementById("countdown");

const quotaText =
    document.getElementById("quotaText");

const progressFill =
    document.getElementById("progressFill");

const responseMessage =
    document.getElementById("responseMessage");

const requestHistory =
    document.getElementById("requestHistory");

const sendBtn =
    document.getElementById("sendBtn");

const burstBtn =
    document.getElementById("burstBtn");

const clearBtn =
    document.getElementById("clearBtn");

const timerCircle =
    document.querySelector(".timer-circle");

const serverStatus =
    document.getElementById("serverStatus");

const statusContainer =
    document.querySelector(".server-status");

// UPDATE STATISTICS

function updateStatistics() {

    totalElement.textContent = totalRequests;

    allowedElement.textContent = allowedRequests;

    blockedElement.textContent = blockedRequests;

    remainingElement.textContent =
        maxRequests > 0 ? remainingRequests : "--";
}

// UPDATE SERVER STATUS

function updateServerStatus(online) {

    if (online) {

        serverStatus.textContent = "API Online";

        statusContainer.className =
            "server-status online";

    } else {

        serverStatus.textContent = "Connection Failed";

        statusContainer.className =
            "server-status offline";
    }
}

// UPDATE PROGRESS BAR

function updateProgressBar() {

    if (maxRequests <= 0) {
        return;
    }

    const usedRequests =
        maxRequests - remainingRequests;

    const percentage =
        (usedRequests / maxRequests) * 100;

    quotaText.textContent =
        `${usedRequests} / ${maxRequests}`;

    progressFill.style.width =
        `${percentage}%`;

    if (percentage >= 100) {

        progressFill.style.background =
            "#fb7185";

    } else if (percentage >= 60) {

        progressFill.style.background =
            "#fbbf24";

    } else {

        progressFill.style.background =
            "linear-gradient(90deg, #8b5cf6, #60a5fa)";
    }
}

// AUTOMATIC COUNTDOWN TIMER

function updateCountdown() {

    if (resetTime === null) {
        return;
    }

    const secondsLeft = Math.max(
        0,
        Math.ceil((resetTime - Date.now()) / 1000)
    );

    countdownElement.textContent = secondsLeft;

    const degrees =
        (secondsLeft / 60) * 360;

    timerCircle.style.background =
        `conic-gradient(
        #16a36a ${degrees}deg,
        #e0f3e8 ${degrees}deg
    )`;

    if (secondsLeft === 0) {

        resetTime = null;

        remainingRequests = maxRequests;

        updateStatistics();

        updateProgressBar();

        responseMessage.textContent =
            "New time window available. Send a request.";

        responseMessage.style.color = "#34d399";
    }
}

// Update countdown without sending API requests
setInterval(updateCountdown, 250);

// ADD REQUEST TO HISTORY

function addHistory(
    requestNumber,
    status,
    latency,
    remaining
) {

    const emptyState =
        requestHistory.querySelector(".empty-state");

    if (emptyState) {

        requestHistory.innerHTML = "";
    }

    const row = document.createElement("tr");

    const time = new Date().toLocaleTimeString();

    let statusText;
    let statusClass;

    if (status === 200) {

        statusText = "200 OK";
        statusClass = "status-success";

    } else if (status === 429) {

        statusText = "429 Blocked";
        statusClass = "status-blocked";

    } else {

        statusText = String(status);
        statusClass = "status-blocked";
    }

    const values = [
        requestNumber,
        time,
        "GET",
        API_URL,
        statusText,
        `${latency} ms`,
        remaining
    ];

    values.forEach((value, index) => {

        const cell = document.createElement("td");

        if (index === 4) {

            const badge = document.createElement("span");

            badge.className = statusClass;

            badge.textContent = value;

            cell.appendChild(badge);

        } else {

            cell.textContent = value;
        }

        if (index === 2) {

            cell.style.color = "#34d399";
        }

        row.appendChild(cell);
    });

    requestHistory.prepend(row);

    // Keep only the latest 100 requests

    if (requestHistory.children.length > 100) {

        requestHistory.lastElementChild.remove();
    }
}

// SEND REQUEST TO C# BACKEND

async function sendRequest() {

    const startTime = performance.now();

    totalRequests++;

    const requestNumber = totalRequests;

    updateStatistics();

    try {

        const response = await fetch(API_URL, {

            method: "GET",

            cache: "no-store"
        });

        const message = await response.text();

        const endTime = performance.now();

        const latency =
            Math.round(endTime - startTime);

        updateServerStatus(true);

        // Read headers from C# middleware

        const limitHeader =
            response.headers.get("X-RateLimit-Limit");

        const remainingHeader =
            response.headers.get("X-RateLimit-Remaining");

        const resetHeader =
            response.headers.get("X-RateLimit-Reset");

        const limit = Number(limitHeader);

        const remaining = Number(remainingHeader);

        const resetSeconds = Number(resetHeader);

        const validHeaders =
            limitHeader !== null &&
            remainingHeader !== null &&
            resetHeader !== null &&
            Number.isInteger(limit) &&
            Number.isInteger(remaining) &&
            Number.isInteger(resetSeconds) &&
            limit > 0 &&
            remaining >= 0 &&
            remaining <= limit &&
            resetSeconds >= 0 &&
            resetSeconds <= 60;

        if (validHeaders) {

            maxRequests = limit;

            remainingRequests = remaining;

            resetTime =
                Date.now() + resetSeconds * 1000;

            updateCountdown();

            updateProgressBar();
        }

        // Successful request

        if (response.status === 200) {

            allowedRequests++;

            responseMessage.style.color =
                "#34d399";
        }

        // Blocked request

        else if (response.status === 429) {

            blockedRequests++;

            responseMessage.style.color =
                "#fb7185";
        }

        // Other HTTP errors

        else {

            responseMessage.style.color =
                "#fbbf24";
        }

        responseMessage.textContent =
            `${response.status} — ${message}`;

        if (!validHeaders) {

            responseMessage.textContent +=
                " | Rate limit headers missing or invalid.";
        }

        updateStatistics();

        addHistory(
            requestNumber,
            response.status,
            latency,
            validHeaders ? remainingRequests : "--"
        );

        return true;

    } catch (error) {

        updateServerStatus(false);

        responseMessage.textContent =
            "Unable to connect to the API. Check your backend.";

        responseMessage.style.color =
            "#fb7185";

        const latency =
            Math.round(performance.now() - startTime);

        addHistory(
            requestNumber,
            "Network Error",
            latency,
            "--"
        );

        console.error(error);

        return false;
    }
}

// RUN SINGLE OR BURST TEST

async function runTest(count) {

    if (isRunning) {
        return;
    }

    isRunning = true;

    sendBtn.disabled = true;
    burstBtn.disabled = true;
    clearBtn.disabled = true;

    try {

        for (let i = 0; i < count; i++) {

            if (count > 1) {

                burstBtn.textContent =
                    `Testing ${i + 1}/${count}`;
            }

            const connected = await sendRequest();

            if (!connected) {
                break;
            }

            if (i < count - 1) {

                await new Promise(resolve =>
                    setTimeout(resolve, 120)
                );
            }
        }

    } finally {

        sendBtn.disabled = false;
        burstBtn.disabled = false;
        clearBtn.disabled = false;

        burstBtn.textContent = "⚡ Burst Test (10)";

        isRunning = false;
    }
}

// CLEAR DASHBOARD HISTORY

function clearHistory() {

    totalRequests = 0;

    allowedRequests = 0;

    blockedRequests = 0;

    requestHistory.innerHTML = `
        <tr>
            <td colspan="7" class="empty-state">
                No requests sent yet.
            </td>
        </tr>
    `;

    responseMessage.textContent =
        "Request history cleared.";

    responseMessage.style.color =
        "#94a3b8";

    updateStatistics();
}


// BUTTON EVENT LISTENERS

sendBtn.addEventListener("click", () => {

    runTest(1);
});

burstBtn.addEventListener("click", () => {

    runTest(10);
});

clearBtn.addEventListener("click", clearHistory);

// Initialize dashboard

updateStatistics();