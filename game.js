const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('connection-status');
const overlay = document.getElementById('overlay');
const overlayText = document.getElementById('overlay-text');
const overlaySubtext = document.getElementById('overlay-subtext');
const reconnectBtn = document.getElementById('reconnect-btn');
const shopMenu = document.getElementById('shopMenu');
const coinCount = document.getElementById('coin-count');
const shopCoinsVal = document.getElementById('shop-coins-val');

// Constants
const PORT = 5555;
const HOST = window.location.hostname || '127.0.0.1';
const PLAYER_SIZE = 20;

// State Variables
let ws = null;
let gameState = "WAITING";
let serverPlayers = {};
let serverBullets = [];
let serverLootBags = [];
let keys = { w: false, a: false, s: false, d: false };

// Client Economics & Inventory
let myCoins = 0;
let myInventory = ["pistol", null, null, null, null];
let myActiveSlot = 0;

// Prediction and Aiming
let localX = canvas.width / 2;
let localY = canvas.height / 2;
let aimAngle = 0;
let isShopOpen = false;

// VFX System
let particles = [];

// Environment
const trees = [];
for(let i=0; i<60; i++) {
    trees.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: 15 + Math.random() * 35
    });
}

function connect() {
    updateStatus('Connecting...', 'status-connecting');
    hideOverlay();
    
    ws = new WebSocket(`ws://${HOST}:${PORT}`);

    ws.onopen = () => updateStatus('Connected to Server', 'status-connected');

    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            
            if (data.type === 'state') {
                gameState = data.game_state;
                serverPlayers = data.players;
                serverBullets = data.bullets || [];
                serverLootBags = data.loot_bags || [];

                handleGameState(data.game_state, data.timer);
            } 
            else if (data.type === 'private') {
                myCoins = data.coins;
                myInventory = data.inventory;
                myActiveSlot = data.active_slot;
                updateHUD();
            }
        } catch (e) {
            console.error(e);
        }
    };

    ws.onclose = () => {
        updateStatus('Disconnected', 'status-disconnected');
        showOverlay('Connection Lost', 'Server went offline.', true);
    };
    ws.onerror = () => ws.close();
}

function updateStatus(t, c) { statusEl.textContent = t; statusEl.className = c; }
function hideOverlay() { overlay.classList.remove('active'); overlaySubtext.style.display = 'none'; reconnectBtn.style.display = 'none'; }
function showOverlay(title, subtitle = "", showBtn = false) {
    overlayText.textContent = title;
    if (subtitle) { overlaySubtext.textContent = subtitle; overlaySubtext.style.display = 'block'; }
    reconnectBtn.style.display = showBtn ? 'block' : 'none';
    
    if (title === "VICTORY ROYALE") {
        overlayText.style.color = "#facc15";
    } else {
        overlayText.style.color = "#f87171";
    }
    overlay.classList.add('active');
}

function handleGameState(state, timer) {
    if (state === "WAITING") {
        showOverlay("WAITING FOR PLAYERS", "Need at least 2 players...");
    } else if (state === "STARTING") {
        showOverlay("MATCH STARTING", `Dropping in ${timer}...`);
    } else if (state === "PLAYING") {
        hideOverlay();
    } else if (state === "ENDED") {
        const alivePlayers = Object.values(serverPlayers).filter(p => p.is_alive);
        if (alivePlayers.length === 1) {
            showOverlay("VICTORY ROYALE", `A player has won! Restarting in ${timer}s`);
        } else {
            showOverlay("DRAW", `Restarting in ${timer}s`);
        }
    }
}

// GUI and HUD
function updateHUD() {
    coinCount.textContent = myCoins;
    shopCoinsVal.textContent = myCoins;

    for (let i = 0; i < 5; i++) {
        const slotEl = document.getElementById(`slot-${i}`);
        slotEl.className = `hotbar-slot ${i === myActiveSlot ? 'active' : ''}`;
        
        const itemName = myInventory[i];
        slotEl.innerHTML = `<span class="keybind">${i+1}</span> ${itemName ? cleanName(itemName) : ''}`;
    }
}

function cleanName(str) {
    if (str === 'health_pack') return 'MED';
    return str.substring(0,4).toUpperCase();
}

function toggleShop() {
    isShopOpen = !isShopOpen;
    shopMenu.style.display = isShopOpen ? 'block' : 'none';
}

window.buyItem = function(itemId) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'buy', item_id: itemId }));
    }
};

// Input Processing
window.addEventListener('keydown', (e) => {
    let key = e.key.toLowerCase();
    
    // Ignore movement if shop is open to allow typing (if we ever added chat)
    if (keys.hasOwnProperty(key)) keys[key] = true;
    
    // Hotbar logic
    if (['1','2','3','4','5'].includes(key)) {
        let slotIndex = parseInt(key) - 1;
        if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'equip', slot: slotIndex }));
        }
    }
    
    if (key === 'b') toggleShop();
});

window.addEventListener('keyup', (e) => {
    let key = e.key.toLowerCase();
    if (keys.hasOwnProperty(key)) keys[key] = false;
});

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    aimAngle = Math.atan2(mouseY - localY, mouseX - localX);
});

canvas.addEventListener('mousedown', (e) => {
    if (gameState !== "PLAYING" || isShopOpen) return;
    
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
            type: 'shoot',
            angle: aimAngle
        }));
        // Spawn small muzzle flash particles locally just for feel
        spawnParticles(localX + Math.cos(aimAngle)*30, localY + Math.sin(aimAngle)*30, '#facc15', 3);
    }
});

function spawnParticles(x, y, color, count) {
    for(let i=0; i<count; i++) {
        particles.push({
            x: x, y: y,
            vx: (Math.random() - 0.5) * 10,
            vy: (Math.random() - 0.5) * 10,
            life: 1.0,
            color: color
        });
    }
}

// 60 FPS Engine
function gameLoop() {
    if ((gameState === "PLAYING" || gameState === "STARTING") && !isShopOpen) {
        let moved = false;
        const SPEED = 5;
        if (keys['w']) { localY -= SPEED; moved = true; }
        if (keys['s']) { localY += SPEED; moved = true; }
        if (keys['a']) { localX -= SPEED; moved = true; }
        if (keys['d']) { localX += SPEED; moved = true; }

        localX = Math.max(PLAYER_SIZE, Math.min(canvas.width - PLAYER_SIZE, localX));
        localY = Math.max(PLAYER_SIZE, Math.min(canvas.height - PLAYER_SIZE, localY));

        if (ws && ws.readyState === WebSocket.OPEN && moved) {
            ws.send(JSON.stringify({
                type: 'input',
                x: localX,
                y: localY,
                angle: aimAngle
            }));
        }
    }

    render();
    requestAnimationFrame(gameLoop);
}

function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height); // clear

    // 1. Draw Jungle
    ctx.fillStyle = "rgba(0, 0, 0, 0.1)";
    ctx.fillRect(0,0, canvas.width, canvas.height);
    trees.forEach(t => {
        ctx.beginPath(); ctx.arc(t.x, t.y + 10, t.r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'; ctx.fill();
        ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); 
        ctx.fillStyle = '#065f46'; ctx.fill();
    });

    // 2. Draw Loot Bags (Bounties)
    serverLootBags.forEach(bag => {
        ctx.beginPath();
        ctx.arc(bag.x, bag.y, 15, 0, Math.PI * 2);
        ctx.fillStyle = '#facc15';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#854d0e';
        ctx.stroke();
        ctx.fillStyle = '#000';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('💰', bag.x, bag.y+4);
    });

    // 3. Draw Players
    for (const [id, player] of Object.entries(serverPlayers)) {
        if (player.is_alive) {
            drawPlayer(player.x, player.y, player.color, player.hp, player.aim_angle, player.active_weapon);
        } else {
            ctx.beginPath(); ctx.arc(player.x, player.y, PLAYER_SIZE, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fill();
            ctx.fillStyle = '#fff'; ctx.fillText('☠️', player.x, player.y+7);
        }
    }

    // 4. Draw Bullets (Tracers)
    serverBullets.forEach(b => drawBullet(b.x, b.y));

    // 5. Update & Draw Particles (VFX)
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.05;
        
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3 * p.life, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fill();
        ctx.globalAlpha = 1.0;

        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawPlayer(x, y, color, hp, angle, weapon) {
    // Determine Gun Length
    let gunLength = 15;
    if (weapon === 'shotgun') gunLength = 25;
    if (weapon === 'rifle') gunLength = 30;
    if (weapon === 'sniper') gunLength = 45;

    // Draw Gun Barrel (Rotation)
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = '#1e293b'; // Dark grey gun
    ctx.fillRect(0, -4, gunLength, 8);
    ctx.restore();

    // Body
    ctx.beginPath(); ctx.arc(x, y, PLAYER_SIZE, 0, Math.PI*2);
    ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.stroke();

    // HP Bar
    const barW = 40, barH = 6;
    const hpPct = Math.max(0, hp / 100);
    ctx.fillStyle = '#000';
    ctx.fillRect(x - barW/2, y - PLAYER_SIZE - 15, barW, barH);
    ctx.fillStyle = hpPct > 0.5 ? '#22c55e' : (hpPct > 0.25 ? '#eab308' : '#ef4444');
    ctx.fillRect(x - barW/2, y - PLAYER_SIZE - 15, barW * hpPct, barH);
}

function drawBullet(x, y) {
    // Tracer tail
    ctx.beginPath();
    ctx.arc(x, y, Math.random()*2 + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a'; 
    ctx.fill();
    
    // Core
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    
    // Chance to spawn micro particle trail
    if(Math.random() > 0.7) {
        spawnParticles(x, y, 'rgba(255,255,255,0.5)', 1);
    }
}

reconnectBtn.addEventListener('click', () => { connect(); });
connect();
requestAnimationFrame(gameLoop);
