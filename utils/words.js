// utils/words.js
export const WORDS = [
  "apple", "house", "car", "tree", "dog", "cat", "sun", "moon", "star", "cloud",
  "boat", "fish", "bird", "chair", "table", "bed", "door", "window", "cup", "spoon",
  "fork", "knife", "plate", "bowl", "hat", "shoe", "sock", "shirt", "pants", "dress",
  "glasses", "watch", "ring", "bag", "book", "pen", "pencil", "paper", "phone", "computer",
  "tv", "radio", "camera", "clock", "key", "lock", "lamp", "fan", "bottle", "ball",
  "bat", "kite", "balloon", "guitar", "drum", "piano", "violin", "microphone", "headphone", "speaker",
  "bread", "cheese", "egg", "milk", "water", "juice", "coffee", "tea", "ice cream", "cake",
  "pizza", "burger", "fries", "hotdog", "sandwich", "cookie", "candy", "chocolate", "popcorn", "banana",
  "orange", "grapes", "strawberry", "watermelon", "pineapple", "carrot", "potato", "tomato", "onion", "corn",
  "flower", "grass", "leaf", "mountain", "river", "beach", "island", "bridge", "road", "train",
  "airplane", "bicycle", "bus", "rocket", "submarine", "anchor", "compass", "crown", "diamond", "sword",
  "shield", "castle", "lighthouse", "tent", "campfire", "cactus", "mushroom", "rainbow", "snowflake", "volcano",
  "elephant", "lion", "tiger", "bear", "frog", "turtle", "snake", "whale", "dolphin", "shark",
  "octopus", "crab", "butterfly", "bee", "spider", "owl", "penguin", "eagle", "snail", "rabbit",
  "donut", "taco", "pancake", "cupcake", "lemon", "cherry", "peach", "avocado", "broccoli", "mushroom",
  "scissors", "hammer", "saw", "brush", "bucket", "broom", "umbrella", "backpack", "sunglasses", "keychain"
];

export const getRandomWord = (excludeWord = '') => {
  if (!Array.isArray(WORDS) || WORDS.length === 0) return 'apple';

  const normalizedExclude = String(excludeWord || '').trim().toLowerCase();
  const pool = normalizedExclude
    ? WORDS.filter((word) => word.toLowerCase() !== normalizedExclude)
    : WORDS;

  const candidates = pool.length > 0 ? pool : WORDS;
  const randomIndex = Math.floor(Math.random() * candidates.length);
  return candidates[randomIndex];
};