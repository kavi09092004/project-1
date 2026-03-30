import asyncio
import json
import random
import time
import math
import websockets
from websockets.exceptions import ConnectionClosed
from settings import *

clients = {} 
bullets = [] 
loot_bags = []

current_state = "WAITING"
state_timer = 0
last_tick_time = time.time()
global_id_counter = 0

def generate_id():
    global global_id_counter
    global_id_counter += 1
    return global_id_counter

def get_random_color():
    return random.choice(list(COLORS.values()))

def dist(x1, y1, x2, y2):
    return math.sqrt((x2 - x1)**2 + (y2 - y1)**2)

def reset_game():
    global bullets, loot_bags, current_state
    bullets = []
    loot_bags = []
    for ws, p in clients.items():
        p['x'] = random.randint(PLAYER_SIZE, WIDTH - PLAYER_SIZE)
        p['y'] = random.randint(PLAYER_SIZE, HEIGHT - PLAYER_SIZE)
        p['hp'] = PLAYER_MAX_HP
        p['is_alive'] = True
        p['inventory'] = ["pistol", None, None, None, None]
        p['active_slot'] = 0
        p['coins'] = 0
    current_state = "WAITING"

async def game_loop():
    global current_state, state_timer, last_tick_time, bullets, loot_bags
    tick_duration = 1.0 / SERVER_TICK_RATE

    while True:
        now = time.time()
        dt = now - last_tick_time
        last_tick_time = now

        alive_players = [p for p in clients.values() if p['is_alive']]

        # --- STATE MACHINE ---
        if current_state == "WAITING":
            if len(clients) >= 2:
                current_state = "STARTING"
                state_timer = 3.0 
        
        elif current_state == "STARTING":
            state_timer -= dt
            if state_timer <= 0:
                current_state = "PLAYING"
                for p in clients.values():
                    p['hp'] = PLAYER_MAX_HP
                    p['is_alive'] = True
                    p['x'] = random.randint(PLAYER_SIZE, WIDTH - PLAYER_SIZE)
                    p['y'] = random.randint(PLAYER_SIZE, HEIGHT - PLAYER_SIZE)
                    # Keep coins and inventory on round start for pacing, or reset. Let's keep them!
                bullets.clear()
                loot_bags.clear()

        elif current_state == "PLAYING":
            if len(alive_players) <= 1 and len(clients) >= 2:
                current_state = "ENDED"
                state_timer = 5.0
            elif len(clients) < 2:
                current_state = "WAITING"
                
        elif current_state == "ENDED":
            state_timer -= dt
            if state_timer <= 0:
                reset_game()

        # --- PHYSICS & MECHANICS ---
        if current_state == "PLAYING":
            # 1. Move Bullets
            for b in list(bullets):
                b['x'] += b['vx']
                b['y'] += b['vy']
                
                # Out of bounds
                if b['x'] < 0 or b['x'] > WIDTH or b['y'] < 0 or b['y'] > HEIGHT:
                    bullets.remove(b)
                    continue
                
                # Check collision with alive players
                hit = False
                for ws, p in clients.items():
                    if not p['is_alive'] or p['id'] == b['owner_id']:
                        continue
                    
                    if dist(b['x'], b['y'], p['x'], p['y']) < (PLAYER_SIZE + WEAPONS[b['weapon_type']]['size']):
                        # Apply Damage
                        p['hp'] -= b['damage']
                        if p['hp'] <= 0:
                            p['hp'] = 0
                            p['is_alive'] = False
                            # Spawn Loot Bag!
                            loot_bags.append({
                                'id': generate_id(),
                                'x': p['x'],
                                'y': p['y'],
                                'coins': min(COINS_PER_KILL + p['coins'], 500), # Drop their money + kill bounty
                                'created_at': now
                            })
                            # Clear dead player inventory
                            p['coins'] = 0
                            p['inventory'] = ["pistol", None, None, None, None]
                            p['active_slot'] = 0
                        
                        bullets.remove(b)
                        hit = True
                        break
                if hit: continue

            # 2. Update Loot Bags (Despawn + Pickup)
            for bag in list(loot_bags):
                if now - bag['created_at'] > LOOT_BAG_LIFETIME:
                    loot_bags.remove(bag)
                    continue
                
                # Check if anyone is standing over it
                for ws, p in clients.items():
                    if p['is_alive'] and dist(bag['x'], bag['y'], p['x'], p['y']) < (PLAYER_SIZE + LOOT_BAG_SIZE):
                        # Pickup!
                        p['coins'] += bag['coins']
                        if bag in loot_bags:
                            loot_bags.remove(bag)
                        break

        # --- BROADCAST ---
        if clients:
            state_data = {
                "type": "state",
                "game_state": current_state,
                "timer": max(0, int(math.ceil(state_timer))),
                "players": {
                    str(id(ws)): {
                        "x": p["x"], "y": p["y"], "hp": p["hp"], 
                        "color": p["color"], "is_alive": p["is_alive"],
                        "aim_angle": p["aim_angle"], "active_weapon": p["inventory"][p["active_slot"]]
                    } 
                    for ws, p in clients.items()
                },
                "bullets": bullets,
                "loot_bags": [{"x": b["x"], "y": b["y"]} for b in loot_bags]
            }
            msg = json.dumps(state_data)
            websockets.broadcast(clients.keys(), msg)
            
            # Send private data (inventory, coins) to each respective client
            for ws, p in clients.items():
                try:
                    ws_msg = json.dumps({
                        "type": "private",
                        "coins": p["coins"],
                        "inventory": p["inventory"],
                        "active_slot": p["active_slot"]
                    })
                    await ws.send(ws_msg)
                except Exception:
                    pass

        elapsed = time.time() - now
        await asyncio.sleep(max(0, tick_duration - elapsed))

async def handler(websocket):
    client_id = str(id(websocket))
    
    clients[websocket] = {
        'id': client_id,
        'x': random.randint(PLAYER_SIZE, WIDTH - PLAYER_SIZE),
        'y': random.randint(PLAYER_SIZE, HEIGHT - PLAYER_SIZE),
        'color': get_random_color(),
        'hp': PLAYER_MAX_HP,
        'is_alive': True,
        'aim_angle': 0.0,
        'coins': 0,
        'inventory': ["pistol", None, None, None, None],
        'active_slot': 0,
        'last_shotTime': 0.0
    }

    try:
        async for message in websocket:
            try:
                data = json.loads(message)
                p = clients[websocket]
                
                if not p['is_alive']: continue 
                
                now = time.time()

                if data.get('type') == 'input':
                    p['x'] = max(PLAYER_SIZE, min(WIDTH - PLAYER_SIZE, data.get('x', p['x'])))
                    p['y'] = max(PLAYER_SIZE, min(HEIGHT - PLAYER_SIZE, data.get('y', p['y'])))
                    p['aim_angle'] = data.get('angle', p['aim_angle'])
                    
                elif data.get('type') == 'shoot' and current_state == "PLAYING":
                    weapon_id = p['inventory'][p['active_slot']]
                    if not weapon_id: continue
                    
                    w_stats = WEAPONS[weapon_id]
                    
                    # Cooldown Check
                    if now - p['last_shotTime'] >= w_stats['fire_rate']:
                        p['last_shotTime'] = now
                        angle = data.get('angle', p['aim_angle'])
                        
                        # Generate Pellets
                        for _ in range(w_stats['pellets']):
                            spread = random.uniform(-w_stats['spread'], w_stats['spread'])
                            final_angle = angle + spread
                            vx = math.cos(final_angle) * w_stats['speed']
                            vy = math.sin(final_angle) * w_stats['speed']
                            
                            bullets.append({
                                'id': generate_id(),
                                'x': p['x'], 'y': p['y'],
                                'vx': vx, 'vy': vy,
                                'owner_id': p['id'],
                                'weapon_type': weapon_id,
                                'damage': w_stats['damage']
                            })
                            
                elif data.get('type') == 'equip':
                    slot = int(data.get('slot', 0))
                    if 0 <= slot < MAX_INVENTORY_SLOTS:
                        p['active_slot'] = slot
                        
                        # Consume Item Logic
                        item_id = p['inventory'][slot]
                        if item_id in ITEMS:
                            if item_id == "health_pack" and p['hp'] < PLAYER_MAX_HP:
                                p['hp'] = min(PLAYER_MAX_HP, p['hp'] + ITEMS[item_id]['heal'])
                                p['inventory'][slot] = None # Consume it
                                p['active_slot'] = 0 # Re-equip weapon 0
                                
                elif data.get('type') == 'buy':
                    item_id = data.get('item_id')
                    cost = 0
                    if item_id in WEAPONS: cost = WEAPONS[item_id]['price']
                    elif item_id in ITEMS: cost = ITEMS[item_id]['price']
                    
                    if cost > 0 and p['coins'] >= cost:
                        # Find empty slot
                        try:
                            empty_idx = p['inventory'].index(None)
                            p['coins'] -= cost
                            p['inventory'][empty_idx] = item_id
                        except ValueError:
                            pass # No room in inventory

            except json.JSONDecodeError:
                pass
    except ConnectionClosed:
        pass
    finally:
        del clients[websocket]

async def main():
    asyncio.create_task(game_loop())
    async with websockets.serve(handler, HOST, PORT):
        await asyncio.Future()

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
