// Hardwood Rivals — HR.CollegeData (v103): the map the college game is played on. 64 fictional programs in eight
// conferences, the states and cities recruits come from, and the high schools they play for. Plain data, no DOM; also
// require()-able in Node. Saves point into these lists by position: ADD TO THE END, never reorder or remove.
(function () {
  'use strict';
  // ------------------------------------------------------------------ states: [code, name, lat, lon, recruits weight, cities]
  var STATES = [
    ['CA', 'California', 35.5, -119.4, 15, ['Los Angeles', 'Compton', 'Oakland', 'San Diego', 'Fresno', 'Long Beach', 'Sacramento']],
    ['TX', 'Texas', 31.3, -98.5, 14, ['Houston', 'Dallas', 'San Antonio', 'Fort Worth', 'El Paso', 'Beaumont', 'Killeen']],
    ['FL', 'Florida', 28.2, -82.0, 11, ['Miami', 'Orlando', 'Tampa', 'Jacksonville', 'Pensacola', 'Fort Lauderdale']],
    ['GA', 'Georgia', 32.9, -83.7, 10, ['Atlanta', 'Marietta', 'Macon', 'Savannah', 'Augusta', 'College Park']],
    ['NY', 'New York', 41.9, -74.6, 9, ['Brooklyn', 'The Bronx', 'Queens', 'Harlem', 'Buffalo', 'Rochester', 'Coney Island']],
    ['IL', 'Illinois', 40.6, -89.0, 9, ['Chicago', 'Peoria', 'East St. Louis', 'Joliet', 'Rockford']],
    ['NC', 'North Carolina', 35.6, -79.4, 9, ['Charlotte', 'Raleigh', 'Greensboro', 'Durham', 'Kinston', 'Fayetteville']],
    ['OH', 'Ohio', 40.3, -82.7, 7, ['Cleveland', 'Columbus', 'Akron', 'Cincinnati', 'Toledo']],
    ['PA', 'Pennsylvania', 40.6, -76.5, 7, ['Philadelphia', 'Pittsburgh', 'Chester', 'Aliquippa', 'Reading']],
    ['MI', 'Michigan', 42.9, -84.0, 6, ['Detroit', 'Flint', 'Saginaw', 'Grand Rapids', 'Benton Harbor']],
    ['IN', 'Indiana', 39.9, -86.2, 7, ['Indianapolis', 'Gary', 'Fort Wayne', 'Muncie', 'French Lick']],
    ['NJ', 'New Jersey', 40.2, -74.6, 6, ['Newark', 'Jersey City', 'Camden', 'Trenton', 'Paterson']],
    ['VA', 'Virginia', 37.4, -78.0, 6, ['Hampton', 'Richmond', 'Norfolk', 'Newport News', 'Alexandria']],
    ['MD', 'Maryland', 39.0, -76.8, 6, ['Baltimore', 'Hyattsville', 'Silver Spring', 'Salisbury']],
    ['TN', 'Tennessee', 35.8, -86.9, 5, ['Memphis', 'Nashville', 'Knoxville', 'Chattanooga']],
    ['LA', 'Louisiana', 30.7, -91.6, 5, ['New Orleans', 'Baton Rouge', 'Shreveport', 'Lafayette']],
    ['AL', 'Alabama', 33.0, -86.8, 4, ['Birmingham', 'Mobile', 'Montgomery', 'Huntsville']],
    ['WA', 'Washington', 47.4, -121.5, 5, ['Seattle', 'Tacoma', 'Spokane', 'Yakima']],
    ['KY', 'Kentucky', 37.6, -85.3, 4, ['Louisville', 'Lexington', 'Bowling Green', 'Hazard']],
    ['MS', 'Mississippi', 32.6, -89.7, 4, ['Jackson', 'Gulfport', 'Meridian', 'Greenville']],
    ['SC', 'South Carolina', 33.9, -80.9, 4, ['Columbia', 'Charleston', 'Greenville', 'Florence']],
    ['MO', 'Missouri', 38.4, -92.3, 4, ['St. Louis', 'Kansas City', 'Springfield', 'Joplin']],
    ['AZ', 'Arizona', 33.4, -112.0, 4, ['Phoenix', 'Tucson', 'Mesa', 'Flagstaff']],
    ['WI', 'Wisconsin', 44.0, -89.5, 4, ['Milwaukee', 'Madison', 'Racine', 'Green Bay']],
    ['MN', 'Minnesota', 45.3, -93.9, 4, ['Minneapolis', 'St. Paul', 'Duluth', 'Rochester']],
    ['MA', 'Massachusetts', 42.3, -71.8, 4, ['Boston', 'Springfield', 'Worcester', 'Brockton']],
    ['OK', 'Oklahoma', 35.6, -97.3, 3, ['Oklahoma City', 'Tulsa', 'Lawton']],
    ['AR', 'Arkansas', 34.8, -92.4, 3, ['Little Rock', 'Pine Bluff', 'Fort Smith']],
    ['NV', 'Nevada', 37.5, -116.0, 3, ['Las Vegas', 'Reno', 'Henderson']],
    ['CT', 'Connecticut', 41.6, -72.7, 3, ['Hartford', 'New Haven', 'Bridgeport']],
    ['DC', 'Washington, D.C.', 38.9, -77.0, 3, ['Washington, D.C.']],
    ['KS', 'Kansas', 38.4, -97.8, 2, ['Wichita', 'Topeka', 'Kansas City']],
    ['CO', 'Colorado', 39.2, -105.0, 2, ['Denver', 'Aurora', 'Pueblo']],
    ['OR', 'Oregon', 44.6, -122.0, 2, ['Portland', 'Eugene', 'Medford']],
    ['IA', 'Iowa', 42.0, -93.4, 2, ['Des Moines', 'Waterloo', 'Cedar Rapids']],
    ['UT', 'Utah', 40.2, -111.6, 2, ['Salt Lake City', 'Provo', 'Ogden']],
    ['NM', 'New Mexico', 34.8, -106.3, 1.5, ['Albuquerque', 'Las Cruces', 'Gallup']],
    ['NE', 'Nebraska', 41.3, -98.0, 1.5, ['Omaha', 'Lincoln', 'Grand Island']],
    ['WV', 'West Virginia', 38.5, -81.0, 1, ['Charleston', 'Huntington', 'Beckley']],
    ['HI', 'Hawaii', 21.3, -157.8, 1, ['Honolulu', 'Hilo', 'Kahului']],
    ['ID', 'Idaho', 43.8, -115.5, 0.7, ['Boise', 'Pocatello']],
    ['MT', 'Montana', 46.6, -111.0, 0.6, ['Billings', 'Missoula']],
    ['SD', 'South Dakota', 43.8, -98.8, 0.6, ['Sioux Falls', 'Pine Ridge']],
    ['ND', 'North Dakota', 47.1, -99.5, 0.6, ['Fargo', 'Bismarck']],
    ['WY', 'Wyoming', 42.6, -106.5, 0.4, ['Casper', 'Cheyenne']],
    ['ME', 'Maine', 44.4, -69.6, 0.6, ['Portland', 'Bangor']],
    ['NH', 'New Hampshire', 43.3, -71.5, 0.6, ['Manchester', 'Nashua']],
    ['VT', 'Vermont', 44.0, -72.7, 0.4, ['Burlington', 'Rutland']],
    ['RI', 'Rhode Island', 41.7, -71.5, 0.8, ['Providence', 'Pawtucket']],
    ['DE', 'Delaware', 39.2, -75.5, 0.8, ['Wilmington', 'Dover']],
    ['AK', 'Alaska', 61.2, -149.9, 0.4, ['Anchorage', 'Juneau']]
  ];
  // kids who crossed an ocean to finish high school in America: [city, country]
  var ABROAD = [['Lagos', 'Nigeria'], ['Melbourne', 'Australia'], ['Paris', 'France'], ['Dakar', 'Senegal'], ['Toronto', 'Canada'], ['Belgrade', 'Serbia'], ['Kinshasa', 'DR Congo'],
    ['Madrid', 'Spain'], ['Kaunas', 'Lithuania'], ['Santo Domingo', 'Dominican Republic'], ['London', 'England'], ['Juba', 'South Sudan'], ['Yaounde', 'Cameroon'], ['Berlin', 'Germany'],
    ['Montreal', 'Canada'], ['Auckland', 'New Zealand'], ['Sao Paulo', 'Brazil'], ['Bamako', 'Mali'], ['Nassau', 'Bahamas'], ['Osaka', 'Japan']];

  // ------------------------------------------------------------------ conferences: tier 2 high-major, 1 mid-major, 0 low-major
  var CONFS = [
    { id: 'crown', name: 'Crown Conference', short: 'CROWN', tier: 2 },
    { id: 'iron', name: 'Iron Belt Conference', short: 'IRON BELT', tier: 2 },
    { id: 'gold', name: 'Golden Coast Conference', short: 'GOLDEN COAST', tier: 2 },
    { id: 'mag', name: 'Magnolia Conference', short: 'MAGNOLIA', tier: 1 },
    { id: 'harb', name: 'Old Harbor League', short: 'OLD HARBOR', tier: 1 },
    { id: 'des', name: 'High Desert Conference', short: 'HIGH DESERT', tier: 1 },
    { id: 'pra', name: 'Prairie Star Conference', short: 'PRAIRIE STAR', tier: 0 },
    { id: 'lan', name: 'Lantern League', short: 'LANTERN', tier: 0 }
  ];
  var TIERS = ['Low-major', 'Mid-major', 'High-major'];

  // ------------------------------------------------------------------ programs
  // [name, short name, nickname, abbr, town, state, primary, secondary, conference, prestige, NIL budget ($K a year),
  //  fanbase, basketball history, recruiting, development, national titles before the first season, what everybody knows about it]
  var SCHOOLS = [
    ['Kingsbridge University', 'Kingsbridge', 'Regents', 'KNG', 'Kingsbridge', 'NC', '#14306b', '#ffd23f', 0, 97, 11500, 97, 99, 97, 84, 9, 'The throne of college basketball. Everybody in the building can name every banner by its year.'],
    ['Ravenhurst University', 'Ravenhurst', 'Ravens', 'RVH', 'Ravenhurst', 'VA', '#1b1726', '#b48cff', 0, 92, 8800, 88, 93, 90, 91, 6, 'Guards go there to disappear into a gym and come out as legends.'],
    ['St. Ambrose University', 'St. Ambrose', 'Lancers', 'STA', 'Philadelphia', 'PA', '#8c1d2f', '#f4f1ff', 0, 85, 5200, 84, 88, 78, 86, 3, 'A small Catholic school with a very big gym. The students line up at dawn.'],
    ['Northgate University', 'Northgate', 'Wardens', 'NGT', 'Albany', 'NY', '#0f5e63', '#ffb627', 0, 82, 7400, 78, 72, 82, 71, 1, 'New York money, New York attitude.'],
    ['Blackwell University', 'Blackwell', 'Sabers', 'BLK', 'New Haven', 'CT', '#0b1e3f', '#e63946', 0, 80, 6100, 70, 76, 74, 80, 1, 'Four hundred years old and still running the same motion offense.'],
    ['Carrowmore University', 'Carrowmore', 'Highlanders', 'CRW', 'Annapolis', 'MD', '#2d6a4f', '#f1faee', 0, 77, 4300, 73, 68, 72, 76, 0, 'Defense, rain, and more defense.'],
    ['Westmoor University', 'Westmoor', 'Wolfhounds', 'WMR', 'Boston', 'MA', '#4a4e69', '#9fd8ff', 0, 74, 3600, 66, 64, 66, 82, 0, 'They take the kids nobody ranked and make them seniors nobody wants to play.'],
    ['Grace Harbor University', 'Grace Harbor', 'Mariners', 'GRH', 'Savannah', 'GA', '#1d5fa8', '#ff9f1c', 0, 78, 8200, 80, 60, 84, 62, 0, 'New arena, new money, and no patience at all.'],

    ['Kessler State University', 'Kessler State', 'Hammers', 'KST', 'Columbus', 'OH', '#b3261e', '#e8e4da', 1, 90, 7800, 95, 91, 86, 85, 5, 'Blue-collar basketball. If you skip a box-out, the crowd tells you first.'],
    ['Calloway State University', 'Calloway State', 'Stallions', 'CLS', 'Calloway', 'KY', '#1746a2', '#f4f1ff', 1, 94, 10200, 100, 97, 95, 78, 8, 'In Calloway basketball is a religion, and services are on Tuesdays and Saturdays.'],
    ['Briar Ridge University', 'Briar Ridge', 'Hounds', 'BRR', 'Briar Ridge', 'IN', '#7a1f1f', '#ffd9a0', 1, 88, 5600, 90, 89, 80, 92, 4, 'Every player shoots 300 free throws a day. Every single one.'],
    ['Marquand University', 'Marquand', 'Grenadiers', 'MQD', 'Chicago', 'IL', '#4b1d8f', '#ffd23f', 1, 85, 6900, 82, 83, 83, 77, 3, 'Chicago guards come home to Marquand, or spend four years explaining why they did not.'],
    ['Ironwood State University', 'Ironwood State', 'Lumberjacks', 'IWS', 'Lansing', 'MI', '#1b4332', '#d9893b', 1, 81, 5400, 86, 77, 73, 83, 1, 'Big, mean and well coached. Bring a mouthguard.'],
    ['Halvorsen Tech', 'Halvorsen Tech', 'Blizzard', 'HVT', 'Duluth', 'MN', '#3a7ca5', '#f4f1ff', 1, 76, 3900, 68, 57, 62, 86, 0, 'Engineers, shooters, and nine months of winter to practice.'],
    ['Wexcombe University', 'Wexcombe', 'Griffins', 'WXC', 'Madison', 'WI', '#6d0f1a', '#c9b37e', 1, 74, 2100, 62, 66, 55, 74, 0, 'A proud old program living on old stories and a small checkbook.'],
    ['Fort Larkin University', 'Fort Larkin', 'Cavalry', 'FTL', 'Kansas City', 'MO', '#c1662f', '#14213d', 1, 75, 4600, 74, 63, 68, 65, 0, 'They play faster than anybody in the league, for better and for worse.'],

    ['Del Mar State University', 'Del Mar State', 'Surf', 'DMS', 'San Diego', 'CA', '#0077b6', '#ffe066', 2, 87, 7000, 79, 85, 85, 75, 4, 'Sun, sand and winning basketball. Recruits visit in January for a reason.'],
    ['Santa Valera University', 'Santa Valera', 'Stars', 'SVU', 'Los Angeles', 'CA', '#d4a017', '#5a189a', 2, 91, 12400, 86, 92, 96, 68, 6, 'Hollywood basketball. The front row is on billboards.'],
    ['Redwater University', 'Redwater', 'Outlaws', 'RDW', 'Waco', 'TX', '#9d0208', '#14122b', 2, 82, 8600, 83, 70, 79, 72, 0, 'A football school, the rivals say. Nobody says it twice in Waco.'],
    ['Lone Mesa State University', 'Lone Mesa State', 'Longriders', 'LMS', 'Midland', 'TX', '#e07a1f', '#2b2118', 2, 81, 14500, 88, 65, 87, 58, 1, 'Oil money. No program in the country pays better.'],
    ['Evergrove University', 'Evergrove', 'Ospreys', 'EVG', 'Seattle', 'WA', '#1f6f5c', '#cde7b0', 2, 78, 5800, 71, 62, 74, 81, 0, 'Quiet, patient, and always on somebody’s upset list.'],
    ['Copper State University', 'Copper State', 'Firebirds', 'CPS', 'Tucson', 'AZ', '#b7410e', '#23b5d3', 2, 82, 6300, 85, 78, 81, 73, 1, 'The loudest building west of the Mississippi.'],
    ['Bayhaven University', 'Bayhaven', 'Breakers', 'BYH', 'Oakland', 'CA', '#023e6e', '#ffb703', 2, 75, 6600, 58, 61, 63, 79, 0, 'A world-class university that happens to have a basketball team. Some years, a very good one.'],
    ['Silver Basin University', 'Silver Basin', 'Prospectors', 'SBU', 'Las Vegas', 'NV', '#495057', '#ff3e7f', 2, 76, 7900, 72, 58, 80, 55, 0, 'Bright lights, big transfers, new roster every fall.'],

    ['Belle Rivage University', 'Belle Rivage', 'Kingfishers', 'BRU', 'New Orleans', 'LA', '#007f5f', '#ffd166', 3, 70, 2900, 76, 71, 66, 69, 1, 'The band plays during free throws. Nobody has ever stopped them.'],
    ['Ashby College', 'Ashby', 'Foxhounds', 'ABY', 'Ashby', 'TN', '#a44a3f', '#f2e3c6', 3, 63, 1300, 55, 60, 54, 88, 0, 'Eighteen hundred students and a coach’s office full of future coaches.'],
    ['Tupelo Ridge State University', 'Tupelo Ridge State', 'Hornets', 'TRS', 'Tupelo', 'MS', '#d4a017', '#1a1a1a', 3, 55, 900, 58, 48, 52, 60, 0, 'A home for Mississippi kids who like to run.'],
    ['Port Royal University', 'Port Royal', 'Privateers', 'PRU', 'Charleston', 'SC', '#14213d', '#90e0ef', 3, 60, 1900, 60, 52, 57, 62, 0, 'They schedule anybody, anywhere, any time.'],
    ['Cypress Key University', 'Cypress Key', 'Barracudas', 'CKU', 'Miami', 'FL', '#00b4a0', '#ff5a7a', 3, 69, 9200, 57, 38, 82, 54, 0, 'A mid-major with a billionaire. Coaches complain about it on background.'],
    ['Macon Hill State University', 'Macon Hill State', 'Redclays', 'MHS', 'Macon', 'GA', '#8d3b1f', '#fefae0', 3, 53, 700, 50, 45, 49, 67, 0, 'Everyone on the roster is from within two hours of the gym.'],
    ['Huntsgrove University', 'Huntsgrove', 'Rockets', 'HGU', 'Huntsville', 'AL', '#3a0ca3', '#f4f1ff', 3, 62, 2400, 61, 47, 60, 64, 0, 'A young program with a countdown clock over the scorer’s table.'],
    ['Ozark Valley State University', 'Ozark Valley State', 'Mountain Cats', 'OVS', 'Fayetteville', 'AR', '#386641', '#f2c14e', 3, 51, 800, 59, 50, 46, 58, 0, 'A gym on a hill, a bus with no heat, and a home winning streak.'],

    ['Thornbury University', 'Thornbury', 'Pilgrims', 'THB', 'Thornbury', 'MA', '#5b2333', '#e9d8a6', 4, 66, 3400, 60, 86, 56, 72, 1, 'They were a dynasty once. The trophy case remembers.'],
    ['St. Brannoc’s College', 'St. Brannoc’s', 'Saints', 'STB', 'Providence', 'RI', '#1a1a1a', '#e8e4da', 4, 65, 2200, 72, 74, 61, 75, 1, 'Nine hundred seats of pure noise.'],
    ['Hudson Vale University', 'Hudson Vale', 'Steamers', 'HVU', 'Poughkeepsie', 'NY', '#335c67', '#fff3b0', 4, 57, 1500, 45, 49, 53, 66, 0, 'New York kids who wanted some trees.'],
    ['Merrimont College', 'Merrimont', 'Moose', 'MRM', 'Hanover', 'NH', '#254d32', '#c0fdfb', 4, 49, 600, 40, 41, 39, 71, 0, 'Nobody transfers out of Merrimont. Nobody can explain it.'],
    ['Larkspur College', 'Larkspur', 'Larks', 'LKC', 'Burlington', 'VT', '#6247aa', '#e0f2a7', 4, 48, 550, 42, 36, 37, 73, 0, 'The best passing team you have never watched.'],
    ['Brighton Quay University', 'Brighton Quay', 'Admirals', 'BQU', 'Newark', 'NJ', '#003049', '#f77f00', 4, 61, 2700, 52, 55, 65, 59, 0, 'Jersey tough, and close enough to steal a New York kid every spring.'],
    ['Allegheny Forge University', 'Allegheny Forge', 'Forgemen', 'AFU', 'Pittsburgh', 'PA', '#343a40', '#ffba08', 4, 59, 1600, 63, 58, 50, 74, 0, 'Practice starts when the shift whistle blows. That is not a figure of speech.'],
    ['Casco Point University', 'Casco Point', 'Lobstermen', 'CPU', 'Portland', 'ME', '#c1121f', '#669bbc', 4, 47, 500, 48, 34, 35, 61, 0, 'The mascot is a lobster and he is not kidding around.'],

    ['Painted Canyon University', 'Painted Canyon', 'Thunderbirds', 'PCU', 'Salt Lake City', 'UT', '#bc4749', '#5bc0be', 5, 71, 3100, 75, 73, 59, 78, 1, 'The air is thin, the crowd is close, and visitors gas out by halftime.'],
    ['Sandoval State University', 'Sandoval State', 'Roadrunners', 'SDS', 'Albuquerque', 'NM', '#9b2226', '#94d2bd', 5, 67, 2500, 89, 59, 64, 63, 0, 'The biggest crowd in the mid-majors. Eighteen thousand, for a Tuesday.'],
    ['Front Range University', 'Front Range', 'Bighorns', 'FRU', 'Denver', 'CO', '#2a6f97', '#ee9b00', 5, 62, 2800, 53, 46, 58, 68, 0, 'Always a win or two short of a big March.'],
    ['Sawtooth State University', 'Sawtooth State', 'Sawblades', 'STS', 'Boise', 'ID', '#0353a4', '#ff7d00', 5, 58, 1200, 64, 43, 48, 70, 0, 'They play zone, they play it all night, and you will hate it.'],
    ['Yellowpine University', 'Yellowpine', 'Elk', 'YPU', 'Missoula', 'MT', '#606c38', '#fefae0', 5, 50, 600, 54, 37, 38, 65, 0, 'Four hours from anywhere and proud of it.'],
    ['Rio Seco University', 'Rio Seco', 'Diablos', 'RSU', 'El Paso', 'TX', '#d00000', '#ffba08', 5, 59, 1700, 65, 56, 55, 57, 0, 'Border-town basketball. The light is always green.'],
    ['Pali Coast University', 'Pali Coast', 'Volcanoes', 'PCH', 'Honolulu', 'HI', '#e85d04', '#03071e', 5, 54, 1400, 49, 33, 51, 56, 0, 'The best road trip in the country and a sneaky hard place to win.'],
    ['Mojave Tech', 'Mojave Tech', 'Sidewinders', 'MJT', 'Reno', 'NV', '#7f5539', '#ddb892', 5, 48, 900, 39, 30, 43, 69, 0, 'They track every shot anyone has ever taken in that gym.'],

    ['Dakota Plains State University', 'Dakota Plains State', 'Plainsmen', 'DPS', 'Sioux Falls', 'SD', '#1d3557', '#f1c453', 6, 39, 350, 56, 40, 30, 72, 0, 'A town of farmers who know a bad screen when they see one.'],
    ['Badlands University', 'Badlands', 'Buffalo', 'BDU', 'Bismarck', 'ND', '#6f1d1b', '#ffe6a7', 6, 33, 250, 47, 28, 25, 55, 0, 'Cold gym, warm people, long bus rides.'],
    ['Platte River State University', 'Platte River State', 'Cranes', 'PRS', 'Omaha', 'NE', '#457b9d', '#f1faee', 6, 40, 400, 51, 32, 34, 57, 0, 'Corn-fed bigs with surprisingly soft hands.'],
    ['Flint Hills University', 'Flint Hills', 'Twisters', 'FHU', 'Wichita', 'KS', '#5f0f40', '#fb8b24', 6, 45, 600, 66, 64, 41, 63, 1, 'Won it all in 1988 as a nobody. The whole state still remembers where it was standing.'],
    ['Tallgrass College', 'Tallgrass', 'Meadowlarks', 'TGC', 'Waterloo', 'IA', '#588157', '#ffd23f', 6, 28, 150, 33, 20, 20, 66, 0, 'The coach also teaches algebra.'],
    ['Red Fork State University', 'Red Fork State', 'Drillers', 'RFS', 'Tulsa', 'OK', '#22223b', '#f25c54', 6, 43, 1900, 50, 42, 45, 49, 0, 'One lucky well and suddenly the small school has a budget.'],
    ['Wind River Tech', 'Wind River Tech', 'Wranglers', 'WRT', 'Casper', 'WY', '#774936', '#a9d6e5', 6, 24, 120, 37, 18, 16, 52, 0, 'More horses than fans on some nights.'],
    ['Mound City University', 'Mound City', 'Rivermen', 'MCU', 'St. Louis', 'MO', '#264653', '#e9c46a', 6, 38, 450, 44, 39, 40, 50, 0, 'City kids with something to prove to the big school across the river.'],

    ['Harlan Gap College', 'Harlan Gap', 'Miners', 'HGC', 'Beckley', 'WV', '#2f2f2f', '#ff9f1c', 7, 34, 200, 52, 35, 27, 64, 0, 'The lights are old, the rims are tight, and nobody leaves early.'],
    ['Whitlock A&T University', 'Whitlock A&T', 'Night Hawks', 'WAT', 'Greensboro', 'NC', '#003566', '#ffc300', 7, 46, 700, 69, 57, 47, 71, 0, 'The best halftime show in the country, and a team that finally matches it.'],
    ['Freedman State University', 'Freedman State', 'Torchbearers', 'FRS', 'Montgomery', 'AL', '#7b2cbf', '#ffd60a', 7, 44, 500, 62, 53, 46, 62, 0, 'Alumni fill every road gym in the South.'],
    ['Chesapeake Point University', 'Chesapeake Point', 'Blue Crabs', 'CHP', 'Dover', 'DE', '#0096c7', '#e63946', 7, 31, 250, 36, 24, 28, 54, 0, 'Small state, small gym, big claws.'],
    ['Cape Fortune College', 'Cape Fortune', 'Buccaneers', 'CFC', 'Pensacola', 'FL', '#14746f', '#ffe8d6', 7, 36, 650, 38, 27, 36, 47, 0, 'Shoot first, sail later.'],
    ['Pine Barrens University', 'Pine Barrens', 'Pinemen', 'PBU', 'Trenton', 'NJ', '#31572c', '#ecf39e', 7, 27, 180, 28, 19, 24, 58, 0, 'There is something in those woods. Usually it is a zone defense.'],
    ['Delta Crossing State University', 'Delta Crossing State', 'Riverboats', 'DCS', 'Greenville', 'MS', '#9e2a2b', '#fff3b0', 7, 22, 130, 41, 22, 22, 48, 0, 'They have never had two dollars to spare, and they will never let you see them sweat.'],
    ['Metro Boroughs University', 'Metro Boroughs', 'Cabbies', 'MBU', 'Brooklyn', 'NY', '#ffb700', '#1a1a1a', 7, 41, 550, 43, 46, 42, 60, 0, 'Every kid in the city has played in their gym. A few of them stayed.']
  ];

  // ------------------------------------------------------------------ high schools: [name, city, state index, 1 = a national powerhouse]
  var POWER = [['Iron Gate Academy', 'Orlando', 'FL'], ['Oakcrest Academy', 'Hampton', 'VA'], ['Whitfield Prep', 'Manchester', 'NH'], ['Sierra Luz Prep', 'Henderson', 'NV'], ['St. Cormac’s', 'Newark', 'NJ'],
    ['Liberty Hollow Academy', 'Philadelphia', 'PA'], ['Longleaf Christian', 'Atlanta', 'GA'], ['Duncan Park Prep', 'Dallas', 'TX'], ['Southside Vocational', 'Chicago', 'IL'], ['Cathedral Heights', 'Washington, D.C.', 'DC'],
    ['Crestline Prep', 'Los Angeles', 'CA'], ['Bishop Aldric', 'Baltimore', 'MD']];
  var HS_A = ['Hargrove', 'Eastlake', 'Cedar Park', 'Booker', 'Crestview', 'Mapleton', 'Douglass', 'Stonewell', 'Riverdale', 'Pinecrest', 'Hollis', 'Kingman', 'Larkin', 'Broadmoor', 'Fairmont', 'Westbrook', 'Garfield', 'Hawthorne',
    'Oak Hollow', 'Millbrook', 'Lakeshore', 'Carver', 'Dunbar', 'Edgemont', 'Summit', 'Valley Forge', 'Winslow', 'Ridgeline', 'Harborview', 'Tillman', 'Ellison', 'Prescott', 'Northfield', 'Sutter', 'Montclair', 'Bayside', 'Overbrook', 'Thurgood', 'Franklin', 'Ashland', 'Glenwood', 'Brentmoor', 'Canyon Ridge', 'Whitman', 'Lincoln Park', 'Holloway', 'Redfield', 'Stratton', 'Wheatley', 'Magruder', 'Copperfield', 'Silver Lake'];
  var HS_B = ['High', 'High', 'High', 'High', 'High', 'Central', 'North', 'South', 'East', 'West', 'Tech', 'Prep', 'Academy', 'Christian', 'Memorial'];
  var SAINTS = ['St. Dominic', 'St. Bernard', 'Holy Cross', 'St. Xavier', 'Bishop Keane', 'St. Malachy', 'Archbishop Doyle', 'St. Raymond', 'Sacred Heart', 'St. Clement'];
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  var SI = {}; STATES.forEach(function (s, i) { SI[s[0]] = i; });
  var HIGH = POWER.map(function (p) { return [p[0], p[1], SI[p[2]], 1]; });
  STATES.forEach(function (s, i) {
    var n = Math.max(4, Math.round(s[4] * 5)), used = {};
    for (var k = 0; k < n; k++) for (var t = 0; t < 40; t++) {
      var h = hash(s[0] + ':' + k + ':' + t), nm = h % 9 === 0 ? SAINTS[(h >>> 8) % SAINTS.length] : HS_A[(h >>> 8) % HS_A.length] + ' ' + HS_B[(h >>> 16) % HS_B.length];
      if (used[nm]) continue;
      used[nm] = 1; HIGH.push([nm, s[5][(h >>> 4) % s[5].length], i, 0]); break;
    }
  });
  var BY_STATE = STATES.map(function () { return []; }); HIGH.forEach(function (h, i) { if (!h[3]) BY_STATE[h[2]].push(i); });

  // miles between two states (their middles), for the pull of home
  function miles(a, b) {
    if (a === b) return 0;
    var A = STATES[a], B = STATES[b]; if (!A || !B) return 2500;
    var r = Math.PI / 180, x = (B[3] - A[3]) * r * Math.cos((A[2] + B[2]) / 2 * r), y = (B[2] - A[2]) * r;
    return Math.round(Math.sqrt(x * x + y * y) * 3959);
  }
  var LIST = SCHOOLS.map(function (s, i) {
    return { i: i, id: 'c_' + s[3].toLowerCase(), name: s[0], short: s[1], nick: s[2], abbr: s[3], town: s[4], state: SI[s[5]], primary: s[6], secondary: s[7], conf: s[8],
      pr: s[9], nil: s[10], fan: s[11], hist: s[12], rec: s[13], dev: s[14], titles: s[15], about: s[16] };
  });
  var BY_ID = {}, BY_NAME = {}; LIST.forEach(function (s) { BY_ID[s.id] = s; BY_NAME[s.name] = s; });

  var D = { STATES: STATES, ABROAD: ABROAD, CONFS: CONFS, TIERS: TIERS, LIST: LIST, BY_ID: BY_ID, BY_NAME: BY_NAME, HIGH: HIGH, BY_STATE: BY_STATE, SI: SI, miles: miles, hash: hash };
  if (typeof window !== 'undefined') { window.HR = window.HR || {}; window.HR.CollegeData = D; }
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
})();
