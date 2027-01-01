import { wave as w } from './builders.ts'

const trio = { triplets: true, stretch: true }
const fade = { fade: true, stretch: true }
const shift = { shift: true, stretch: true }
const party = { motifs: true }
export const summit = [
  [w('Evening constellations', 4, 3, 6400, 'Orion|Hunter|Belt;Ursa Major|Great Bear|Big Dipper;Scorpius|Scorpion|Antares;Cygnus|Swan|Deneb', 'A triplet joins a constellation, its nickname, and a recognizable star or feature.', trio)],
  [w('Element families', 3, 6, 7500, 'Helium|He|Noble gas;Lithium|Li|Alkali metal;Fluorine|F|Halogen;Magnesium|Mg|Alkaline earth;Cobalt|Co|Transition metal;Aluminium|Al|Group 13 metal', 'Match an element, its symbol and its group.', trio)],
  [w('Fading fabric cards', 4, 5, 5000, 'Silk|Silkworm;Cotton|Boll;Linen|Flax;Wool|Sheep;Cashmere|Goat;Hemp|Stalk fibre;Jute|Bast fibre;Rayon|Regenerated cellulose;Nylon|Polyamide;Polyester|PET fibre', 'Try anchoring a few cards before the preview fades.', fade)],
  [w('A shifting bookshelf', 4, 5, 5700, 'The Jungle Book|Kipling;Treasure Island|Stevenson;Alice’s Adventures in Wonderland|Carroll;The Secret Garden|Burnett;The Blue Umbrella|Ruskin Bond;Matilda|Roald Dahl;The Odyssey|Homer;Black Beauty|Sewell;Little Women|Alcott;The Hobbit|Tolkien', 'Unmatched cards rotate one place after every third miss. Locked matches stay still.', shift)],
  [w('Place, river, sea', 4, 3, 6500, 'Egypt|Nile|Mediterranean;India|Narmada|Arabian Sea;Vietnam|Mekong|South China Sea;Peru|Amazon|Atlantic', 'The river flows through the named country; its mouth can be in another country.', { ...trio, fade: true })],
  [w('The figurative museum', 4, 6, 6800, 'Personification|Human trait;Hyperbole|Deliberate exaggeration;Onomatopoeia|Word copies sound;Irony|Expectation reversed;Oxymoron|Paired opposites;Flashback|Earlier scene;Foreshadowing|Clue to later events;Stanza|Grouped verse lines;Couplet|Two verse lines;Tone|Writer’s attitude;Mood|Atmosphere;Symbol|Object carrying meaning', 'Match each device to its chief feature, even if other features overlap.', fade)],
  [w('Shifting chemist’s rack', 4, 6, 6500, 'Water|H₂O;Carbon dioxide|CO₂;Oxygen gas|O₂;Nitrogen gas|N₂;Hydrogen gas|H₂;Sodium chloride|NaCl;Methane|CH₄;Ammonia|NH₃;Ozone|O₃;Calcium carbonate|CaCO₃;Sulfur dioxide|SO₂;Carbon monoxide|CO', 'Notice the tiny subscripts before a shift changes the remaining positions.', shift)],
  [w('Language ladders', 3, 6, 6600, 'Good|Better|Best;Bad|Worse|Worst;Far|Farther|Farthest;Little|Less|Least;Many|More|Most;Near|Nearer|Nearest', 'The three forms are positive, comparative and superlative.', { ...trio, shift: true })],
  [w('World edges', 4, 6, 6200, 'Gibraltar|Europe ↔ Africa;Bering|Asia ↔ North America;Bab el-Mandeb|Red Sea ↔ Gulf of Aden;Malacca|Malay Peninsula ↔ Sumatra;Hormuz|Persian Gulf ↔ Gulf of Oman;Bosporus|Black Sea ↔ Marmara;Dardanelles|Marmara ↔ Aegean;Dover|England ↔ France;Cook Strait|North ↔ South Island;Torres Strait|Australia ↔ New Guinea;Bass Strait|Australia ↔ Tasmania;Sunda Strait|Java ↔ Sumatra', 'A strait is a narrow waterway connecting larger bodies of water. The labels give adjacent bodies of water or land.', { ...shift, fade: true })],
  [w('Summit relay: materials', 3, 6, 6800, 'Glass|Transparent|Window;Rubber|Elastic|Tyre;Copper|Conductive|Wire;Ceramic|Heat-resistant|Kiln tile;Wood|Grained|Desk;Paper|Foldable|Notebook', 'Use clues as a chain: material, property, example.', trio), w('Summit relay: mathematics', 4, 6, 6400, 'Mean|Sum divided by count;Median|Middle ordered value;Mode|Most frequent;Range|Maximum minus minimum;Ratio|Relative comparison;Percent|Per hundred;Prime|Two positive divisors;Composite|More than two divisors;Product|Result of multiply;Quotient|Result of divide;Factor|Exact divisor;Multiple|Repeated integer product', 'Link each term to a definition. Remaining cards can shift, but known matches stay fixed.', { ...shift, fade: true })],
]

export const seasonal = [
  [w('Midnight tokens', 3, 2, 6300, 'Clock;Lantern;Star', 'Call the three pictures by name before they turn over.', party)],
  [w('Journey into January', 4, 2, 6100, 'Rocket;Compass;Calendar;Trophy', 'Picture a short journey through the four emblems.', party)],
  [w('Wishes after dark', 4, 3, 6100, 'Book;Sparkle;Moon;Clock;Rocket;Lantern', 'Link neighbouring cards into mini stories.', party)],
  [w('January numbers', 4, 3, 6500, 'Opening day|1 January;Republic Day|26 January;First Sunday (2027)|3 January;Last day|31 January;First Monday (2027)|4 January;Second Friday (2027)|8 January', 'January 2027 began on a Friday, so the first Sunday was the third.')],
  [w('The lantern gallery', 4, 4, 5600, 'Lantern;Star;Compass;Calendar;Trophy;Book;Sparkle;Moon', 'Notice labels alongside similar festive outlines.', { ...party, fade: true })],
  [w('Time converters', 4, 4, 6500, 'Half minute|30 seconds;Quarter hour|15 minutes;Half hour|30 minutes;Hour|60 minutes;Half day|12 hours;Week|7 days;Fortnight|14 days;Non-leap year|365 days', 'Use units as part of the match: 30 seconds and 30 minutes are not interchangeable.')],
  [w('Year-ring triplets', 4, 3, 6700, 'Spring|March equinox|Increasing daylight in north;Summer|June solstice|Longest northern day;Autumn|September equinox|Decreasing daylight in north;Winter|December solstice|Shortest northern day', 'These seasonal names apply to the northern temperate zones.', trio)],
  [w('Around the countdown', 4, 5, 6800, 'UTC|+00:00;IST|+05:30;Nepal time|+05:45;Japan time|+09:00;Bangladesh time|+06:00;China time|+08:00;Myanmar time|+06:30;Pakistan time|+05:00;Afghanistan time|+04:30;Thailand time|+07:00', 'New Year arrives at different times around Earth. Here the offsets are from UTC.', shift)],
  [w('Aims for the year', 4, 4, 5500, 'Read widely|Library card;Use less water|Close tap;Move more|Daily walk;Save money|Small deposits;Remember dates|Calendar reminders;Practice music|Short rehearsals;Learn a word|Vocabulary journal;Track growth|Weekly reflection', 'A specific action makes a resolution easier to follow.', fade)],
  [w('First light', 4, 3, 4900, 'Clock;Lantern;Trophy;Book;Moon;Compass', 'Match the festive emblems across two quick waves.', party), w('A new orbit', 4, 5, 5900, 'Clock|Time;Lantern|Light;Star|Twinkle;Rocket|Launch;Compass|Direction;Calendar|Date;Trophy|Achievement;Book|Story;Sparkle|Flash;Moon|Orbit', 'Use the connection between the two words to spot each pair.', { ...party, ...stretch() })],
]

function stretch() { return { stretch: true, fade: true } }
