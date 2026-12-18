export const REGIONS = [
  'North Seattle',
  'Central Seattle',
  'South Seattle',
  'West Seattle',
  'Eastside',
  'North of Seattle',
  'South of Seattle',
  'Islands',
] as const;
export type Region = (typeof REGIONS)[number];

export type Neighborhood = {
  slug: string;
  name: string;
  /** What podmates see instead of the neighborhood. */
  city: string;
  region: Region;
  lat: number;
  lng: number;
};

const seattle = (
  region: Region,
  slug: string,
  name: string,
  lat: number,
  lng: number,
): Neighborhood => ({ slug, name, city: 'Seattle', region, lat, lng });

const town = (
  region: Region,
  slug: string,
  name: string,
  lat: number,
  lng: number,
  city = name,
): Neighborhood => ({ slug, name, city, region, lat, lng });

/** The covered area. Anyone outside it joins the waitlist instead. */
export const NEIGHBORHOODS: readonly Neighborhood[] = [
  seattle('North Seattle', 'ballard', 'Ballard', 47.677, -122.386),
  seattle('North Seattle', 'fremont', 'Fremont', 47.65, -122.35),
  seattle('North Seattle', 'wallingford', 'Wallingford', 47.659, -122.334),
  seattle('North Seattle', 'green-lake', 'Green Lake', 47.68, -122.328),
  seattle('North Seattle', 'greenwood', 'Greenwood', 47.691, -122.355),
  seattle('North Seattle', 'u-district', 'U District', 47.655, -122.303),
  seattle('North Seattle', 'ravenna', 'Ravenna', 47.676, -122.301),
  seattle('North Seattle', 'laurelhurst', 'Laurelhurst', 47.661, -122.277),
  seattle('North Seattle', 'northgate', 'Northgate', 47.71, -122.323),
  seattle('North Seattle', 'lake-city', 'Lake City', 47.719, -122.295),
  seattle('North Seattle', 'bitter-lake', 'Bitter Lake', 47.723, -122.348),

  seattle('Central Seattle', 'downtown', 'Downtown', 47.606, -122.332),
  seattle('Central Seattle', 'belltown', 'Belltown', 47.613, -122.345),
  seattle('Central Seattle', 'south-lake-union', 'South Lake Union', 47.623, -122.338),
  seattle('Central Seattle', 'queen-anne', 'Queen Anne', 47.639, -122.361),
  seattle('Central Seattle', 'magnolia', 'Magnolia', 47.647, -122.399),
  seattle('Central Seattle', 'capitol-hill', 'Capitol Hill', 47.624, -122.318),
  seattle('Central Seattle', 'central-district', 'Central District', 47.603, -122.308),
  seattle('Central Seattle', 'madrona', 'Madrona', 47.613, -122.291),
  seattle('Central Seattle', 'madison-park', 'Madison Park', 47.636, -122.28),
  seattle(
    'Central Seattle',
    'chinatown-international-district',
    'Chinatown-International District',
    47.598,
    -122.321,
  ),

  seattle('South Seattle', 'beacon-hill', 'Beacon Hill', 47.552, -122.298),
  seattle('South Seattle', 'mount-baker', 'Mount Baker', 47.579, -122.29),
  seattle('South Seattle', 'columbia-city', 'Columbia City', 47.561, -122.287),
  seattle('South Seattle', 'rainier-beach', 'Rainier Beach', 47.523, -122.27),
  seattle('South Seattle', 'georgetown', 'Georgetown', 47.543, -122.321),

  seattle('West Seattle', 'west-seattle', 'West Seattle', 47.561, -122.387),

  town('Eastside', 'bellevue', 'Bellevue', 47.614, -122.192),
  town('Eastside', 'carnation', 'Carnation', 47.648, -121.913),
  town('Eastside', 'duvall', 'Duvall', 47.742, -121.986),
  town('Eastside', 'issaquah', 'Issaquah', 47.535, -122.043),
  town('Eastside', 'kirkland', 'Kirkland', 47.677, -122.207),
  town('Eastside', 'mercer-island', 'Mercer Island', 47.577, -122.228),
  town('Eastside', 'newcastle', 'Newcastle', 47.54, -122.156),
  town('Eastside', 'redmond', 'Redmond', 47.669, -122.124),
  town('Eastside', 'sammamish', 'Sammamish', 47.602, -122.042),
  town('Eastside', 'snoqualmie', 'Snoqualmie', 47.529, -121.827),
  town('Eastside', 'woodinville', 'Woodinville', 47.755, -122.159),

  town('North of Seattle', 'bothell', 'Bothell', 47.762, -122.205),
  town('North of Seattle', 'brier', 'Brier', 47.785, -122.274),
  town('North of Seattle', 'edmonds', 'Edmonds', 47.811, -122.377),
  town('North of Seattle', 'kenmore', 'Kenmore', 47.76, -122.25),
  town('North of Seattle', 'lake-forest-park', 'Lake Forest Park', 47.757, -122.281),
  town('North of Seattle', 'lynnwood', 'Lynnwood', 47.828, -122.305),
  town('North of Seattle', 'mill-creek', 'Mill Creek', 47.858, -122.221),
  town('North of Seattle', 'monroe', 'Monroe', 47.855, -121.971),
  town('North of Seattle', 'mountlake-terrace', 'Mountlake Terrace', 47.791, -122.307),
  town('North of Seattle', 'mukilteo', 'Mukilteo', 47.947, -122.304),
  town('North of Seattle', 'shoreline', 'Shoreline', 47.756, -122.344),
  town('North of Seattle', 'snohomish', 'Snohomish', 47.911, -122.096),

  town('South of Seattle', 'auburn', 'Auburn', 47.308, -122.23),
  town('South of Seattle', 'burien', 'Burien', 47.47, -122.349),
  town('South of Seattle', 'covington', 'Covington', 47.366, -122.1),
  town('South of Seattle', 'des-moines', 'Des Moines', 47.399, -122.31),
  town('South of Seattle', 'federal-way', 'Federal Way', 47.313, -122.339),
  town('South of Seattle', 'kent', 'Kent', 47.383, -122.227),
  town('South of Seattle', 'maple-valley', 'Maple Valley', 47.366, -122.044),
  town('South of Seattle', 'normandy-park', 'Normandy Park', 47.435, -122.34),
  town('South of Seattle', 'renton', 'Renton', 47.48, -122.203),
  town('South of Seattle', 'seatac', 'SeaTac', 47.445, -122.283),
  town('South of Seattle', 'skyway', 'Skyway', 47.491, -122.254),
  town('South of Seattle', 'tukwila', 'Tukwila', 47.463, -122.256),
  town('South of Seattle', 'white-center', 'White Center', 47.508, -122.348),

  town('Islands', 'bainbridge-island', 'Bainbridge Island', 47.652, -122.525),
  town('Islands', 'vashon-island', 'Vashon Island', 47.421, -122.474, 'Vashon'),
];

const BY_SLUG = new Map(NEIGHBORHOODS.map((n) => [n.slug, n]));

export function findNeighborhood(slug: string): Neighborhood | undefined {
  return BY_SLUG.get(slug);
}
