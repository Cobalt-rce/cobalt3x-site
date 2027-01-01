// The kit builder in the owner panel. Uses the drawing and sealed-message helpers in owner.js.
"use strict";
const KIT_ITEMS = { // name|item code|how many you get when you add it
  Guns: "Assault Rifle (AK)|rifle.ak;LR-300|rifle.lr300;L96|rifle.l96;Bolt Action Rifle|rifle.bolt;M39 Rifle|rifle.m39;Semi-Auto Rifle|rifle.semiauto;M249|lmg.m249;HMLMG|hmlmg;Minigun|minigun;SKS|rifle.sks;MP5|smg.mp5;Thompson|smg.thompson;Custom SMG|smg.2;Python Revolver|pistol.python;M92 Pistol|pistol.m92;Semi-Auto Pistol|pistol.semiauto;Revolver|pistol.revolver;Nailgun|pistol.nailgun;Eoka|pistol.eoka;Pump Shotgun|shotgun.pump;Spas-12|shotgun.spas12;Double Barrel|shotgun.double;Waterpipe Shotgun|shotgun.waterpipe;Rocket Launcher|rocket.launcher;Multiple Grenade Launcher|multiplegrenadelauncher;Compound Bow|bow.compound;Hunting Bow|bow.hunting;Crossbow|crossbow;Flamethrower|flamethrower;Longsword|longsword;Salvaged Sword|salvaged.sword;Salvaged Cleaver|salvaged.cleaver;Mace|mace;Machete|machete;Combat Knife|knife.combat;Bone Knife|knife.bone;Stone Spear|spear.stone;Wooden Spear|spear.wooden;Bone Club|bone.club;Rock|rock;Butcher Knife|knife.butcher;Sickle|sickle;Speargun|speargun;M4 Shotgun|shotgun.m4;Homing Launcher|homingmissile.launcher;Water Gun|gun.water;Water Pistol|pistol.water",
  Ammo: "5.56 Rifle Ammo|ammo.rifle|128;HV 5.56|ammo.rifle.hv|128;Incendiary 5.56|ammo.rifle.incendiary|128;Pistol Bullet|ammo.pistol|128;HV Pistol|ammo.pistol.hv|128;Incendiary Pistol|ammo.pistol.fire|128;12 Gauge Buckshot|ammo.shotgun|64;12 Gauge Slug|ammo.shotgun.slug|64;Handmade Shell|ammo.handmade.shell|64;Nails|ammo.nailgun.nails|64;Wooden Arrow|arrow.wooden|64;HV Arrow|arrow.hv|64;Fire Arrow|arrow.fire|32;Bone Arrow|arrow.bone|64",
  Attachments: "Holosight|weapon.mod.holosight;Simple Handmade Sight|weapon.mod.simplesight;8x Scope|weapon.mod.small.scope;16x Scope|weapon.mod.8x.scope;Silencer|weapon.mod.silencer;Muzzle Boost|weapon.mod.muzzleboost;Muzzle Brake|weapon.mod.muzzlebrake;Weapon Lasersight|weapon.mod.lasersight;Weapon Flashlight|weapon.mod.flashlight;Extended Magazine|weapon.mod.extendedmags",
  Armour: "Metal Facemask|metal.facemask;Metal Chest Plate|metal.plate.torso;Coffee Can Helmet|coffeecan.helmet;Roadsign Jacket|roadsign.jacket;Roadsign Kilt|roadsign.kilt;Roadsign Gloves|roadsign.gloves;Hoodie|hoodie;Pants|pants;Boots|shoes.boots;Tactical Gloves|tactical.gloves;Leather Gloves|burlap.gloves;Heavy Plate Helmet|heavy.plate.helmet;Heavy Plate Jacket|heavy.plate.jacket;Heavy Plate Pants|heavy.plate.pants;Hazmat Suit|hazmatsuit;Riot Helmet|riot.helmet;Bucket Helmet|bucket.helmet;Wood Armour Helmet|wood.armor.helmet;Wood Chestplate|wood.armor.jacket;Wood Armour Pants|wood.armor.pants;Bone Armour|bone.armor.suit;Bone Helmet|deer.skull.mask;Jacket|jacket;Snow Jacket|jacket.snow;T-Shirt|tshirt;Longsleeve T-Shirt|tshirt.long;Shirt|shirt.collared;Shorts|pants.shorts;Hide Boots|attire.hide.boots;Hide Pants|attire.hide.pants;Hide Poncho|attire.hide.poncho;Hide Vest|attire.hide.vest;Bandana Mask|mask.bandana;Balaclava|mask.balaclava;Beenie Hat|hat.beenie;Baseball Cap|hat.cap;Boonie Hat|hat.boonie;Miners Hat|hat.miner;Candle Hat|hat.candle;Night Vision Goggles|nightvisiongoggles;Diving Mask|diving.mask;Diving Tank|diving.tank;Diving Fins|diving.fins;Wetsuit|diving.wetsuit;Large Backpack|largebackpack;Small Backpack|smallbackpack;Hide Halterneck|attire.hide.helterneck;Hide Skirt|attire.hide.skirt;Tank Top|shirt.tanktop;Burlap Headwrap|burlap.headwrap;Burlap Shirt|burlap.shirt;Burlap Trousers|burlap.trousers;Burlap Shoes|burlap.shoes;Frog Boots|boots.frog;Wolf Headdress|hat.wolf;Nomad Suit|hazmatsuit.nomadsuit;Arctic Suit|hazmatsuit.arcticsuit",
  Medical: "Medical Syringe|syringe.medical|8;Large Medkit|largemedkit|2;Bandage|bandage|10;Anti-Radiation Pills|antiradpills|5;Max Health Tea (Pure)|maxhealthtea.pure;Healing Tea (Pure)|healingtea.pure;Ore Tea (Pure)|oretea.pure;Wood Tea (Pure)|woodtea.pure;Scrap Tea (Pure)|scraptea.pure;Max Health Tea|maxhealthtea;Max Health Tea (Advanced)|maxhealthtea.advanced;Healing Tea|healingtea;Healing Tea (Advanced)|healingtea.advanced;Ore Tea|oretea;Ore Tea (Advanced)|oretea.advanced;Wood Tea|woodtea;Wood Tea (Advanced)|woodtea.advanced;Scrap Tea|scraptea;Scrap Tea (Advanced)|scraptea.advanced;Anti-Rad Tea (Pure)|radiationresisttea.pure;Rad Removal Tea (Pure)|radiationremovetea.pure;Blood|blood|5",
  Tools: "Hatchet|hatchet;Pickaxe|pickaxe;Salvaged Axe|axe.salvaged;Salvaged Icepick|icepick.salvaged;Jackhammer|jackhammer;Chainsaw|chainsaw;Stone Hatchet|stonehatchet;Stone Pickaxe|stone.pickaxe;Hammer|hammer;Building Plan|building.planner;Salvaged Hammer|hammer.salvaged;Wire Tool|wiretool;Hose Tool|hosetool;Binoculars|tool.binoculars;Flashlight|flashlight.held;Torch|torch;Flare|flare|5;Geiger Counter|geiger.counter;Supply Signal|supply.signal;Handmade Fishing Rod|fishingrod.handmade;Green Keycard|keycard_green;Blue Keycard|keycard_blue;Red Keycard|keycard_red;RF Detonator|rf.detonator;RF Pager|rf_pager;Pipe Tool|pipetool;Camera|tool.camera",
  Explosives: "C4|explosive.timed;Satchel Charge|explosive.satchel|4;Rocket|ammo.rocket.basic|4;High Velocity Rocket|ammo.rocket.hv|4;Incendiary Rocket|ammo.rocket.fire|4;Explosive 5.56|ammo.rifle.explosive|128;Beancan Grenade|grenade.beancan|5;F1 Grenade|grenade.f1|5;Smoke Grenade|grenade.smoke|3;Molotov|grenade.molotov|3;40mm HE Grenade|ammo.grenadelauncher.he|6;40mm Shotgun Round|ammo.grenadelauncher.buckshot|6;40mm Smoke Grenade|ammo.grenadelauncher.smoke|6;Flashbang|grenade.flashbang|3;Smoke Rocket|ammo.rocket.smoke|4;SAM Ammo|ammo.rocket.sam|10;MLRS Rocket|ammo.rocket.mlrs|6;MLRS Aiming Module|aiming.module.mlrs;Torpedo|submarine.torpedo.straight|10",
  Resources: "Wood|wood|5000;Stone|stones|5000;Metal Fragments|metal.fragments|2500;High Quality Metal|metal.refined|100;Scrap|scrap|300;Sulfur|sulfur|1000;Sulfur Ore|sulfur.ore|1000;Metal Ore|metal.ore|1000;HQ Metal Ore|hq.metal.ore|100;Charcoal|charcoal|1000;Gun Powder|gunpowder|1000;Explosives|explosives|10;Low Grade Fuel|lowgradefuel|250;Crude Oil|crude.oil|250;Diesel Fuel|diesel_barrel|5;Cloth|cloth|250;Leather|leather|100;Animal Fat|fat.animal|250;Bone Fragments|bone.fragments|250;Fertilizer|fertilizer|50;Horse Dung|horsedung|10;Paper|paper|50",
  Components: "Gears|gears|5;Metal Pipe|metalpipe|5;Metal Spring|metalspring|5;Metal Blade|metalblade|5;Sheet Metal|sheetmetal|5;Road Signs|roadsigns|5;Propane Tank|propanetank|5;Rope|rope|10;Sewing Kit|sewingkit|5;Tarp|tarp|5;Tech Trash|techparts|5;Semi Body|semibody;SMG Body|smgbody;Rifle Body|riflebody;Targeting Computer|targeting.computer;CCTV Camera|cctv.camera;Electric Fuse|fuse;Battery|battery.small|5;Bleach|bleach|5;Duct Tape|ducttape|5;Glue|glue|5;Sticks|sticks|5",
  Building: "Tool Cupboard|cupboard.tool;Code Lock|lock.code|2;Key Lock|lock.key;Wooden Door|door.hinged.wood;Sheet Metal Door|door.hinged.metal|2;Sheet Metal Double Door|door.double.hinged.metal;Garage Door|wall.frame.garagedoor;Armored Door|door.hinged.toptier;Armored Double Door|door.double.hinged.toptier;Ladder Hatch|floor.ladder.hatch;Wooden Ladder|ladder.wooden.wall|5;Metal Shop Front|wall.frame.shopfront.metal;High External Wood Wall|wall.external.high|5;High External Stone Wall|wall.external.high.stone|5;High External Wood Gate|gates.external.high.wood;High External Stone Gate|gates.external.high.stone;Door Closer|door.closer;Wood Window Bars|wall.window.bars.wood;Metal Window Bars|wall.window.bars.metal;Reinforced Window Bars|wall.window.bars.toptier;Reinforced Glass Window|wall.window.glass.reinforced;Metal Embrasure (Flat)|shutter.metal.embrasure.a;Metal Embrasure (Tall)|shutter.metal.embrasure.b;Wood Shutters|shutter.wood.a;Shop Front|wall.frame.shopfront;Chainlink Fence|wall.frame.fence;Chainlink Fence Gate|wall.frame.fence.gate;Prison Cell Wall|wall.frame.cell;Netting|wall.frame.netting;Floor Grill|floor.grill;Triangle Floor Grill|floor.triangle.grill;Watch Tower|watchtower.wood",
  Home: "Sleeping Bag|sleepingbag;Bed|bed;Large Wood Box|box.wooden.large|2;Wood Storage Box|box.wooden;Furnace|furnace;Large Furnace|furnace.large;Small Oil Refinery|small.oil.refinery;Workbench Level 1|workbench1;Workbench Level 2|workbench2;Workbench Level 3|workbench3;Repair Bench|box.repair.bench;Research Table|research.table;Vending Machine|vending.machine;Drop Box|dropbox;Locker|locker;Mixing Table|mixingtable;Small Stash|stash.small;Camp Fire|campfire;Barbeque|bbq;Stone Fireplace|fireplace.stone;Fridge|fridge;Lantern|lantern;Tuna Can Lamp|tunalight;Rug|rug;Chair|chair;Table|table;Salvaged Shelves|shelves;Mailbox|mailbox;Composter|composter;Small Planter Box|planter.small;Large Planter Box|planter.large;Water Barrel|water.barrel;Small Water Catcher|water.catcher.small;Large Water Catcher|water.catcher.large;Hobo Barrel|hobobarrel",
  Defence: "Wooden Barricade|barricade.wood.cover|5;Metal Barricade|barricade.metal|3;Sandbag Barricade|barricade.sandbags|3;Shotgun Trap|guntrap;Flame Turret|flameturret;Auto Turret|autoturret;SAM Site|samsite;Landmine|trap.landmine|3;Snap Trap|trap.bear|3;Wood Floor Spikes|spikes.floor|5;Barbed Wood Barricade|barricade.woodwire|5;Stone Barricade|barricade.stone|3;Concrete Barricade|barricade.concrete|3",
  Electrical: "Electrical Branch|electrical.branch|2;Splitter|electric.splitter;Root Combiner|electrical.combiner;Switch|electric.switch;Timer|electric.timer;Simple Light|electric.simplelight|2;Ceiling Light|ceilinglight;Solar Panel|electric.solarpanel.large|2;Wind Turbine|generator.wind.scrap;Small Generator|electric.fuelgenerator.small;Small Battery|electric.battery.rechargable.small;Medium Battery|electric.battery.rechargable.medium;Large Battery|electric.battery.rechargable.large;RF Broadcaster|electric.rf.broadcaster;RF Receiver|electric.rf.receiver;Seismic Sensor|electric.seismicsensor;HBHF Sensor|electric.hbhfsensor;Memory Cell|electrical.memorycell;Blocker|electric.blocker;Tesla Coil|electric.teslacoil;Water Pump|waterpump;Sprinkler|electric.sprinkler;Electric Furnace|electric.furnace;Electric Heater|electric.heater;Igniter|electric.igniter;Search Light|searchlight;Siren Light|electric.sirenlight;Flasher Light|electric.flasherlight;Audio Alarm|electric.audioalarm;Button|electric.button;Pressure Pad|electric.pressurepad;Laser Detector|electric.laserdetector;Door Controller|electric.doorcontroller;Counter|electric.counter;Random Switch|electric.random.switch;AND Switch|electric.andswitch;OR Switch|electric.orswitch;XOR Switch|electric.xorswitch;Cable Tunnel|electric.cabletunnel;Smart Switch|smart.switch;Smart Alarm|smart.alarm;Storage Monitor|storage.monitor;Computer Station|computerstation;PTZ Camera|ptz.cctv.camera;Powered Water Purifier|powered.water.purifier;Fluid Splitter|fluid.splitter;Fluid Combiner|fluid.combiner;Fluid Switch|fluid.switch;Industrial Conveyor|industrial.conveyor;Industrial Combiner|industrial.combiner;Industrial Splitter|industrial.splitter;Industrial Crafter|industrial.crafter;Storage Adaptor|storageadaptor;Elevator|elevator;Telephone|telephone",
  Food: "Water Jug|waterjug;Small Water Bottle|smallwaterbottle;Can of Beans|can.beans|5;Can of Tuna|can.tuna|5;Cooked Pork|meat.pork.cooked|10;Cooked Bear Meat|bearmeat.cooked|10;Cooked Chicken|chicken.cooked|10;Cooked Deer Meat|deermeat.cooked|10;Pumpkin|pumpkin|5;Corn|corn|5;Granola Bar|granolabar|5;Chocolate Bar|chocholate|5;Apple|apple|5;Hemp Seed|seed.hemp|10;Cooked Fish|fish.cooked|10;Cooked Wolf Meat|wolfmeat.cooked|10;Potato|potato|5;Mushroom|mushroom|10;Blueberries|blueberries|10;Black Raspberries|black.raspberries|10;Cactus Flesh|cactusflesh|10;Red Berry|red.berry|20;Blue Berry|blue.berry|20;Yellow Berry|yellow.berry|20;White Berry|white.berry|20;Green Berry|green.berry|20;Corn Seed|seed.corn|10;Pumpkin Seed|seed.pumpkin|10;Potato Seed|seed.potato|10",
  Vehicles: "Horse Saddle|horse.saddle;Saddle Bag|horse.saddlebag;Roadsign Horse Armour|horse.armor.roadsign;Wooden Horse Armour|horse.armor.wood;High Quality Horse Shoes|horse.shoes.advanced;Basic Horse Shoes|horse.shoes.basic;Cockpit Module|vehicle.1mod.cockpit;Armoured Cockpit|vehicle.1mod.cockpit.armored;Cockpit With Engine|vehicle.1mod.cockpit.with.engine;Engine Module|vehicle.1mod.engine;Storage Module|vehicle.1mod.storage;Flatbed Module|vehicle.1mod.flatbed;Rear Seats Module|vehicle.1mod.rear.seats;Armoured Passenger Module|vehicle.1mod.passengers.armored;Large Flatbed|vehicle.2mod.flatbed;Fuel Tank Module|vehicle.2mod.fuel.tank;Passenger Module|vehicle.2mod.passengers;Low Quality Carburetor|carburetor1;Medium Quality Carburetor|carburetor2;High Quality Carburetor|carburetor3;Low Quality Crankshaft|crankshaft1;Medium Quality Crankshaft|crankshaft2;High Quality Crankshaft|crankshaft3;Low Quality Pistons|piston1;Medium Quality Pistons|piston2;High Quality Pistons|piston3;Low Quality Spark Plugs|sparkplug1;Medium Quality Spark Plugs|sparkplug2;High Quality Spark Plugs|sparkplug3;Low Quality Valves|valve1;Medium Quality Valves|valve2;High Quality Valves|valve3;Car Lift|modularcarlift",
  Fun: "Snowball|snowball|10;Santa Hat|santahat;Ninja Suit|attire.ninja.suit;Scarecrow Suit|scarecrow.suit;Dragon Mask|hat.dragonmask;Barrel Costume|barrelcostume;Jack O Lantern|jackolantern.happy;Skull Spikes|skullspikes;Human Skull|skull.human;Note|note;Spinning Wheel|spinner.wheel;Reactive Target|target.reactive;Large Candle Set|largecandles;Small Candle Set|smallcandles;Parachute|parachute",
};
const KIT_BY = new Map(Object.entries(KIT_ITEMS).flatMap(([cat, text]) => text.split(";").map((l) => { const [n, c, a] = l.split("|"); return [c, { n, c, a: Number(a) || 1, cat }]; })));
const KIT_FACE = { Guns: "rifle.ak", Ammo: "ammo.rifle", Attachments: "weapon.mod.holosight", Armour: "metal.facemask", Medical: "syringe.medical", Tools: "pickaxe", Explosives: "explosive.timed", Resources: "stones", Components: "gears", Building: "door.hinged.metal", Home: "box.wooden.large", Defence: "autoturret", Electrical: "electric.battery.rechargable.small", Food: "corn", Vehicles: "horse.saddle", Fun: "santahat" };
const KIT_ROOM = { wear: 7, main: 24, belt: 6 };
const KIT_TITLE = { wear: "Wear", main: "Main inventory", belt: "Belt" };
const ALSO_WORN = new Set(["santahat", "attire.ninja.suit", "scarecrow.suit", "hat.dragonmask", "barrelcostume", "jackolantern.happy", "parachute"]);
const KIT_AMMO = { "rifle.ak": "ammo.rifle", "rifle.lr300": "ammo.rifle", "rifle.l96": "ammo.rifle", "rifle.bolt": "ammo.rifle", "rifle.m39": "ammo.rifle", "rifle.semiauto": "ammo.rifle", "rifle.sks": "ammo.rifle", "lmg.m249": "ammo.rifle", hmlmg: "ammo.rifle", minigun: "ammo.rifle", "smg.mp5": "ammo.pistol", "smg.thompson": "ammo.pistol", "smg.2": "ammo.pistol", "pistol.python": "ammo.pistol", "pistol.m92": "ammo.pistol", "pistol.semiauto": "ammo.pistol", "pistol.revolver": "ammo.pistol", "pistol.nailgun": "ammo.nailgun.nails", "pistol.eoka": "ammo.handmade.shell", "shotgun.pump": "ammo.shotgun", "shotgun.m4": "ammo.shotgun", "shotgun.spas12": "ammo.shotgun", "shotgun.double": "ammo.shotgun", "shotgun.waterpipe": "ammo.handmade.shell", "rocket.launcher": "ammo.rocket.basic", multiplegrenadelauncher: "ammo.grenadelauncher.he", "bow.compound": "arrow.wooden", "bow.hunting": "arrow.wooden", crossbow: "arrow.wooden", flamethrower: "lowgradefuel", jackhammer: null, chainsaw: "lowgradefuel" };
const KIT_STARTS = {
  "Bow start": { wear: "hat.boonie mask.bandana hoodie pants shoes.boots burlap.gloves", main: "arrow.wooden*64 arrow.hv*64", belt: "bow.compound pistol.nailgun bandage*3 bandage*3 barricade.wood.cover*3" },
  Roamer: { wear: "metal.facemask metal.plate.torso hoodie pants roadsign.kilt shoes.boots tactical.gloves", main: "ammo.rifle*128 ammo.rifle*128 ammo.pistol*128 weapon.mod.holosight*2", belt: "rifle.ak smg.mp5 syringe.medical*8 syringe.medical*8 largemedkit*2 barricade.wood.cover*5" },
  Raider: { wear: "metal.facemask metal.plate.torso hoodie pants roadsign.kilt shoes.boots tactical.gloves", main: "ammo.rocket.basic*4 ammo.rocket.basic*4 explosive.timed*2 explosive.satchel*4 ammo.rifle*128 ammo.rifle.explosive*128", belt: "rocket.launcher rifle.ak syringe.medical*8 largemedkit*2 ladder.wooden.wall*5 hammer" },
  Builder: { wear: "hat.miner hoodie pants shoes.boots", main: "wood*5000 stones*5000 metal.fragments*2500 cupboard.tool lock.code*2 door.hinged.metal*2 sleepingbag box.wooden.large*2 furnace", belt: "building.planner hammer hatchet pickaxe" },
  Farmer: { wear: "hazmatsuit", main: "lowgradefuel*250 oretea.pure*2 woodtea.pure*2", belt: "jackhammer chainsaw syringe.medical*4 pistol.semiauto" },
};
const KIT_SETS = {
  "Metal armour": "metal.facemask metal.plate.torso hoodie pants roadsign.kilt shoes.boots tactical.gloves", "Roadsign armour": "coffeecan.helmet roadsign.jacket hoodie pants roadsign.kilt shoes.boots roadsign.gloves",
  "AK and ammo": "rifle.ak ammo.rifle*128", "MP5 and ammo": "smg.mp5 ammo.pistol*128", Heals: "syringe.medical*8 largemedkit*2 bandage*5", "Base start": "cupboard.tool lock.code*2 door.hinged.metal*2 sleepingbag", Tools: "hatchet pickaxe hammer building.planner",
};
const readList = (text) => text.split(" ").filter(Boolean).map((x) => { const [c, a] = x.split("*"); return { c, a: Number(a) || 1 }; });
const EMOTE_KINDS = { NEED: "I need", HAVE: "I have", ORDERS: "Orders", QUESTIONS: "Questions", RESPONSES: "Responses", ACTIVITIES: "Activities", COMBAT: "Combat", BUILDING: "Building", LOCATION: "Location", HURRY: "Hurry Up, then" };
function emoteName(e) {
  if (e.startsWith("HURRY_")) return `Hurry Up, then: ${emoteName(e.slice(6)).replace(":", "")}`; // the kit menu: Hurry Up first, then this one
  const [kind, ...rest] = e.split("_");
  const short = { Im: "I'm", Were: "We're", Theyre: "They're", Dont: "Don't", Whats: "What's", Whos: "Who's" };
  const words = rest.join("").replace(/^(Im|Were|Theyre|Dont|Whats|Whos)(?=[A-Z])/, (m) => short[m]).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2");
  return `${EMOTE_KINDS[kind] ?? kind}: ${words}`;
}

const kb = { title: "", kit: null, wear: [], main: [], belt: [], sel: null, cat: "Guns", find: "", undo: [], data: null };
const kitInfo = (c) => KIT_BY.get(c) ?? { n: c, c, a: 1, cat: "Other" };
const kitItems = () => Object.keys(KIT_ROOM).flatMap((k) => kb[k].map((x) => ({ ...x, k })));
const kitState = () => JSON.stringify({ title: kb.title, kit: kb.kit, wear: kb.wear, main: kb.main, belt: kb.belt });
function kitLoad(text) { const s = JSON.parse(text); for (const k of ["title", "kit", "wear", "main", "belt"]) kb[k] = s[k] ?? (k === "title" ? "" : k === "kit" ? null : []); kb.sel = null; }
const kitKeep = () => { try { localStorage.setItem("cobalt-kit-draft", kitState()); } catch { /* private mode */ } };
try { const old = localStorage.getItem("cobalt-kit-draft"); if (old) kitLoad(old); } catch { /* nothing kept */ }
function kitChange(job) {
  const before = kitState();
  const r = job();
  if (kitState() !== before) { kb.undo.push(before); if (kb.undo.length > 60) kb.undo.shift(); kitKeep(); }
  kitDraw();
  return r;
}
function kitPic(c, cls = "") {
  const img = h("img", { src: `https://files.facepunch.com/rust/item/${encodeURIComponent(c)}_256.png`, crossOrigin: "anonymous", alt: "", loading: "lazy", draggable: false, cls, referrerPolicy: "no-referrer" });
  img.addEventListener("error", () => img.replaceWith(h("span", { cls: "kb-nopic" }, kitInfo(c).n.slice(0, 3))), { once: true });
  return img;
}
const shortNum = (n) => (n >= 10_000 ? `${Math.round(n / 100) / 10}k` : num(n));
const canWear = (c) => { const i = KIT_BY.get(c); return !i || i.cat === "Armour" || ALSO_WORN.has(c); };
function whyNot(c, k) {
  if (k === "wear" && !canWear(c)) return "You can't wear that";
  if (k === "wear" && kb.wear.some((x) => x.c === c)) return "They're already wearing one";
  return kb[k].length >= KIT_ROOM[k] ? `${KIT_TITLE[k]} is full` : null;
}
function bestPlace(c) {
  const i = kitInfo(c);
  const order = canWear(c) && KIT_BY.has(c) ? ["wear", "main", "belt"] : ["Guns", "Tools", "Medical"].includes(i.cat) && !/tea|pills|blood/.test(c) ? ["belt", "main"] : ["main", "belt"];
  return order.find((k) => !whyNot(c, k)) ?? null;
}
function putItem(c, a, k = bestPlace(c), at = null) {
  const wrong = k ? whyNot(c, k) : "The kit is full";
  if (wrong) { toast(wrong, true); return false; }
  const n = at === null ? kb[k].length : Math.min(at, kb[k].length);
  kb[k].splice(n, 0, { c, a: a ?? kitInfo(c).a });
  return true;
}
function moveItem(from, k, at = null) {
  const x = kb[from.k][from.n];
  if (!x) return;
  if (from.k === k) { // same row: swap places, or go to the end
    const to = Math.min(at ?? kb[k].length - 1, kb[k].length - 1);
    if (at !== null && at < kb[k].length) [kb[k][from.n], kb[k][to]] = [kb[k][to], kb[k][from.n]];
    else kb[k].push(kb[k].splice(from.n, 1)[0]);
    kb.sel = null;
    return;
  }
  const wrong = whyNot(x.c, k);
  if (wrong) return void toast(wrong, true);
  kb[from.k].splice(from.n, 1);
  kb[k].splice(at === null ? kb[k].length : Math.min(at, kb[k].length), 0, x);
  kb.sel = null;
}

// ---------- The kit's slots ----------
let kitDrag = null, kitZones = null, kitTop = null;
function kitDraw() {
  if (!kitZones?.isConnected) return;
  kitZones.replaceChildren(...Object.keys(KIT_ROOM).map((k) => {
    const drop = (at) => ({
      ondragover: (e) => { if (!kitDrag) return; e.preventDefault(); e.currentTarget.classList.add("over"); },
      ondragleave: (e) => e.currentTarget.classList.remove("over"),
      ondrop: (e) => { if (!kitDrag) return; e.preventDefault(); e.stopPropagation(); const d = kitDrag; kitDrag = null; kitChange(() => (d.c ? putItem(d.c, null, k, at) : moveItem(d, k, at))); },
    });
    return h("section", { cls: "card kb-zone", ...drop(null) }, h("div", { cls: "bar" }, h("h2", null, KIT_TITLE[k]), h("span", { cls: "sub" }, `${kb[k].length} of ${KIT_ROOM[k]}`)),
      h("div", { cls: `kb-row ${k}` }, Array.from({ length: KIT_ROOM[k] }, (_, n) => {
        const x = kb[k][n];
        if (!x) return h("div", { cls: "kb-slot", ...drop(n) });
        const i = kitInfo(x.c), on = kb.sel?.k === k && kb.sel.n === n;
        return h("button", { type: "button", cls: `kb-slot full${on ? " on" : ""}${kb.data?.missing.includes(x.c) ? " gone" : ""}`, title: i.n, "aria-label": `${i.n}, ${num(x.a)}. Change it`, "aria-pressed": on, draggable: true, ...drop(n),
          onclick: () => { kb.sel = on ? null : { k, n }; kitDraw(); }, ondragstart: (e) => { kitDrag = { k, n }; e.dataTransfer.setData("text/plain", i.n); }, ondragend: () => { kitDrag = null; } },
        kitPic(x.c), x.a > 1 ? h("b", null, `x${shortNum(x.a)}`) : null);
      })));
  }));
  kitBar();
  kitTop?.();
}
// The bar at the bottom for whatever you've pressed
function kitBar() {
  document.querySelector(".kb-bar")?.remove();
  const s = kb.sel, x = s && kb[s.k][s.n];
  if (!x) { kb.sel = null; return; }
  const i = kitInfo(x.c);
  const quick = { Ammo: [32, 64, 128, 256], Resources: [100, 500, 1000, 5000], Medical: [1, 3, 5, 10], Explosives: [1, 2, 4, 10], Building: [1, 2, 5, 10], Components: [1, 5, 10, 20] }[i.cat] ?? [1, 2, 5, 10];
  const set = (a) => kitChange(() => { x.a = Math.min(999_999, Math.max(1, Math.round(a) || 1)); });
  const amount = h("input", { type: "number", min: 1, max: 999999, value: x.a, inputMode: "numeric", "aria-label": "How many", onchange: () => set(Number(amount.value)) });
  const ammo = KIT_AMMO[x.c];
  const b = (text, job, cls = "") => h("button", { type: "button", cls, onclick: job }, text);
  document.body.append(h("div", { cls: "float kb-bar" },
    h("div", { cls: "kb-pick" }, kitPic(x.c), h("div", { cls: "grow" }, h("b", null, i.n), h("div", { cls: "sub" }, kb.data?.missing.includes(x.c) ? "Your server didn't accept this one last time" : x.c)), b("Done", () => { kb.sel = null; kitDraw(); }, "plain")),
    h("div", { cls: "bar" }, h("div", { cls: "kb-qty" }, b("−", () => set(x.a - 1)), amount, b("+", () => set(x.a + 1))), quick.map((q) => b(num(q), () => set(q)))),
    h("div", { cls: "bar" }, Object.keys(KIT_ROOM).filter((k) => k !== s.k && !(k === "wear" && !canWear(x.c))).map((k) => b(`To ${KIT_TITLE[k].toLowerCase()}`, () => kitChange(() => moveItem(s, k)))),
      ammo && b("Add its ammo", () => kitChange(() => putItem(ammo) && toast(`${kitInfo(ammo).n} added`))),
      s.k !== "wear" && b("Copy it", () => kitChange(() => putItem(x.c, x.a, s.k, s.n + 1))), b("Remove", () => kitChange(() => { kb[s.k].splice(s.n, 1); kb.sel = null; }), "bad"))));
}

// ---------- A picture of the kit, to post in Discord ----------
async function kitPhoto() {
  const W = 1200, pad = 48, gap = 12, size = (W - pad * 2 - gap * 7) / 8;
  const rows = Object.keys(KIT_ROOM).filter((k) => kb[k].length).map((k) => ({ k, lines: Math.ceil(kb[k].length / 8) }));
  if (!rows.length) throw new Error("Put something in the kit first.");
  const H = 170 + rows.reduce((n, r) => n + 58 + r.lines * (size + gap), 0) + 56;
  const c = h("canvas", { width: W, height: H }), g = c.getContext("2d");
  const load = (url) => new Promise((done) => { const i = new Image(); i.crossOrigin = "anonymous"; i.referrerPolicy = "no-referrer"; i.onload = () => done(i); i.onerror = () => done(null); i.src = url; });
  const pics = new Map(await Promise.all([...new Set(kitItems().map((x) => x.c))].map(async (x) => [x, await load(`https://files.facepunch.com/rust/item/${encodeURIComponent(x)}_256.png`)])));
  const logo = await load("/cobalt-logo-sm.png");
  await document.fonts.load('italic 800 60px "Barlow Condensed"');
  const back = g.createLinearGradient(0, 0, W, H);
  back.addColorStop(0, "#0d2350"); back.addColorStop(0.45, "#070d1d"); back.addColorStop(1, "#04070f");
  g.fillStyle = back; g.fillRect(0, 0, W, H);
  g.fillStyle = "#2f7bff"; g.fillRect(0, 0, W, 8);
  if (logo) g.drawImage(logo, W - pad - 96, 34, 96, 96);
  g.fillStyle = "#fff"; g.textBaseline = "middle"; g.font = 'italic 800 74px "Barlow Condensed", sans-serif';
  g.fillText((kb.title || "Kit").toUpperCase(), pad, 78, W - pad * 2 - 120);
  g.fillStyle = "#7fd4ff"; g.font = '600 26px Barlow, sans-serif'; g.fillText("Cobalt 3x | cobaltrce.com", pad, 132);
  let y = 170;
  for (const { k, lines } of rows) {
    g.fillStyle = "#8e9cb8"; g.font = 'italic 800 32px "Barlow Condensed", sans-serif'; g.fillText(KIT_TITLE[k].toUpperCase(), pad, y + 26);
    y += 58;
    kb[k].forEach((x, n) => {
      const px = pad + (n % 8) * (size + gap), py = y + Math.floor(n / 8) * (size + gap);
      g.beginPath(); g.roundRect(px, py, size, size, 14); g.fillStyle = "#0f1c3c"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#2a4685"; g.stroke();
      const pic = pics.get(x.c);
      if (pic) g.drawImage(pic, px + 12, py + 8, size - 24, size - 24);
      else { g.fillStyle = "#e9effc"; g.font = "600 18px Barlow, sans-serif"; g.fillText(kitInfo(x.c).n, px + 10, py + size / 2, size - 20); }
      if (x.a > 1) { g.font = 'italic 800 30px "Barlow Condensed", sans-serif'; g.textAlign = "right"; g.lineWidth = 6; g.strokeStyle = "#04070f"; g.strokeText(`x${shortNum(x.a)}`, px + size - 10, py + size - 20); g.fillStyle = "#fff"; g.fillText(`x${shortNum(x.a)}`, px + size - 10, py + size - 20); g.textAlign = "left"; }
    });
    y += lines * (size + gap);
  }
  const blob = await new Promise((done) => c.toBlob(done, "image/png"));
  const name = `${(kb.title || "kit").replace(/[^\w -]+/g, "").trim() || "kit"}.png`;
  const file = new File([blob], name, { type: "image/png" });
  if (matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files: [file] })) return void (await navigator.share({ files: [file] }).catch(() => {}));
  const url = URL.createObjectURL(blob);
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  toast("Picture saved to your downloads");
}

// ---------- The page ----------
async function builderPage() {
  let note = "";
  if (Date.now() - (kept.get("builder")?.at ?? 0) > 60_000) kept.delete("builder"); // who's online changes a lot
  try { kb.data = await look("builder"); } catch (err) { if (err instanceof Gone) throw err; kb.data = null; note = err.message; }
  const v = kb.data;
  const refresh = async () => { kb.data = await call("builder"); await go("builder"); };
  const sure = async (what) => !kitItems().length || !kb.undo.length || confirmBox({ title: `${what}?`, text: "This clears what you've got open now. You can press Undo to get it back.", yes: "Go ahead" });

  // Name, open, save
  const title = h("input", { value: kb.title, maxLength: 40, placeholder: "Name your kit, like Bow Start", "aria-label": "Kit name", cls: "kb-title", oninput: () => { kb.title = title.value; kitKeep(); kitTop(); } });
  const open = pick([["", "Open a kit from your server"], ...(v?.kits ?? []).map((k) => [k.kit, k.name === k.kit ? k.name : `${k.name} (${k.kit})`])], "", { "aria-label": "Open a kit from your server" });
  open.onchange = async () => {
    const k = v.kits.find((x) => x.kit === open.value);
    open.value = "";
    if (!k || !await sure(`Open ${k.name}`)) return;
    const r = await act(open, () => call("kitOpen", { kit: k.kit }));
    if (!r) return;
    kitChange(() => { Object.assign(kb, { title: k.name, kit: k.kit, wear: [], main: [], belt: [], sel: null }); for (const x of r.items) kb[x.k]?.push({ c: x.c, a: x.a }); });
    go("builder");
  };
  const start = pick([["", "Start from an example"], ...Object.keys(KIT_STARTS).map((k) => [k, k])], "", { "aria-label": "Start from an example" });
  start.onchange = async () => {
    const name = start.value;
    start.value = "";
    if (!name || !await sure(`Use ${name}`)) return;
    kitChange(() => { Object.assign(kb, { title: kb.kit || !kb.title ? name : kb.title, kit: null, sel: null }); for (const k of Object.keys(KIT_ROOM)) kb[k] = readList(KIT_STARTS[name][k]); });
    go("builder");
  };
  const save = async (asNew) => {
    if (!title.value.trim()) { title.focus(); return void toast("Give the kit a name first", true); }
    if (!kitItems().length) return void toast("Put something in the kit first", true);
    const kit = asNew ? null : kb.kit;
    if (kit && !await confirmBox({ title: `Change ${kb.title}?`, text: "The kit on your server gets swapped for this one straight away. The bot keeps a copy of the old one, so you can put it back.", yes: "Change it" })) return;
    const send = (extra) => call("kitSave", { title: kb.title, items: kitItems(), ...extra });
    toast("Adding it to your server. This takes a few seconds.");
    let r = await send({ kit, replace: Boolean(kit) });
    if (r.exists) {
      if (!await confirmBox({ title: "Swap the kit that's there?", text: `Your server already has a kit called ${r.kit}. The bot keeps a copy of the old one.`, yes: "Swap it", bad: true })) return;
      r = await send({ kit: r.kit, replace: true });
    }
    if (!r.ok) throw new Error(r.text.replace(/\*\*/g, ""));
    kb.kit = r.kit;
    kitKeep();
    await refresh();
    toast(r.text, !r.full);
    document.getElementById("kb-setup")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const undo = h("button", { type: "button", onclick: () => { const old = kb.undo.pop(); if (!old) return; kitLoad(old); title.value = kb.title; kitKeep(); go("builder"); } }, "Undo");
  const main = btn("Add to server", () => save(false), "main");
  const asNew = btn("Save as a new kit", () => save(true));
  kitTop = () => { undo.disabled = !kb.undo.length; main.textContent = kb.kit ? "Save changes" : "Add to server"; asNew.hidden = !kb.kit; };

  // Items
  const list = h("div", { cls: "kb-list" });
  const cats = h("div", { cls: "kb-cats", role: "group", "aria-label": "Categories" });
  const find = h("input", { type: "search", value: kb.find, placeholder: `Search all ${KIT_BY.size} items`, "aria-label": "Search items" });
  const showItems = () => {
    const t = kb.find.trim().toLowerCase();
    const found = [...KIT_BY.values()].filter((i) => (t ? `${i.n} ${i.c}`.toLowerCase().includes(t) : i.cat === kb.cat));
    cats.replaceChildren(...Object.keys(KIT_ITEMS).map((c) => h("button", { type: "button", cls: !t && c === kb.cat ? "on" : "", "aria-pressed": !t && c === kb.cat, onclick: () => { kb.cat = c; kb.find = find.value = ""; showItems(); list.scrollTop = 0; } }, kitPic(KIT_FACE[c]), c)));
    list.replaceChildren(...found.map((i) => h("button", { type: "button", cls: `kb-item${v?.missing.includes(i.c) ? " gone" : ""}`, title: v?.missing.includes(i.c) ? `${i.n}: your server didn't accept this one last time` : i.n, draggable: true,
      onclick: () => { let k; kitChange(() => { k = bestPlace(i.c); if (putItem(i.c)) toast(`${i.n} added to ${KIT_TITLE[k].toLowerCase()}`); }); }, ondragstart: (e) => { kitDrag = { c: i.c }; e.dataTransfer.setData("text/plain", i.n); }, ondragend: () => { kitDrag = null; } }, kitPic(i.c), h("span", null, i.n))),
    found.length ? "" : h("p", { cls: "sub out" }, "Nothing found. You can type its item code below."));
  };
  find.oninput = () => { kb.find = find.value; showItems(); };
  const own = h("input", { placeholder: "Item code, like rifle.ak", autocapitalize: "off", spellcheck: false, "aria-label": "Item code" });
  const items = h("section", { cls: "card kb-items" }, h("h2", null, "Items"), find, cats, list,
    h("div", { cls: "sub" }, "Quick sets"), h("div", { cls: "bar" }, Object.entries(KIT_SETS).map(([n, l]) => h("button", { type: "button", onclick: () => kitChange(() => { let some = 0; for (const x of readList(l)) { const k = bestPlace(x.c); if (k && !(canWear(x.c) && kb.wear.some((w) => w.c === x.c)) && putItem(x.c, x.a, k)) some += 1; } toast(some ? `${n} added` : "There's no room, or they've already got it", !some); }) }, n))),
    h("form", { cls: "bar line", onsubmit: (e) => { e.preventDefault(); const c = own.value.trim().toLowerCase(); if (!/^[a-z0-9._-]{1,60}$/.test(c)) return toast("Item codes look like rifle.ak", true); kitChange(() => putItem(c)); own.value = ""; } }, own, h("button", null, "Add")));

  kitZones = h("div", { cls: "kb-zones" });
  draw(h("h1", null, "Kit builder"),
    note && h("div", { cls: "card" }, h("p", { cls: "out" }, `${note} You can still build a kit and add it later.`)),
    h("div", { cls: "card" }, h("div", { cls: "kb-head" }, title, main), h("div", { cls: "two" }, open, start),
      h("div", { cls: "bar" }, asNew, undo, btn("Save a picture", kitPhoto), h("button", { type: "button", onclick: () => { kitChange(() => Object.assign(kb, { title: "", kit: null, wear: [], main: [], belt: [], sel: null })); go("builder"); } }, "New kit"))),
    h("div", { cls: "kb" }, items, h("div", { cls: "kb-side" }, kitZones, setupCard(v, refresh))));
  showItems();
  kitDraw();
  used = null; // what's being built is never redrawn by a background check
}

// ---------- How players get the kit ----------
// Sold once each in the store. Buyers get them with Here Take This, so they have no emote or role of their own
const STORE_PACKS = new Set(["raid base pack", "test generator", "starter base pack", "metal upgrade pack", "tier 2 bp pack", "satchel pack", "farm pack", "scrap boost pack"]);
function setupCard(v, refresh) {
  const k = v?.kits.find((x) => x.kit.toLowerCase() === String(kb.kit ?? "").toLowerCase());
  if (!k) return h("section", { cls: "card", id: "kb-setup" }, h("h2", null, "How players get it"), h("p", { cls: "sub out" }, "Add the kit to your server first. Then you can put it on an emote, pick a role, lock it after wipe and sell it in the shop."));
  let emote = k.emote;
  const face = h("b");
    const role = pick([["", "Everyone, for free"], ...(k.role && !v.roles.some(([id]) => id === k.role) ? [[k.role, k.role]] : []), ...v.roles], k.role ?? "");
  const pack = STORE_PACKS.has(k.name.toLowerCase());
  // With no emote nobody can claim it in game, so it never says it's free
  const showEmote = () => { face.textContent = emote ? emoteName(emote) : "No emote"; role.options[0].textContent = emote ? "Everyone, for free" : pack ? "Store buyers, once each" : "Nobody, it has no emote"; };
  showEmote();
  const waits = [0, 30, 60, 120, 240, 360, 480, 720, 1440, 2880, 4320, 10080];
  const wait = pick([...new Set([...waits, k.minutes ?? 240])].sort((a, b) => a - b).map((m) => [m, m ? long(m * 60_000) : "No wait"]), k.minutes ?? 240);
  const lock = pick([...HOURS, ...(HOURS.some(([n]) => n === k.hours) ? [] : [[k.hours, hours(k.hours)]])], k.hours);
  const price = h("input", { type: "number", min: 0, value: k.price ?? "", placeholder: "Not in the shop", inputMode: "numeric" });
  const to = pick([["", v.online.length ? "Pick someone online" : "Nobody's online"], ...v.online.map((n) => [n, n])], "", { "aria-label": "Who gets it" });
  return h("section", { cls: "card", id: "kb-setup" }, h("div", { cls: "bar" }, h("h2", null, `How players get ${k.name}`), h("span", { cls: `tag ${k.locked ? "off" : "on"}` }, k.locked ? "Locked right now" : k.emote ? "Open right now" : pack ? "One-time claim" : "Nobody can claim it")),
    pack && !k.emote ? h("p", { cls: "sub out" }, "This is a one-time pack. Whoever buys it in the store does Here Take This to get it, so leave the emote and role empty.") : null,
    h("div", { cls: "row" }, h("div", { cls: "grow" }, h("div", { cls: "sub" }, "Emote in game"), face), h("button", { type: "button", onclick: async () => { const e = await emotePick({ emotes: v.emotes, text: `Players do this in game to claim ${k.name}.`, taken: (e) => (!v.used[e] ? v.busy[e] : v.used[e][0].toLowerCase() === k.kit.toLowerCase() ? null : v.used[e][1]) }, emote); if (e !== null) { emote = e; showEmote(); } } }, "Change")),
    h("div", { cls: "two" }, field("Who can claim it", role), field("Wait between claims", wait), field("Locked after wipe", lock), field(`Shop price in ${v.currency}`, price)),
    h("div", { cls: "bar" }, btn("Save", async () => {
      if (emote && !role.value && !(k.emote && !k.role) && !await confirmBox({ title: "Free for everyone?", text: `You haven't picked a role, so anyone will be able to claim ${k.name} for free.`, yes: "Make it free", bad: true })) return;
      await call("kitSetup", { kit: k.kit, emote, role: role.value, minutes: Number(wait.value), hours: Number(lock.value), price: price.value === "" ? null : Number(price.value), category: k.category });
      await refresh(); toast("Saved");
    }, "main"), k.emote ? btn("Make a role for it", async () => {
      if (!await confirmBox({ title: `Make a ${k.name} role?`, text: `This makes a Discord role called ${k.name}. Only people with that role can claim the kit.`, yes: "Make it" })) return;
      await call("kitRole", { kit: k.kit }); await refresh(); toast(`${k.name} needs its own role now`);
    }) : null),
    h("div", { cls: "row" }, to, btn("Give it", async () => { if (!to.value) return toast("Pick who gets it first", true); const r = await call("run", { name: "give", given: { player: to.value, type: "kit", what: k.kit } }); toast(r.text || "Sent"); })),
    k.older || k.mine ? h("div", { cls: "bar" }, k.older && btn("Put the old one back", async () => {
      if (!await confirmBox({ title: "Put the old one back?", text: `${k.name} goes back to how it was before you last changed it.`, yes: "Put it back" })) return;
      const r = await call("kitRestore", { kit: k.kit }); const got = await call("kitOpen", { kit: k.kit });
      kitChange(() => { Object.assign(kb, { wear: [], main: [], belt: [], sel: null }); for (const x of got.items) kb[x.k]?.push({ c: x.c, a: x.a }); });
      await refresh(); toast(r.text.startsWith("✅") ? "The old one is back" : r.text, !r.text.startsWith("✅"));
    }), k.mine && btn("Delete this kit", async () => {
      if (!await confirmBox({ title: `Delete ${k.name}?`, text: "It comes off your server, its emote and the shop. It stays open here, so you can add it again.", yes: "Delete it", bad: true })) return;
      await call("kitDelete", { kit: k.kit }); kb.kit = null; kitKeep(); await refresh(); toast("Deleted");
    }, "bad")) : null);
}
// Pick a gesture. taken(e) says what already uses one, or null if it's free
function emotePick({ emotes, taken, text, none = "No emote" }, now) {
  return new Promise((done) => {
    const box = $("ask");
    let answer = null, kind = (now || "NEED_").split("_")[0];
    const kinds = h("div", { cls: "bar" }), list = h("div", { cls: "kb-emotes" });
    const show = () => {
      kinds.replaceChildren(...Object.entries(EMOTE_KINDS).filter(([key]) => emotes.some((e) => e.startsWith(`${key}_`))).map(([key, t]) => h("button", { type: "button", cls: key === kind ? "main" : "", onclick: () => { kind = key; show(); } }, t)));
      list.replaceChildren(...emotes.filter((e) => e.startsWith(`${kind}_`)).map((e) => {
        const by = taken(e);
        return h("button", { type: "button", cls: e === now ? "main" : "", disabled: Boolean(by), onclick: () => { answer = e; box.close(); } }, h("span", null, emoteName(e).split(": ").slice(1).join(": ")), by ? h("small", null, by) : null);
      }));
    };
    show();
    box.replaceChildren(h("form", { method: "dialog" }, h("h2", null, "Pick an emote"), h("p", { cls: "sub out" }, `${text} The greyed out ones are already used.`), kinds, list,
      h("div", { cls: "bar" }, h("button", { type: "button", onclick: () => { answer = ""; box.close(); } }, none), h("button", { cls: "plain" }, "Cancel"))));
    box.onclose = () => { if (!box.open) done(answer); };
    if (!box.open) box.showModal();
  });
}
addEventListener("keydown", (e) => {
  if (!kitZones?.isConnected || document.querySelector("dialog[open]") || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
  if ((e.key === "Delete" || e.key === "Backspace") && kb.sel) { e.preventDefault(); const s = kb.sel; kitChange(() => { kb[s.k].splice(s.n, 1); kb.sel = null; }); }
  if (e.key.toLowerCase() === "z" && (e.ctrlKey || e.metaKey) && kb.undo.length) { e.preventDefault(); kitLoad(kb.undo.pop()); kitKeep(); go("builder"); }
});
