// Turns the raw ImageNet category text into names a person would use, and hides categories that are never
// right for something found in a home (they only show up as odd mistakes).

/** Friendlier names for ImageNet categories (keys are the first synonym, lower case). */
const RENAME: Record<string, string> = {
  'cellular telephone': 'Mobile phone',
  'hand-held computer': 'Handheld device',
  ipod: 'Music player',
  notebook: 'Laptop',
  'laptop': 'Laptop',
  'desktop computer': 'Computer',
  'polaroid camera': 'Camera',
  'reflex camera': 'Camera',
  loudspeaker: 'Speaker',
  'studio couch': 'Sofa',
  vacuum: 'Vacuum cleaner',
  ballpoint: 'Pen',
  'fountain pen': 'Pen',
  'rubber eraser': 'Eraser',
  'crock pot': 'Slow cooker',
  'paper towel': 'Paper towels',
  'toilet tissue': 'Toilet paper',
  'pill bottle': 'Pill bottle',
  'water jug': 'Water jug',
  'whiskey jug': 'Jug',
  'wooden spoon': 'Wooden spoon',
  'espresso maker': 'Coffee maker',
  coffeepot: 'Coffee pot',
  'power drill': 'Power drill',
  'screwdriver': 'Screwdriver',
  'ski mask': 'Balaclava',
  'running shoe': 'Running shoes',
  'sunglass': 'Sunglasses',
  sunglasses: 'Sunglasses',
  'cowboy hat': 'Hat',
  'sombrero': 'Hat',
  'mouse': 'Computer mouse',
  'computer keyboard': 'Keyboard',
  'space bar': 'Keyboard',
  'electric fan': 'Fan',
  'hair spray': 'Hair spray',
  lotion: 'Lotion',
  'soap dispenser': 'Soap dispenser',
  'plate rack': 'Dish rack',
  'dining table': 'Dining table',
  'plastic bag': 'Plastic bag',
  'shopping basket': 'Shopping basket',
  'shopping cart': 'Shopping cart',
  carton: 'Cardboard box',
  packet: 'Packet',
  'mailbag': 'Mail bag',
  'tool kit': 'Tool kit',
  "carpenter's kit": 'Tool kit',
  'binder': 'Binder',
  'file': 'Filing cabinet',
  'monitor': 'Monitor',
  'screen': 'Screen',
  'television': 'Television',
  'home theater': 'Home theater',
  'refrigerator': 'Refrigerator',
  'microwave': 'Microwave',
  'dishwasher': 'Dishwasher',
  'washer': 'Washing machine',
  'sleeping bag': 'Sleeping bag',
  'backpack': 'Backpack',
  'purse': 'Handbag',
  'wallet': 'Wallet',
  'pencil box': 'Pencil case',
  'lighter': 'Lighter',
  'matchstick': 'Matches',
  'strainer': 'Strainer',
  'measuring cup': 'Measuring cup',
  'teapot': 'Teapot',
  'water bottle': 'Water bottle',
  'beer bottle': 'Bottle',
  'wine bottle': 'Wine bottle',
  'pop bottle': 'Bottle',
  'pill': 'Pill',
};

/** Categories that are never a sensible answer here (rude, alarming, or confusing); the next guess is used. */
const HIDDEN = new Set([
  'nipple', 'brassiere', 'bikini', 'maillot', 'swimming trunks', 'miniskirt', 'diaper', 'revolver', 'assault rifle', 'rifle',
  'holster', 'guillotine', 'projectile', 'missile', 'cleaver', 'hatchet', 'bow', 'bolo tie', 'whistle', 'crutch', 'neck brace',
  'chain mail', 'breastplate', 'cuirass', 'bulletproof vest', 'gasmask', 'stretcher', 'syringe', 'swab', 'hip', 'groom',
  'scuba diver', 'ballplayer', 'bubble', 'face powder', 'hair slide', 'tick', 'slug', 'tarantula', 'black widow', 'scorpion',
]);

export function isHiddenLabel(raw: string): boolean {
  return HIDDEN.has(raw.split(',')[0].trim().toLowerCase());
}

export function friendlyLabel(raw: string): string {
  const first = raw.split(',')[0].trim();
  return RENAME[first.toLowerCase()] ?? first.charAt(0).toUpperCase() + first.slice(1);
}
