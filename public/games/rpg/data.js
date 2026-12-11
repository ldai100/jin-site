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
//   wild: true   -> monsters can jump out when you walk on it!
const TILES = {
  ".": {},                         // plain ground
  ":": {},                         // dirt road
  "_": {},                         // palace floor
  "|": {},                         // red carpet
  "F": {},                         // flowers
  "=": {},                         // bridge
  ",": { wild: true },             // tall grass (monsters!)
  ";": { wild: true },             // rocky ground (monsters!)
  "T": { solid: true },            // tree
  "B": { solid: true },            // bamboo
  "R": { solid: true },            // rock
  "^": { solid: true },            // mountain cliff
  "~": { solid: true },            // water
  "H": { solid: true },            // house (draw them as 2 x 2 blocks: HH on two rows)
  "L": { solid: true },            // lantern (it glows at night!)
  "#": { solid: true },            // red palace wall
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
    monsters: [],
    exits: { "1": "forest" },
    rows: [
      "TTTTTTTTTTTTTTTTTTTTTTTT",
      "T..F......L::L......F..T",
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
        shop: ["bun", "tea", "firecracker", "staff", "sword", "vest", "silk"],
        lines: ["Fresh buns! Hot tea! Firecrackers for New Year! What'll it be, Jin?"],
      },
      k: {
        name: "Mei", look: { hairStyle: "pigtails", hair: "#1b1414", shirt: "#ff7eb6", trim: "#fff0f6", blush: true },
        lines: [
          "Did you know? Monsters hide in the tall grass 🌿 in the Bamboo Forest.",
          "If you fight a lot of them, you'll get stronger. That's called leveling up!",
          "Every monster has a SHIELD 🛡️. Hit it with what it's weak to, and the shield goes down.",
          "When the shield hits zero, the monster BREAKS! It can't move for a turn and takes double damage!",
          "Press M (or the ☰ button) to see your stats and items.",
        ],
      },
      m: {
        name: "Old Master Li", look: { hairStyle: "bald", hair: "#e8e8e8", beard: "#f4f4f4", longBeard: true, shirt: "#3d5a80", trim: "#e0e0e0", robe: true },
        give: { item: "firecracker", count: 2, flag: "gotFirecrackers" },
        lines: [
          "Young Jin. The Nian beast blocks the path through the forest.",
          "Long ago, people learned that the Nian is afraid of two things: the color red, and LOUD NOISES.",
          "Take these firecrackers 🧨. Use them in battle against the Nian!",
        ],
        after: {
          flag: "gotFirecrackers",
          lines: [
            "Firecrackers scare the Nian badly. Uncle Wang sells more if you need them.",
            "And your Kung Fu! Dragon Palm hits hard, but it uses your Qi 🌀.",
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
    mood: { ambient: "rgba(6,16,44,0.66)", particles: "fireflies", playerLight: 56 },
    monsters: ["monkey", "fox", "ghost", "jiangshi"],
    exits: { "1": "village", "2": "mountain" },
    rows: [
      "BBBBBBBBBBBB11BBBBBBBBBBBB",
      "B,,,,,....w.::.....,,,,,,B",
      "B,,BB,,.....::.....,,BB,,B",
      "B,,BB,,,,...::...,,,,BB,,B",
      "B,,,,,,,,,..::..,,,,,,,,,B",
      "BBBBBB,,,,..::..,,,,BBBBBB",
      "B,,,,,,,,,..::..,,,,,,,,,B",
      "B~~~~~~~~~~~==~~~~~~~~~~~B",
      "B,,,,,,,,,..::..,,,,,,,,,B",
      "B,,BBBB,,,..::..,,,BBBB,,B",
      "B,,,,,,,,,,,::,,,,,,,,,,,B",
      "B,,,,F,,,,,,::,,,,,,F,,,,B",
      "BBBBBBBBBBB.::.BBBBBBBBBBB",
      "B,,,,,,,,,,.::.,,,,,,,,,,B",
      "B,,,,,,,,,,,::,,,,,,,,,,,B",
      "BBBBBBBBBBBBnBBBBBBBBBBBBB",
      "BBBBBBBBBBBB2BBBBBBBBBBBBB",
    ],
    people: {
      w: {
        name: "Woodcutter Zhang", look: { hat: "straw", shirt: "#6b8e23", pants: "#4a3b2a" },
        lines: [
          "Careful, kid! The tall grass is full of monsters tonight.",
          "The Nian is sleeping at the south end of the forest, right on the path to the mountain.",
          "If you get hurt, go back to the village and see your Nǎinai.",
        ],
      },
      n: {
        name: "The Nian Beast 年兽", sprite: "nian", battle: "nian", hideWhen: "nianBeaten",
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
    monsters: ["eagle", "panda", "stone", "dragonling"],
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
      "^;;R;;;;;;;;;;;;;;:;;;;;;^",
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
          "...There. Your health and Qi are full again.",
          "The Cloud Palace is just ahead. Your father is... very good at Kung Fu. Be ready.",
        ],
      },
      o: {
        name: "Traveling Monk", look: { hairStyle: "bald", shirt: "#e67e22", trim: "#b03a2e", robe: true }, action: "shop",
        shop: ["bun", "tea", "firecracker", "jade", "scale"],
        lines: [
          "I carry the finest gear on the mountain. A Jade Sword, perhaps?",
          "A word of advice: the Master of Cloud Palace tells TERRIBLE jokes. Don't let them get to you.",
        ],
      },
    },
  },

  palace: {
    name: "Cloud Palace 云宫",
    ground: "#e8dcc4", base: "_",
    music: "palace", battleBg: "palace",
    mood: { ambient: "rgba(70,25,0,0.22)", particles: "motes", playerLight: 30 },
    monsters: [],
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
        name: "Dad, Master of Cloud Palace", look: { hair: "#1b1414", glasses: true, stubble: true, shirt: "#b03030", trim: "#f4d03f", belt: "#f4d03f", robe: true }, battle: "dad", hideWhen: "dadBeaten",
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
const ITEMS = {
  bun:         { name: "Meat Bun 包子",      emoji: "🥟", price: 8,  heal: 30, about: "Heals 30 health" },
  tea:         { name: "Jasmine Tea 茶",     emoji: "🍵", price: 12, qi: 10,   about: "Restores 10 Qi" },
  firecracker: { name: "Firecrackers 鞭炮",  emoji: "🧨", price: 15, damage: 25, type: "boom", about: "25 damage (the Nian HATES them!)" },
};

// Weapons add to Attack. Armor adds to Defense.
const GEAR = {
  staff: { name: "Bamboo Staff",       emoji: "🎋", slot: "weapon", power: 3,  price: 40 },
  sword: { name: "Iron Sword",         emoji: "🗡️", slot: "weapon", power: 6,  price: 110 },
  jade:  { name: "Jade Sword",         emoji: "⚔️", slot: "weapon", power: 10, price: 230 },
  vest:  { name: "Cotton Vest",        emoji: "👕", slot: "armor",  power: 2,  price: 30 },
  silk:  { name: "Silk Kung Fu Robe",  emoji: "🥋", slot: "armor",  power: 4,  price: 90 },
  scale: { name: "Dragon Scale Armor", emoji: "🐲", slot: "armor",  power: 7,  price: 200 },
};

// ---------- Kung Fu moves ----------
// type is what kind of hit it is. Monsters are weak to some types!
// level is when Jin learns the move.
const ATTACK_TYPES = {
  strike: { name: "Strike", icon: "🗡️" },
  wind:   { name: "Wind",   icon: "💨" },
  fire:   { name: "Fire",   icon: "🔥" },
  boom:   { name: "Boom",   icon: "🧨" },
};
const SKILLS = [
  { id: "palm",    name: "Dragon Palm",     type: "wind",   qi: 4, power: 1.8, level: 1, about: "Big wind hit" },
  { id: "breath",  name: "Healing Breath",  qi: 4, healPct: 0.4, level: 1, about: "Heal 40% of your health" },
  { id: "phoenix", name: "Phoenix Fire",    type: "fire",   qi: 6, power: 2,   level: 3, about: "Big fire hit" },
  { id: "fists",   name: "Hundred Fists",   type: "strike", qi: 7, power: 0.7, hits: 3, level: 6, about: "Hits 3 times!" },
];

// ---------- Monsters ----------
// power is how hard a move hits (1 = normal, 2 = double)
const MONSTERS = {
  monkey: {
    name: "Mischief Monkey", shield: 2, weak: ["strike", "boom"], hp: 14, atk: 5, def: 1, xp: 6, gold: 5,
    moves: [{ text: "throws a banana peel 🍌" }, { text: "pulls your hair!", power: 1.2 }],
  },
  fox: {
    name: "Fox Spirit 狐狸精", shield: 2, weak: ["wind", "boom"], hp: 18, atk: 7, def: 2, xp: 9, gold: 8,
    moves: [{ text: "scratches" }, { text: "casts Fox Fire 🔥", power: 1.4 }],
  },
  ghost: {
    name: "Lantern Ghost", shield: 3, weak: ["fire", "wind"], hp: 16, atk: 7, def: 4, xp: 9, gold: 7,
    moves: [{ text: "shouts BOO!" }, { text: "swings a spooky lantern 🏮", power: 1.3 }],
  },
  jiangshi: {
    name: "Hopping Jiangshi 僵尸", shield: 3, weak: ["fire", "boom"], hp: 20, atk: 7, def: 3, xp: 11, gold: 10,
    moves: [{ text: "hops on your toes" }, { text: "does a stiff-arm slap", power: 1.3 }],
  },
  eagle: {
    name: "Thunder Eagle", shield: 3, weak: ["strike", "boom"], hp: 32, atk: 14, def: 5, xp: 20, gold: 15,
    moves: [{ text: "pecks" }, { text: "dives from the sky ⚡", power: 1.4 }],
  },
  panda: {
    name: "Grumpy Panda", shield: 4, weak: ["fire", "strike"], hp: 44, atk: 13, def: 6, xp: 24, gold: 18,
    moves: [{ text: "bonks you with bamboo" }, { text: "does a BELLY FLOP", power: 1.5 }],
  },
  stone: {
    name: "Stone Guardian", shield: 4, weak: ["wind", "boom"], hp: 40, atk: 12, def: 9, xp: 22, gold: 20,
    moves: [{ text: "stomps" }, { text: "rolls a boulder 🪨", power: 1.4 }],
  },
  dragonling: {
    name: "Little Dragon 小龙", shield: 4, weak: ["strike", "boom"], hp: 52, atk: 16, def: 7, xp: 30, gold: 26,
    moves: [{ text: "bites" }, { text: "breathes storm clouds 🌩️", power: 1.5 }],
  },

  // ----- Bosses -----
  nian: {
    name: "The Nian Beast 年兽", shield: 4, weak: ["boom", "fire"], hp: 160, atk: 13, def: 4, xp: 60, gold: 80,
    boss: true, flag: "nianBeaten",
    moves: [{ text: "CHOMPS" }, { text: "lets out a mighty ROAR", power: 1.3 }],
    winLines: [
      "BANG! POP! CRACKLE! The Nian runs away into the night, scared of the noise!",
      "The path to Cloud Mountain is open!",
    ],
    loseLines: ["GRRRAWR! (The Nian goes back to sleep on the path. Maybe it's scared of something LOUD...)"],
  },
  dad: {
    name: "Dad 爸爸", shield: 6, weak: ["wind", "fire"], hp: 260, atk: 19, def: 9, xp: 0, gold: 0,
    boss: true, flag: "dadBeaten", final: true,
    moves: [
      { text: "throws a slipper 🩴" },
      { text: "gives the LECTURE OF DOOM 📢 about cleaning your room", power: 1.5 },
      { text: "tells a Dad Joke...", joke: true, power: 0.7 },
      { text: "yells \"LIGHTS OUT! BEDTIME!\" 💤", drainQi: 4, power: 0.5 },
    ],
    healOnce: { below: 0.5, amount: 50, text: "eats a dumpling 🥟 and gets 50 health back! \"Mmm, just like Nǎinai makes.\"" },
    winLines: [
      "Dad drops to one knee, laughing.",
      "\"Okay, okay! You win, Jin! You beat me fair and square.\"",
      "\"You crossed the forest, scared off the Nian, and climbed the whole mountain. I'm really proud of you.\"",
      "\"Here, the red envelopes are yours. Happy New Year! 新年快乐!\"",
      "\"Now come on, let's go home. Nǎinai is making dumplings, and I'm STARVING.\"",
    ],
    loseLines: [
      "\"Ha! Nice try, kiddo. But I've been doing Kung Fu since before you were born.\"",
      "\"Go train some more on the mountain and come back. I'll be waiting!\"",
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

// ---------- Leveling up ----------
const START_STATS = { hp: 34, qi: 10, atk: 7, def: 2, gold: 20 };
const LEVEL_UP = { hp: 8, qi: 2, atk: 2, def: 1 };
const xpToNextLevel = (level) => 10 + level * 12;
const ENCOUNTER_CHANCE = 0.12; // chance of a monster on each step in wild grass
