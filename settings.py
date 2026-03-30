# Networking
HOST = '0.0.0.0'
PORT = 5555
SERVER_TICK_RATE = 30 # Reduced to 30 for smoother networking and less lag

# Map
WIDTH = 1600
HEIGHT = 1000

# Player properties
PLAYER_SIZE = 20
PLAYER_SPEED = 5   
PLAYER_MAX_HP = 100

# Inventory
MAX_INVENTORY_SLOTS = 5

# Economy
COINS_PER_KILL = 50
LOOT_BAG_LIFETIME = 15.0 # seconds
LOOT_BAG_SIZE = 15

# Weapon Library
WEAPONS = {
    "pistol": {
        "name": "Pistol",
        "price": 0, "damage": 15, "speed": 12, "size": 4, 
        "fire_rate": 0.3, "spread": 0.05, "pellets": 1, 
        "color": "#e2e8f0", "length": 15
    },
    "shotgun": {
        "name": "Shotgun",
        "price": 50, "damage": 12, "speed": 15, "size": 3, 
        "fire_rate": 1.0, "spread": 0.35, "pellets": 6, 
        "color": "#facc15", "length": 25
    },
    "rifle": {
        "name": "Assault Rifle",
        "price": 100, "damage": 12, "speed": 18, "size": 3, 
        "fire_rate": 0.1, "spread": 0.08, "pellets": 1, 
        "color": "#38bdf8", "length": 30
    },
    "sniper": {
        "name": "Sniper",
        "price": 200, "damage": 90, "speed": 45, "size": 6, 
        "fire_rate": 1.5, "spread": 0.0, "pellets": 1, 
        "color": "#ef4444", "length": 45
    }
}

ITEMS = {
    "health_pack": {
        "name": "Medkit",
        "price": 25, "heal": 50, "color": "#22c55e"
    }
}

# Base Colors
COLORS = {
    "red": "#ef4444",
    "blue": "#3b82f6",
    "yellow": "#eab308",
    "purple": "#a855f7",
    "cyan": "#06b6d4",
    "orange": "#f97316"
}
