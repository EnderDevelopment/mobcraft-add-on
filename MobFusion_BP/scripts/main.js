import { world, system } from "@minecraft/server";

const parts = {
  "mobfusion:zombie_head": { slot: "head", label: "Zombie Head", health: 0, damage: 2 },
  "mobfusion:creeper_head": { slot: "head", label: "Creeper Head", health: 4, damage: 1 },
  "mobfusion:iron_core": { slot: "body", label: "Iron Golem Core", health: 18, damage: 4 },
  "mobfusion:slime_core": { slot: "body", label: "Slime Core", health: 8, damage: 0 },
  "mobfusion:spider_legs": { slot: "movement", label: "Spider Legs", health: 0, damage: 1 },
  "mobfusion:bat_wings": { slot: "movement", label: "Bat Wings", health: -4, damage: 0 }
};

const pending = new Map();

function consumeHeldItem(player) {
  const inventory = player.getComponent("minecraft:inventory");
  if (!inventory || !inventory.container) return;
  const slot = player.selectedSlotIndex;
  const stack = inventory.container.getItem(slot);
  if (!stack) return;
  if (stack.amount <= 1) inventory.container.setItem(slot, undefined);
  else {
    stack.amount -= 1;
    inventory.container.setItem(slot, stack);
  }
}

function createFusion(player, firstId, secondId) {
  const first = parts[firstId];
  const second = parts[secondId];
  const selected = [first, second];
  const bySlot = new Map();
  for (const part of selected) {
    if (!bySlot.has(part.slot)) bySlot.set(part.slot, part);
  }
  const health = Math.max(10, 30 + selected.reduce((sum, part) => sum + part.health, 0));
  const damage = Math.max(2, 5 + selected.reduce((sum, part) => sum + part.damage, 0));
  const labels = selected.map((part) => part.label).join(" + ");
  const entity = player.dimension.spawnEntity("mobfusion:fused_mob", {
    x: player.location.x + 1,
    y: player.location.y,
    z: player.location.z + 1
  });
  entity.nameTag = `Fused: ${labels}`;
  entity.setDynamicProperty("mobfusion:health_bonus", health - 30);
  entity.setDynamicProperty("mobfusion:damage_bonus", damage - 5);
  const healthComponent = entity.getComponent("minecraft:health");
  if (healthComponent) healthComponent.setCurrentValue(health);
  if (bySlot.has("movement") && bySlot.get("movement").label === "Bat Wings") {
    entity.addEffect("slow_falling", 999999, { amplifier: 0, showParticles: false });
  }
  if (bySlot.has("body") && bySlot.get("body").label === "Slime Core") {
    entity.addEffect("jump_boost", 999999, { amplifier: 1, showParticles: false });
  }
  player.sendMessage(`Fusion complete: ${labels}.`);
}

world.afterEvents.itemUse.subscribe((event) => {
  const player = event.source;
  if (!player || !player.typeId || !event.itemStack) return;
  const itemId = event.itemStack.typeId;
  if (!parts[itemId]) return;
  const old = pending.get(player.id);
  if (!old || old.expiresAt <= system.currentTick) {
    pending.set(player.id, { itemId, expiresAt: system.currentTick + 200 });
    consumeHeldItem(player);
    player.sendMessage(`First part accepted: ${parts[itemId].label}. Use another mob part within 10 seconds.`);
    return;
  }
  if (old.itemId === itemId) {
    player.sendMessage("Choose a different mob part for the fusion.");
    return;
  }
  consumeHeldItem(player);
  pending.delete(player.id);
  system.run(() => createFusion(player, old.itemId, itemId));
});

system.runInterval(() => {
  for (const [playerId, fusion] of pending) {
    if (fusion.expiresAt <= system.currentTick) pending.delete(playerId);
  }
}, 20);

world.afterEvents.playerLeave.subscribe((event) => pending.delete(event.playerId));
