
(() => {
    "use strict";

    // =========================================================
    // SHOPKEEPER GLOBAL LEADERBOARD
    // Supabase + Anonymous Authentication
    // =========================================================

    const SUPABASE_URL = "https://vupjojblarammjuucogn.supabase.co";
    const SUPABASE_KEY = "sb_publishable_iKJ016wlGCA9VYAA0wFp8Q_7rGRjRQF";

    const TABLE = "leaderboard";
    const USERNAME_KEY = "shopkeeper_leaderboard_username_v1";
    const SAVE_KEYS = ["shopkeeper_save_v2", "shopkeeper_save"];

    let db = null;
    let currentUser = null;
    let username = localStorage.getItem(USERNAME_KEY) || "";
    let isOpen = false;
    let isBusy = false;
    let lastUploadedScore = -1;

    // ---------------------------------------------------------
    // STYLES
    // ---------------------------------------------------------

    const style = document.createElement("style");
    style.textContent = `
        #skLeaderboardOverlay {
            position: fixed;
            inset: 0;
            z-index: 99999;
            display: none;
            align-items: center;
            justify-content: center;
            padding: 16px;
            background: rgba(0,0,0,.76);
            backdrop-filter: blur(9px);
            font-family: inherit;
        }

        #skLeaderboardOverlay.active {
            display: flex;
            animation: skLbFade .2s ease;
        }

        @keyframes skLbFade {
            from { opacity: 0; }
            to { opacity: 1; }
        }

        #skLeaderboard {
            width: min(520px, 100%);
            max-height: 85vh;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            color: #effff4;
            background: #101b15;
            border: 1px solid rgba(130,255,170,.2);
            border-radius: 20px;
            box-shadow: 0 25px 90px rgba(0,0,0,.6);
            animation: skLbPop .22s ease;
        }

        @keyframes skLbPop {
            from { transform: translateY(12px) scale(.97); }
            to { transform: translateY(0) scale(1); }
        }

        .sk-lb-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 21px;
            border-bottom: 1px solid rgba(255,255,255,.08);
        }

        .sk-lb-header h2 {
            margin: 0;
            font-size: 22px;
            font-weight: 900;
            letter-spacing: 1px;
        }

        .sk-lb-header small {
            display: block;
            margin-bottom: 5px;
            color: #83d99c;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 2px;
        }

        .sk-lb-close {
            width: 36px;
            height: 36px;
            border: 1px solid rgba(255,255,255,.12);
            border-radius: 10px;
            color: white;
            background: rgba(255,255,255,.06);
            cursor: pointer;
            font-size: 17px;
        }

        .sk-lb-close:hover {
            background: rgba(255,255,255,.14);
        }

        .sk-lb-content {
            overflow-y: auto;
            padding: 18px;
        }

        .sk-lb-status {
            margin-bottom: 14px;
            color: #91a99a;
            font-size: 12px;
            text-align: center;
        }

        .sk-lb-player {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            padding: 14px;
            margin-bottom: 9px;
            border: 1px solid rgba(255,255,255,.07);
            border-radius: 13px;
            background: rgba(255,255,255,.035);
        }

        .sk-lb-player.me {
            border-color: rgba(104,255,148,.5);
            background: rgba(55,180,95,.12);
        }

        .sk-lb-left {
            display: flex;
            align-items: center;
            gap: 12px;
            min-width: 0;
        }

        .sk-lb-rank {
            display: grid;
            place-items: center;
            width: 35px;
            height: 35px;
            flex-shrink: 0;
            border-radius: 10px;
            color: #c9e8d1;
            background: rgba(255,255,255,.08);
            font-weight: 900;
        }

        .sk-lb-player:nth-child(1) .sk-lb-rank {
            color: #17130a;
            background: #f4c84a;
        }

        .sk-lb-player:nth-child(2) .sk-lb-rank {
            color: #171717;
            background: #c5d0d5;
        }

        .sk-lb-player:nth-child(3) .sk-lb-rank {
            color: #211309;
            background: #c68b5b;
        }

        .sk-lb-name {
            overflow: hidden;
            color: #f0fff3;
            font-size: 14px;
            font-weight: 800;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .sk-lb-you {
            margin-left: 5px;
            color: #79e99b;
            font-size: 9px;
            letter-spacing: .5px;
        }

        .sk-lb-score {
            flex-shrink: 0;
            color: #8ee8a7;
            font-size: 13px;
            font-weight: 900;
        }

        .sk-lb-self {
            padding: 15px;
            margin-bottom: 15px;
            border: 1px solid rgba(113,255,153,.25);
            border-radius: 13px;
            background: rgba(48,150,80,.1);
        }

        .sk-lb-self small {
            color: #8fbaa0;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 1px;
        }

        .sk-lb-self strong {
            display: block;
            margin-top: 5px;
            color: #8df0a7;
            font-size: 23px;
        }

        .sk-lb-empty {
            padding: 35px 12px;
            color: #9aafa0;
            text-align: center;
            font-size: 13px;
        }

        .sk-lb-error {
            padding: 13px;
            margin-bottom: 12px;
            border: 1px solid rgba(255,100,100,.25);
            border-radius: 10px;
            color: #ffaaaa;
            background: rgba(180,50,50,.1);
            font-size: 12px;
            line-height: 1.5;
        }

        .sk-lb-form {
            display: flex;
            flex-direction: column;
            gap: 12px;
            padding: 8px 0;
        }

        .sk-lb-form p {
            margin: 0;
            color: #a9c1af;
            font-size: 13px;
            line-height: 1.6;
        }

        .sk-lb-form input {
            width: 100%;
            box-sizing: border-box;
            padding: 14px;
            border: 1px solid rgba(140,255,170,.2);
            border-radius: 10px;
            outline: none;
            color: white;
            background: #17271d;
            font: inherit;
        }

        .sk-lb-form input:focus {
            border-color: #79e99b;
        }

        .sk-lb-submit {
            padding: 14px;
            border: 0;
            border-radius: 10px;
            color: #102016;
            background: #83e99e;
            cursor: pointer;
            font: inherit;
            font-size: 12px;
            font-weight: 900;
            letter-spacing: 1px;
        }

        .sk-lb-submit:disabled {
            opacity: .5;
            cursor: wait;
        }

        .sk-lb-footer {
            padding: 12px 18px;
            border-top: 1px solid rgba(255,255,255,.07);
            color: #718879;
            font-size: 10px;
            text-align: center;
        }

        @media(max-width: 480px) {
            #skLeaderboard {
                max-height: 90vh;
                border-radius: 15px;
            }

            .sk-lb-header {
                padding: 16px;
            }

            .sk-lb-content {
                padding: 13px;
            }
        }
    `;
    document.head.appendChild(style);

    // ---------------------------------------------------------
    // CREATE LEADERBOARD UI
    // ---------------------------------------------------------

    const overlay = document.createElement("div");
    overlay.id = "skLeaderboardOverlay";

    overlay.innerHTML = `
        <section id="skLeaderboard">
            <header class="sk-lb-header">
                <div>
                    <small>SHOPKEEPER GLOBAL</small>
                    <h2>🏆 LEADERBOARD</h2>
                </div>
                <button class="sk-lb-close" id="skLbClose">✕</button>
            </header>

            <div class="sk-lb-content" id="skLbContent">
                <div class="sk-lb-empty">Loading leaderboard...</div>
            </div>

            <footer class="sk-lb-footer">
                GLOBAL RANKINGS · TOTAL SALES
            </footer>
        </section>
    `;

    document.body.appendChild(overlay);

    const content = document.getElementById("skLbContent");

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function formatMoney(value) {
        return "$" + Number(value || 0).toLocaleString("en-US", {
            maximumFractionDigits: 0
        });
    }

    function showError(message) {
        content.innerHTML = `
            <div class="sk-lb-error">${escapeHTML(message)}</div>
            <div class="sk-lb-empty">
                Check your connection and try again.
            </div>
        `;
    }

    // ---------------------------------------------------------
    // READ EXISTING GAME SAVE
    // ---------------------------------------------------------

    function findTotalSales(object) {
        if (!object || typeof object !== "object") return null;

        if (
            Object.prototype.hasOwnProperty.call(object, "totalSales") &&
            Number.isFinite(Number(object.totalSales))
        ) {
            return Math.max(0, Number(object.totalSales));
        }

        for (const value of Object.values(object)) {
            if (value && typeof value === "object") {
                const result = findTotalSales(value);
                if (result !== null) return result;
            }
        }

        return null;
    }

    function getLocalSales() {
        let best = 0;

        for (const key of SAVE_KEYS) {
            try {
                const raw = localStorage.getItem(key);
                if (!raw) continue;

                const parsed = JSON.parse(raw);
                const result = findTotalSales(parsed);

                if (result !== null) {
                    best = Math.max(best, result);
                }
            } catch (error) {
                console.warn("[Leaderboard] Could not read save:", error);
            }
        }

        return Math.floor(best);
    }

    // ---------------------------------------------------------
    // CONNECT TO SUPABASE
    // ---------------------------------------------------------

    async function initializeSupabase() {
        if (db && currentUser) return currentUser;

        if (!window.supabase || !window.supabase.createClient) {
            throw new Error("Supabase library did not load. Refresh the page.");
        }

        if (!db) {
            db = window.supabase.createClient(
                SUPABASE_URL,
                SUPABASE_KEY
            );
        }

        const { data: sessionData, error: sessionError } =
            await db.auth.getSession();

        if (sessionError) throw sessionError;

        let user = sessionData.session?.user;

        if (!user) {
            const { data, error } = await db.auth.signInAnonymously();

            if (error) throw error;

            user = data.user;
        }

        if (!user) {
            throw new Error("Could not create your player identity.");
        }

        currentUser = user;
        return currentUser;
    }

    // ---------------------------------------------------------
    // USERNAME SETUP
    // ---------------------------------------------------------

    function showUsernameSetup() {
        content.innerHTML = `
            <div class="sk-lb-form">
                <div style="font-size:38px;text-align:center;">🏪</div>
                <h3 style="margin:0;text-align:center;">CHOOSE YOUR USERNAME</h3>
                <p>
                    Create a public username for the global leaderboard.
                    You do not need an email or password.
                </p>
                <input
                    id="skLbUsername"
                    type="text"
                    minlength="3"
                    maxlength="20"
                    placeholder="Your username"
                    autocomplete="nickname"
                >
                <p>3–20 characters. Choose a nickname, not personal information.</p>
                <button class="sk-lb-submit" id="skLbSaveUsername">
                    JOIN GLOBAL LEADERBOARD
                </button>
                <div id="skLbFormError"></div>
            </div>
        `;

        const input = document.getElementById("skLbUsername");
        const submit = document.getElementById("skLbSaveUsername");

        submit.addEventListener("click", async () => {
            const value = input.value.trim();
            const errorBox = document.getElementById("skLbFormError");

            if (value.length < 3 || value.length > 20) {
                errorBox.innerHTML = `
                    <div class="sk-lb-error">
                        Your username must be between 3 and 20 characters.
                    </div>
                `;
                return;
            }

            submit.disabled = true;
            submit.textContent = "CONNECTING...";

            try {
                await initializeSupabase();

                username = value;
                localStorage.setItem(USERNAME_KEY, username);

                await syncScore();
                await refreshLeaderboard();

            } catch (error) {
                console.error("[Leaderboard]", error);

                errorBox.innerHTML = `
                    <div class="sk-lb-error">
                        ${escapeHTML(error.message || "Something went wrong.")}
                    </div>
                `;

                submit.disabled = false;
                submit.textContent = "JOIN GLOBAL LEADERBOARD";
            }
        });

        input.addEventListener("keydown", event => {
            if (event.key === "Enter") submit.click();
        });

        input.focus();
    }

    // ---------------------------------------------------------
    // UPLOAD PLAYER SCORE
    // ---------------------------------------------------------

    async function syncScore() {
        if (!currentUser || !username) return;

        const localScore = getLocalSales();

        if (localScore === lastUploadedScore) return;

        const { data: existing, error: readError } = await db
            .from(TABLE)
            .select("total_sales")
            .eq("user_id", currentUser.id)
            .maybeSingle();

        if (readError) throw readError;

        const oldScore = Number(existing?.total_sales || 0);
        const bestScore = Math.max(localScore, oldScore);

        const { error: uploadError } = await db
            .from(TABLE)
            .upsert({
                user_id: currentUser.id,
                username: username,
                total_sales: bestScore,
                updated_at: new Date().toISOString()
            }, {
                onConflict: "user_id"
            });

        if (uploadError) throw uploadError;

        lastUploadedScore = localScore;
    }

    // ---------------------------------------------------------
    // LOAD GLOBAL RANKINGS
    // ---------------------------------------------------------

    async function refreshLeaderboard() {
        content.innerHTML = `
            <div class="sk-lb-empty">Loading global rankings...</div>
        `;

        try {
            await initializeSupabase();

            if (!username) {
                showUsernameSetup();
                return;
            }

            await syncScore();

            const { data: players, error } = await db
                .from(TABLE)
                .select("user_id, username, total_sales")
                .order("total_sales", { ascending: false })
                .order("updated_at", { ascending: true })
                .limit(50);

            if (error) throw error;

            const { data: ownEntry, error: ownError } = await db
                .from(TABLE)
                .select("total_sales")
                .eq("user_id", currentUser.id)
                .maybeSingle();

            if (ownError) throw ownError;

            const ownScore = Number(ownEntry?.total_sales || 0);

            const { count, error: rankError } = await db
                .from(TABLE)
                .select("id", { count: "exact", head: true })
                .gt("total_sales", ownScore);

            if (rankError) throw rankError;

            const rank = (count || 0) + 1;

            let html = `
                <div class="sk-lb-self">
                    <small>YOUR GLOBAL POSITION</small>
                    <strong>#${rank.toLocaleString("en-US")}</strong>
                    <small>
                        ${formatMoney(ownScore)} TOTAL SALES
                    </small>
                </div>

                <div class="sk-lb-status">
                    TOP 50 PLAYERS · UPDATED LIVE WHEN REFRESHED
                </div>
            `;

            if (!players || players.length === 0) {
                html += `
                    <div class="sk-lb-empty">
                        No players yet. Be the first to make sales!
                    </div>
                `;
            } else {
                players.forEach((player, index) => {
                    const isMe = player.user_id === currentUser.id;

                    html += `
                        <div class="sk-lb-player ${isMe ? "me" : ""}">
                            <div class="sk-lb-left">
                                <div class="sk-lb-rank">
                                    ${index + 1}
                                </div>
                                <div class="sk-lb-name">
                                    ${escapeHTML(player.username)}
                                    ${isMe ? '<span class="sk-lb-you">YOU</span>' : ""}
                                </div>
                            </div>

                            <div class="sk-lb-score">
                                ${formatMoney(player.total_sales)}
                            </div>
                        </div>
                    `;
                });
            }

            content.innerHTML = html;

        } catch (error) {
            console.error("[Leaderboard]", error);
            showError(error.message || "Could not load leaderboard.");
        }
    }

    // ---------------------------------------------------------
    // OPEN / CLOSE
    // ---------------------------------------------------------

    async function openLeaderboard() {
        isOpen = true;
        overlay.classList.add("active");

        content.innerHTML = `
            <div class="sk-lb-empty">Connecting to global leaderboard...</div>
        `;

        try {
            await initializeSupabase();

            if (!username) {
                showUsernameSetup();
                return;
            }

            await refreshLeaderboard();

        } catch (error) {
            console.error("[Leaderboard]", error);
            showError(error.message || "Could not connect to Supabase.");
        }
    }

    function closeLeaderboard() {
        isOpen = false;
        overlay.classList.remove("active");
    }

    document.getElementById("skLbClose").addEventListener(
        "click",
        closeLeaderboard
    );

    overlay.addEventListener("click", event => {
        if (event.target === overlay) closeLeaderboard();
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && isOpen) {
            closeLeaderboard();
        }
    });

    // ---------------------------------------------------------
    // CONNECT EXISTING LEADERBOARD BUTTON
    // ---------------------------------------------------------

    const leaderboardButton = document.getElementById("leaderboardButton");

    if (leaderboardButton) {
        leaderboardButton.addEventListener("click", event => {
            event.preventDefault();
            event.stopImmediatePropagation();
            openLeaderboard();
        }, true);
    } else {
        console.warn("[Leaderboard] leaderboardButton was not found.");
    }

    // ---------------------------------------------------------
    // AUTOMATIC SCORE SYNC
    // ---------------------------------------------------------

    async function backgroundSync() {
        if (!username || !currentUser) return;

        try {
            await syncScore();

            if (isOpen) {
                await refreshLeaderboard();
            }
        } catch (error) {
            console.warn("[Leaderboard] Background sync failed:", error);
        }
    }

    // Sync periodically while the game is running.
    setInterval(backgroundSync, 15000);

    // Sync when the player returns to the game tab.
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) backgroundSync();
    });

    console.log("[Shopkeeper] Global leaderboard loaded.");

})();
