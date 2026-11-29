import type { DxccHit } from "./types.ts";

type Entity = {
  id: number;
  name: string;
  continent: string;
  cq: number | null;
  itu: number | null;
  prefixes: string[];
};

const ENTITIES: Entity[] = [
  { id: 1, name: "Canada", continent: "NA", cq: 5, itu: 9, prefixes: ["VA", "VE", "VO", "VY", "CF", "CG", "CK", "CY", "XJ", "XK"] },
  { id: 3, name: "Afghanistan", continent: "AS", cq: 21, itu: 40, prefixes: ["T6", "YA"] },
  { id: 4, name: "Agalega & St. Brandon", continent: "AF", cq: 39, itu: 53, prefixes: ["3B6", "3B7"] },
  { id: 5, name: "Aland Islands", continent: "EU", cq: 15, itu: 18, prefixes: ["OH0"] },
  { id: 6, name: "Alaska", continent: "NA", cq: 1, itu: 1, prefixes: ["AL", "KL", "NL", "WL"] },
  { id: 7, name: "Albania", continent: "EU", cq: 15, itu: 28, prefixes: ["ZA"] },
  { id: 9, name: "American Samoa", continent: "OC", cq: 32, itu: 62, prefixes: ["AH8", "KH8", "NH8", "WH8"] },
  { id: 10, name: "Amsterdam & St. Paul", continent: "AF", cq: 39, itu: 68, prefixes: ["FT5Z", "FT8Z"] },
  { id: 11, name: "Andaman & Nicobar", continent: "AS", cq: 26, itu: 49, prefixes: ["VU4"] },
  { id: 12, name: "Anguilla", continent: "NA", cq: 8, itu: 11, prefixes: ["VP2E"] },
  { id: 13, name: "Antarctica", continent: "AN", cq: null, itu: null, prefixes: ["CE9", "FT", "KC4AAA", "RI1AN", "VK0", "AX0", "ZL5"] },
  { id: 14, name: "Armenia", continent: "AS", cq: 21, itu: 29, prefixes: ["EK"] },
  { id: 15, name: "Asiatic Russia", continent: "AS", cq: 18, itu: 31, prefixes: [] },
  { id: 16, name: "New Zealand Subantarctic", continent: "OC", cq: 32, itu: 60, prefixes: ["ZL9"] },
  { id: 17, name: "Aves Island", continent: "NA", cq: 8, itu: 11, prefixes: ["YV0", "YW0"] },
  { id: 18, name: "Azerbaijan", continent: "AS", cq: 21, itu: 29, prefixes: ["4J", "4K"] },
  { id: 20, name: "Baker & Howland", continent: "OC", cq: 31, itu: 61, prefixes: ["AH1", "KH1", "NH1", "WH1"] },
  { id: 21, name: "Balearic Islands", continent: "EU", cq: 14, itu: 37, prefixes: ["EA6", "EB6", "EC6", "ED6", "EE6", "EF6", "EG6", "EH6"] },
  { id: 22, name: "Palau", continent: "OC", cq: 27, itu: 64, prefixes: ["T8"] },
  { id: 24, name: "Bouvet", continent: "AF", cq: 38, itu: 67, prefixes: ["3Y"] },
  { id: 27, name: "Belarus", continent: "EU", cq: 16, itu: 29, prefixes: ["EU", "EV", "EW"] },
  { id: 29, name: "Canary Islands", continent: "AF", cq: 33, itu: 36, prefixes: ["EA8", "EB8", "EC8", "ED8", "EE8", "EF8", "EG8", "EH8"] },
  { id: 31, name: "Central Kiribati", continent: "OC", cq: 31, itu: 62, prefixes: ["T31"] },
  { id: 32, name: "Ceuta & Melilla", continent: "AF", cq: 33, itu: 37, prefixes: ["EA9", "EB9", "EC9", "ED9", "EE9", "EF9", "EG9", "EH9"] },
  { id: 33, name: "Chagos", continent: "AF", cq: 39, itu: 41, prefixes: ["VQ9"] },
  { id: 34, name: "Chatham Islands", continent: "OC", cq: 32, itu: 60, prefixes: ["ZL7"] },
  { id: 35, name: "Christmas Island", continent: "OC", cq: 29, itu: 54, prefixes: ["VK9X"] },
  { id: 36, name: "Clipperton", continent: "NA", cq: 7, itu: 10, prefixes: [] },
  { id: 37, name: "Cocos Island", continent: "NA", cq: 7, itu: 12, prefixes: ["TI9", "TE9"] },
  { id: 38, name: "Cocos (Keeling)", continent: "OC", cq: 29, itu: 54, prefixes: ["VK9C"] },
  { id: 40, name: "Crete", continent: "EU", cq: 20, itu: 28, prefixes: ["SV9", "J49"] },
  { id: 41, name: "Crozet", continent: "AF", cq: 39, itu: 68, prefixes: ["FT5W", "FT8W"] },
  { id: 43, name: "Desecheo", continent: "NA", cq: 8, itu: 11, prefixes: ["KP5", "NP5", "WP5"] },
  { id: 45, name: "Dodecanese", continent: "EU", cq: 20, itu: 28, prefixes: ["SV5", "J45"] },
  { id: 46, name: "East Malaysia", continent: "OC", cq: 28, itu: 54, prefixes: ["9M6", "9M8"] },
  { id: 47, name: "Easter Island", continent: "SA", cq: 12, itu: 14, prefixes: ["CE0Y", "CE0", "CA0", "CB0", "CC0", "CD0", "XQ0", "XR0"] },
  { id: 48, name: "Eastern Kiribati", continent: "OC", cq: 31, itu: 61, prefixes: ["T32"] },
  { id: 49, name: "Equatorial Guinea", continent: "AF", cq: 36, itu: 47, prefixes: ["3C"] },
  { id: 50, name: "Mexico", continent: "NA", cq: 6, itu: 10, prefixes: ["XE", "XA", "XB", "XC", "XF", "4A", "6D", "6E", "6F"] },
  { id: 51, name: "Eritrea", continent: "AF", cq: 37, itu: 48, prefixes: ["E3"] },
  { id: 52, name: "Estonia", continent: "EU", cq: 15, itu: 29, prefixes: ["ES"] },
  { id: 53, name: "Ethiopia", continent: "AF", cq: 37, itu: 48, prefixes: ["ET", "9E"] },
  { id: 54, name: "European Russia", continent: "EU", cq: 16, itu: 29, prefixes: [] },
  { id: 56, name: "Fernando de Noronha", continent: "SA", cq: 11, itu: 13, prefixes: ["PY0F", "PP0F", "PQ0F", "PR0F", "PS0F", "PT0F", "PU0F", "ZV0F", "ZW0F"] },
  { id: 60, name: "Bahamas", continent: "NA", cq: 8, itu: 11, prefixes: ["C6"] },
  { id: 61, name: "Franz Josef Land", continent: "EU", cq: 40, itu: 75, prefixes: ["RI1F"] },
  { id: 62, name: "Barbados", continent: "NA", cq: 8, itu: 11, prefixes: ["8P"] },
  { id: 63, name: "French Guiana", continent: "SA", cq: 9, itu: 12, prefixes: ["FY"] },
  { id: 64, name: "Bermuda", continent: "NA", cq: 5, itu: 11, prefixes: ["VP9"] },
  { id: 65, name: "British Virgin Islands", continent: "NA", cq: 8, itu: 11, prefixes: ["VP2V"] },
  { id: 66, name: "Belize", continent: "NA", cq: 7, itu: 11, prefixes: ["V3"] },
  { id: 69, name: "Cayman Islands", continent: "NA", cq: 8, itu: 11, prefixes: ["ZF"] },
  { id: 70, name: "Cuba", continent: "NA", cq: 8, itu: 11, prefixes: ["CO", "CM", "CL", "T4"] },
  { id: 71, name: "Galapagos", continent: "SA", cq: 10, itu: 12, prefixes: ["HC8", "HD8"] },
  { id: 72, name: "Dominican Republic", continent: "NA", cq: 8, itu: 11, prefixes: ["HI"] },
  { id: 74, name: "El Salvador", continent: "NA", cq: 7, itu: 11, prefixes: ["YS", "HU"] },
  { id: 75, name: "Georgia", continent: "AS", cq: 21, itu: 29, prefixes: ["4L"] },
  { id: 76, name: "Guatemala", continent: "NA", cq: 7, itu: 11, prefixes: ["TG", "TD"] },
  { id: 77, name: "Grenada", continent: "NA", cq: 8, itu: 11, prefixes: ["J3"] },
  { id: 78, name: "Haiti", continent: "NA", cq: 8, itu: 11, prefixes: ["HH", "4V"] },
  { id: 79, name: "Guadeloupe", continent: "NA", cq: 8, itu: 11, prefixes: ["FG"] },
  { id: 80, name: "Honduras", continent: "NA", cq: 7, itu: 11, prefixes: ["HR", "HQ"] },
  { id: 82, name: "Jamaica", continent: "NA", cq: 8, itu: 11, prefixes: ["6Y"] },
  { id: 84, name: "Martinique", continent: "NA", cq: 8, itu: 11, prefixes: ["FM"] },
  { id: 86, name: "Nicaragua", continent: "NA", cq: 7, itu: 11, prefixes: ["YN", "HT", "H6", "H7"] },
  { id: 88, name: "Panama", continent: "NA", cq: 7, itu: 11, prefixes: ["HP", "HO", "H3", "H8", "H9", "3E"] },
  { id: 89, name: "Turks & Caicos", continent: "NA", cq: 8, itu: 11, prefixes: ["VP5"] },
  { id: 90, name: "Trinidad & Tobago", continent: "SA", cq: 9, itu: 11, prefixes: ["9Y", "9Z"] },
  { id: 91, name: "Aruba", continent: "SA", cq: 9, itu: 11, prefixes: ["P4"] },
  { id: 94, name: "Antigua & Barbuda", continent: "NA", cq: 8, itu: 11, prefixes: ["V2"] },
  { id: 95, name: "Dominica", continent: "NA", cq: 8, itu: 11, prefixes: ["J7"] },
  { id: 96, name: "Montserrat", continent: "NA", cq: 8, itu: 11, prefixes: ["VP2M"] },
  { id: 97, name: "St. Lucia", continent: "NA", cq: 8, itu: 11, prefixes: ["J6"] },
  { id: 98, name: "St. Vincent", continent: "NA", cq: 8, itu: 11, prefixes: ["J8"] },
  { id: 99, name: "Glorioso", continent: "AF", cq: 39, itu: 53, prefixes: [] },
  { id: 100, name: "Argentina", continent: "SA", cq: 13, itu: 14, prefixes: ["LU", "AY", "AZ", "LO", "LP", "LQ", "LR", "LS", "LT", "LV", "LW"] },
  { id: 103, name: "Guam", continent: "OC", cq: 27, itu: 64, prefixes: ["AH2", "KH2", "NH2", "WH2"] },
  { id: 104, name: "Bolivia", continent: "SA", cq: 10, itu: 12, prefixes: ["CP"] },
  { id: 105, name: "Guantanamo Bay", continent: "NA", cq: 8, itu: 11, prefixes: [] },
  { id: 106, name: "Guernsey", continent: "EU", cq: 14, itu: 27, prefixes: ["GU", "GP", "2U", "MU", "MP"] },
  { id: 107, name: "Guinea", continent: "AF", cq: 35, itu: 46, prefixes: ["3X"] },
  { id: 108, name: "Brazil", continent: "SA", cq: 11, itu: 15, prefixes: ["PY", "PP", "PQ", "PR", "PS", "PT", "PU", "PV", "PW", "PX", "ZV", "ZW", "ZX", "ZY", "ZZ"] },
  { id: 109, name: "Guinea-Bissau", continent: "AF", cq: 35, itu: 46, prefixes: ["J5"] },
  { id: 110, name: "Hawaii", continent: "OC", cq: 31, itu: 61, prefixes: ["AH6", "AH7", "KH6", "KH7", "NH6", "NH7", "WH6", "WH7"] },
  { id: 111, name: "Heard Island", continent: "AF", cq: 39, itu: 68, prefixes: ["VK0H"] },
  { id: 112, name: "Chile", continent: "SA", cq: 12, itu: 14, prefixes: ["CE", "CA", "CB", "CC", "CD", "XQ", "XR"] },
  { id: 114, name: "Isle of Man", continent: "EU", cq: 14, itu: 27, prefixes: ["GD", "GT", "2D", "MD", "MT"] },
  { id: 116, name: "Colombia", continent: "SA", cq: 9, itu: 12, prefixes: ["HK", "HJ", "5J", "5K"] },
  { id: 117, name: "ITU HQ", continent: "EU", cq: 14, itu: 27, prefixes: ["4U1ITU"] },
  { id: 118, name: "Jan Mayen", continent: "EU", cq: 40, itu: 18, prefixes: ["JX"] },
  { id: 120, name: "Ecuador", continent: "SA", cq: 10, itu: 12, prefixes: ["HC", "HD"] },
  { id: 122, name: "Jersey", continent: "EU", cq: 14, itu: 27, prefixes: ["GJ", "GH", "2J", "MJ", "MH"] },
  { id: 123, name: "Johnston Island", continent: "OC", cq: 31, itu: 61, prefixes: ["AH3", "KH3", "NH3", "WH3"] },
  { id: 124, name: "Juan de Nova & Europa", continent: "AF", cq: 39, itu: 53, prefixes: [] },
  { id: 125, name: "Juan Fernandez", continent: "SA", cq: 12, itu: 14, prefixes: ["CE0Z", "CE0I"] },
  { id: 126, name: "Kaliningrad", continent: "EU", cq: 15, itu: 29, prefixes: [] },
  { id: 129, name: "Guyana", continent: "SA", cq: 9, itu: 12, prefixes: ["8R"] },
  { id: 130, name: "Kazakhstan", continent: "AS", cq: 17, itu: 30, prefixes: ["UN", "UO", "UP", "UQ"] },
  { id: 131, name: "Kerguelen", continent: "AF", cq: 39, itu: 68, prefixes: ["FT5X", "FT8X"] },
  { id: 132, name: "Paraguay", continent: "SA", cq: 11, itu: 14, prefixes: ["ZP"] },
  { id: 133, name: "Kermadec", continent: "OC", cq: 32, itu: 60, prefixes: ["ZL8"] },
  { id: 135, name: "Kyrgyzstan", continent: "AS", cq: 17, itu: 30, prefixes: ["EX"] },
  { id: 136, name: "Peru", continent: "SA", cq: 10, itu: 12, prefixes: ["OA", "OB", "OC", "4T"] },
  { id: 137, name: "South Korea", continent: "AS", cq: 25, itu: 44, prefixes: ["HL", "DS", "6K", "6L", "6M", "6N", "D7", "D8", "D9"] },
  { id: 138, name: "Kure Island", continent: "OC", cq: 31, itu: 61, prefixes: ["AH7K", "KH7K", "NH7K", "WH7K"] },
  { id: 140, name: "Suriname", continent: "SA", cq: 9, itu: 12, prefixes: ["PZ"] },
  { id: 141, name: "Falkland Islands", continent: "SA", cq: 13, itu: 16, prefixes: ["VP8"] },
  { id: 142, name: "Lakshadweep", continent: "AS", cq: 22, itu: 41, prefixes: ["VU7"] },
  { id: 143, name: "Laos", continent: "AS", cq: 26, itu: 49, prefixes: ["XW"] },
  { id: 144, name: "Uruguay", continent: "SA", cq: 13, itu: 14, prefixes: ["CX", "CV", "CW"] },
  { id: 145, name: "Latvia", continent: "EU", cq: 15, itu: 29, prefixes: ["YL"] },
  { id: 146, name: "Lithuania", continent: "EU", cq: 15, itu: 29, prefixes: ["LY"] },
  { id: 147, name: "Lord Howe", continent: "OC", cq: 30, itu: 60, prefixes: ["VK9L"] },
  { id: 148, name: "Venezuela", continent: "SA", cq: 9, itu: 12, prefixes: ["YV", "YW", "YX", "YY", "4M"] },
  { id: 149, name: "Azores", continent: "EU", cq: 14, itu: 36, prefixes: ["CU", "CT8", "CS8", "CR1", "CR2"] },
  { id: 150, name: "Australia", continent: "OC", cq: 30, itu: 59, prefixes: ["VK", "AX", "VI", "VL"] },
  { id: 152, name: "Macao", continent: "AS", cq: 24, itu: 44, prefixes: ["XX9"] },
  { id: 153, name: "Macquarie Island", continent: "OC", cq: 30, itu: 60, prefixes: ["VK0M"] },
  { id: 157, name: "Nauru", continent: "OC", cq: 31, itu: 65, prefixes: ["C2"] },
  { id: 158, name: "Vanuatu", continent: "OC", cq: 32, itu: 56, prefixes: ["YJ"] },
  { id: 159, name: "Maldives", continent: "AS", cq: 22, itu: 41, prefixes: ["8Q"] },
  { id: 160, name: "Tonga", continent: "OC", cq: 32, itu: 62, prefixes: ["A3"] },
  { id: 161, name: "Malpelo", continent: "SA", cq: 9, itu: 12, prefixes: ["HK0M", "HJ0M"] },
  { id: 162, name: "New Caledonia", continent: "OC", cq: 32, itu: 56, prefixes: ["FK"] },
  { id: 163, name: "Papua New Guinea", continent: "OC", cq: 28, itu: 51, prefixes: ["P2"] },
  { id: 165, name: "Mauritius", continent: "AF", cq: 39, itu: 53, prefixes: ["3B8"] },
  { id: 166, name: "Mariana Islands", continent: "OC", cq: 27, itu: 64, prefixes: ["AH0", "KH0", "NH0", "WH0"] },
  { id: 167, name: "Market Reef", continent: "EU", cq: 15, itu: 18, prefixes: ["OJ0"] },
  { id: 168, name: "Marshall Islands", continent: "OC", cq: 31, itu: 65, prefixes: ["V7"] },
  { id: 169, name: "Mayotte", continent: "AF", cq: 39, itu: 53, prefixes: ["FH"] },
  { id: 170, name: "New Zealand", continent: "OC", cq: 32, itu: 60, prefixes: ["ZL", "ZM"] },
  { id: 171, name: "Mellish Reef", continent: "OC", cq: 30, itu: 56, prefixes: ["VK9M"] },
  { id: 172, name: "Pitcairn", continent: "OC", cq: 32, itu: 63, prefixes: ["VP6"] },
  { id: 173, name: "Micronesia", continent: "OC", cq: 27, itu: 65, prefixes: ["V6"] },
  { id: 174, name: "Midway Island", continent: "OC", cq: 31, itu: 61, prefixes: ["AH4", "KH4", "NH4", "WH4"] },
  { id: 175, name: "French Polynesia", continent: "OC", cq: 32, itu: 63, prefixes: ["FO"] },
  { id: 176, name: "Fiji", continent: "OC", cq: 32, itu: 56, prefixes: ["3D2"] },
  { id: 177, name: "Minami Torishima", continent: "OC", cq: 27, itu: 90, prefixes: ["JD1M"] },
  { id: 179, name: "Moldova", continent: "EU", cq: 16, itu: 29, prefixes: ["ER"] },
  { id: 180, name: "Mount Athos", continent: "EU", cq: 20, itu: 28, prefixes: [] },
  { id: 181, name: "Mozambique", continent: "AF", cq: 37, itu: 53, prefixes: ["C8", "C9"] },
  { id: 182, name: "Navassa", continent: "NA", cq: 8, itu: 11, prefixes: ["KP1", "NP1", "WP1"] },
  { id: 185, name: "Solomon Islands", continent: "OC", cq: 28, itu: 51, prefixes: ["H4"] },
  { id: 187, name: "Niger", continent: "AF", cq: 35, itu: 46, prefixes: ["5U"] },
  { id: 188, name: "Niue", continent: "OC", cq: 32, itu: 62, prefixes: ["E6", "ZK2"] },
  { id: 189, name: "Norfolk Island", continent: "OC", cq: 32, itu: 60, prefixes: ["VK9N"] },
  { id: 190, name: "Samoa", continent: "OC", cq: 32, itu: 62, prefixes: ["5W"] },
  { id: 191, name: "North Cook Islands", continent: "OC", cq: 32, itu: 62, prefixes: [] },
  { id: 192, name: "Ogasawara", continent: "AS", cq: 27, itu: 45, prefixes: ["JD1"] },
  { id: 195, name: "Annobon", continent: "AF", cq: 36, itu: 47, prefixes: ["3C0"] },
  { id: 197, name: "Palmyra & Jarvis", continent: "OC", cq: 31, itu: 61, prefixes: ["AH5", "KH5", "NH5", "WH5"] },
  { id: 199, name: "Peter I Island", continent: "AN", cq: 12, itu: 72, prefixes: [] },
  { id: 201, name: "Prince Edward & Marion", continent: "AF", cq: 38, itu: 57, prefixes: ["ZS8"] },
  { id: 202, name: "Puerto Rico", continent: "NA", cq: 8, itu: 11, prefixes: ["KP3", "KP4", "NP3", "NP4", "WP3", "WP4"] },
  { id: 203, name: "Andorra", continent: "EU", cq: 14, itu: 27, prefixes: ["C3"] },
  { id: 204, name: "Revillagigedo", continent: "NA", cq: 6, itu: 10, prefixes: ["XF4", "XE4", "XA4"] },
  { id: 205, name: "Ascension", continent: "AF", cq: 36, itu: 66, prefixes: ["ZD8"] },
  { id: 206, name: "Austria", continent: "EU", cq: 15, itu: 28, prefixes: ["OE"] },
  { id: 207, name: "Rodriguez", continent: "AF", cq: 39, itu: 53, prefixes: ["3B9"] },
  { id: 209, name: "Belgium", continent: "EU", cq: 14, itu: 27, prefixes: ["ON", "OO", "OP", "OQ", "OR", "OS", "OT"] },
  { id: 211, name: "Sable Island", continent: "NA", cq: 5, itu: 9, prefixes: ["CY0"] },
  { id: 212, name: "Bulgaria", continent: "EU", cq: 20, itu: 28, prefixes: ["LZ"] },
  { id: 213, name: "St. Martin", continent: "NA", cq: 8, itu: 11, prefixes: ["FS"] },
  { id: 214, name: "Corsica", continent: "EU", cq: 15, itu: 28, prefixes: ["TK"] },
  { id: 215, name: "Cyprus", continent: "AS", cq: 20, itu: 39, prefixes: ["5B", "C4", "H2", "P3"] },
  { id: 216, name: "San Andres", continent: "NA", cq: 7, itu: 11, prefixes: ["HK0", "HJ0", "5J0", "5K0"] },
  { id: 217, name: "San Felix", continent: "SA", cq: 12, itu: 14, prefixes: ["CE0X"] },
  { id: 219, name: "Sao Tome & Principe", continent: "AF", cq: 36, itu: 47, prefixes: ["S9"] },
  { id: 221, name: "Denmark", continent: "EU", cq: 14, itu: 18, prefixes: ["OZ", "OU", "OV", "5P", "5Q"] },
  { id: 222, name: "Faroe Islands", continent: "EU", cq: 14, itu: 18, prefixes: ["OY", "OW"] },
  { id: 223, name: "England", continent: "EU", cq: 14, itu: 27, prefixes: ["G", "M", "2E", "2O"] },
  { id: 224, name: "Finland", continent: "EU", cq: 15, itu: 18, prefixes: ["OH", "OF", "OG", "OI", "OJ"] },
  { id: 225, name: "Sardinia", continent: "EU", cq: 15, itu: 28, prefixes: ["IS", "IM0"] },
  { id: 227, name: "France", continent: "EU", cq: 14, itu: 27, prefixes: ["F", "TM", "TP", "TQ"] },
  { id: 230, name: "Germany", continent: "EU", cq: 14, itu: 28, prefixes: ["DA", "DB", "DC", "DD", "DF", "DG", "DH", "DI", "DJ", "DK", "DL", "DM", "DN", "DO", "DP", "DQ", "DR", "Y2", "Y3", "Y4", "Y5", "Y6", "Y7", "Y8", "Y9"] },
  { id: 232, name: "Somalia", continent: "AF", cq: 37, itu: 48, prefixes: ["T5", "6O"] },
  { id: 233, name: "Gibraltar", continent: "EU", cq: 14, itu: 37, prefixes: ["ZB", "ZG"] },
  { id: 234, name: "South Cook Islands", continent: "OC", cq: 32, itu: 62, prefixes: ["E5"] },
  { id: 235, name: "South Georgia", continent: "SA", cq: 13, itu: 73, prefixes: [] },
  { id: 236, name: "Greece", continent: "EU", cq: 20, itu: 28, prefixes: ["SV", "SW", "SX", "SY", "SZ", "J4"] },
  { id: 237, name: "Greenland", continent: "NA", cq: 40, itu: 5, prefixes: ["OX", "XP"] },
  { id: 238, name: "South Orkney", continent: "SA", cq: 13, itu: 73, prefixes: [] },
  { id: 239, name: "Hungary", continent: "EU", cq: 15, itu: 28, prefixes: ["HA", "HG"] },
  { id: 240, name: "South Sandwich", continent: "SA", cq: 13, itu: 73, prefixes: [] },
  { id: 241, name: "South Shetland", continent: "SA", cq: 13, itu: 73, prefixes: [] },
  { id: 242, name: "Iceland", continent: "EU", cq: 40, itu: 17, prefixes: ["TF"] },
  { id: 245, name: "Ireland", continent: "EU", cq: 14, itu: 27, prefixes: ["EI", "EJ"] },
  { id: 246, name: "Sovereign Military Order of Malta", continent: "EU", cq: 15, itu: 28, prefixes: ["1A"] },
  { id: 247, name: "Spratly Islands", continent: "AS", cq: 26, itu: 50, prefixes: ["9M0", "1S"] },
  { id: 248, name: "Italy", continent: "EU", cq: 15, itu: 28, prefixes: ["I"] },
  { id: 249, name: "St. Kitts & Nevis", continent: "NA", cq: 8, itu: 11, prefixes: ["V4"] },
  { id: 250, name: "St. Helena", continent: "AF", cq: 36, itu: 66, prefixes: ["ZD7"] },
  { id: 251, name: "Liechtenstein", continent: "EU", cq: 14, itu: 28, prefixes: ["HB0", "HE0"] },
  { id: 252, name: "St. Paul Island", continent: "NA", cq: 5, itu: 9, prefixes: ["CY9"] },
  { id: 253, name: "St. Peter & St. Paul Rocks", continent: "SA", cq: 11, itu: 13, prefixes: ["PY0S", "PP0S"] },
  { id: 254, name: "Luxembourg", continent: "EU", cq: 14, itu: 27, prefixes: ["LX"] },
  { id: 256, name: "Madeira", continent: "AF", cq: 33, itu: 36, prefixes: ["CT3", "CT9", "CS3", "CR3", "CQ3"] },
  { id: 257, name: "Malta", continent: "EU", cq: 15, itu: 28, prefixes: ["9H"] },
  { id: 259, name: "Svalbard", continent: "EU", cq: 40, itu: 18, prefixes: ["JW"] },
  { id: 260, name: "Monaco", continent: "EU", cq: 14, itu: 27, prefixes: ["3A"] },
  { id: 262, name: "Tajikistan", continent: "AS", cq: 17, itu: 30, prefixes: ["EY"] },
  { id: 263, name: "Netherlands", continent: "EU", cq: 14, itu: 27, prefixes: ["PA", "PB", "PC", "PD", "PE", "PF", "PG", "PH", "PI"] },
  { id: 265, name: "Northern Ireland", continent: "EU", cq: 14, itu: 27, prefixes: ["GI", "GN", "2I", "MI", "MN"] },
  { id: 266, name: "Norway", continent: "EU", cq: 14, itu: 18, prefixes: ["LA", "LB", "LC", "LN"] },
  { id: 269, name: "Poland", continent: "EU", cq: 15, itu: 28, prefixes: ["SP", "SQ", "SN", "SO", "3Z", "HF"] },
  { id: 270, name: "Tokelau", continent: "OC", cq: 31, itu: 62, prefixes: ["ZK3"] },
  { id: 272, name: "Portugal", continent: "EU", cq: 14, itu: 37, prefixes: ["CT", "CQ", "CS", "CR"] },
  { id: 273, name: "Trindade & Martin Vaz", continent: "SA", cq: 11, itu: 15, prefixes: ["PY0T", "PP0T"] },
  { id: 274, name: "Tristan da Cunha", continent: "AF", cq: 38, itu: 66, prefixes: ["ZD9"] },
  { id: 275, name: "Romania", continent: "EU", cq: 20, itu: 28, prefixes: ["YO", "YP", "YQ", "YR"] },
  { id: 276, name: "Tromelin", continent: "AF", cq: 39, itu: 53, prefixes: [] },
  { id: 277, name: "St. Pierre & Miquelon", continent: "NA", cq: 5, itu: 9, prefixes: ["FP"] },
  { id: 278, name: "San Marino", continent: "EU", cq: 15, itu: 28, prefixes: ["T7"] },
  { id: 279, name: "Scotland", continent: "EU", cq: 14, itu: 27, prefixes: ["GM", "GS", "MM", "MS", "MA", "2M", "2A"] },
  { id: 280, name: "Turkmenistan", continent: "AS", cq: 17, itu: 30, prefixes: ["EZ"] },
  { id: 281, name: "Spain", continent: "EU", cq: 14, itu: 37, prefixes: ["EA", "EB", "EC", "ED", "EE", "EF", "EG", "EH", "AM", "AN", "AO"] },
  { id: 282, name: "Tuvalu", continent: "OC", cq: 31, itu: 65, prefixes: ["T2"] },
  { id: 283, name: "UK Sovereign Bases on Cyprus", continent: "AS", cq: 20, itu: 39, prefixes: ["ZC4"] },
  { id: 284, name: "Sweden", continent: "EU", cq: 14, itu: 18, prefixes: ["SM", "SA", "SB", "SC", "SD", "SE", "SF", "SG", "SH", "SI", "SJ", "SK", "SL", "7S", "8S"] },
  { id: 285, name: "US Virgin Islands", continent: "NA", cq: 8, itu: 11, prefixes: ["KP2", "NP2", "WP2"] },
  { id: 286, name: "Uganda", continent: "AF", cq: 37, itu: 48, prefixes: ["5X"] },
  { id: 287, name: "Switzerland", continent: "EU", cq: 14, itu: 28, prefixes: ["HB", "HE"] },
  { id: 288, name: "Ukraine", continent: "EU", cq: 16, itu: 29, prefixes: ["UR", "US", "UT", "UU", "UV", "UW", "UX", "UY", "UZ", "EM", "EN", "EO", "U5"] },
  { id: 289, name: "United Nations HQ", continent: "NA", cq: 5, itu: 8, prefixes: ["4U1UN"] },
  { id: 291, name: "United States", continent: "NA", cq: 5, itu: 8, prefixes: ["K", "N", "W", "AA", "AB", "AC", "AD", "AE", "AF", "AG", "AI", "AJ", "AK"] },
  { id: 292, name: "Uzbekistan", continent: "AS", cq: 17, itu: 30, prefixes: ["UJ", "UK", "UL", "UM"] },
  { id: 293, name: "Vietnam", continent: "AS", cq: 26, itu: 49, prefixes: ["3W", "XV"] },
  { id: 294, name: "Wales", continent: "EU", cq: 14, itu: 27, prefixes: ["GW", "GC", "MW", "MC", "2W"] },
  { id: 295, name: "Vatican", continent: "EU", cq: 15, itu: 28, prefixes: ["HV"] },
  { id: 296, name: "Serbia", continent: "EU", cq: 15, itu: 28, prefixes: ["YT", "YU", "YZ"] },
  { id: 297, name: "Wake Island", continent: "OC", cq: 31, itu: 65, prefixes: ["AH9", "KH9", "NH9", "WH9"] },
  { id: 298, name: "Wallis & Futuna", continent: "OC", cq: 32, itu: 62, prefixes: ["FW"] },
  { id: 299, name: "West Malaysia", continent: "AS", cq: 28, itu: 54, prefixes: ["9M2", "9M4", "9M"] },
  { id: 301, name: "Western Kiribati", continent: "OC", cq: 31, itu: 65, prefixes: ["T30"] },
  { id: 302, name: "Western Sahara", continent: "AF", cq: 33, itu: 46, prefixes: ["S0"] },
  { id: 303, name: "Willis Island", continent: "OC", cq: 30, itu: 55, prefixes: ["VK9W"] },
  { id: 304, name: "Bahrain", continent: "AS", cq: 21, itu: 39, prefixes: ["A9"] },
  { id: 305, name: "Bangladesh", continent: "AS", cq: 22, itu: 41, prefixes: ["S2", "S3"] },
  { id: 306, name: "Bhutan", continent: "AS", cq: 22, itu: 41, prefixes: ["A5"] },
  { id: 308, name: "Costa Rica", continent: "NA", cq: 7, itu: 11, prefixes: ["TI", "TE"] },
  { id: 309, name: "Myanmar", continent: "AS", cq: 26, itu: 49, prefixes: ["XZ", "XY"] },
  { id: 312, name: "Cambodia", continent: "AS", cq: 26, itu: 49, prefixes: ["XU"] },
  { id: 315, name: "Sri Lanka", continent: "AS", cq: 22, itu: 41, prefixes: ["4S", "4P"] },
  { id: 318, name: "China", continent: "AS", cq: 24, itu: 44, prefixes: ["BA", "BD", "BG", "BH", "BI", "BJ", "BL", "BT", "BY", "BZ", "B0"] },
  { id: 321, name: "Hong Kong", continent: "AS", cq: 24, itu: 44, prefixes: ["VR"] },
  { id: 324, name: "India", continent: "AS", cq: 22, itu: 41, prefixes: ["VU", "VT", "AT", "8T"] },
  { id: 327, name: "Indonesia", continent: "OC", cq: 28, itu: 54, prefixes: ["YB", "YC", "YD", "YE", "YF", "YG", "YH", "PK", "PL", "PM", "PN", "7A", "8A"] },
  { id: 330, name: "Iran", continent: "AS", cq: 21, itu: 40, prefixes: ["EP", "EQ", "9B"] },
  { id: 333, name: "Iraq", continent: "AS", cq: 21, itu: 39, prefixes: ["YI", "HN"] },
  { id: 336, name: "Israel", continent: "AS", cq: 20, itu: 39, prefixes: ["4X", "4Z"] },
  { id: 339, name: "Japan", continent: "AS", cq: 25, itu: 45, prefixes: ["JA", "JE", "JF", "JG", "JH", "JI", "JJ", "JK", "JL", "JM", "JN", "JO", "JP", "JQ", "JR", "JS", "7J", "7K", "7L", "7M", "7N", "8J", "8K", "8L", "8M", "8N"] },
  { id: 342, name: "Jordan", continent: "AS", cq: 20, itu: 39, prefixes: ["JY"] },
  { id: 344, name: "North Korea", continent: "AS", cq: 25, itu: 44, prefixes: ["P5", "P6", "P7", "P8", "P9"] },
  { id: 345, name: "Brunei", continent: "OC", cq: 28, itu: 54, prefixes: ["V8"] },
  { id: 348, name: "Kuwait", continent: "AS", cq: 21, itu: 39, prefixes: ["9K"] },
  { id: 354, name: "Lebanon", continent: "AS", cq: 20, itu: 39, prefixes: ["OD"] },
  { id: 363, name: "Mongolia", continent: "AS", cq: 23, itu: 32, prefixes: ["JT", "JU"] },
  { id: 369, name: "Nepal", continent: "AS", cq: 22, itu: 42, prefixes: ["9N"] },
  { id: 370, name: "Oman", continent: "AS", cq: 21, itu: 39, prefixes: ["A4"] },
  { id: 372, name: "Pakistan", continent: "AS", cq: 21, itu: 41, prefixes: ["AP", "AQ", "6P"] },
  { id: 375, name: "Philippines", continent: "OC", cq: 27, itu: 50, prefixes: ["DU", "DV", "DW", "DX", "DY", "DZ", "4D", "4E", "4F", "4I"] },
  { id: 376, name: "Qatar", continent: "AS", cq: 21, itu: 39, prefixes: ["A7"] },
  { id: 378, name: "Saudi Arabia", continent: "AS", cq: 21, itu: 39, prefixes: ["HZ", "7Z", "8Z"] },
  { id: 379, name: "Seychelles", continent: "AF", cq: 39, itu: 53, prefixes: ["S7"] },
  { id: 381, name: "Singapore", continent: "AS", cq: 28, itu: 54, prefixes: ["9V", "S6"] },
  { id: 382, name: "Djibouti", continent: "AF", cq: 37, itu: 48, prefixes: ["J2"] },
  { id: 384, name: "Syria", continent: "AS", cq: 20, itu: 39, prefixes: ["YK", "6C"] },
  { id: 386, name: "Taiwan", continent: "AS", cq: 24, itu: 44, prefixes: ["BV", "BM", "BN", "BO", "BP", "BQ", "BU", "BW", "BX"] },
  { id: 387, name: "Thailand", continent: "AS", cq: 26, itu: 49, prefixes: ["HS", "E2"] },
  { id: 390, name: "Turkey", continent: "AS", cq: 20, itu: 39, prefixes: ["TA", "TB", "TC", "YM"] },
  { id: 391, name: "United Arab Emirates", continent: "AS", cq: 21, itu: 39, prefixes: ["A6"] },
  { id: 400, name: "Algeria", continent: "AF", cq: 33, itu: 37, prefixes: ["7X", "7T", "7V", "7W"] },
  { id: 401, name: "Angola", continent: "AF", cq: 36, itu: 52, prefixes: ["D2", "D3"] },
  { id: 402, name: "Botswana", continent: "AF", cq: 38, itu: 57, prefixes: ["A2", "8O"] },
  { id: 404, name: "Burundi", continent: "AF", cq: 36, itu: 52, prefixes: ["9U"] },
  { id: 406, name: "Cameroon", continent: "AF", cq: 36, itu: 47, prefixes: ["TJ"] },
  { id: 408, name: "Central African Republic", continent: "AF", cq: 36, itu: 47, prefixes: ["TL"] },
  { id: 409, name: "Cape Verde", continent: "AF", cq: 35, itu: 46, prefixes: ["D4"] },
  { id: 410, name: "Chad", continent: "AF", cq: 36, itu: 47, prefixes: ["TT"] },
  { id: 411, name: "Comoros", continent: "AF", cq: 39, itu: 53, prefixes: ["D6"] },
  { id: 412, name: "Republic of the Congo", continent: "AF", cq: 36, itu: 52, prefixes: ["TN"] },
  { id: 414, name: "DR Congo", continent: "AF", cq: 36, itu: 52, prefixes: ["9Q", "9O", "9R", "9S", "9T"] },
  { id: 416, name: "Benin", continent: "AF", cq: 35, itu: 46, prefixes: ["TY"] },
  { id: 420, name: "Gabon", continent: "AF", cq: 36, itu: 52, prefixes: ["TR"] },
  { id: 422, name: "The Gambia", continent: "AF", cq: 35, itu: 46, prefixes: ["C5"] },
  { id: 424, name: "Ghana", continent: "AF", cq: 35, itu: 46, prefixes: ["9G"] },
  { id: 428, name: "Cote d'Ivoire", continent: "AF", cq: 35, itu: 46, prefixes: ["TU"] },
  { id: 430, name: "Kenya", continent: "AF", cq: 37, itu: 48, prefixes: ["5Y", "5Z"] },
  { id: 432, name: "Lesotho", continent: "AF", cq: 38, itu: 57, prefixes: ["7P"] },
  { id: 434, name: "Liberia", continent: "AF", cq: 35, itu: 46, prefixes: ["EL", "A8", "D5", "5L"] },
  { id: 436, name: "Libya", continent: "AF", cq: 34, itu: 38, prefixes: ["5A"] },
  { id: 438, name: "Madagascar", continent: "AF", cq: 39, itu: 53, prefixes: ["5R", "5S", "6X"] },
  { id: 440, name: "Malawi", continent: "AF", cq: 37, itu: 53, prefixes: ["7Q"] },
  { id: 442, name: "Mali", continent: "AF", cq: 35, itu: 46, prefixes: ["TZ"] },
  { id: 444, name: "Mauritania", continent: "AF", cq: 35, itu: 46, prefixes: ["5T"] },
  { id: 446, name: "Morocco", continent: "AF", cq: 33, itu: 37, prefixes: ["CN"] },
  { id: 450, name: "Nigeria", continent: "AF", cq: 35, itu: 46, prefixes: ["5N", "5O"] },
  { id: 452, name: "Zimbabwe", continent: "AF", cq: 38, itu: 53, prefixes: ["Z2"] },
  { id: 453, name: "Reunion", continent: "AF", cq: 39, itu: 53, prefixes: ["FR"] },
  { id: 454, name: "Rwanda", continent: "AF", cq: 36, itu: 52, prefixes: ["9X"] },
  { id: 456, name: "Senegal", continent: "AF", cq: 35, itu: 46, prefixes: ["6W", "6V"] },
  { id: 458, name: "Sierra Leone", continent: "AF", cq: 35, itu: 46, prefixes: ["9L"] },
  { id: 460, name: "Rotuma", continent: "OC", cq: 32, itu: 56, prefixes: [] },
  { id: 462, name: "South Africa", continent: "AF", cq: 38, itu: 57, prefixes: ["ZS", "ZR", "ZT", "ZU"] },
  { id: 464, name: "Namibia", continent: "AF", cq: 38, itu: 57, prefixes: ["V5"] },
  { id: 466, name: "Sudan", continent: "AF", cq: 34, itu: 48, prefixes: ["ST", "6T", "6U"] },
  { id: 468, name: "Eswatini", continent: "AF", cq: 38, itu: 57, prefixes: ["3DA"] },
  { id: 470, name: "Tanzania", continent: "AF", cq: 37, itu: 53, prefixes: ["5H", "5I"] },
  { id: 474, name: "Tunisia", continent: "AF", cq: 33, itu: 37, prefixes: ["3V", "TS"] },
  { id: 478, name: "Egypt", continent: "AF", cq: 34, itu: 38, prefixes: ["SU", "6A", "6B"] },
  { id: 480, name: "Burkina Faso", continent: "AF", cq: 35, itu: 46, prefixes: ["XT"] },
  { id: 482, name: "Zambia", continent: "AF", cq: 36, itu: 53, prefixes: ["9J", "9I"] },
  { id: 483, name: "Togo", continent: "AF", cq: 35, itu: 46, prefixes: ["5V"] },
  { id: 489, name: "Conway Reef", continent: "OC", cq: 32, itu: 56, prefixes: [] },
  { id: 490, name: "Banaba", continent: "OC", cq: 31, itu: 65, prefixes: ["T33"] },
  { id: 492, name: "Yemen", continent: "AS", cq: 21, itu: 39, prefixes: ["7O"] },
  { id: 497, name: "Croatia", continent: "EU", cq: 15, itu: 28, prefixes: ["9A"] },
  { id: 499, name: "Slovenia", continent: "EU", cq: 15, itu: 28, prefixes: ["S5"] },
  { id: 501, name: "Bosnia-Herzegovina", continent: "EU", cq: 15, itu: 28, prefixes: ["E7", "T9"] },
  { id: 502, name: "North Macedonia", continent: "EU", cq: 15, itu: 28, prefixes: ["Z3"] },
  { id: 503, name: "Czech Republic", continent: "EU", cq: 15, itu: 28, prefixes: ["OK", "OL"] },
  { id: 504, name: "Slovakia", continent: "EU", cq: 15, itu: 28, prefixes: ["OM"] },
  { id: 505, name: "Pratas", continent: "AS", cq: 24, itu: 44, prefixes: ["BV9P"] },
  { id: 506, name: "Scarborough Reef", continent: "AS", cq: 27, itu: 50, prefixes: ["BS7H", "BS7"] },
  { id: 507, name: "Temotu", continent: "OC", cq: 28, itu: 51, prefixes: ["H40"] },
  { id: 508, name: "Austral Islands", continent: "OC", cq: 32, itu: 63, prefixes: [] },
  { id: 509, name: "Marquesas", continent: "OC", cq: 31, itu: 63, prefixes: [] },
  { id: 510, name: "Palestine", continent: "AS", cq: 20, itu: 39, prefixes: ["E4"] },
  { id: 511, name: "Timor-Leste", continent: "OC", cq: 28, itu: 54, prefixes: ["4W"] },
  { id: 512, name: "Chesterfield Islands", continent: "OC", cq: 32, itu: 56, prefixes: [] },
  { id: 513, name: "Ducie Island", continent: "OC", cq: 32, itu: 63, prefixes: ["VP6D"] },
  { id: 514, name: "Montenegro", continent: "EU", cq: 15, itu: 28, prefixes: ["4O"] },
  { id: 515, name: "Swains Island", continent: "OC", cq: 32, itu: 62, prefixes: ["KH8S", "WH8S"] },
  { id: 516, name: "St. Barthelemy", continent: "NA", cq: 8, itu: 11, prefixes: ["FJ"] },
  { id: 517, name: "Curacao", continent: "SA", cq: 9, itu: 11, prefixes: ["PJ2"] },
  { id: 518, name: "Sint Maarten", continent: "NA", cq: 8, itu: 11, prefixes: ["PJ7", "PJ0"] },
  { id: 519, name: "Saba & St. Eustatius", continent: "NA", cq: 8, itu: 11, prefixes: ["PJ5", "PJ6"] },
  { id: 520, name: "Bonaire", continent: "SA", cq: 9, itu: 11, prefixes: ["PJ4"] },
  { id: 521, name: "South Sudan", continent: "AF", cq: 34, itu: 48, prefixes: ["Z8"] },
  { id: 522, name: "Kosovo", continent: "EU", cq: 15, itu: 28, prefixes: ["Z6"] },
];

const SLASH_RULES: { base: string; mod: string; id: number }[] = [
  { base: "VP8", mod: "G", id: 235 },
  { base: "VP8", mod: "O", id: 238 },
  { base: "VP8", mod: "S", id: 240 },
  { base: "VP8", mod: "H", id: 241 },
  { base: "3D2", mod: "C", id: 489 },
  { base: "3D2", mod: "R", id: 460 },
  { base: "FO", mod: "C", id: 36 },
  { base: "FO", mod: "A", id: 508 },
  { base: "FO", mod: "M", id: 509 },
  { base: "FK", mod: "C", id: 512 },
  { base: "FR", mod: "G", id: 99 },
  { base: "FR", mod: "J", id: 124 },
  { base: "FR", mod: "E", id: 124 },
  { base: "FR", mod: "T", id: 276 },
  { base: "JD1", mod: "M", id: 177 },
  { base: "3Y", mod: "P", id: 199 },
  { base: "3Y", mod: "B", id: 24 },
  { base: "SV", mod: "A", id: 180 },
  { base: "KH8", mod: "S", id: 515 },
  { base: "VP6", mod: "D", id: 513 },
  { base: "E5", mod: "N", id: 191 },
];

const MODIFIERS = new Set(["MM", "AM", "QRP", "P", "M", "A", "B", "LH", "PM", "AE", "ALT"]);

const US_ZONES: Record<string, { cq: number; itu: number }> = {
  "1": { cq: 5, itu: 8 },
  "2": { cq: 5, itu: 8 },
  "3": { cq: 5, itu: 8 },
  "4": { cq: 5, itu: 8 },
  "5": { cq: 4, itu: 7 },
  "6": { cq: 3, itu: 6 },
  "7": { cq: 3, itu: 6 },
  "8": { cq: 4, itu: 8 },
  "9": { cq: 4, itu: 8 },
  "0": { cq: 4, itu: 7 },
};

const ENTITY_BY_ID = new Map(ENTITIES.map((entity) => [entity.id, entity]));

const PREFIX_INDEX = ENTITIES.flatMap((entity) => entity.prefixes.map((prefix) => ({ prefix, id: entity.id }))).sort(
  (a, b) => b.prefix.length - a.prefix.length || a.prefix.localeCompare(b.prefix),
);

function matchPrefix(token: string): { id: number; prefix: string } | null {
  for (const item of PREFIX_INDEX) {
    if (token.startsWith(item.prefix)) return item;
  }
  return null;
}

function russiaEntity(token: string): number | null {
  if (!/^(?:R[A-Z]{0,2}|U[A-Z]?)\d/.test(token)) return null;
  const digit = token.match(/\d/)?.[0];
  if (!digit) return null;
  if (digit === "2") return 126;
  if (digit === "0" || digit === "8" || digit === "9") return 15;
  return 54;
}

function canadaZones(token: string): { cq: number; itu: number } | null {
  if (token.startsWith("VY1") || token.startsWith("VE8") || token.startsWith("VY0")) return { cq: 1, itu: 3 };
  if (token.startsWith("VO2")) return { cq: 2, itu: 9 };
  if (token.startsWith("VE3")) return { cq: 4, itu: 4 };
  if (token.startsWith("VE4") || token.startsWith("VE5")) return { cq: 4, itu: 3 };
  if (token.startsWith("VE6")) return { cq: 4, itu: 2 };
  if (token.startsWith("VE7")) return { cq: 3, itu: 2 };
  if (token.startsWith("VE1") || token.startsWith("VE9") || token.startsWith("VY2") || token.startsWith("VO1")) {
    return { cq: 5, itu: 9 };
  }
  if (token.startsWith("VE2")) return { cq: 5, itu: 4 };
  return null;
}

function australiaZones(token: string): { cq: number; itu: number } | null {
  const digit = token.match(/\d/)?.[0];
  if (digit === "6") return { cq: 29, itu: 58 };
  if (digit === "4" || digit === "8") return { cq: 30, itu: 55 };
  if (digit) return { cq: 30, itu: 59 };
  return null;
}

function zonesFor(entity: Entity, token: string, parts: string[]): { cq: number | null; itu: number | null } {
  if (entity.id === 291) {
    const area = parts.find((part) => /^\d$/.test(part)) ?? token.match(/\d/)?.[0];
    if (area && US_ZONES[area]) return US_ZONES[area];
  }
  if (entity.id === 1) return canadaZones(token) ?? { cq: entity.cq, itu: entity.itu };
  if (entity.id === 150) return australiaZones(token) ?? { cq: entity.cq, itu: entity.itu };
  return { cq: entity.cq, itu: entity.itu };
}

function toHit(id: number, token: string, parts: string[], prefix: string): DxccHit | null {
  const entity = ENTITY_BY_ID.get(id);
  if (!entity) return null;
  const zones = zonesFor(entity, token, parts);
  return {
    id: entity.id,
    name: entity.name,
    continent: entity.continent,
    cq: zones.cq,
    itu: zones.itu,
    prefix,
  };
}

export function allEntities(): readonly Entity[] {
  return ENTITIES;
}

export function entityById(id: number): Entity | undefined {
  return ENTITY_BY_ID.get(id);
}

export function entityByName(name: string): Entity | undefined {
  const target = name.trim().toLowerCase();
  return ENTITIES.find((entity) => entity.name.toLowerCase() === target);
}

export function operatorCall(call: string): string {
  const parts = call.toUpperCase().trim().split("/").filter(Boolean);
  const full = parts.filter((part) => /\d/.test(part) && /[A-Z]$/.test(part) && part.length >= 3);
  if (full.length === 0) return parts[0] ?? "";
  return full.sort((a, b) => b.length - a.length)[0] ?? "";
}

function prefixTokens(parts: string[]): string[] {
  if (parts.length < 2) return parts;
  const meaningful = parts.filter((part) => !MODIFIERS.has(part) && !/^\d$/.test(part));
  return meaningful.length > 0 ? meaningful : parts;
}

export function lookupCall(raw: string): DxccHit | null {
  const call = raw.toUpperCase().trim().replace(/\s+/g, "");
  if (!call) return null;
  const parts = call.split("/").filter(Boolean);

  for (const rule of SLASH_RULES) {
    if (parts.length >= 2 && parts.some((part) => part.startsWith(rule.base)) && parts.some((part) => part === rule.mod)) {
      return toHit(rule.id, rule.base, parts, `${rule.base}/${rule.mod}`);
    }
  }

  if (parts.some((part) => part.startsWith("4U1UN"))) return toHit(289, "4U1UN", parts, "4U1UN");
  if (parts.some((part) => part.startsWith("4U1ITU"))) return toHit(117, "4U1ITU", parts, "4U1ITU");

  let best: { id: number; token: string; prefix: string; score: number; operator: boolean } | null = null;
  for (const token of prefixTokens(parts)) {
    if (/^KG4[A-Z]{2}$/.test(token)) {
      const candidate = { id: 105, token, prefix: "KG4", score: 5, operator: false };
      if (!best || candidate.score > best.score) best = candidate;
      continue;
    }
    const found = matchPrefix(token);
    if (!found) continue;
    const operator = /\d/.test(token) && /[A-Z]$/.test(token);
    const candidate = { id: found.id, token, prefix: found.prefix, score: found.prefix.length, operator };
    if (
      !best ||
      candidate.score > best.score ||
      (candidate.score === best.score && best.operator && !candidate.operator)
    ) {
      best = candidate;
    }
  }

  if (best) return toHit(best.id, best.token, parts, best.prefix);

  for (const token of prefixTokens(parts)) {
    const id = russiaEntity(token);
    if (id) return toHit(id, token, parts, token);
  }
  return null;
}

const FCC_ENTITIES = new Set([291, 6, 110, 9, 103, 166, 202, 285, 20, 123, 138, 174, 182, 197, 297, 43, 515, 105]);

export function isFccEntity(id: number): boolean {
  return FCC_ENTITIES.has(id);
}

export function callookTarget(call: string): string | null {
  const hit = lookupCall(call);
  if (!hit || (hit.id !== 291 && hit.id !== 6 && hit.id !== 110)) return null;
  const operator = operatorCall(call);
  const operatorHit = lookupCall(operator);
  if (!operatorHit || operatorHit.id !== hit.id) return null;
  return operator;
}
