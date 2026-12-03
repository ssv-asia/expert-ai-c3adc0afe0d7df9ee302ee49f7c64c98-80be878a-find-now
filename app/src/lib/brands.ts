// A small, offline dictionary of common consumer brands, used to turn words read off a product (OCR)
// into a proper name. Matching is forgiving: case, spacing and one wrong letter are tolerated.
export const BRANDS: string[] = [
  'DJI', 'GoPro', 'Sony', 'Canon', 'Nikon', 'Fujifilm', 'Panasonic', 'Olympus', 'Leica', 'Insta360', 'Garmin', 'Samsung', 'Apple',
  'Google', 'Xiaomi', 'Huawei', 'OnePlus', 'Oppo', 'Vivo', 'Nokia', 'Motorola', 'Lenovo', 'Dell', 'HP', 'Asus', 'Acer', 'MSI', 'Logitech',
  'Razer', 'Corsair', 'Anker', 'Belkin', 'Bose', 'JBL', 'Sennheiser', 'Beats', 'Jabra', 'Marshall', 'Sonos', 'Philips', 'LG', 'Sharp',
  'Toshiba', 'Hitachi', 'Epson', 'Brother', 'Kodak', 'SanDisk', 'Kingston', 'Seagate', 'Western Digital', 'Crucial', 'Intel', 'AMD',
  'Nvidia', 'TP-Link', 'Netgear', 'Ubiquiti', 'Ring', 'Nest', 'Arlo', 'Fitbit', 'Oura', 'Casio', 'Seiko', 'Citizen', 'Timex', 'Fossil',
  'Nintendo', 'PlayStation', 'Xbox', 'Valve', 'Dyson', 'Bosch', 'Makita', 'DeWalt', 'Milwaukee', 'Ryobi', 'Stanley', 'Black+Decker',
  'Karcher', 'Weber', 'Tefal', 'Braun', 'Oral-B', 'Gillette', 'Nespresso', 'Keurig', 'KitchenAid', 'Instant Pot', 'Ninja', 'Vitamix',
  'Nike', 'Adidas', 'Puma', 'Reebok', 'Under Armour', 'Columbia', 'Patagonia', 'The North Face', 'Levi\'s', 'Uniqlo', 'Zara', 'Ray-Ban',
  'Oakley', 'Yeti', 'Hydro Flask', 'Stanley', 'Thermos', 'Tupperware', 'IKEA', 'Lego', 'Hasbro', 'Mattel', 'Fisher-Price', 'Crayola',
  'Moleskine', 'Pilot', 'Parker', 'Pelikan', 'Staedtler', 'Faber-Castell', 'Sharpie', 'Scotch', '3M', 'Duracell', 'Energizer', 'Eneloop',
  'Arduino', 'Raspberry Pi', 'Fluke', 'Victorinox', 'Leatherman', 'Maglite', 'Petzl', 'Osprey', 'Garmin', 'Suunto', 'Polar', 'Coros',
  // Household, food, health and personal care
  'Tide', 'Persil', 'Ariel', 'Omo', 'Downy', 'Lenor', 'Clorox', 'Lysol', 'Dettol', 'Harpic', 'Domestos', 'Dawn',
  'Palmolive', 'Colgate', 'Crest', 'Sensodyne', 'Listerine', 'Head & Shoulders', 'Pantene', 'Dove', 'Nivea', 'Vaseline', 'Neutrogena',
  'Johnson\'s', 'Pampers', 'Huggies', 'Kleenex', 'Bounty', 'Charmin', 'Ziploc', 'Reynolds', 'Swiffer', 'Windex', 'Mr Muscle',
  'Tums', 'Advil', 'Tylenol', 'Panadol', 'Nurofen', 'Aspirin', 'Bayer', 'Pfizer', 'Band-Aid', 'Vicks', 'Strepsils', 'Rennie', 'Gaviscon',
  'Nestle', 'Nescafe', 'Lipton', 'Tetley', 'Twinings', 'Heinz', 'Kellogg\'s', 'Quaker', 'Barilla', 'Maggi', 'Knorr', 'Pepsi', 'Coca-Cola',
  'Oreo', 'Cadbury', 'Nutella', 'Lindt', 'Bisquick', 'Pringles', 'Lay\'s', 'Red Bull', 'Evian', 'Camelbak', 'Nalgene', 'Brita',
  'Oster', 'Hamilton Beach', 'Cuisinart', 'Breville', 'Russell Hobbs', 'Morphy Richards', 'Kenwood', 'Smeg', 'Miele', 'Whirlpool', 'Electrolux',
  'Hoover', 'Bissell', 'Roomba', 'iRobot', 'Rubbermaid', 'Sterilite', 'Lock & Lock', 'Pyrex', 'Corelle', 'Le Creuset', 'Lodge',
  'Craftsman', 'Klein', 'Irwin', 'Loctite', 'Rust-Oleum', 'Behr', 'Dulux', 'Sherwin-Williams', 'Command',
  'Epson', 'Canon', 'Hasselblad', 'Pentax', 'Ricoh', 'Blackmagic', 'Elgato', 'Wacom', 'Kindle', 'Roku', 'Chromecast', 'Alexa',
  'Caterpillar', 'John Deere', 'Husqvarna', 'Stihl', 'Honda', 'Toyota', 'Castrol', 'Michelin', 'Shimano',   'Schwinn', 'Wilson', 'Spalding', 'Babolat', 'Yonex', 'Callaway', 'TaylorMade', 'Titleist', 'Decathlon', 'Coleman', 'Marmot',
  'Tamron', 'Sigma', 'Zeiss', 'Manfrotto', 'Peak Design', 'Rode', 'Shure', 'Yamaha', 'Roland', 'Fender', 'Gibson', 'Ibanez', 'Korg',
];

// OCR often confuses I, l, 1 and |, so they are treated as the same letter when comparing.
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+|]/g, '').replace(/[l1|]/g, 'i');

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 5) return false; // short brands must match exactly
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

const BY_NORM = new Map(BRANDS.map((b) => [norm(b), b]));

/** Brands whose logos are big and distinctive: a faint read of them is believable. Others need a clear read. */
export const LOGO_BRANDS = new Set(['DJI', 'GoPro', 'Sony', 'Canon', 'Nikon', 'Samsung', 'Apple', 'Garmin', 'Bose', 'JBL', 'Logitech', 'Lenovo', 'Dell', 'Asus', 'Xiaomi', 'Huawei', 'Insta360', 'Fujifilm', 'Panasonic', 'Nintendo', 'Dyson', 'Makita', 'DeWalt', 'Anker', 'Sennheiser', 'Kodak', 'SanDisk']);

/** Brand for a single word (or two joined words), or null. `exact` is false when one letter was forgiven. */
export function matchBrandEx(word: string): { brand: string; exact: boolean } | null {
  const n = norm(word);
  if (n.length < 2) return null;
  const hit = BY_NORM.get(n);
  if (hit) return { brand: hit, exact: true };
  for (const [k, v] of BY_NORM) if (editDistanceAtMostOne(n, k)) return { brand: v, exact: false };
  return null;
}

export function matchBrand(word: string): string | null {
  return matchBrandEx(word)?.brand ?? null;
}

/** Looks like a model designation: has a digit, or is short and in capitals (e.g. "HERO12", "A7IV", "Pro"). */
export function looksLikeModel(word: string): boolean {
  const w = word.replace(/[^A-Za-z0-9-]/g, '');
  if (w.length < 1 || w.length > 14) return false;
  return /\d/.test(w) || /^[A-Z][a-z]{2,9}$/.test(w) || /^[A-Z]{2,6}$/.test(w);
}
