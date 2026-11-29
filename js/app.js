"use strict";

const game = new NumberGame();
const find = (id) => document.getElementById(id);
const screens = ["start-screen", "game-screen", "result-screen", "ranking-screen"];
const nicknameInput = find("nickname");
const board = find("board");
let nickname = "";
let countdownTimeout = null;
let timerFrame = null;
let feedbackTimeout = null;
let rankingTimeout = null;
let rankingController = null;
let rankingGeneration = 0;
let activeScreen = "start-screen";
let player = null;
let registering = false;
let saving = false;
let currentRecordKey = null;
let saved = readSaved();
let pending = saved.pending || [];

function readSaved() {
    try {
        const data = JSON.parse(localStorage.getItem("rankmaster.v1"));
        if (data && data.players && typeof data.players === "object" && Array.isArray(data.pending)) return data;
    } catch (_) { /* 저장소 차단/손상 시 새 세션으로 진행한다. */ }
    return { players: {}, pending: [] };
}
function persist() {
    try {
        localStorage.setItem("rankmaster.v1", JSON.stringify({ ...saved, pending }));
    } catch (_) {
        find("storage-warning").hidden = false;
    }
}
async function api(url, body, signal) {
    const response = await fetch(url, {
        method: body ? "POST" : "GET",
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
        signal: signal || AbortSignal.timeout(12000),
        cache: "no-store"
    });
    const data = await response.json();
    if (!response.ok) {
        const error = new Error(data.error?.message || "요청에 실패했습니다.");
        error.code = data.error?.code;
        throw error;
    }
    return data;
}
function renderPending(message) {
    find("pending-panel").hidden = pending.length === 0;
    find("pending-message").textContent = message || (pending.length + "개 기록이 전송 대기 중입니다.");
    find("resend-button").disabled = saving;
}
async function saveRecords() {
    if (saving || !pending.length) return;
    saving = true;
    renderPending("기록 저장 중…");
    try {
        // 순차 전송으로 화면 상태를 단순하게 유지한다. 응답 유실 후 재전송도 DB에서 안전하다.
        while (pending.length) {
            const record = pending[0];
            const { player: updated } = await api("/api/records", { playerId: record.playerId, timeMs: record.timeMs });
            pending.shift();
            persist();
            if (player?.id === updated.id) player = updated;
            if (record.key === currentRecordKey) {
                find("personal-best").textContent = (updated.best_time_ms / 1000).toFixed(3) + "초";
                find("save-status").textContent = "저장 완료";
            }
        }
    } catch (error) {
        if (pending.some((record) => record.key === currentRecordKey)) {
            find("save-status").textContent = "저장 실패 — 기록 다시 전송 버튼을 눌러주세요.";
        }
        renderPending("저장 실패: " + error.message + " 게임을 다시 하지 않고 재전송할 수 있습니다.");
    } finally {
        saving = false;
        find("resend-button").disabled = false;
        if (!pending.length) renderPending();
    }
}
async function openRanking() {
    clearScheduledWork();
    game.reset();
    showScreen("ranking-screen");
    find("ranking-title").focus({ preventScroll: true });
    const generation = rankingGeneration;
    async function refresh() {
        const controller = new AbortController();
        rankingController = controller;
        const timeout = setTimeout(() => controller.abort(), 12000);
        try {
            const { rankings } = await api("/api/rankings", null, controller.signal);
            if (generation !== rankingGeneration) return;
            const tbody = find("ranking-body");
            tbody.replaceChildren();
            for (const entry of rankings) {
                const row = document.createElement("tr");
                for (const value of [entry.rank, entry.nickname, (entry.best_time_ms / 1000).toFixed(3) + "초"]) {
                    const cell = document.createElement("td");
                    cell.textContent = value;
                    row.append(cell);
                }
                tbody.append(row);
            }
            find("ranking-status").textContent = rankings.length ? "최신 기록 · 약 2초마다 자동 갱신" : "아직 완료한 참가자가 없습니다.";
            const myId = player?.id || saved.players[saved.lastNickname];
            const mine = rankings.find((entry) => entry.id === myId);
            find("my-ranking").textContent = mine ? "내 순위 " + mine.rank + "위 · " + (mine.best_time_ms / 1000).toFixed(3) + "초" : "내 완료 기록 없음";
        } catch (error) {
            if (generation === rankingGeneration) find("ranking-status").textContent = "조회 실패: " + error.message + " · 자동 재시도 중";
        } finally {
            clearTimeout(timeout);
            if (generation === rankingGeneration) rankingTimeout = setTimeout(refresh, 2000);
        }
    }
    void refresh();
}

function showScreen(id)
{
    activeScreen = id;
    rankingGeneration += 1;
    clearTimeout(rankingTimeout);
    rankingController?.abort();
    for (const screen of screens)
    {
        find(screen).hidden = screen !== id;
    }
}

function clearScheduledWork()
{
    clearTimeout(countdownTimeout);
    clearTimeout(feedbackTimeout);
    cancelAnimationFrame(timerFrame);
}

function renderProgress()
{
    find("next-number").textContent = String(Math.min(game.nextNumber, 25)).padStart(2, "0");
    find("progress-text").textContent = `${game.completedCount} / 25 완료`;
}

function renderTimer()
{
    find("timer").textContent = (game.elapsedMs / 1000).toFixed(3);
    if (game.status === "playing")
    {
        timerFrame = requestAnimationFrame(renderTimer);
    }
}

function renderBoard()
{
    board.replaceChildren();
    for (const number of game.numbers)
    {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "number-button";
        button.textContent = number;
        button.dataset.number = number;
        button.setAttribute("aria-label", `${number}`);
        board.append(button);
    }
}

function beginGame()
{
    if (!player || registering) return;
    clearScheduledWork();
    game.prepare();
    showScreen("game-screen");
    find("player-name").textContent = nickname;
    find("timer").textContent = "0.000";
    find("game-message").textContent = "잠시 후 시작합니다.";
    board.hidden = true;
    find("countdown").hidden = false;
    renderBoard();
    renderProgress();

    let remaining = 3;
    find("countdown-number").textContent = remaining;
    find("exit-button").focus({ preventScroll: true });
    const tick = () =>
    {
        if (game.status !== "countdown")
        {
            return;
        }
        remaining -= 1;
        if (remaining > 0)
        {
            find("countdown-number").textContent = remaining;
            countdownTimeout = setTimeout(tick, 1000);
            return;
        }
        // 화면 표시 변경과 시작 시각 기록을 같은 작업에서 처리한다.
        find("countdown").hidden = true;
        board.hidden = false;
        game.start();
        find("game-message").textContent = "1부터 순서대로 선택하세요.";
        renderTimer();
        board.querySelector("button").focus({ preventScroll: true });
    };
    countdownTimeout = setTimeout(tick, 1000);
}

function finishGame()
{
    clearScheduledWork();
    find("result-player").textContent = nickname;
    const timeMs = Math.max(1, Math.round(game.elapsedMs));
    find("result-time").textContent = (timeMs / 1000).toFixed(3);
    find("personal-best").textContent = player.best_time_ms ? (player.best_time_ms / 1000).toFixed(3) + "초 (저장 전)" : "저장 후 표시";
    find("save-status").textContent = "저장 중…";
    currentRecordKey = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random();
    pending.push({ key: currentRecordKey, playerId: player.id, timeMs });
    persist();
    renderPending();
    void saveRecords();
    showScreen("result-screen");
    find("result-title").focus({ preventScroll: true });
}

function returnHome()
{
    clearScheduledWork();
    game.reset();
    showScreen("start-screen");
    nicknameInput.focus({ preventScroll: true });
}

find("start-form").addEventListener("submit", async (event) =>
{
    event.preventDefault();
    if (registering) return;
    const value = nicknameInput.value.trim();
    if (!/^[가-힣a-zA-Z0-9]{2,10}$/.test(value))
    {
        find("nickname-error").textContent = "한글·영문·숫자로 2~10자를 입력해주세요.";
        nicknameInput.setAttribute("aria-invalid", "true");
        nicknameInput.focus();
        return;
    }
    nicknameInput.value = value;
    find("nickname-error").textContent = "";
    nicknameInput.removeAttribute("aria-invalid");
    registering = true;
    find("start-button").disabled = true;
    find("nickname-error").textContent = "참가자 확인 중…";
    try {
        const previousId = Object.hasOwn(saved.players, value) ? saved.players[value] : undefined;
        let response;
        try {
            response = await api("/api/players", { nickname: value, ...(previousId ? { playerId: previousId } : {}) });
        } catch (error) {
            // DB 초기화로 ID가 사라진 경우에만 새 참가자로 등록한다.
            if (error.code !== "PLAYER_NOT_FOUND") throw error;
            response = await api("/api/players", { nickname: value });
        }
        player = response.player;
        nickname = value;
        saved.players[value] = player.id;
        saved.lastNickname = value;
        persist();
        find("nickname-error").textContent = "";
        registering = false;
        if (activeScreen === "start-screen") beginGame();
    } catch (error) {
        find("nickname-error").textContent = "시작 실패: " + error.message;
    } finally {
        registering = false;
        find("start-button").disabled = false;
    }
});

nicknameInput.addEventListener("input", () =>
{
    find("nickname-error").textContent = "";
    nicknameInput.removeAttribute("aria-invalid");
});

board.addEventListener("click", (event) =>
{
    const button = event.target.closest("button[data-number]");
    if (!button || button.disabled)
    {
        return;
    }
    const result = game.select(Number(button.dataset.number));
    if (result === "ignored")
    {
        return;
    }
    clearTimeout(feedbackTimeout);
    if (result === "wrong")
    {
        button.classList.remove("wrong");
        button.classList.add("wrong");
        find("game-message").textContent = `지금은 ${game.nextNumber}을(를) 선택해주세요.`;
        feedbackTimeout = setTimeout(() =>
        {
            board.querySelectorAll(".wrong").forEach((tile) => tile.classList.remove("wrong"));
            find("game-message").textContent = "다음 숫자를 찾아보세요.";
        }, 700);
        return;
    }
    board.querySelectorAll(".wrong").forEach((tile) => tile.classList.remove("wrong"));
    button.classList.add("done");
    button.disabled = true;
    button.setAttribute("aria-label", `${button.dataset.number}, 선택 완료`);
    find("game-message").textContent = "좋아요! 다음 숫자를 찾아보세요.";
    renderProgress();
    if (result === "finished")
    {
        finishGame();
    }
});

find("retry-button").addEventListener("click", beginGame);
find("home-button").addEventListener("click", returnHome);
find("exit-button").addEventListener("click", returnHome);

find("nav-home-button").addEventListener("click", returnHome);
find("ranking-home-button").addEventListener("click", returnHome);
find("ranking-button").addEventListener("click", openRanking);
find("nav-ranking-button").addEventListener("click", openRanking);
find("ranking-retry-button").addEventListener("click", () =>
{
    if (nickname)
    {
        beginGame();
    }
    else
    {
        returnHome();
    }
});
find("resend-button").addEventListener("click", saveRecords);
nicknameInput.value = saved.lastNickname || "";
renderPending();
if (pending.length) void saveRecords();
