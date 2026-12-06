(() => {
    "use strict";

    // =========================================================
    // SHOPKEEPER v0.6.1
    // SHELF-SPECIFIC DELIVERY BOXES + PHYSICAL RESTOCKING
    // =========================================================

    const canvas = document.getElementById("gameCanvas");
    const ctx = canvas.getContext("2d");
    const $ = id => document.getElementById(id);

    const ui = {
        money: $("money"),
        supply: $("supply"),
        sales: $("sales"),
        workers: $("workerCount"),
        badge: $("workerBadge"),
        prompt: $("interactionPrompt"),
        objective: $("objectiveText"),
        panel: $("panelRoot"),
        panelTitle: $("panelTitle"),
        panelEyebrow: $("panelEyebrow"),
        panelContent: $("panelContent"),
        offline: $("offlineModal"),
        toast: $("toast"),
        location: $("locationLabel")
    };

    const polishStyle = document.createElement("style");
    polishStyle.textContent = `
        .primary-button,.quick-button,button { transition: transform .16s ease, box-shadow .16s ease, filter .16s ease; }
        .primary-button:hover,.quick-button:hover,button:hover { transform: translateY(-2px); filter: brightness(1.08); box-shadow: 0 8px 22px #0003; }
        .panel:not(.hidden) { animation: skPanelIn .22s cubic-bezier(.2,.8,.2,1) both; }
        .item-card { animation: skCardIn .28s ease both; }
        .item-card:nth-child(2) { animation-delay: .035s; } .item-card:nth-child(3) { animation-delay: .07s; } .item-card:nth-child(4) { animation-delay: .105s; }
        #toast.show { animation: skToastIn .2s ease both; }
        @keyframes skPanelIn { from { opacity:0; transform:translateY(10px) scale(.985); } to { opacity:1; transform:translateY(0) scale(1); } }
        @keyframes skCardIn { from { opacity:0; transform:translateY(7px); } to { opacity:1; transform:translateY(0); } }
        @keyframes skToastIn { from { opacity:0; transform:translate(-50%,8px); } to { opacity:1; transform:translate(-50%,0); } }
    `;
    document.head.appendChild(polishStyle);

    const SAVE_KEY = "shopkeeper_save_v2";
    const OLD_KEY = "shopkeeper_save";
    const MAX_OFFLINE = 8 * 60 * 60;

    const WORLD = { width: 2500, height: 1750 };
    const GAME_HOUR_SECONDS = 60;
    const GAME_DAY_HOURS = 24;

    const player = {
        carryingBox: null,
        x: 1240,
        y: 1420,
        radius: 15,
        speed: 225,
        direction: "down",
        walk: 0,
        moving: false,
        running: false,
        carrying: null
    };

    const camera = { x: 0, y: 0 };
    const keys = {};
    const mobile = {};

    let cash = 250;
    let supply = 30;
    let totalSales = 0;
    let customersServed = 0;
    let day = 1;
    let elapsedShop = 0;

    let saveTimer = 0;
    let spawnTimer = 0;
    let trollTimer = 0;
    let uiTimer = 0;
    let toastTimer = 0;
    let footstepTimer = 0;

    let lastTime = 0;
    let nearest = null;
    let activePanel = "";
    let offlinePending = 0;
    let room = "shop";

    const shelves = [
        { id: "fruit", name: "Fruit & Veg", icon: "🍎", x: 830, y: 480, color: "#e7a04c", stock: 5, max: 12, price: 16 },
        { id: "snack", name: "Snacks", icon: "🍪", x: 1100, y: 480, color: "#d8b94d", stock: 5, max: 12, price: 18 },
        { id: "drinks", name: "Drinks", icon: "🥤", x: 1370, y: 480, color: "#65b5d1", stock: 5, max: 12, price: 20 },
        { id: "bread", name: "Bakery", icon: "🍞", x: 1640, y: 480, color: "#c58a5b", stock: 5, max: 12, price: 17 },
        { id: "fruit2", name: "Fruit & Veg", icon: "🍎", x: 830, y: 850, color: "#e7a04c", stock: 5, max: 12, price: 16 },
        { id: "snack2", name: "Snacks", icon: "🍪", x: 1100, y: 850, color: "#d8b94d", stock: 5, max: 12, price: 18 },
        { id: "drinks2", name: "Drinks", icon: "🥤", x: 1370, y: 850, color: "#65b5d1", stock: 5, max: 12, price: 20 },
        { id: "bread2", name: "Bakery", icon: "🍞", x: 1640, y: 850, color: "#c58a5b", stock: 5, max: 12, price: 17 }
    ];

    const storage = { x: 1810, y: 245, w: 620, h: 1060 };
    const checkout = { x: 1190, y: 190, w: 250, h: 112 };
    const selfCheckouts = [];

    const customers = [];
    const workers = [];
    const trolls = [];
    const fallenProducts = [];
    const particles = [];

    // Each physical carton is assigned to ONE exact shelf.
    // fruit and fruit2 are different carton types.
    const storageBoxes = [
        { id: "fruit", name: "Fruit & Veg · Shelf 1", shortName: "FRUIT 1", icon: "🍎", x: 1880, y: 1010 },
        { id: "snack", name: "Snacks · Shelf 1", shortName: "SNACK 1", icon: "🍪", x: 2000, y: 1010 },
        { id: "drinks", name: "Drinks · Shelf 1", shortName: "DRINK 1", icon: "🥤", x: 2120, y: 1010 },
        { id: "bread", name: "Bakery · Shelf 1", shortName: "BREAD 1", icon: "🍞", x: 2240, y: 1010 },
        { id: "fruit2", name: "Fruit & Veg · Shelf 2", shortName: "FRUIT 2", icon: "🍎", x: 1880, y: 1120 },
        { id: "snack2", name: "Snacks · Shelf 2", shortName: "SNACK 2", icon: "🍪", x: 2000, y: 1120 },
        { id: "drinks2", name: "Drinks · Shelf 2", shortName: "DRINK 2", icon: "🥤", x: 2120, y: 1120 },
        { id: "bread2", name: "Bakery · Shelf 2", shortName: "BREAD 2", icon: "🍞", x: 2240, y: 1120 }
    ];

    const roleData = {
        cashier: {
            name: "Cashier",
            icon: "🧾",
            cost: 180,
            wage: 5,
            desc: "Speeds up checkout and increases customer flow."
        },
        restocker: {
            name: "Restocker",
            icon: "📦",
            cost: 220,
            wage: 6,
            desc: "Collects shelf-specific cartons and restocks shelves."
        },
        janitor: {
            name: "Janitor",
            icon: "🧹",
            cost: 160,
            wage: 4,
            desc: "Keeps the shop clean and customers happy."
        },
        stocker: {
            name: "Stock manager",
            icon: "🗂️",
            cost: 300,
            wage: 8,
            desc: "Improves storage handling and reduces supply waste."
        }
    };

    // Inventory is now tracked per exact shelf ID.
    // Example: bread and bread2 are separate inventories.
    const inventory = {
        fruit: 12,
        snack: 12,
        drinks: 12,
        bread: 12,
        fruit2: 0,
        snack2: 0,
        drinks2: 0,
        bread2: 0
    };

    let upgrades = {
        storage: 0,
        shelves: 0,
        marketing: 0,
        selfCheckout: 0
    };

    const audio = {
        musicVolume: 0.35,
        sfxVolume: 0.65,
        musicEnabled: true,
        sfxEnabled: true
    };

    const musicTracks = [
        "assets/sounds/music/ost01_track01.wav",
        "assets/sounds/music/ost01_track02.wav",
        "assets/sounds/music/ost01_track03.wav",
        "assets/sounds/music/ost01_track04.wav"
    ];

    let musicAudio = null;
    let currentTrack = 0;
    let musicStarted = false;

    const sfxFiles = {
        playerWalk: "player_footsteps_walk.wav",
        playerRun: "player_footsteps_run.wav",
        pickup: "player_pickup.wav",
        drop: "player_drop.wav",
        restock: "player_restock.wav",
        door: "player_door.wav",
        interact: "player_interact.wav",

        registerOpen: "shop_register_open.wav",
        registerSale: "shop_register_sale.wav",
        customerPurchase: "shop_customer_purchase.wav",
        basket: "shop_basket.wav",
        shelfRestock: "shop_shelf_restock.wav",
        cardPayment: "shop_card_payment.wav",
        cashPayment: "shop_cash_payment.wav",
        doorbell: "shop_doorbell.wav",

        customerEnter: "customer_enter.wav",
        customerLeave: "customer_leave.wav",
        impatient: "customer_impatient.wav",
        happy: "customer_happy.wav",
        vipEnter: "customer_vip_enter.wav",
        celebrityEnter: "customer_celebrity_enter.wav",
        bigSpender: "customer_big_spender.wav",

        trollEnter: "troll_enter.wav",
        trollLaugh: "troll_laugh.wav",
        trollKnockdown: "troll_knockdown.wav",
        trollFall: "troll_product_fall.wav",
        trollEscape: "troll_escape.wav",
        trollCaught: "troll_caught.wav",

        hire: "management_hire.wav",
        employeeWork: "management_employee_work.wav",
        expansion: "management_expansion.wav",
        rebirth: "management_rebirth.wav",
        upgrade: "management_upgrade.wav",
        levelup: "management_levelup.wav",
        achievement: "management_achievement.wav",

        click: "ui_button_click.wav",
        error: "ui_error.wav",
        money: "ui_money_earned.wav",
        panelClose: "ui_panel_close.wav",
        panelOpen: "ui_panel_open.wav",
        purchase: "ui_purchase_confirm.wav",
        success: "ui_success.wav",

        ambience: "env_ambient_shop.wav",
        clock: "env_clock_tick.wav",
        fridge: "env_fridge_hum.wav",
        outside: "env_outside_ambience.wav"
    };

    const sfxCache = {};
    const sfxLastPlayed = {};

    let activeFootstep = null;

    function stopFootstep() {
        if (!activeFootstep) return;

        activeFootstep.pause();
        activeFootstep.currentTime = 0;
        activeFootstep = null;
    }

    function playFootstep(name, volume = 0.45) {
        if (!audio.sfxEnabled || audio.sfxVolume <= 0) {
            stopFootstep();
            return;
        }

        const filename = sfxFiles[name];
        if (!filename) return;

        stopFootstep();

        activeFootstep = new Audio("assets/sounds/" + filename);
        activeFootstep.volume = Math.min(1, audio.sfxVolume * volume);

        const thisFootstep = activeFootstep;

        thisFootstep.addEventListener("ended", () => {
            if (activeFootstep === thisFootstep) {
                activeFootstep = null;
            }
        });

        thisFootstep.play().catch(() => { });
    }

    function playSfx(name, volume = 1) {
        if (!audio.sfxEnabled || audio.sfxVolume <= 0) return;

        const filename = sfxFiles[name];
        if (!filename) return;

        const now = performance.now();

        if (sfxLastPlayed[name] && now - sfxLastPlayed[name] < 100) return;
        sfxLastPlayed[name] = now;

        const path = "assets/sounds/" + filename;

        let sound = sfxCache[name];

        if (!sound) {
            sound = new Audio(path);
            sfxCache[name] = sound;
        }

        const instance = sound.cloneNode();
        instance.volume = Math.min(1, audio.sfxVolume * volume);
        instance.play().catch(() => { });
    }

    function loadMusicTrack(index) {
        currentTrack = (index + musicTracks.length) % musicTracks.length;

        if (musicAudio) {
            musicAudio.pause();
            musicAudio.currentTime = 0;
        }

        musicAudio = new Audio(musicTracks[currentTrack]);
        musicAudio.volume = audio.musicVolume;

        musicAudio.addEventListener("ended", () => {
            loadMusicTrack(currentTrack + 1);
            if (audio.musicEnabled) playMusic();
        });

        if (audio.musicEnabled && musicStarted) {
            playMusic();
        }
    }

    function playMusic() {
        if (!audio.musicEnabled || audio.musicVolume <= 0) return;

        if (!musicAudio) loadMusicTrack(currentTrack);

        musicAudio.volume = audio.musicVolume;
        musicAudio.play().catch(() => { });
        musicStarted = true;
    }

    function setMusic() {
        if (!audio.musicEnabled || audio.musicVolume <= 0) {
            if (musicAudio) musicAudio.pause();
            return;
        }

        playMusic();
    }

    function nextTrack() {
        loadMusicTrack(currentTrack + 1);
        playMusic();
    }

    function previousTrack() {
        loadMusicTrack(currentTrack - 1);
        playMusic();
    }

    function resize() {
        const dpr = Math.min(devicePixelRatio || 1, 2);
        canvas.width = innerWidth * dpr;
        canvas.height = innerHeight * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    addEventListener("resize", resize);
    resize();

    function clamp(v, a, b) {
        return Math.max(a, Math.min(b, v));
    }

    function money(n) {
        return "$" + Math.floor(n).toLocaleString();
    }

    function showToast(message, sound = "click") {
        ui.toast.textContent = message;
        ui.toast.classList.add("show");
        toastTimer = 2.3;

        if (sound) playSfx(sound);
    }

    function rebuildSelfCheckouts() {
        selfCheckouts.length = 0;
        for (let i = 0; i < upgrades.selfCheckout; i++) {
            selfCheckouts.push({
                x: 1500 + i * 175,
                y: 190,
                w: 132,
                h: 100,
                id: i
            });
        }
    }

    function checkoutLanes() {
        return [
            {
                x: checkout.x + checkout.w / 2,
                y: checkout.y + checkout.h + 38,
                type: "cashier"
            },
            ...selfCheckouts.map((lane, i) => ({
                x: lane.x + lane.w / 2,
                y: lane.y + lane.h + 38,
                type: "self",
                id: i
            }))
        ];
    }

    function totalStoredInventory() {
        return Object.values(inventory).reduce((a, b) => a + b, 0);
    }

    function saveGame() {
        try {
            localStorage.setItem(SAVE_KEY, JSON.stringify({
                cash,
                supply,
                totalSales,
                customersServed,
                day,
                elapsedShop,
                shelves: shelves.map(s => s.stock),
                inventory,
                workers: workers.map(w => ({
                    id: w.id,
                    role: w.role,
                    name: w.name
                })),
                upgrades,
                audio,
                carryingBox: player.carryingBox,
                timestamp: Date.now()
            }));
        } catch (e) {
            console.warn("Save failed", e);
        }
    }

    function loadGame() {
        const raw = localStorage.getItem(SAVE_KEY) ||
            localStorage.getItem(OLD_KEY);

        if (!raw) return;

        try {
            const d = JSON.parse(raw);

            cash = Math.max(0, Number.isFinite(Number(d.cash)) ? Number(d.cash) : 250);
            supply = Math.max(0, Number(d.supply) || 0);
            totalSales = Math.max(0, Number(d.totalSales) || 0);
            customersServed = Math.max(0, Number(d.customersServed) || 0);
            day = Math.max(1, Number(d.day) || 1);
            elapsedShop = Math.max(0, Number(d.elapsedShop) || 0);

            if (Array.isArray(d.shelves)) {
                shelves.forEach((s, i) => {
                    s.stock = clamp(Number(d.shelves[i]) || 0, 0, s.max);
                });
            }

            // Load shelf-specific inventory.
            // Old saves used only four category keys, so split those
            // quantities between the matching first and second shelves.
            if (d.inventory && typeof d.inventory === "object") {
                const oldKeys = ["fruit", "snack", "drinks", "bread"];

                oldKeys.forEach(key => {
                    const first = Number(d.inventory[key]) || 0;
                    const second = Number(d.inventory[key + "2"]);

                    if (Number.isFinite(second)) {
                        inventory[key] = clamp(first, 0, 9999);
                        inventory[key + "2"] = clamp(second, 0, 9999);
                    } else {
                        inventory[key] = Math.ceil(Math.max(0, first) / 2);
                        inventory[key + "2"] = Math.floor(Math.max(0, first) / 2);
                    }
                });
            }

            if (Array.isArray(d.workers)) {
                d.workers.forEach(w => {
                    if (!roleData[w.role]) return;

                    workers.push({
                        id: String(w.id),
                        role: w.role,
                        name: String(w.name || "Helper"),
                        task: "working",
                        x: 1450 + Math.random() * 80,
                        y: 1120 + Math.random() * 80,
                        walk: 0,
                        color: "#477c91",
                        hair: "#42342d",
                        carryingBox: null,
                        targetShelf: null,
                        boxStage: "enter"
                    });
                });
            }

            if (d.upgrades) upgrades = { ...upgrades, ...d.upgrades };

            upgrades.selfCheckout = clamp(
                Math.floor(Number(upgrades.selfCheckout) || 0),
                0,
                3
            );

            rebuildSelfCheckouts();

            if (d.audio) Object.assign(audio, d.audio);

            if (d.carryingBox && shelves.some(s => s.id === d.carryingBox.shelfId)) {
                player.carryingBox = {
                    ...d.carryingBox,
                    amount: Math.max(0, Number(d.carryingBox.amount) || 0)
                };
            }

            const elapsed = Math.min(
                MAX_OFFLINE,
                Math.max(0, (Date.now() - Number(d.timestamp || Date.now())) / 1000)
            );

            if (elapsed > 60) {
                offlinePending = calculateOffline(elapsed);
                $("offlineAmount").textContent = "+" + money(offlinePending);
                $("offlineDetail").textContent =
                    `Away for ${formatDuration(elapsed)} · Earnings are capped at 8 hours.`;
                ui.offline.classList.remove("hidden");
            }
        } catch (e) {
            console.warn("Could not load save", e);
        }
    }

    function formatDuration(sec) {
        const h = Math.floor(sec / 3600);
        const m = Math.floor(sec % 3600 / 60);
        return h ? `${h}h ${m}m` : `${m} minutes`;
    }

    function calculateOffline(seconds) {
        const hours = seconds / 3600;
        const stocked = shelves.reduce((a, s) => a + s.stock, 0);
        const restockers = workers.filter(w => w.role === "restocker").length;
        const cashiers = workers.filter(w => w.role === "cashier").length;
        const stockFactor = clamp(stocked / Math.max(1, shelves.length * 5), .12, 1);

        const hourlyRevenue =
            (2.5 + cashiers * 7 + restockers * 4 +
                workers.filter(w => w.role === "stocker").length * 3) * stockFactor;

        const hourlyWages = workers.reduce(
            (sum, w) => sum + (roleData[w.role]?.wage || 0), 0
        );

        return Math.floor(Math.max(0, hourlyRevenue - hourlyWages) * hours);
    }

    $("collectOffline").addEventListener("click", () => {
        cash += offlinePending;
        offlinePending = 0;
        ui.offline.classList.add("hidden");
        showToast("Offline earnings collected!", "money");
        saveGame();
        updateUI();
    });

    addEventListener("beforeunload", saveGame);

    document.addEventListener("visibilitychange", () => {
        if (document.hidden) saveGame();
    });

    // =========================================================
    // CONTROLS
    // =========================================================


    addEventListener("keydown", e => {
        // Never let game controls process leaderboard text input.
        if (
            e.target instanceof HTMLElement &&
            e.target.closest("#skLeaderboardOverlay input, #skLeaderboardOverlay textarea")
        ) {
            return;
        }

        const active = document.activeElement;

        if (
            active &&
            (
                active.tagName === "INPUT" ||
                active.tagName === "TEXTAREA" ||
                active.isContentEditable
            )
        ) return;

        const k = e.key.toLowerCase();

        if ([
            "w", "a", "s", "d",
            "arrowup", "arrowdown",
            "arrowleft", "arrowright", " "
        ].includes(k)) {
            e.preventDefault();
        }

        keys[k] = true;

        if (k === "e" && !e.repeat) interact();
        if (k === "escape") closePanel();

        if (!musicStarted && audio.musicEnabled) playMusic();
    });

    addEventListener("keyup", e => {
        if (
            e.target instanceof HTMLElement &&
            e.target.closest("#skLeaderboardOverlay input, #skLeaderboardOverlay textarea")
        ) {
            return;
        }

        const active = document.activeElement;

        if (
            active &&
            (
                active.tagName === "INPUT" ||
                active.tagName === "TEXTAREA" ||
                active.isContentEditable
            )
        ) return;

        keys[e.key.toLowerCase()] = false;
    });


    addEventListener("blur", () => {
        Object.keys(keys).forEach(k => keys[k] = false);
        Object.keys(mobile).forEach(k => mobile[k] = false);
        stopFootstep();
    });

    document.querySelectorAll("[data-dir]").forEach(button => {
        const direction = button.dataset.dir;

        button.addEventListener("pointerdown", e => {
            e.preventDefault();
            mobile[direction] = true;
            button.setPointerCapture(e.pointerId);

            if (!musicStarted && audio.musicEnabled) playMusic();
        });

        const end = () => mobile[direction] = false;

        button.addEventListener("pointerup", end);
        button.addEventListener("pointercancel", end);
        button.addEventListener("lostpointercapture", end);
    });

    $("mobileInteract").addEventListener("pointerdown", e => {
        e.preventDefault();
        interact();

        if (!musicStarted && audio.musicEnabled) playMusic();
    });

    function blocked(x, y) {
        if (
            x - player.radius < 35 ||
            y - player.radius < 35 ||
            x + player.radius > WORLD.width - 35 ||
            y + player.radius > WORLD.height - 35
        ) return true;

        const rects = [
            ...shelves.map(s => ({ x: s.x, y: s.y, w: 150, h: 114 })),
            checkout,
            ...selfCheckouts,

            { x: storage.x, y: storage.y, w: storage.w, h: 24 },
            { x: storage.x, y: storage.y, w: 24, h: storage.h },
            { x: storage.x + storage.w - 24, y: storage.y, w: 24, h: storage.h },

            { x: storage.x, y: storage.y + storage.h - 24, w: 260, h: 24 },
            { x: storage.x + 380, y: storage.y + storage.h - 24, w: 240, h: 24 },

            { x: storage.x + 70, y: storage.y + 150, w: 190, h: 167 },
            { x: storage.x + 345, y: storage.y + 150, w: 190, h: 167 },
            { x: storage.x + 70, y: storage.y + 450, w: 190, h: 167 },
            { x: storage.x + 345, y: storage.y + 450, w: 190, h: 167 }
        ];

        for (const o of rects) {
            const cx = clamp(x, o.x, o.x + o.w);
            const cy = clamp(y, o.y, o.y + o.h);

            if ((x - cx) ** 2 + (y - cy) ** 2 < player.radius ** 2) {
                return true;
            }
        }

        return false;
    }

    function updatePlayer(dt) {
        let dx = 0;
        let dy = 0;

        if (keys.w || keys.arrowup || mobile.up) dy--;
        if (keys.s || keys.arrowdown || mobile.down) dy++;
        if (keys.a || keys.arrowleft || mobile.left) dx--;
        if (keys.d || keys.arrowright || mobile.right) dx++;

        const len = Math.hypot(dx, dy);

        player.moving = len > 0;
        player.running = !!keys.shift && len > 0;

        if (!len) {
            footstepTimer = 0;
            stopFootstep();
            return;
        }

        dx /= len;
        dy /= len;

        const speed = player.speed * (player.running ? 1.55 : 1);

        const nx = player.x + dx * speed * dt;
        const ny = player.y + dy * speed * dt;

        if (!blocked(nx, player.y)) player.x = nx;
        if (!blocked(player.x, ny)) player.y = ny;

        player.walk += dt * (player.running ? 16 : 11);

        if (Math.abs(dx) > Math.abs(dy)) {
            player.direction = dx > 0 ? "right" : "left";
        } else {
            player.direction = dy > 0 ? "down" : "up";
        }

        footstepTimer -= dt;

        if (footstepTimer <= 0) {
            playFootstep(player.running ? "playerRun" : "playerWalk", 0.45);
            footstepTimer = player.running ? 0.25 : 0.4;
        }

        const insideStorage =
            player.x > storage.x + 25 &&
            player.x < storage.x + storage.w - 25 &&
            player.y > storage.y + 25 &&
            player.y < storage.y + storage.h - 25;

        const newRoom = insideStorage ? "storage" : "shop";

        if (room !== newRoom) {
            room = newRoom;

            ui.location.textContent = room === "storage"
                ? "📦 STOCKROOM"
                : "🏪 MAIN SHOP";

            playSfx("door");
        }
    }

    function updateCamera() {
        const w = innerWidth;
        const h = innerHeight;

        camera.x += (
            clamp(player.x - w / 2, 0, WORLD.width - w) - camera.x
        ) * .12;

        camera.y += (
            clamp(player.y - h / 2, 0, WORLD.height - h) - camera.y
        ) * .12;
    }

    // =========================================================
    // PANELS
    // =========================================================

    function openPanel(title, eyebrow, html) {
        activePanel = title;
        ui.panelTitle.textContent = title;
        ui.panelEyebrow.textContent = eyebrow;
        ui.panelContent.innerHTML = html;
        ui.panel.classList.remove("hidden");
        playSfx("panelOpen");
    }

    function closePanel() {
        if (ui.panel.classList.contains("hidden")) return;

        ui.panel.classList.add("hidden");
        activePanel = "";
        playSfx("panelClose");
        saveGame();
    }

    $("closePanel").onclick = closePanel;

    ui.panel.addEventListener("pointerdown", e => {
        if (e.target === ui.panel) closePanel();
    });

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, c => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[c]));
    }

    function workerPanel() {
        const list = Object.entries(roleData).map(([role, d]) => {
            const count = workers.filter(w => w.role === role).length;

            return `
                <div class="item-card">
                    <div class="item-icon">${d.icon}</div>
                    <div class="item-info">
                        <strong>${d.name} <span style="color:#76d694">×${count}</span></strong>
                        <p>${d.desc}</p>
                        <div class="item-meta">Hire ${money(d.cost)} · ${money(d.wage)}/hour wages</div>
                    </div>
                    <button class="primary-button" data-hire="${role}" ${cash < d.cost ? "disabled" : ""}>HIRE</button>
                </div>
            `;
        }).join("");

        const staff = workers.length
            ? `
                <h3 style="font-size:12px;margin:18px 0 9px">YOUR TEAM</h3>
                <div class="card-list">
                    ${workers.map(w => `
                        <div class="item-card">
                            <div class="item-icon">${roleData[w.role].icon}</div>
                            <div class="item-info">
                                <strong>${escapeHtml(w.name)}</strong>
                                <p>${roleData[w.role].name} · On duty</p>
                            </div>
                            <button class="secondary-button" data-fire="${w.id}">REMOVE</button>
                        </div>
                    `).join("")}
                </div>
            `
            : "<p class='panel-intro'>You haven't hired anyone yet. Helpers work automatically once hired.</p>";

        openPanel(
            "Workers & Helpers",
            "BUILD YOUR TEAM",
            `
                <p class="panel-intro">Hire staff to automate parts of your shop. Wages are deducted as your shop operates.</p>
                <div class="stat-grid">
                    <div class="mini-stat"><small>TEAM SIZE</small><strong>${workers.length}</strong></div>
                    <div class="mini-stat"><small>HOURLY WAGES</small><strong>${money(workers.reduce((a, w) => a + roleData[w.role].wage, 0))}</strong></div>
                </div>
                <div class="card-list">${list}</div>
                ${staff}
            `
        );

        ui.panelContent.querySelectorAll("[data-hire]").forEach(b => {
            b.onclick = () => hire(b.dataset.hire);
        });

        ui.panelContent.querySelectorAll("[data-fire]").forEach(b => {
            b.onclick = () => fireWorker(b.dataset.fire);
        });
    }

    function hire(role) {
        const d = roleData[role];

        if (!d || cash < d.cost) {
            return showToast("Not enough money!", "error");
        }

        cash -= d.cost;

        workers.push({
            id: String(Date.now() + Math.random()),
            role,
            name: ["Alex", "Sam", "Jamie", "Taylor", "Morgan", "Riley"][workers.length % 6],
            task: "working",
            x: 1450 + Math.random() * 100,
            y: 1120 + Math.random() * 100,
            walk: 0,
            color: "#477c91",
            hair: "#42342d",
            carryingBox: null,
            targetShelf: null,
            boxStage: "enter"
        });

        playSfx("hire");
        showToast(`${d.name} hired!`, "success");
        workerPanel();
        updateUI();
        saveGame();
    }

    function fireWorker(id) {
        const i = workers.findIndex(w => w.id === id);
        if (i < 0) return;

        workers.splice(i, 1);
        showToast("Worker removed from your team.");
        workerPanel();
        updateUI();
        saveGame();
    }

    function storagePanel() {
        const stockManagers = workers.filter(w => w.role === "stocker").length;
        const deliveryAmount = 10 + stockManagers * 2;

        const rows = shelves.map(s => {
            const amount = inventory[s.id] || 0;

            return `
                <div class="item-card">
                    <div class="item-icon">${s.icon}</div>
                    <div class="item-info">
                        <strong>${s.name} · ${s.id.endsWith("2") ? "Shelf 2" : "Shelf 1"}</strong>
                        <p>Cartons ordered here can ONLY restock this exact shelf.</p>
                        <div class="item-meta">${amount} units stored for this shelf</div>
                    </div>
                    <button class="primary-button" data-order-shelf="${s.id}">ORDER BOX · ${deliveryAmount} · $35</button>
                </div>
            `;
        }).join("");

        openPanel(
            "Storage Room",
            "SHELF-SPECIFIC DELIVERY CARTONS",
            `
                <p class="panel-intro">Each shelf has its own delivery cartons. For example, a Bakery Shelf 2 carton can only restock Bakery Shelf 2. Pick up the physical carton in the stockroom and carry it to its matching shelf.</p>
                <div class="stat-grid">
                    <div class="mini-stat"><small>LOOSE SUPPLIES</small><strong>${supply}</strong></div>
                    <div class="mini-stat"><small>STORED PRODUCTS</small><strong>${totalStoredInventory()}</strong></div>
                </div>
                <div class="card-list">${rows}</div>
            `
        );

        ui.panelContent.querySelectorAll("[data-order-shelf]").forEach(b => {
            b.onclick = () => {
                const shelfId = b.dataset.orderShelf;

                if (!shelves.some(s => s.id === shelfId)) return;
                if (cash < 35) return showToast("You need $35 for a delivery.", "error");

                cash -= 35;
                inventory[shelfId] = (inventory[shelfId] || 0) + deliveryAmount;

                playSfx("purchase");
                storagePanel();
                updateUI();
                saveGame();

                const shelf = shelves.find(s => s.id === shelfId);
                showToast(`${deliveryAmount} ${shelf.name} products delivered for ${shelf.id.endsWith("2") ? "Shelf 2" : "Shelf 1"}.`, "success");
            };
        });
    }

    function upgradesPanel() {
        const items = [
            {
                id: "storage",
                name: "Bigger stockroom",
                icon: "🏗️",
                desc: "Adds more room for incoming inventory.",
                cost: 350,
                level: upgrades.storage
            },
            {
                id: "shelves",
                name: "Better shelving",
                icon: "🪵",
                desc: "Increase every shelf's capacity by 4.",
                cost: 400,
                level: upgrades.shelves
            },
            {
                id: "marketing",
                name: "Local advertising",
                icon: "📣",
                desc: "Customers visit more often.",
                cost: 300,
                level: upgrades.marketing
            },
            {
                id: "selfCheckout",
                name: "Self-checkout lane",
                icon: "🛒",
                desc: "Adds a physical self-checkout station. Each lane serves one customer at a time.",
                cost: 900,
                level: upgrades.selfCheckout,
                max: 3
            }
        ];

        openPanel(
            "Store upgrades",
            "GROW YOUR BUSINESS",
            `
                <p class="panel-intro">Invest your profits back into the store. Upgrade prices increase with each purchase.</p>
                <div class="card-list">
                    ${items.map(i => `
                        <div class="item-card">
                            <div class="item-icon">${i.icon}</div>
                            <div class="item-info">
                                <strong>${i.name} · Lv.${i.level}</strong>
                                <p>${i.desc}</p>
                                <div class="item-meta">Next upgrade: ${money(i.cost * (i.level + 1))}</div>
                            </div>
                            <button class="primary-button" data-upgrade="${i.id}" ${((i.max && i.level >= i.max) || cash < i.cost * (i.level + 1)) ? "disabled" : ""}>${i.max && i.level >= i.max ? "MAX LEVEL" : "UPGRADE"}</button>
                        </div>
                    `).join("")}
                </div>
            `
        );

        ui.panelContent.querySelectorAll("[data-upgrade]").forEach(b => {
            b.onclick = () => buyUpgrade(b.dataset.upgrade);
        });
    }

    function buyUpgrade(id) {
        const base = { storage: 350, shelves: 400, marketing: 300, selfCheckout: 900 }[id];
        if (!base) return;

        if (id === "selfCheckout" && upgrades.selfCheckout >= 3) {
            return showToast("You have built every self-checkout lane.", "error");
        }

        const cost = base * (upgrades[id] + 1);

        if (cash < cost) return showToast("Not enough money!", "error");

        cash -= cost;
        upgrades[id]++;

        if (id === "shelves") {
            shelves.forEach(s => s.max += 4);
        }

        if (id === "selfCheckout") {
            rebuildSelfCheckouts();
        }

        playSfx("upgrade");
        upgradesPanel();
        updateUI();
        saveGame();
        showToast("Upgrade purchased!", "success");
    }

    function settingsPanel() {
        openPanel(
            "Settings",
            "PREFERENCES",
            `
                <div class="setting-row">
                    <div><strong>Background music</strong><small>Shopkeeper OST Vol. 1</small></div>
                    <input id="musicToggle" type="checkbox" ${audio.musicEnabled ? "checked" : ""}>
                </div>

                <div class="setting-row">
                    <div><strong>Music volume</strong></div>
                    <input id="musicVolume" type="range" min="0" max="1" step=".01" value="${audio.musicVolume}">
                </div>

                <div class="setting-row">
                    <div><strong>Sound effects</strong><small>Gameplay and interface sounds</small></div>
                    <input id="sfxToggle" type="checkbox" ${audio.sfxEnabled ? "checked" : ""}>
                </div>

                <div class="setting-row">
                    <div><strong>SFX volume</strong></div>
                    <input id="sfxVolume" type="range" min="0" max="1" step=".01" value="${audio.sfxVolume}">
                </div>

                <div class="item-card">
                    <div class="item-icon">🎵</div>
                    <div class="item-info">
                        <strong>OST VOL. 01</strong>
                        <p>Track ${currentTrack + 1} of ${musicTracks.length}</p>
                    </div>
                    <button class="secondary-button" id="previousTrack">◀</button>
                    <button class="secondary-button" id="nextTrack">▶</button>
                </div>

                <div class="setting-row">
                    <div><strong>Credits</strong><small>Shopkeeper · A small business simulator</small></div>
                    <strong>♥</strong>
                </div>

                <div class="setting-row">
                    <div><strong>Save game</strong><small>Your progress is stored in this browser.</small></div>
                    <button class="secondary-button" id="saveNow">SAVE NOW</button>
                </div>
            `
        );

        $("musicToggle").onchange = e => {
            audio.musicEnabled = e.target.checked;
            setMusic();
            saveGame();
        };

        $("musicVolume").oninput = e => {
            audio.musicVolume = Number(e.target.value);

            if (musicAudio) musicAudio.volume = audio.musicVolume;

            if (audio.musicVolume <= 0 && musicAudio) musicAudio.pause();
            else if (audio.musicEnabled) playMusic();

            saveGame();
        };

        $("sfxToggle").onchange = e => {
            audio.sfxEnabled = e.target.checked;
            if (!audio.sfxEnabled) stopFootstep();
            saveGame();
        };

        $("sfxVolume").oninput = e => {
            audio.sfxVolume = Number(e.target.value);
            if (audio.sfxVolume <= 0) stopFootstep();
            saveGame();
        };

        $("previousTrack").onclick = () => {
            previousTrack();
            settingsPanel();
        };

        $("nextTrack").onclick = () => {
            nextTrack();
            settingsPanel();
        };

        $("saveNow").onclick = () => {
            saveGame();
            showToast("Game saved!", "success");
        };
    }

    $("settingsButton").onclick = settingsPanel;
    $("workersButton").onclick = workerPanel;

    if ($("storageButton")) {
        $("storageButton").style.display = "none";
    }

    $("shopButton").onclick = upgradesPanel;

    // =========================================================
    // INTERACTIONS
    // =========================================================

    function nearestObject() {
        let best = null;
        let dist = 95;

        const test = (type, obj, x, y) => {
            const d = Math.hypot(player.x - x, player.y - y);

            if (d < dist) {
                dist = d;
                best = { type, obj };
            }
        };

        if (room === "storage") {
            if (!player.carryingBox && !player.carrying) {
                storageBoxes.forEach(box => {
                    if ((inventory[box.id] || 0) > 0) {
                        test("storageBox", box, box.x + 21, box.y + 21);
                    }
                });
            }
        } else {
            if (player.carryingBox) {
                const matchingShelf = shelves.find(
                    s => s.id === player.carryingBox.shelfId
                );

                if (matchingShelf) {
                    test(
                        "deliverBox",
                        matchingShelf,
                        matchingShelf.x + 75,
                        matchingShelf.y + 115
                    );
                }
            } else if (player.carrying) {
                const matchingShelf = shelves.find(
                    s => s.id === player.carrying.shelfId
                );

                if (matchingShelf) {
                    test(
                        "returnProduct",
                        matchingShelf,
                        matchingShelf.x + 75,
                        matchingShelf.y + 115
                    );
                }
            }

            fallenProducts.forEach(p => {
                if (!p.carried && !player.carrying && !player.carryingBox) {
                    test("fallenProduct", p, p.x, p.y);
                }
            });

            trolls.forEach(t => test("troll", t, t.x, t.y));
        }

        nearest = best;

        if (!best) {
            ui.prompt.classList.remove("visible");
            return;
        }

        ui.prompt.classList.add("visible");

        if (best.type === "storageBox") {
            const amount = inventory[best.obj.id] || 0;
            ui.prompt.textContent =
                `E · Pick up ${best.obj.shortName} carton (${amount} units)`;
        } else if (best.type === "deliverBox") {
            ui.prompt.textContent =
                `E · Restock ${best.obj.name} with matching box`;
        } else if (best.type === "returnProduct") {
            ui.prompt.textContent = "E · Put product back on its original shelf";
        } else if (best.type === "fallenProduct") {
            ui.prompt.textContent = "E · Pick up fallen product";
        } else if (best.type === "troll") {
            ui.prompt.textContent = "E · Chase away troll!";
        }
    }

    function interact() {
        if (
            !nearest ||
            !ui.panel.classList.contains("hidden") ||
            !ui.offline.classList.contains("hidden")
        ) return;

        const { type, obj } = nearest;

        if (type === "storageBox") {
            if (player.carryingBox || player.carrying) {
                return showToast("Your hands are already full!", "error");
            }

            const available = inventory[obj.id] || 0;

            if (available <= 0) {
                return showToast("This carton is empty!", "error");
            }

            const amount = Math.min(5, available);

            inventory[obj.id] -= amount;

            player.carryingBox = {
                shelfId: obj.id,
                name: obj.name,
                shortName: obj.shortName,
                icon: obj.icon,
                amount
            };

            playSfx("pickup");
            showToast(`Picked up ${obj.shortName} carton · ${amount} products`, "success");

            nearest = null;
            saveGame();
            updateUI();
            return;
        }

        if (type === "deliverBox") {
            if (!player.carryingBox) return;

            const shelf = obj;
            const box = player.carryingBox;

            // Exact ID check: bread2 cannot be delivered to bread.
            if (box.shelfId !== shelf.id) {
                return showToast("That carton belongs to a different shelf!", "error");
            }

            const amount = Math.min(
                box.amount,
                shelf.max - shelf.stock
            );

            if (amount <= 0) {
                return showToast("This shelf is already full!", "error");
            }

            shelf.stock += amount;
            box.amount -= amount;

            if (box.amount <= 0) {
                player.carryingBox = null;
            }

            playSfx("shelfRestock");
            showToast(`${shelf.name} restocked · +${amount}`, "success");

            nearest = null;
            saveGame();
            updateUI();
            return;
        }

        if (type === "fallenProduct") {
            if (player.carrying || player.carryingBox) {
                return showToast("Your hands are already full!", "error");
            }

            obj.carried = true;
            player.carrying = obj;

            playSfx("pickup");
            showToast("Product picked up! Return it to its original shelf.", "success");

            nearest = null;
            saveGame();
            return;
        }

        if (type === "returnProduct") {
            if (!player.carrying) return;

            const product = player.carrying;
            const shelf = obj;

            // Exact original shelf ID is required.
            if (product.shelfId !== shelf.id) {
                return showToast("This product belongs on a different shelf!", "error");
            }

            if (shelf.stock >= shelf.max) {
                return showToast("This shelf is already full!", "error");
            }

            shelf.stock++;
            player.carrying = null;

            const index = fallenProducts.indexOf(product);
            if (index >= 0) fallenProducts.splice(index, 1);

            playSfx("restock");
            showToast("Product returned to its original shelf!", "success");
            saveGame();
            updateUI();
            return;
        }

        if (type === "troll") {
            const index = trolls.indexOf(obj);
            if (index >= 0) trolls.splice(index, 1);

            playSfx("trollCaught");
            showToast("You chased the troll out of your shop!", "success");
            saveGame();
            return;
        }
    }

    // =========================================================
    // CUSTOMER SYSTEM
    // =========================================================

    const customerTypes = {
        regular: {
            name: "Regular",
            chance: 58,
            multiplier: 1,
            color: "#6596a9",
            hair: "#49372e",
            icon: "",
            speed: 1,
            wait: 1
        },
        impatient: {
            name: "Impatient",
            chance: 15,
            multiplier: 1,
            color: "#c47c6c",
            hair: "#382b26",
            icon: "⌛",
            speed: 1.15,
            wait: .55
        },
        bigSpender: {
            name: "Big Spender",
            chance: 12,
            multiplier: 2.2,
            color: "#8067a9",
            hair: "#322b3e",
            icon: "💰",
            speed: .95,
            wait: 1.2
        },
        vip: {
            name: "VIP",
            chance: 10,
            multiplier: 3,
            color: "#d8ae42",
            hair: "#4a3021",
            icon: "⭐",
            speed: 1.1,
            wait: 1.3
        },
        celebrity: {
            name: "Celebrity",
            chance: 5,
            multiplier: 5,
            color: "#e7d9c4",
            hair: "#26242b",
            icon: "✨",
            speed: 1.2,
            wait: 1.4
        }
    };

    function chooseCustomerType() {
        const roll = Math.random() * 100;
        let total = 0;

        for (const [type, data] of Object.entries(customerTypes)) {
            total += data.chance;

            if (roll <= total) return type;
        }

        return "regular";
    }

    function spawnCustomer() {
        if (customers.length >= 14) return;

        const available = shelves
            .map((s, i) => ({ s, i }))
            .filter(x => x.s.stock > 0);

        if (!available.length) return;

        const pick = available[Math.floor(Math.random() * available.length)];
        const type = chooseCustomerType();
        const data = customerTypes[type];

        const customer = {
            x: 1240 + (Math.random() - .5) * 90,
            y: 1680,
            target: pick.i,
            state: "toShelf",
            wait: 0,
            speed: (75 + Math.random() * 25) * data.speed,
            type,
            typeName: data.name,
            multiplier: data.multiplier,
            color: data.color,
            hair: data.hair,
            icon: data.icon,
            skin: ["#efc39e", "#d49b73", "#9c694d", "#f1d2b5", "#bd896b"][Math.floor(Math.random() * 5)],
            walk: 0,
            moving: true,
            direction: "up",
            purchases: type === "bigSpender" ? 2 : 1,
            mood: "happy"
        };

        customers.push(customer);

        if (type === "vip") {
            playSfx("vipEnter");
            showToast("⭐ A VIP customer has arrived!", "success");
        } else if (type === "celebrity") {
            playSfx("celebrityEnter");
            showToast("✨ A celebrity is visiting your shop!", "success");
        } else {
            playSfx("customerEnter", .5);
            playSfx("doorbell", .35);
        }
    }

    function moveToward(o, tx, ty, dt) {
        const dx = tx - o.x;
        const dy = ty - o.y;
        const d = Math.hypot(dx, dy);

        if (d > 2) {
            o.x += dx / d * o.speed * dt;
            o.y += dy / d * o.speed * dt;
            o.walk = (o.walk || 0) + dt * 10;
            o.moving = true;

            if (Math.abs(dx) > Math.abs(dy)) {
                o.direction = dx > 0 ? "right" : "left";
            } else {
                o.direction = dy > 0 ? "down" : "up";
            }
        } else {
            o.moving = false;
        }

        return d;
    }

    function customerPurchase(c) {
        const shelf = shelves[c.target];

        if (!shelf || shelf.stock <= 0) {
            c.state = "exit";
            return;
        }

        const lanes = checkoutLanes();
        let chosenLane = 0;
        let shortest = Infinity;

        lanes.forEach((lane, index) => {
            const count = customers.filter(other =>
                other !== c && other.state === "checkout" && other.checkoutLane === index
            ).length;

            if (count < shortest) {
                shortest = count;
                chosenLane = index;
            }
        });

        c.state = "checkout";
        c.checkoutLane = chosenLane;
        c.checkoutWait = 1.15 + Math.random() * .75;
        c.purchaseAmount = Math.min(c.purchases, shelf.stock);
        c.checkoutPaid = false;
    }

    function finishCheckout(c, laneIndex) {
        if (c.checkoutPaid) return;
        c.checkoutPaid = true;

        const shelf = shelves[c.target];

        if (!shelf || shelf.stock <= 0) {
            c.state = "exit";
            return;
        }

        const amount = Math.min(c.purchaseAmount || c.purchases, shelf.stock);
        shelf.stock -= amount;

        const price = Math.floor(shelf.price * c.multiplier * amount);

        cash += price;
        totalSales += price;
        customersServed++;

        if (c.type === "bigSpender") playSfx("bigSpender");
        else if (c.type === "vip" || c.type === "celebrity") playSfx("happy");
        else playSfx("customerPurchase");

        if (Math.random() > .5) playSfx("cashPayment", .35);
        else playSfx("cardPayment", .35);

        playSfx("registerSale", .4);

        for (let p = 0; p < 5; p++) {
            particles.push({
                x: c.x,
                y: c.y - 10,
                vx: (Math.random() - .5) * 55,
                vy: -35 - Math.random() * 35,
                life: .8,
                maxLife: .8,
                text: "+$" + price,
                color: c.type === "vip" || c.type === "celebrity" ? "#e6b94d" : "#287d45"
            });
        }

        c.mood = "happy";
        c.state = "exit";
    }

    function updateCustomers(dt) {
        for (let i = customers.length - 1; i >= 0; i--) {
            const c = customers[i];

            if (c.state === "toShelf") {
                const shelf = shelves[c.target];

                if (!shelf || shelf.stock <= 0) {
                    c.state = "exit";
                } else {
                    const tx = shelf.x + 75;
                    const ty = shelf.y + 120;

                    if (moveToward(c, tx, ty, dt) < 13) {
                        c.state = "browse";

                        const cashierCount = workers.filter(w => w.role === "cashier").length;

                        c.wait =
                            (1.8 + Math.random() * 1.7) *
                            Math.max(.5, 1 - cashierCount * .12) *
                            customerTypes[c.type].wait;
                    }
                }
            }

            if (c.state === "browse") {
                c.moving = false;
                c.wait -= dt;

                if (c.type === "impatient" && c.wait < .2 && Math.random() < .01) {
                    playSfx("impatient", .5);
                }

                if (c.wait <= 0) customerPurchase(c);
            }

            if (c.state === "checkout") {
                const lane = checkoutLanes()[c.checkoutLane] || checkoutLanes()[0];

                const inLane = customers.filter(other =>
                    other.state === "checkout" && other.checkoutLane === c.checkoutLane
                );

                const queueIndex = inLane.indexOf(c);
                const targetX = lane.x + Math.min(queueIndex, 3) * 34;
                const targetY = lane.y + 42 + Math.min(queueIndex, 3) * 30;

                moveToward(c, targetX, targetY, dt);

                if (queueIndex === 0 && Math.hypot(c.x - targetX, c.y - targetY) < 24) {
                    c.checkoutWait -= dt *
                        (c.checkoutLane === 0 && workers.some(w => w.role === "cashier") ? 1.8 : 1);

                    c.moving = false;

                    if (c.checkoutWait <= 0) {
                        finishCheckout(c, c.checkoutLane);
                    }
                }
            }

            if (c.state === "exit") {
                if (moveToward(c, 1240, 1680, dt) < 18) {
                    if (c.mood === "happy") playSfx("customerLeave", .25);
                    customers.splice(i, 1);
                }
            }
        }
    }

    // =========================================================
    // TROLL SYSTEM
    // =========================================================

    function spawnTroll() {
        if (trolls.length >= 2 || room !== "shop") return;

        const troll = {
            x: 1240 + (Math.random() - .5) * 100,
            y: 1680,
            target: Math.floor(Math.random() * shelves.length),
            state: "enter",
            speed: 125,
            walk: 0,
            moving: true,
            direction: "up",
            color: "#6b4b8e",
            hair: "#27202f",
            skin: "#a8bd83",
            prankTimer: 2.5 + Math.random() * 2,
            escapeTimer: 0,
            laughTimer: 3
        };

        trolls.push(troll);
        playSfx("trollEnter");
        showToast("⚠️ A troublemaker entered your shop!", "error");
    }

    function knockDownProducts(troll, shelf) {
        if (!shelf || shelf.stock <= 0) return;

        const amount = Math.min(shelf.stock, 2 + Math.floor(Math.random() * 3));

        for (let i = 0; i < amount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const distance = 35 + Math.random() * 45;

            fallenProducts.push({
                x: shelf.x + 75 + Math.cos(angle) * distance,
                y: shelf.y + 45 + Math.sin(angle) * distance,
                shelfId: shelf.id,
                icon: shelf.icon,
                color: shelf.color,
                rotation: Math.random() * Math.PI,
                carried: false,
                bounce: Math.random() * 5
            });
        }

        shelf.stock -= amount;

        playSfx("trollKnockdown");
        playSfx("trollFall", .8);
        showToast(`A troll knocked ${amount} products onto the floor!`, "error");
    }

    function updateTrolls(dt) {
        for (let i = trolls.length - 1; i >= 0; i--) {
            const t = trolls[i];

            if (t.state === "enter") {
                if (moveToward(t, 1240, 1100, dt) < 20) {
                    t.state = "prank";
                }
            }

            if (t.state === "prank") {
                t.prankTimer -= dt;
                t.laughTimer -= dt;
                t.moving = false;

                if (t.laughTimer <= 0) {
                    playSfx("trollLaugh", .6);
                    t.laughTimer = 5 + Math.random() * 4;
                }

                if (t.prankTimer <= 0) {
                    const shelf = shelves[t.target];

                    if (shelf && shelf.stock > 0) {
                        knockDownProducts(t, shelf);
                    }

                    t.target = Math.floor(Math.random() * shelves.length);
                    t.prankTimer = 4 + Math.random() * 4;
                    t.state = "escape";
                }
            }

            if (t.state === "escape") {
                const shelf = shelves[t.target];

                if (shelf) {
                    const tx = shelf.x + 75;
                    const ty = shelf.y + 125;

                    if (moveToward(t, tx, ty, dt) < 15) {
                        t.state = "prank";
                    }
                }
            }
        }
    }

    // =========================================================
    // WORKERS
    // =========================================================

    function updateWorkers(dt) {
        workers.forEach((w, i) => {
            const oldX = w.x;
            const oldY = w.y;

            w.walk = (w.walk || 0) + dt * 8;
            w.speed = w.speed || 125;

            if (w.role === "restocker") {
                if (!w.targetShelf || !shelves.includes(w.targetShelf)) {
                    w.targetShelf = null;
                }

                if (!w.carryingBox && !w.targetShelf) {
                    // Only choose a shelf if its exact matching carton exists.
                    w.targetShelf = shelves.find(s =>
                        s.stock < s.max && (inventory[s.id] || 0) > 0
                    ) || null;

                    if (w.targetShelf) {
                        w.task = "gettingBox";
                        w.boxStage = "enter";
                    }
                }

                if (w.targetShelf) {
                    const shelf = w.targetShelf;
                    const box = storageBoxes.find(b => b.id === shelf.id);

                    if (
                        shelf.stock >= shelf.max ||
                        (!w.carryingBox && (!box || (inventory[shelf.id] || 0) <= 0))
                    ) {
                        w.targetShelf = null;
                        w.task = "waiting";
                        w.boxStage = "enter";
                    } else if (!w.carryingBox) {
                        w.task = "gettingBox";

                        if (w.boxStage === "enter") {
                            moveToward(w, 2130, 1340, dt);

                            if (Math.hypot(w.x - 2130, w.y - 1340) < 25) {
                                w.boxStage = "inside";
                            }
                        } else if (w.boxStage === "inside") {
                            moveToward(w, 2130, 1260, dt);

                            if (Math.hypot(w.x - 2130, w.y - 1260) < 25) {
                                w.boxStage = "pickup";
                            }
                        } else if (w.boxStage === "pickup") {
                            if (box && (inventory[shelf.id] || 0) > 0) {
                                const amount = Math.min(5, inventory[shelf.id]);
                                const bx = box.x + 21;
                                const by = box.y + 21;

                                moveToward(w, bx, by, dt);

                                if (Math.hypot(w.x - bx, w.y - by) < 25) {
                                    inventory[shelf.id] -= amount;

                                    w.carryingBox = {
                                        shelfId: shelf.id,
                                        name: box.name,
                                        shortName: box.shortName,
                                        icon: box.icon,
                                        amount
                                    };

                                    w.boxStage = "leave";
                                }
                            } else {
                                w.targetShelf = null;
                                w.boxStage = "enter";
                            }
                        } else if (w.boxStage === "leave") {
                            moveToward(w, 2130, 1340, dt);

                            if (Math.hypot(w.x - 2130, w.y - 1340) < 25) {
                                w.boxStage = "shelf";
                            }
                        }
                    } else {
                        w.task = "restocking";

                        // Workers can only deliver to the exact shelf on their carton.
                        if (w.carryingBox.shelfId !== shelf.id) {
                            w.targetShelf = null;
                            w.carryingBox = null;
                            w.boxStage = "enter";
                        } else if (w.boxStage === "shelf") {
                            const tx = shelf.x + 75;
                            const ty = shelf.y + 115;

                            moveToward(w, tx, ty, dt);

                            if (Math.hypot(w.x - tx, w.y - ty) < 25) {
                                const amount = Math.min(
                                    w.carryingBox.amount,
                                    shelf.max - shelf.stock
                                );

                                shelf.stock += amount;
                                w.carryingBox.amount -= amount;

                                if (w.carryingBox.amount <= 0) {
                                    w.carryingBox = null;
                                    w.targetShelf = null;
                                    w.boxStage = "enter";
                                } else {
                                    // Shelf filled before the carton was empty.
                                    // Keep the carton and wait for space.
                                    w.targetShelf = null;
                                    w.task = "waiting";
                                    w.boxStage = "enter";
                                }
                            }
                        }
                    }
                } else {
                    w.task = "waiting";
                    w.x += (1450 + i * 20 - w.x) * Math.min(1, dt * .5);
                    w.y += (1160 - w.y) * Math.min(1, dt * .5);
                }
            } else {
                const cashierBusy =
                    w.role === "cashier" &&
                    customers.some(c => c.state === "checkout" && c.checkoutLane === 0);

                w.task = cashierBusy ? "checkingOut" : "working";

                const tx = w.role === "cashier"
                    ? checkout.x + checkout.w / 2
                    : w.role === "janitor" ? 750 : 1450;

                const ty = w.role === "cashier"
                    ? checkout.y + checkout.h + 15
                    : w.role === "janitor" ? 1100 : 1170;

                w.x += (tx - w.x) * Math.min(1, dt * .25);
                w.y += (ty - w.y) * Math.min(1, dt * .25);
            }

            const dx = w.x - oldX;
            const dy = w.y - oldY;

            w.moving = Math.hypot(dx, dy) > .35;

            if (w.moving) {
                if (Math.abs(dx) > Math.abs(dy)) {
                    w.direction = dx > 0 ? "right" : "left";
                } else {
                    w.direction = dy > 0 ? "down" : "up";
                }
            }
        });
    }

    // =========================================================
    // WORLD DRAWING
    // =========================================================

    function drawFloor() {
        ctx.fillStyle = "#b9ad8d";
        ctx.fillRect(0, 0, WORLD.width, WORLD.height);

        const tile = 64;

        for (let y = 0; y < WORLD.height; y += tile) {
            for (let x = 0; x < WORLD.width; x += tile) {
                ctx.fillStyle = ((x / tile + y / tile) % 2 === 0) ? "#d1c6a8" : "#c5b995";
                ctx.fillRect(x, y, tile, tile);
                ctx.strokeStyle = "#8c806633";
                ctx.lineWidth = 1;
                ctx.strokeRect(x, y, tile, tile);
            }
        }

        ctx.fillStyle = "#a9b99a";
        ctx.fillRect(760, 380, 1110, 90);
        ctx.fillRect(760, 750, 1110, 90);

        ctx.fillStyle = "#d9c99e";
        ctx.fillRect(760, 470, 1110, 18);
        ctx.fillRect(760, 840, 1110, 18);

        ctx.fillStyle = "#eee5ca";
        ctx.fillRect(760, 300, 1110, 8);
        ctx.fillRect(760, 1210, 1110, 8);

        ctx.fillStyle = "#365c46";
        ctx.fillRect(1130, 1570, 220, 105);

        ctx.strokeStyle = "#d8c89c";
        ctx.lineWidth = 4;

        for (let i = 0; i < 5; i++) {
            ctx.beginPath();
            ctx.moveTo(1150 + i * 42, 1580);
            ctx.lineTo(1150 + i * 42, 1665);
            ctx.stroke();
        }

        ctx.fillStyle = "#604d3b";
        ctx.fillRect(0, 0, WORLD.width, 35);
        ctx.fillRect(0, 0, 35, WORLD.height);
        ctx.fillRect(WORLD.width - 35, 0, 35, WORLD.height);
        ctx.fillRect(0, WORLD.height - 35, WORLD.width, 35);

        ctx.fillStyle = "#8b7050";
        ctx.fillRect(35, 35, WORLD.width - 70, 12);
        ctx.fillRect(35, 35, 12, WORLD.height - 70);
        ctx.fillRect(WORLD.width - 47, 35, 12, WORLD.height - 70);

        [690, 1870].forEach(x => [360, 930, 1450].forEach(y => {
            ctx.fillStyle = "#6b5139";
            ctx.fillRect(x, y, 46, 42);

            ctx.fillStyle = "#477a50";
            ctx.beginPath();
            ctx.arc(x + 23, y + 8, 20, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = "#7fa96a";
            ctx.beginPath();
            ctx.arc(x + 14, y + 2, 8, 0, Math.PI * 2);
            ctx.fill();
        }));

        ctx.fillStyle = "#fff2b51a";

        [900, 1250, 1600].forEach(x => {
            ctx.beginPath();
            ctx.ellipse(x, 650, 150, 240, 0, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    function label(text, x, y) {
        ctx.fillStyle = "#fff";
        ctx.font = "bold 15px Arial";
        ctx.textAlign = "center";
        ctx.fillText(text, x, y);
        ctx.textAlign = "left";
    }

    function drawShelf(s) {
        ctx.fillStyle = "#0003";
        ctx.fillRect(s.x + 7, s.y + 9, 150, 88);

        ctx.fillStyle = "#493b2d";
        ctx.fillRect(s.x, s.y, 150, 94);

        ctx.fillStyle = "#76543a";
        ctx.fillRect(s.x + 3, s.y + 3, 144, 84);

        ctx.fillStyle = "#c49a6c";
        ctx.fillRect(s.x + 5, s.y + 5, 140, 7);

        ctx.fillStyle = "#a77d52";
        ctx.fillRect(s.x + 5, s.y + 13, 140, 68);

        ctx.fillStyle = "#5c432e";
        ctx.fillRect(s.x + 5, s.y + 42, 140, 5);

        for (let i = 0; i < s.stock; i++) {
            const col = i % 6;
            const row = Math.floor(i / 6);

            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.roundRect(
                s.x + 12 + col * 22,
                s.y + 12 + row * 31,
                16,
                23,
                4
            );
            ctx.fill();

            ctx.fillStyle = "#ffffff66";
            ctx.fillRect(s.x + 15 + col * 22, s.y + 15 + row * 31, 4, 9);
        }

        ctx.fillStyle = "#3e3025";
        ctx.fillRect(s.x + 8, s.y + 91, 134, 23);

        ctx.fillStyle = "#f4e8ce";
        ctx.font = "bold 12px Arial";
        ctx.textAlign = "center";
        ctx.fillText(s.name.toUpperCase(), s.x + 75, s.y + 107);
        ctx.textAlign = "left";

        ctx.fillStyle = "#26382d";
        ctx.fillRect(s.x + 15, s.y + 115, 120, 6);

        ctx.fillStyle = "#80d89a";
        ctx.fillRect(s.x + 15, s.y + 115, 120 * s.stock / s.max, 6);
    }

    function drawCheckout() {
        const pulse = .5 + Math.sin(performance.now() / 240) * .08;

        ctx.fillStyle = "#0005";
        ctx.fillRect(checkout.x + 8, checkout.y + 10, checkout.w, checkout.h);

        ctx.fillStyle = "#493526";
        ctx.fillRect(checkout.x, checkout.y, checkout.w, checkout.h);

        ctx.fillStyle = "#9c7049";
        ctx.fillRect(checkout.x + 6, checkout.y + 6, checkout.w - 12, checkout.h - 12);

        ctx.fillStyle = "#d2ad7b";
        ctx.fillRect(checkout.x + 12, checkout.y + 12, checkout.w - 24, 18);

        ctx.fillStyle = "#283b35";
        ctx.fillRect(checkout.x + 154, checkout.y + 22, 55, 42);

        ctx.fillStyle = "#7fe0a2";
        ctx.globalAlpha = pulse;
        ctx.fillRect(checkout.x + 161, checkout.y + 29, 41, 4);
        ctx.globalAlpha = 1;

        ctx.fillStyle = "#24352d";
        ctx.fillRect(checkout.x + 22, checkout.y + 38, 112, 45);

        ctx.fillStyle = "#c49a6c";
        ctx.fillRect(checkout.x + 32, checkout.y + 45, 90, 7);

        ctx.fillStyle = "#f3e7c9";
        ctx.font = "bold 13px Arial";
        ctx.textAlign = "center";
        ctx.fillText("MAIN REGISTER", checkout.x + checkout.w / 2, checkout.y - 14);
        ctx.textAlign = "left";

        ctx.fillStyle = "#d9c69f";
        ctx.fillRect(checkout.x - 25, checkout.y + checkout.h + 22, checkout.w + 50, 8);

        ctx.fillStyle = "#76583c";
        ctx.fillRect(checkout.x + 20, checkout.y + checkout.h + 18, 4, 18);
    }

    function drawSelfCheckout(station, index) {
        const bob = Math.sin(performance.now() / 260 + index) * 1.2;

        ctx.save();
        ctx.translate(0, bob);

        ctx.fillStyle = "#0005";
        ctx.fillRect(station.x + 6, station.y + 8, station.w, station.h);

        ctx.fillStyle = "#344b43";
        ctx.fillRect(station.x, station.y, station.w, station.h);

        ctx.fillStyle = "#8ba28c";
        ctx.fillRect(station.x + 7, station.y + 7, station.w - 14, station.h - 14);

        ctx.fillStyle = "#263b36";
        ctx.fillRect(station.x + 39, station.y + 13, 55, 35);

        ctx.fillStyle = "#83e2aa";
        ctx.fillRect(station.x + 46, station.y + 20, 41, 4);

        ctx.fillStyle = "#d9c99e";
        ctx.fillRect(station.x + 22, station.y + 57, 88, 12);

        ctx.fillStyle = "#f5eddb";
        ctx.font = "bold 11px Arial";
        ctx.textAlign = "center";
        ctx.fillText("SELF CHECKOUT", station.x + station.w / 2, station.y - 9);

        ctx.fillStyle = "#354d40";
        ctx.fillRect(station.x + 51, station.y + 73, 30, 13);

        ctx.restore();
    }

    function drawStorage() {
        ctx.fillStyle = "#76543a";
        ctx.fillRect(storage.x, storage.y, storage.w, storage.h);

        ctx.fillStyle = "#a78a62";
        ctx.fillRect(storage.x + 12, storage.y + 12, storage.w - 24, storage.h - 24);

        ctx.fillStyle = "#5d4934";
        ctx.fillRect(storage.x, storage.y, storage.w, 24);
        ctx.fillRect(storage.x, storage.y, 24, storage.h);
        ctx.fillRect(storage.x + storage.w - 24, storage.y, 24, storage.h);
        ctx.fillRect(storage.x, storage.y + storage.h - 24, 260, 24);
        ctx.fillRect(storage.x + 380, storage.y + storage.h - 24, 240, 24);

        const racks = [
            [storage.x + 70, storage.y + 150],
            [storage.x + 345, storage.y + 150],
            [storage.x + 70, storage.y + 450],
            [storage.x + 345, storage.y + 450]
        ];

        racks.forEach((r, ri) => {
            ctx.fillStyle = "#80603f";
            ctx.fillRect(r[0], r[1], 190, 62);
            ctx.fillRect(r[0], r[1] + 105, 190, 62);

            for (let j = 0; j < 4; j++) {
                const bx = r[0] + 10 + j * 44;

                [r[1] + 9, r[1] + 114].forEach((by, layer) => {
                    ctx.fillStyle = "#b77e45";
                    ctx.fillRect(bx, by, 36, 39);

                    ctx.fillStyle = "#d7a66b";
                    ctx.fillRect(bx + 3, by + 3, 30, 33);

                    ctx.strokeStyle = "#8c5c32";
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(bx + 18, by + 3);
                    ctx.lineTo(bx + 18, by + 35);
                    ctx.stroke();

                    ctx.fillStyle = "#f1dfb8";
                    ctx.fillRect(bx + 7, by + 12, 22, 10);

                    ctx.fillStyle = "#5c4937";
                    ctx.font = "bold 7px Arial";
                    ctx.textAlign = "center";

                    ctx.fillText(
                        ["FRUIT", "SNACK", "DRINK", "BAKERY"][(ri + j + layer) % 4],
                        bx + 18,
                        by + 19
                    );
                });
            }
        });

        // Each carton has a separate location and exact shelf ID.
        storageBoxes.forEach(box => {
            const available = inventory[box.id] || 0;
            const isAvailable = available > 0;

            ctx.fillStyle = "#0004";
            ctx.fillRect(box.x + 4, box.y + 6, 42, 42);

            ctx.fillStyle = isAvailable ? "#a96e39" : "#594a3a";
            ctx.fillRect(box.x, box.y, 42, 42);

            ctx.fillStyle = isAvailable ? "#d7a66b" : "#796b5b";
            ctx.fillRect(box.x + 4, box.y + 4, 34, 34);

            ctx.strokeStyle = "#8b592f";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(box.x + 21, box.y + 4);
            ctx.lineTo(box.x + 21, box.y + 38);
            ctx.stroke();

            ctx.font = "18px Arial";
            ctx.textAlign = "center";
            ctx.fillText(box.icon, box.x + 21, box.y + 27);

            ctx.fillStyle = "#fff";
            ctx.font = "bold 9px Arial";
            ctx.fillText(box.shortName, box.x + 21, box.y + 58);

            ctx.fillStyle = "#f4e6c8";
            ctx.font = "9px Arial";
            ctx.fillText(`${available} UNITS`, box.x + 21, box.y + 71);
        });

        label("STOCKROOM", storage.x + storage.w / 2, storage.y + 65);
        label("SHELF-SPECIFIC DELIVERY CARTONS", storage.x + storage.w / 2, storage.y + storage.h - 105);

        ctx.fillStyle = "#477b55";
        ctx.fillRect(2070, 1281, 120, 24);
        label("STOCKROOM ENTRANCE", 2130, 1270);
    }

    function drawEntrance() {
        ctx.fillStyle = "#477b55";
        ctx.fillRect(1140, 1695, 200, 35);
        label("ENTRANCE / EXIT", 1240, 1685);
    }

    // =========================================================
    // CHARACTER DRAWING
    // =========================================================

    function drawCharacter(o, isPlayer = false) {
        const phase = o.walk || 0;
        const moving = !!o.moving;
        const running = !!o.running;

        const stride = moving ? Math.sin(phase) * (running ? 7 : 5) : 0;

        const arm = moving
            ? -Math.sin(phase) * (running ? 6 : 4)
            : Math.sin(performance.now() / 650 + (o.x || 0)) * .8;

        const bob = moving
            ? Math.abs(Math.cos(phase)) * (running ? 3 : 1.8)
            : Math.sin(performance.now() / 520 + (o.x || 0)) * .7;

        const facing = o.direction || "down";
        const skin = o.skin || "#efc39e";
        const shirt = o.color || (isPlayer ? "#397b55" : "#608da0");

        ctx.save();
        ctx.translate(o.x, o.y);

        ctx.fillStyle = "#18251b45";
        ctx.beginPath();
        ctx.ellipse(0, 14, 15 + Math.abs(stride) * .18, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(0, -bob);

        if (o.backpack || isPlayer) {
            ctx.fillStyle = isPlayer ? "#815a36" : "#574c67";
            ctx.beginPath();
            ctx.roundRect(-13, -3, 7, 16, 3);
            ctx.fill();
        }

        ctx.lineCap = "round";
        ctx.lineWidth = 6;
        ctx.strokeStyle = o.pants || "#38453c";

        ctx.beginPath();
        ctx.moveTo(-5, 10);
        ctx.lineTo(-5 + stride, 21);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(5, 10);
        ctx.lineTo(5 - stride, 21);
        ctx.stroke();

        ctx.fillStyle = o.shoes || "#eee8d9";
        ctx.beginPath();
        ctx.ellipse(-5 + stride, 22, 5, 2.8, 0, 0, Math.PI * 2);
        ctx.ellipse(5 - stride, 22, 5, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = skin;
        ctx.lineWidth = 5;

        ctx.beginPath();
        ctx.moveTo(-9, -1);
        ctx.lineTo(-13 + arm, 9);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(9, -1);
        ctx.lineTo(13 - arm, 9);
        ctx.stroke();

        ctx.fillStyle = "#26372d";
        ctx.beginPath();
        ctx.roundRect(-12, -7, 24, 25, 8);
        ctx.fill();

        ctx.fillStyle = shirt;
        ctx.beginPath();
        ctx.roundRect(-10, -6, 20, 22, 7);
        ctx.fill();

        const shine = ctx.createLinearGradient(-9, -6, 9, 15);
        shine.addColorStop(0, "#ffffff35");
        shine.addColorStop(1, "#00000020");

        ctx.fillStyle = shine;
        ctx.beginPath();
        ctx.roundRect(-10, -6, 20, 22, 7);
        ctx.fill();

        if (o.badge || isPlayer) {
            ctx.fillStyle = "#f6e4a7";
            ctx.fillRect(2, 0, 4, 5);
        }

        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.roundRect(-3, -13, 6, 8, 2);
        ctx.fill();

        ctx.fillStyle = "#694a38";
        ctx.beginPath();
        ctx.arc(0, -17, 11, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(0, -17, 9.5, 0, Math.PI * 2);
        ctx.fill();

        if (o.hat || isPlayer) {
            ctx.fillStyle = isPlayer ? "#b47b3d" : (o.hatColor || "#d8ae42");

            ctx.beginPath();
            ctx.arc(0, -21, 10, Math.PI, Math.PI * 2);
            ctx.fill();

            ctx.beginPath();
            ctx.roundRect(-13, -25, 26, 5, 2);
            ctx.roundRect(-8, -31, 16, 7, 3);
            ctx.fill();

            if (isPlayer) {
                ctx.fillStyle = "#fff0c4";
                ctx.fillRect(-3, -29, 6, 2);
            }
        } else {
            ctx.fillStyle = o.hair || "#49372e";

            ctx.beginPath();
            ctx.arc(0, -22, 9.8, Math.PI, Math.PI * 2);
            ctx.fill();

            ctx.beginPath();
            ctx.arc(-6, -20, 4, Math.PI, Math.PI * 2);
            ctx.fill();
        }

        if (facing !== "up") {
            const side = facing === "left" ? -1 : facing === "right" ? 1 : 0;

            ctx.fillStyle = "#292a27";
            ctx.beginPath();
            ctx.ellipse(-4 + side * 2, -17, 1.25, 1.8, 0, 0, Math.PI * 2);
            ctx.ellipse(4 + side * 2, -17, 1.25, 1.8, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = "#a36b58";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(side, -13, 2.2, .15, Math.PI - .15);
            ctx.stroke();
        }

        if (o.type === "vip") {
            ctx.strokeStyle = "#f6d56b";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, -17, 16 + Math.sin(performance.now() / 180) * 1.5, 0, Math.PI * 2);
            ctx.stroke();
        }

        if (o.type === "celebrity") {
            ctx.fillStyle = "#fff0a8";
            ctx.beginPath();
            ctx.arc(-13, -30, 2.5, 0, Math.PI * 2);
            ctx.arc(13, -26, 2, 0, Math.PI * 2);
            ctx.fill();
        }

        if (o.type === "impatient") {
            ctx.fillStyle = "#e7a26e";
            ctx.font = "bold 12px Arial";
            ctx.textAlign = "center";
            ctx.fillText("!", 0, -39);
        }

        if (o.type === "bigSpender") {
            ctx.fillStyle = "#e6c65d";
            ctx.font = "bold 12px Arial";
            ctx.textAlign = "center";
            ctx.fillText("$", 0, -39);
        }

        if (o.icon) {
            ctx.font = "12px Arial";
            ctx.textAlign = "center";
            ctx.fillText(o.icon, 0, -40);
        }

        ctx.restore();
    }

    function drawCustomer(c) {
        drawCharacter(c);
    }

    function drawWorker(w) {
        w.color = "#477c91";
        w.hair = w.hair || "#42342d";
        w.badge = true;

        drawCharacter(w);

        ctx.save();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 10px Arial";
        ctx.textAlign = "center";
        ctx.shadowColor = "#0008";
        ctx.shadowBlur = 5;
        ctx.fillText(roleData[w.role].icon, w.x, w.y - 36);

        if (w.role === "restocker" && w.carryingBox) {
            ctx.font = "16px Arial";
            ctx.fillText(w.carryingBox.icon, w.x + 14, w.y - 17);
        }

        if (w.role === "cashier" && w.task === "checkingOut") {
            const scan = Math.sin(performance.now() / 75) * 7;

            ctx.strokeStyle = "#8fffc0";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(w.x - 17, w.y - 7 + scan);
            ctx.lineTo(w.x + 17, w.y - 7 - scan);
            ctx.stroke();

            ctx.fillStyle = "#a7ffd0";
            ctx.beginPath();
            ctx.arc(w.x + 13, w.y - 16, 3, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    function drawTroll(t) {
        ctx.save();
        ctx.translate(t.x, t.y);

        ctx.fillStyle = "#0005";
        ctx.beginPath();
        ctx.ellipse(0, 14, 17, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        drawCharacterAtTroll(t);
        ctx.restore();
    }

    function drawCharacterAtTroll(t) {
        ctx.save();
        ctx.translate(0, -2);

        const bounce = Math.sin(performance.now() / 100) * 2;
        ctx.translate(0, bounce);

        ctx.fillStyle = "#49345f";
        ctx.beginPath();
        ctx.roundRect(-12, -5, 24, 25, 8);
        ctx.fill();

        ctx.fillStyle = "#6b4b8e";
        ctx.beginPath();
        ctx.roundRect(-10, -4, 20, 22, 7);
        ctx.fill();

        ctx.fillStyle = "#a8bd83";
        ctx.beginPath();
        ctx.arc(0, -17, 11, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#27202f";
        ctx.beginPath();
        ctx.moveTo(-10, -22);
        ctx.lineTo(-13, -34);
        ctx.lineTo(-4, -27);
        ctx.lineTo(0, -38);
        ctx.lineTo(5, -27);
        ctx.lineTo(13, -34);
        ctx.lineTo(10, -20);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#27202f";
        ctx.beginPath();
        ctx.arc(-4, -17, 1.5, 0, Math.PI * 2);
        ctx.arc(4, -17, 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#49345f";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -12, 4, 0, Math.PI);
        ctx.stroke();

        ctx.restore();
    }

    function drawFallenProducts() {
        fallenProducts.forEach(p => {
            if (p.carried) return;

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);

            ctx.fillStyle = "#0003";
            ctx.beginPath();
            ctx.ellipse(2, 8, 11, 4, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.roundRect(-9, -8, 18, 17, 4);
            ctx.fill();

            ctx.font = "13px Arial";
            ctx.textAlign = "center";
            ctx.fillText(p.icon, 0, 4);

            ctx.restore();
        });
    }

    function drawCarriedProduct() {
        if (player.carryingBox) {
            ctx.save();
            ctx.translate(player.x + 12, player.y - 27);

            ctx.fillStyle = "#9e693b";
            ctx.fillRect(-12, -10, 24, 20);

            ctx.fillStyle = "#d4a36b";
            ctx.fillRect(-9, -7, 18, 14);

            ctx.strokeStyle = "#80532e";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -7);
            ctx.lineTo(0, 7);
            ctx.stroke();

            ctx.font = "13px Arial";
            ctx.textAlign = "center";
            ctx.fillText(player.carryingBox.icon, 0, 4);

            ctx.restore();
            return;
        }

        if (!player.carrying) return;

        ctx.save();
        ctx.translate(player.x + 12, player.y - 24);

        ctx.fillStyle = player.carrying.color;
        ctx.beginPath();
        ctx.roundRect(-9, -9, 18, 18, 4);
        ctx.fill();

        ctx.font = "13px Arial";
        ctx.textAlign = "center";
        ctx.fillText(player.carrying.icon, 0, 4);

        ctx.restore();
    }

    function drawParticles(dt) {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];

            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;

            ctx.globalAlpha = clamp(p.life / (p.maxLife || .7), 0, 1);
            ctx.fillStyle = p.color || "#287d45";
            ctx.font = "bold 14px Arial";
            ctx.fillText(p.text, p.x, p.y);
            ctx.globalAlpha = 1;

            if (p.life <= 0) particles.splice(i, 1);
        }
    }

    function draw() {
        const w = innerWidth;
        const h = innerHeight;

        ctx.clearRect(0, 0, w, h);

        ctx.save();
        ctx.translate(-camera.x, -camera.y);

        drawFloor();
        drawEntrance();
        drawStorage();

        ctx.fillStyle = "#4f7958";
        ctx.fillRect(1860, 1340, 90, 55);
        label("STORAGE", 1905, 1330);

        drawCheckout();
        selfCheckouts.forEach(drawSelfCheckout);
        shelves.forEach(drawShelf);

        drawFallenProducts();

        customers.forEach(drawCustomer);
        trolls.forEach(drawTroll);
        workers.forEach(drawWorker);

        drawCharacter(player, true);
        drawCarriedProduct();

        drawParticles(.016);

        ctx.restore();
    }

    // =========================================================
    // HUD / TIME / PAYROLL
    // =========================================================

    function updateUI() {
        ui.money.textContent = money(cash);

        ui.supply.textContent =
            supply + totalStoredInventory();

        ui.sales.textContent = customersServed;
        ui.workers.textContent = workers.length;
        ui.badge.textContent = workers.length;

        const clock = $("dayClock");

        if (clock) {
            const hour = Math.floor(elapsedShop / GAME_HOUR_SECONDS) % 24;

            clock.textContent =
                `DAY ${day} · ${String(hour).padStart(2, "0")}:00`;
        }

        if (ui.objective) {
            if (player.carryingBox) {
                const target = shelves.find(s => s.id === player.carryingBox.shelfId);
                ui.objective.textContent = target
                    ? `Deliver your ${player.carryingBox.shortName} carton to ${target.name} ${target.id.endsWith("2") ? "Shelf 2" : "Shelf 1"}.`
                    : "Deliver your carton to its matching shelf!";
            } else if (player.carrying) {
                ui.objective.textContent = "Return the fallen product to its original shelf!";
            } else if (fallenProducts.length > 0) {
                ui.objective.textContent =
                    `${fallenProducts.length} fallen product(s) need to be picked up!`;
            } else if (trolls.length > 0) {
                ui.objective.textContent = "A troll is causing trouble in your shop!";
            } else if (customers.some(c => c.state === "checkout")) {
                const waiting = customers.filter(c => c.state === "checkout").length;
                ui.objective.textContent = `${waiting} customer(s) at checkout · keep the lanes moving!`;
            } else {
                ui.objective.textContent =
                    "Welcome! Pick up delivery cartons in storage to restock your shelves.";
            }
        }
    }

    function processPayroll(previousTime, nextTime) {
        const previousHour = Math.floor(previousTime / GAME_HOUR_SECONDS);
        const nextHour = Math.floor(nextTime / GAME_HOUR_SECONDS);
        const hoursDue = nextHour - previousHour;

        if (hoursDue <= 0 || workers.length === 0) return;

        const hourlyWages = workers.reduce(
            (sum, w) => sum + (roleData[w.role]?.wage || 0), 0
        );

        const bill = hourlyWages * hoursDue;
        cash -= bill;

        showToast(
            `Payroll paid: ${money(bill)} · ${hoursDue} in-game hour${hoursDue === 1 ? "" : "s"}`,
            null
        );

        saveGame();
        updateUI();
    }

    // =========================================================
    // MAIN UPDATE LOOP
    // =========================================================

    function update(dt) {
        if (
            !ui.offline.classList.contains("hidden") ||
            !ui.panel.classList.contains("hidden")
        ) return;

        updatePlayer(dt);
        updateCamera();
        nearestObject();

        if (room === "shop") {
            updateCustomers(dt);
            updateTrolls(dt);

            spawnTimer += dt;
            trollTimer += dt;

            if (spawnTimer > Math.max(2.8, 6 - upgrades.marketing * .8)) {
                spawnTimer = 0;
                spawnCustomer();
            }

            if (trollTimer > 38 + Math.random() * 30) {
                trollTimer = 0;

                if (Math.random() < .72) {
                    spawnTroll();
                }
            }
        }

        updateWorkers(dt);

        const previousTime = elapsedShop;
        elapsedShop += dt;

        processPayroll(previousTime, elapsedShop);

        saveTimer += dt;
        uiTimer += dt;
        toastTimer -= dt;

        if (toastTimer <= 0) {
            ui.toast.classList.remove("show");
        }

        if (saveTimer > 8) {
            saveTimer = 0;
            saveGame();
        }

        if (uiTimer > .15) {
            uiTimer = 0;
            updateUI();
        }

        const newDay =
            Math.floor(elapsedShop / (GAME_HOUR_SECONDS * GAME_DAY_HOURS)) + 1;

        if (newDay > day) {
            day = newDay;
            showToast(`A new day has started · Day ${day}`, "success");
            saveGame();
        }
    }

    function loop(t) {
        const dt = Math.min((t - lastTime) / 1000 || 0, .05);

        lastTime = t;

        update(dt);
        draw();

        requestAnimationFrame(loop);
    }

    // =========================================================
    // START
    // =========================================================

    loadGame();
    loadMusicTrack(0);

    updateUI();
    updateCamera();

    requestAnimationFrame(loop);

})();
