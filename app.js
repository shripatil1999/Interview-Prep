/* app.js
   Renders the Interview Prep stations from data.js,
   tracks checkbox progress in localStorage,
   and updates gauge + status summaries.
*/

(function () {
    "use strict";

    const STORAGE_KEY = "prep_console_progress_v1";

    const stationGridEl = document.getElementById("stationGrid");
    const gaugeSvg = document.getElementById("gaugeSvg");
    const gaugePct = document.getElementById("gaugePct");
    const headerSub = document.getElementById("headerSub");
    const weekTabs = document.getElementById("weekTabs");
    const lastSavedEl = document.getElementById("lastSaved");
    const resetBtn = document.getElementById("resetBtn");

    if (!stationGridEl || !gaugeSvg || !gaugePct || !headerSub || !weekTabs || !lastSavedEl || !resetBtn) {
        return;
    }

    if (!Array.isArray(window.SECTIONS) || !window.WEEK_TITLES || !Array.isArray(window.FINAL_CHECKLIST)) {
        headerSub.textContent = "Missing or invalid data source.";
        return;
    }

    let selectedWeek = "all";
    let progress = loadProgress();

    buildGaugeSkeleton();
    render();
    wireEvents();
    updateLastSavedText();

    function wireEvents() {
        weekTabs.addEventListener("click", function (event) {
            const tab = event.target.closest("button.tab");
            if (!tab) {
                return;
            }

            selectedWeek = tab.dataset.week || "all";
            for (const btn of weekTabs.querySelectorAll("button.tab")) {
                btn.classList.toggle("active", btn === tab);
            }
            render();
        });

        stationGridEl.addEventListener("change", function (event) {
            const input = event.target;
            if (!(input instanceof HTMLInputElement) || input.type !== "checkbox") {
                return;
            }

            const key = input.dataset.key;
            if (!key) {
                return;
            }

            progress[key] = input.checked;
            saveProgress(progress);
            updateLastSavedText();
            render();
        });

        resetBtn.addEventListener("click", function () {
            const shouldReset = window.confirm("Reset all checklist progress?");
            if (!shouldReset) {
                return;
            }

            progress = {};
            saveProgress(progress);
            updateLastSavedText();
            render();
        });
    }

    function render() {
        const grouped = groupByWeek(window.SECTIONS);
        stationGridEl.innerHTML = "";

        stationGridEl.appendChild(buildGuideOverview());

        for (const week of Object.keys(grouped).sort(function (a, b) { return Number(a) - Number(b); })) {
            if (selectedWeek !== "all" && selectedWeek !== String(week)) {
                continue;
            }

            const weekWrap = document.createElement("section");
            weekWrap.className = "week-group";

            const weekTitle = document.createElement("h2");
            weekTitle.className = "week-group-title";
            weekTitle.textContent = "Week " + week + " - " + (window.WEEK_TITLES[week] || "");

            const cards = document.createElement("div");
            cards.className = "station-grid";

            for (const section of grouped[week]) {
                cards.appendChild(buildStation(section));
            }

            weekWrap.appendChild(weekTitle);
            weekWrap.appendChild(cards);
            stationGridEl.appendChild(weekWrap);
        }

        stationGridEl.appendChild(buildFinalChecklistCard());

        const stats = computeGlobalStats(window.SECTIONS);
        updateGauge(stats.percent);
        headerSub.textContent = stats.done + " / " + stats.total + " prompts completed";
    }

    function buildGuideOverview() {
        const panel = document.createElement("section");
        panel.className = "guide-overview";

        const title = document.createElement("h2");
        title.textContent = "Interview Prep Guide - Fullstack .NET + React Developer";

        const subtitle = document.createElement("p");
        subtitle.textContent = "Tailored to your stack, resume, and IIoT project.";

        const list = document.createElement("ul");
        list.className = "overview-points";

        const points = [
            "Use this as a 4-week plan, or compress/extend based on your timeline.",
            "Every section contains review topics and likely interview questions.",
            "Prioritize the Resume Deep-Dive section before the rest.",
        ];

        for (const item of points) {
            const li = document.createElement("li");
            li.textContent = item;
            list.appendChild(li);
        }

        const miniPlan = document.createElement("div");
        miniPlan.className = "mini-plan";

        for (const key of Object.keys(window.WEEK_TITLES).sort(function (a, b) { return Number(a) - Number(b); })) {
            const row = document.createElement("div");
            row.className = "mini-plan-row";

            const left = document.createElement("span");
            left.className = "mini-plan-week";
            left.textContent = "Week " + key;

            const right = document.createElement("span");
            right.className = "mini-plan-focus";
            right.textContent = window.WEEK_TITLES[key];

            row.appendChild(left);
            row.appendChild(right);
            miniPlan.appendChild(row);
        }

        panel.appendChild(title);
        panel.appendChild(subtitle);
        panel.appendChild(list);
        panel.appendChild(miniPlan);
        return panel;
    }

    function buildStation(section) {
        const article = document.createElement("article");
        article.className = "station";

        const head = document.createElement("div");
        head.className = "station-head";

        const num = document.createElement("span");
        num.className = "station-num";
        num.textContent = "S-" + String(section.num).padStart(2, "0");

        const title = document.createElement("h3");
        title.className = "station-title";
        title.textContent = section.title;

        const dot = document.createElement("span");
        dot.className = "status-dot";

        const sectionStats = computeSectionStats(section);
        if (sectionStats.done === sectionStats.total && sectionStats.total > 0) {
            dot.classList.add("done");
        } else if (sectionStats.done > 0) {
            dot.classList.add("in-progress");
        }

        head.appendChild(num);
        head.appendChild(title);
        head.appendChild(dot);

        // Add description if it exists
        if (section.description) {
            const descEl = document.createElement("p");
            descEl.className = "station-description";
            descEl.textContent = section.description;
            article.appendChild(head);
            article.appendChild(descEl);
        } else {
            article.appendChild(head);
        }

        const progressRow = document.createElement("div");
        progressRow.className = "station-progress-row";

        const bar = document.createElement("div");
        bar.className = "station-bar";

        const fill = document.createElement("div");
        fill.className = "station-bar-fill";
        fill.style.width = sectionStats.percent + "%";

        const fraction = document.createElement("span");
        fraction.className = "station-fraction";
        fraction.textContent = sectionStats.done + "/" + sectionStats.total;

        bar.appendChild(fill);
        progressRow.appendChild(bar);
        progressRow.appendChild(fraction);

        // Add key points if they exist
        if (section.keyPoints && section.keyPoints.length > 0) {
            const keyPointsLabel = document.createElement("div");
            keyPointsLabel.className = "section-label";
            keyPointsLabel.textContent = "📋 Key Learning Points";

            const keyPointsList = document.createElement("ul");
            keyPointsList.className = "key-points-list";

            for (const point of section.keyPoints) {
                const li = document.createElement("li");
                li.textContent = point;
                keyPointsList.appendChild(li);
            }

            article.appendChild(progressRow);
            article.appendChild(keyPointsLabel);
            article.appendChild(keyPointsList);
        } else {
            article.appendChild(progressRow);
        }

        const chips = document.createElement("div");
        chips.className = "chips";
        for (const topic of section.topics) {
            const chip = document.createElement("span");
            chip.className = "chip";
            chip.textContent = topic;
            chips.appendChild(chip);
        }

        const topicsLabel = document.createElement("div");
        topicsLabel.className = "section-label";
        topicsLabel.textContent = "🎯 Topics to Cover";

        article.appendChild(topicsLabel);
        article.appendChild(chips);

        const qList = document.createElement("ul");
        qList.className = "questions";

        const questionsLabel = document.createElement("div");
        questionsLabel.className = "section-label";
        questionsLabel.textContent = "❓ Interview Questions";

        section.questions.forEach(function (question, idx) {
            const item = document.createElement("li");
            item.className = "q-item";

            const id = "q_" + section.id + "_" + idx;
            const key = section.id + "::" + idx;

            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.id = id;
            cb.dataset.key = key;
            cb.checked = Boolean(progress[key]);

            const label = document.createElement("label");
            label.setAttribute("for", id);
            label.textContent = question;

            item.appendChild(cb);
            item.appendChild(label);
            qList.appendChild(item);
        });

        article.appendChild(questionsLabel);
        article.appendChild(qList);

        return article;
    }

    function buildFinalChecklistCard() {
        const wrap = document.createElement("section");
        wrap.className = "week-group";

        const title = document.createElement("h2");
        title.className = "week-group-title";
        title.textContent = "Final Week Checklist";

        const card = document.createElement("article");
        card.className = "station final-panel";

        const head = document.createElement("div");
        head.className = "station-head";

        const num = document.createElement("span");
        num.className = "station-num";
        num.textContent = "S-15";

        const cardTitle = document.createElement("h3");
        cardTitle.className = "station-title";
        cardTitle.textContent = "Execution Checklist";

        const dot = document.createElement("span");
        dot.className = "status-dot";

        const stats = computeFinalChecklistStats();
        if (stats.done === stats.total && stats.total > 0) {
            dot.classList.add("done");
        } else if (stats.done > 0) {
            dot.classList.add("in-progress");
        }

        head.appendChild(num);
        head.appendChild(cardTitle);
        head.appendChild(dot);

        const progressRow = document.createElement("div");
        progressRow.className = "station-progress-row";

        const bar = document.createElement("div");
        bar.className = "station-bar";

        const fill = document.createElement("div");
        fill.className = "station-bar-fill";
        fill.style.width = stats.percent + "%";

        const fraction = document.createElement("span");
        fraction.className = "station-fraction";
        fraction.textContent = stats.done + "/" + stats.total;

        bar.appendChild(fill);
        progressRow.appendChild(bar);
        progressRow.appendChild(fraction);

        const list = document.createElement("ul");
        list.className = "questions";

        window.FINAL_CHECKLIST.forEach(function (task, idx) {
            const item = document.createElement("li");
            item.className = "q-item";

            const id = "final_" + idx;
            const key = "final::" + idx;

            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.id = id;
            cb.dataset.key = key;
            cb.checked = Boolean(progress[key]);

            const label = document.createElement("label");
            label.setAttribute("for", id);
            label.textContent = task;

            item.appendChild(cb);
            item.appendChild(label);
            list.appendChild(item);
        });

        card.appendChild(head);
        card.appendChild(progressRow);
        card.appendChild(list);

        wrap.appendChild(title);
        wrap.appendChild(card);
        return wrap;
    }

    function computeSectionStats(section) {
        const total = section.questions.length;
        let done = 0;

        for (let idx = 0; idx < total; idx += 1) {
            const key = section.id + "::" + idx;
            if (progress[key]) {
                done += 1;
            }
        }

        return {
            total: total,
            done: done,
            percent: total ? Math.round((done / total) * 100) : 0,
        };
    }

    function computeFinalChecklistStats() {
        const total = window.FINAL_CHECKLIST.length;
        let done = 0;

        for (let idx = 0; idx < total; idx += 1) {
            const key = "final::" + idx;
            if (progress[key]) {
                done += 1;
            }
        }

        return {
            total: total,
            done: done,
            percent: total ? Math.round((done / total) * 100) : 0,
        };
    }

    function computeGlobalStats(sections) {
        let total = 0;
        let done = 0;

        for (const section of sections) {
            total += section.questions.length;
            for (let idx = 0; idx < section.questions.length; idx += 1) {
                if (progress[section.id + "::" + idx]) {
                    done += 1;
                }
            }
        }

        total += window.FINAL_CHECKLIST.length;
        for (let idx = 0; idx < window.FINAL_CHECKLIST.length; idx += 1) {
            if (progress["final::" + idx]) {
                done += 1;
            }
        }

        return {
            total: total,
            done: done,
            percent: total ? Math.round((done / total) * 100) : 0,
        };
    }

    function groupByWeek(sections) {
        return sections.reduce(function (acc, section) {
            const weekKey = String(section.week);
            if (!acc[weekKey]) {
                acc[weekKey] = [];
            }
            acc[weekKey].push(section);
            return acc;
        }, {});
    }

    function buildGaugeSkeleton() {
        while (gaugeSvg.firstChild) {
            gaugeSvg.removeChild(gaugeSvg.firstChild);
        }

        const NS = "http://www.w3.org/2000/svg";

        for (let i = 0; i < 20; i += 1) {
            const angle = (i / 20) * Math.PI * 2;
            const x1 = 100 + Math.cos(angle) * 76;
            const y1 = 100 + Math.sin(angle) * 76;
            const x2 = 100 + Math.cos(angle) * 82;
            const y2 = 100 + Math.sin(angle) * 82;

            const tick = document.createElementNS(NS, "line");
            tick.setAttribute("x1", String(x1));
            tick.setAttribute("y1", String(y1));
            tick.setAttribute("x2", String(x2));
            tick.setAttribute("y2", String(y2));
            tick.setAttribute("class", "gauge-tick");
            gaugeSvg.appendChild(tick);
        }

        const track = document.createElementNS(NS, "circle");
        track.setAttribute("cx", "100");
        track.setAttribute("cy", "100");
        track.setAttribute("r", "62");
        track.setAttribute("class", "gauge-track");

        const progressArc = document.createElementNS(NS, "circle");
        progressArc.setAttribute("cx", "100");
        progressArc.setAttribute("cy", "100");
        progressArc.setAttribute("r", "62");
        progressArc.setAttribute("class", "gauge-progress");
        progressArc.setAttribute("id", "gaugeProgress");

        gaugeSvg.appendChild(track);
        gaugeSvg.appendChild(progressArc);
    }

    function updateGauge(percent) {
        const progressArc = document.getElementById("gaugeProgress");
        if (!progressArc) {
            return;
        }

        const radius = 62;
        const circumference = 2 * Math.PI * radius;
        const clamped = Math.max(0, Math.min(100, percent));

        progressArc.setAttribute("stroke-dasharray", String((clamped / 100) * circumference) + " " + String(circumference));

        if (clamped < 34) {
            progressArc.setAttribute("stroke", "#F5A623");
        } else if (clamped < 70) {
            progressArc.setAttribute("stroke", "#2DD4BF");
        } else {
            progressArc.setAttribute("stroke", "#34D399");
        }

        gaugePct.textContent = String(clamped) + "%";
    }

    function loadProgress() {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                return {};
            }
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === "object" ? parsed : {};
        } catch (_err) {
            return {};
        }
    }

    function saveProgress(value) {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
        } catch (_err) {
            // Ignore localStorage failures (private mode / quota / disabled).
        }
    }

    function updateLastSavedText() {
        const now = new Date();
        const dateText = now.toLocaleDateString();
        const timeText = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        lastSavedEl.textContent = "Last saved: " + dateText + " " + timeText;
    }
})();
