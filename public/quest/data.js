// =====================================================================
//  ✏️ Jin: THIS FILE IS THE WHOLE WORLD OF THE GAME!
//  Change the maps, monsters, people and shop items here.
//  (game.js is the engine that makes it all work. You don't need to touch it.)
// =====================================================================

// ---------- The hero ----------
// ✏️ Jin: change your hero's colors! (Colors are written like "#ff0000" = red)
const HERO = {
  name: "Jin",
  look: { hair: "#1b1414", hairStyle: "spiky", headband: "#e0322a", shirt: "#c0392b", trim: "#f4d03f", pants: "#2b2b3a" },
};

// ---------- The story at the start ----------
const INTRO = [
  "It's the night before Lunar New Year (春节) in Willow Village.",
  "Everyone is getting ready: dumplings, lanterns, and of course... red envelopes! (红包 hóngbāo)",
  "But Jin's Dad has taken ALL the family's red envelopes up to his Cloud Palace, high on Cloud Mountain.",
  "\"If you want them,\" Dad said, \"come and get them. If you can!\"",
  "To reach the mountain, Jin must cross the Bamboo Forest... where the Nian beast (年兽) has woken up.",
  "Talk to people in the village first. Good luck, Jin! 加油 (jiāyóu)!",
];

// ---------- Map tiles ----------
// Every letter or symbol in a map below is one square. (Their pixel art is in sprites.js.)
//   solid: true  -> you can't walk through it
//   wild: true   -> monsters roam here, and you can cut it with your sword
const TILES = {
  ".": {},                         // plain ground
  ":": {},                         // dirt road
  "_": {},                         // palace floor
  "|": {},                         // red carpet
  "F": {},                         // flowers
  "=": {},                         // bridge
  ",": { wild: true },             // tall grass (monsters!)
  ";": { wild: true, rocky: true }, // rocky ground (monsters!)
  "T": { solid: true },            // tree
  "B": { solid: true },            // bamboo
  "R": { solid: true },            // rock
  "^": { solid: true },            // mountain cliff
  "~": { solid: true },            // water
  "H": { solid: true },            // house (draw them as 2 x 2 blocks: HH on two rows)
  "L": { solid: true },            // lantern (it glows at night!)
  "#": { solid: true },            // red palace wall
  "$": { solid: true },            // treasure chest (what's inside is in the map's "chest")
  "X": { solid: true },            // red palace pillar
};
// Special symbols:
//   @          where Jin starts a new game (and wakes up after losing)
//   1 2 3      doors between maps (a "2" in one map leads to the "2" in another)
//   a-z        people! (each map lists its people below)

// ---------- The maps ----------
const MAPS = {
  village: {
    name: "Willow Village 柳树村",
    ground: "#7fb662",
    music: "village", battleBg: "village", trees: "plum",
    mood: { ambient: "rgba(40,22,80,0.5)", particles: "petals", playerLight: 34 },
    monsters: [], spawn: 0,
    chest: { gold: 30 },
    exits: { "1": "forest" },
    rows: [
      "TTTTTTTTTTTTTTTTTTTTTTTT",
      "T$.F......L::L......F..T",
      "T.HH......::::......HH.T",
      "T.HH.g....::::....s.HH.T",
      "T...::::::::::::::::...T",
      "T...:......::......:...T",
      "T.F.:..~~~~::......:.F.T",
      "T...:..~~~~::..HH..:...T",
      "T...:..~~~~::..HH.k:...T",
      "T.c.:......::......:...T",
      "T...::::::::::::::::...T",
      "T....m.....::.........FT",
      "T.HH.......::......HH..T",
      "T.HH...F...::...F..HH..T",
      "T..........@:..........T",
      "TTTTTTTTTTT11TTTTTTTTTTT",
    ],
    people: {
      g: {
        name: "Nǎinai (Grandma) 奶奶", look: { hair: "#c8c8d0", hairStyle: "bun", shirt: "#7d4e9e", trim: "#e0c3ff", robe: true }, action: "heal",
        lines: [
          "Jin! Your father has run off with the red envelopes again. Every year, the same thing!",
          "Come here, let me make you some soup. There. All better.",
          "Come back any time you're hurt, and Nǎinai will take care of you.",
        ],
      },
      s: {
        name: "Uncle Wang, the bun seller", look: { hat: "chef", shirt: "#3b6ea5", apron: "#f4f4f4" }, action: "shop",
        shop: ["bun", "firecracker", "sword", "vest", "silk"],
        lines: ["Fresh buns! Firecrackers for New Year! What'll it be, Jin?"],
      },
      k: {
        name: "Mei", look: { hairStyle: "pigtails", hair: "#1b1414", shirt: "#ff7eb6", trim: "#fff0f6", blush: true },
        lines: [
          "Monsters roam the Bamboo Forest. Press SPACE (or ⚔️) to swing your stick at them!",
          "HOLD the button to power up, then let go for a WHIRLWIND SPIN that hits everything around you!",
          "Cut the tall grass 🌿. Sometimes there are coins or hearts hiding in it.",
          "And look for treasure chests! Some have a Longevity Peach 🍑. Each one gives you an extra heart ❤️.",
          "Press M (or ☰) to see your stuff and all the controls. Eat a bun 🥟 with C to heal.",
        ],
      },
      m: {
        name: "Old Master Li", look: { hairStyle: "bald", hair: "#e8e8e8", beard: "#f4f4f4", longBeard: true, shirt: "#3d5a80", trim: "#e0e0e0", robe: true },
        give: { item: "firecracker", count: 5, flag: "gotFirecrackers" },
        lines: [
          "Young Jin. The Nian beast blocks the path through the forest.",
          "Long ago, people learned that the Nian is afraid of two things: the color red, and LOUD NOISES.",
          "Its skin is too tough for your stick. But take these firecrackers 🧨!",
          "Press X (or 🧨) to light one. When it goes BOOM next to the Nian, the beast gets dizzy. THAT's when you hit it!",
        ],
        after: {
          flag: "gotFirecrackers",
          lines: [
            "Light a firecracker with X (or 🧨), then lure the Nian close to it. BOOM! Then hit it while it's dizzy.",
            "Uncle Wang sells more firecrackers if you run out.",
          ],
        },
      },
      c: {
        name: "Village Cat", sprite: "cat",
        lines: ["Meow.", "...", "Meow. (The cat believes in you.)"],
      },
    },
  },

  forest: {
    name: "Bamboo Forest 竹林",
    ground: "#5f9a4c",
    music: "forest", battleBg: "forest", trees: "pine",
    mood: { ambient: "rgba(6,16,44,0.55)", particles: "fireflies", playerLight: 80 },
    monsters: ["monkey", "fox", "ghost", "jiangshi"], spawn: 9,
    chest: { peach: true },
    exits: { "1": "village", "2": "mountain" },
    rows: [
      "BBBBBBBBBBBB11BBBBBBBBBBBB",
      "B,,,,,....w.::.....,,,,,,B",
      "B,,BB,,.....::.....,,BB,$B",
      "B,,BB,,,,...::...,,,,BB,,B",
      "B,,,,,,,,,..::..,,,,,,,,,B",
      "BBBBBB,,,,..::..,,,,BBBBBB",
      "B,,,,,,,,,..::..,,,,,,,,,B",
      "B~~~~~~~~~~~==~~~~~~~~~~~B",
      "B,,,,,,,,,..::..,,,,,,,,,B",
      "B,,BBBB,,,..::..,,,BBBB,,B",
      "B,,,,,,,,,,,::,,,,,,,,,,,B",
      "B,,,,F,,,,,,::,,,,,,F,,,,B",
      "BBBBBBBBBB..::..BBBBBBBBBB",
      "BBBBB.......::.......BBBBB",
      "BBB..F......::......F..BBB",
      "BB..........::..........BB",
      "BB...R......::......R...BB",
      "BB..........n...........BB",
      "BBB.........::.........BBB",
      "BBBBBBBBBBBB2BBBBBBBBBBBBB",
    ],
    people: {
      w: {
        name: "Woodcutter Zhang", look: { hat: "straw", shirt: "#6b8e23", pants: "#4a3b2a" },
        lines: [
          "Careful, kid! The forest is full of monsters tonight.",
          "The Nian is sleeping in the clearing at the south end, right on the path to the mountain.",
          "Watch out when it stomps its feet. That means it's about to CHARGE!",
          "If you get hurt, go back to the village and see your Nǎinai.",
        ],
      },
      n: {
        name: "The Nian Beast 年兽", sprite: "nian", boss: "nian", hideWhen: "nianBeaten",
        lines: [
          "GRRRRRRAAAAAWR!!",
          "The Nian beast wakes up! It's HUGE, and it looks hungry!",
        ],
      },
    },
  },

  mountain: {
    name: "Cloud Mountain 云山",
    ground: "#9aa58f",
    music: "mountain", battleBg: "mountain", trees: "pine",
    mood: { ambient: "rgba(40,58,100,0.4)", particles: "snow", playerLight: 40 },
    monsters: ["eagle", "panda", "stone", "dragonling"], spawn: 9,
    chest: { peach: true },
    exits: { "2": "forest", "3": "palace" },
    rows: [
      "^^^^^^^^^^^^2^^^^^^^^^^^^^",
      "^;;;;;;;;;;;:;;;;;;;;;;;;^",
      "^;;^^;;;;;;;:;;;;;;;^^;;;^",
      "^;;^^;;;;;;;::::;;;;^^;;;^",
      "^;;;;;;;;;;;;;;:;;;;;;;;;^",
      "^^^^^^^;;;;;;;;:;;;;^^^^^^",
      "^;;;;;;;;;;;;;;:;;;;;;;;;^",
      "^;;;R;;;;::::::::;;;;R;;;^",
      "^;;;;;;;;:;;;;;;;;;;;;;;;^",
      "^;;;;;;;;:;;;;;;;;;;;;;;;^",
      "^^^^^;;;;:;;;;;;;;;^^^^^^^",
      "^;;;;;;;;::::::::::;;;;;;^",
      "^;;;;;;;;;;;;;;;;;:;;;;;;^",
      "^$;R;;;;;;;;;;;;;;:;;;;;;^",
      "^^^^^^^^^^^^^^^...:...^^^^",
      "^^^^^^^^^^^^^^^.h.:.o.^^^^",
      "^^^^^^^^^^^^^^^...3...^^^^",
      "^^^^^^^^^^^^^^^^^^^^^^^^^^",
    ],
    people: {
      h: {
        name: "Mountain Hermit", look: { hairStyle: "long", hair: "#e8e8e8", beard: "#e8e8e8", longBeard: true, shirt: "#7a7a8a", robe: true, staff: true }, action: "heal", light: "#ff9a3c",
        lines: [
          "Ah, a traveler. Rest here by my fire.",
          "...There. Your hearts are full again.",
          "The Cloud Palace is just ahead. Your father is... very good at Kung Fu. Be ready.",
        ],
      },
      o: {
        name: "Traveling Monk", look: { hairStyle: "bald", shirt: "#e67e22", trim: "#b03a2e", robe: true }, action: "shop",
        shop: ["bun", "firecracker", "jade", "scale"],
        lines: [
          "I carry the finest gear on the mountain. A Jade Sword, perhaps?",
          "A word of advice: the Master of Cloud Palace blocks almost every hit.",
          "But he gets dizzy after he charges at you... and he laughs SO hard at his own terrible jokes.",
        ],
      },
    },
  },

  palace: {
    name: "Cloud Palace 云宫",
    ground: "#e8dcc4", base: "_",
    music: "palace", battleBg: "palace",
    mood: { ambient: "rgba(70,25,0,0.22)", particles: "motes", playerLight: 30 },
    monsters: [], spawn: 0,
    exits: { "3": "mountain" },
    rows: [
      "######################",
      "#L__X_____d______X__L#",
      "#_________|__________#",
      "#__X______|_______X__#",
      "#L________|_________L#",
      "#__X______|_______X__#",
      "#_________|__________#",
      "#L__X_____|______X__L#",
      "#_________|__________#",
      "#__X______|_______X__#",
      "#L________|_________L#",
      "#_________|__________#",
      "#_________|__________#",
      "##########3###########",
    ],
    people: {
      d: {
        name: "Dad, Master of Cloud Palace", look: { hair: "#1b1414", glasses: true, stubble: true, shirt: "#2f5d8a", trim: "#ffffff", pants: "#a88b5e", shoes: "#4a3326" }, boss: "dad", hideWhen: "dadBeaten",
        lines: [
          "Well, well, well. Look who made it all the way up Cloud Mountain.",
          "You got past the Nian? Not bad, kid. Not bad at all.",
          "The red envelopes are right behind me. But to get them...",
          "...you'll have to defeat the greatest Kung Fu master in the family. ME. YOUR DAD!",
        ],
      },
    },
  },
};

// ---------- Things you can buy and use ----------
// Health is counted in quarter hearts: 4 = one whole heart ❤️
const ITEMS = {
  bun:         { name: "Meat Bun 包子",     emoji: "🥟", price: 6, heal: 8, about: "Eat it (C key) to heal 2 hearts" },
  firecracker: { name: "Firecracker 鞭炮",  emoji: "🧨", price: 4, about: "Light it (X key). BOOM! The Nian HATES them" },
};

// Weapons: power is how much a swing hurts. Armor: guard is how much less you get hurt.
const GEAR = {
  stick: { name: "Bamboo Stick", emoji: "🎋", slot: "weapon", power: 2, price: 0 },
  sword: { name: "Iron Sword",   emoji: "🗡️", slot: "weapon", power: 3, price: 50 },
  jade:  { name: "Jade Sword",   emoji: "⚔️", slot: "weapon", power: 5, price: 140 },
  vest:  { name: "Cotton Vest",        emoji: "👕", slot: "armor", guard: 0.25, price: 30 },
  silk:  { name: "Silk Kung Fu Robe",  emoji: "🥋", slot: "armor", guard: 0.4,  price: 80 },
  scale: { name: "Dragon Scale Armor", emoji: "🐲", slot: "armor", guard: 0.5,  price: 150 },
};

// What Jin starts with. There's no leveling up: you get stronger by finding
// Longevity Peaches 🍑 (+1 heart each) and buying better gear.
const START = { hearts: 3, gold: 10, items: { bun: 1, firecracker: 0 }, weapon: "stick", armor: null };
const FIRECRACKER_DAMAGE = 8;
const SPIN_POWER = 2; // the Whirlwind Spin hits this many times harder than a swing

// ---------- Monsters ----------
//   hp: how much damage it takes to beat it      dmg: how much it hurts you (4 = one heart)
//   speed: how fast it moves                      size: how big it looks
//   ai: how it moves and fights (the engine knows these):
//     hopper (hops at you)   dasher (waits, then dashes)   floater (flies through walls, fades)
//     jiangshi (stiff hops)  swooper (dives from the sky)  charger (walks, then charges)
//     walker (slow but tough) shooter (spits fire from far away)
//   gold: [least, most] coins it drops
const MONSTERS = {
  monkey:     { name: "Mischief Monkey",      hp: 4,  dmg: 2, speed: 34, size: 20, ai: "hopper",   gold: [1, 3], throws: "banana" },
  fox:        { name: "Fox Spirit 狐狸精",     hp: 6,  dmg: 3, speed: 30, size: 22, ai: "dasher",   gold: [1, 4] },
  ghost:      { name: "Lantern Ghost",        hp: 4,  dmg: 2, speed: 16, size: 22, ai: "floater",  gold: [1, 3], fly: true },
  jiangshi:   { name: "Hopping Jiangshi 僵尸", hp: 8,  dmg: 3, speed: 55, size: 22, ai: "jiangshi", gold: [2, 4] },
  eagle:      { name: "Thunder Eagle",        hp: 8,  dmg: 4, speed: 40, size: 26, ai: "swooper",  gold: [2, 5], fly: true },
  panda:      { name: "Grumpy Panda",         hp: 18, dmg: 5, speed: 20, size: 28, ai: "charger",  gold: [3, 7] },
  stone:      { name: "Stone Guardian",       hp: 14, dmg: 4, speed: 14, size: 26, ai: "walker",   gold: [3, 6], tough: true },
  dragonling: { name: "Little Dragon 小龙",    hp: 12, dmg: 4, speed: 28, size: 26, ai: "shooter",  gold: [4, 8], fly: true },

  // ----- Bosses -----
  nian: {
    name: "The Nian Beast 年兽", hp: 48, dmg: 4, speed: 28, size: 60, ai: "nian", boss: true, flag: "nianBeaten", drop: "peach",
    winLines: [
      "BANG! POP! CRACKLE! The Nian runs away into the night, scared of the noise!",
      "It dropped a Longevity Peach 🍑! (+1 heart)",
      "The path to Cloud Mountain is open!",
    ],
    loseLines: ["GRRRAWR! (The Nian goes back to sleep. Remember: it's scared of something LOUD...)"],
  },
  dad: {
    name: "Dad 爸爸", hp: 40, dmg: 4, speed: 40, ai: "dad", boss: true, flag: "dadBeaten", final: true,
    healOnce: { below: 0.5, amount: 8, text: "Dad eats a dumpling 🥟 and gets some health back! \"Mmm, just like Nǎinai makes.\"" },
    winLines: [
      "Dad drops to one knee, laughing.",
      "\"Okay, okay! You win, Jin! You beat me fair and square.\"",
      "\"You crossed the forest, scared off the Nian, and climbed the whole mountain. I'm really proud of you.\"",
      "\"Here, the red envelopes are yours. Happy New Year! 新年快乐!\"",
      "\"Now come on, let's go home. Nǎinai is making dumplings, and I'm STARVING.\"",
    ],
    loseLines: [
      "\"Ha! Nice try, kiddo. But I've been doing Kung Fu since before you were born.\"",
      "\"Tip: I can block your hits... unless I'm tired, dizzy, or laughing at my own jokes. Come back any time!\"",
    ],
  },
};

// Dad's terrible jokes. ✏️ Jin: add the worst ones you know!
const DAD_JOKES = [
  "\"I'm reading a book about anti-gravity. It's impossible to put down!\"",
  "\"Why don't eggs tell jokes? They'd crack each other up!\"",
  "\"What do you call a sleeping dinosaur? A dino-SNORE!\"",
  "\"I used to hate facial hair... but then it grew on me.\"",
  "\"Why did the scarecrow win an award? He was outstanding in his field!\"",
  "\"What did the dumpling say to the chopsticks? Stop picking on me!\"",
];
