/* Hardwood Rise — v45 recorded voices for the city's people (Shine: "make voices for the city characters, they should match how
   they look"). Every line the bank teller, the agency's receptionist and the four store clerks say is recorded (ElevenLabs, eleven_v4):
     bank      the teller (green suit, moustache)            "Henry - Charming Pro" (library voice: friendly, everyman, a young dad)
     agency    the receptionist (charcoal suit, bun)         "Bhee - Receptionist & Customer Service" (library voice)
     shoes     the Kick Vault kid (braids, orange cap)       "Young Jamal" (library voice: young, casual, light-hearted)
     jewelry   Aurelia's jeweller (blonde, pearls)            "Paula" (library voice: warm, refined)
     designer  the Maison Élan stylist (turtleneck, shades)   "Hardwood Rise - Maison Elan Stylist" (designed: an elegant, stylish gay
                                                               Black man in his thirties, smooth and lilting, with a knowing smirk)
     homes     the Skyline Estates realtor (red blazer)       "Kesa" (library voice: warm, expressive, a little sassy)
   One take per person, cut into one MP3 per line in voice/city/ (levelled per take to about -20.5 LUFS, mono 96 kbps). The lines that
   get interrupted ("Yo, welcome to Kick Va—") are the full line cut partway through the word.
   clips[id] = { place, text (as shown, {} removed), dur, t: [start, end, ...] one pair per word of the text, quip: said over a menu }.
   HR.CityVoice = { clips, id(place, text), quip(place, text), preload(place, ctx) }. The clips also sit in HR.Voice.clips (lazy), so
   HR.Voice plays them. A line with no recording (or no HR.Voice, or muted) keeps the old blips.
   Sources (takes, alignments, the cutting script): voice-src/city/. */
(function () {
  'use strict';
  var HR = (window.HR = window.HR || {});
  var CLIPS = {
    cv_sh1: { place: "shoes", text: "Yo! Welcome to Kick Vault!", dur: 2.12, t: [0.03,0.67,0.83,0.99,1.07,1.15,1.23,1.39,1.47,2.11] },
    cv_sh2: { place: "shoes", text: "Every pair on that wall is fresh. Looking for some kicks?", dur: 3.24, t: [0,0.233,0.313,0.473,0.513,0.553,0.633,0.713,0.793,0.953,1.033,1.193,1.353,1.913,2.153,2.393,2.433,2.473,2.553,2.633,2.713,3.233] },
    cv_sh3: { place: "shoes", text: "My guy! How are the new kicks treating you? The wall's been restocked.", dur: 4.12, t: [0.073,0.313,0.473,1.033,1.273,1.353,1.393,1.433,1.513,1.553,1.593,1.673,1.753,1.993,2.073,2.313,2.393,2.793,2.833,2.873,2.953,3.193,3.233,3.273,3.353,4.113] },
    cv_sh4: { place: "shoes", text: "Back again! Ready to grab some kicks this time?", dur: 2.49, t: [0,0.16,0.24,0.88,1.04,1.2,1.28,1.36,1.44,1.52,1.6,1.68,1.76,1.92,2,2.16,2.28,2.48] },
    cv_sh5: { place: "shoes", text: "Kids' sizes are in the back, little man.", dur: 1.86, t: [0.167,0.34,0.474,0.607,0.647,0.687,0.767,0.807,0.847,0.927,1.047,1.207,1.247,1.407,1.527,1.847] },
    cv_sh6: { place: "shoes", text: "WAIT. No way. You're the Chosen One?!", dur: 3.09, t: [0.076,0.516,0.716,0.876,1.036,1.516,1.756,1.916,1.996,2.076,2.236,2.556,2.716,3.076] },
    cv_sh7: { place: "shoes", text: "Forget the kids' section. The whole wall is yours. Pick some kicks.", dur: 3.86, t: [0.1,0.167,0.247,0.327,0.407,0.607,0.647,1.167,1.287,1.447,1.527,1.767,1.847,2.087,2.167,2.327,2.367,2.847,2.967,3.127,3.207,3.287,3.327,3.847] },
    cv_sh8: { place: "shoes", text: "Hold up, you're in the league? My bad, my bad!", dur: 3.04, t: [0.111,0.271,0.351,0.671,0.751,0.831,0.911,0.991,1.071,1.151,1.311,1.711,1.951,2.111,2.191,2.391,2.431,2.591,2.711,3.031] },
    cv_sh9: { place: "shoes", text: "Yo, welcome to Kick Vault!", dur: 1.86, t: [0.128,0.715,0.821,0.928,1.008,1.088,1.168,1.328,1.408,1.848] },
    cv_sh10: { place: "shoes", text: "NO WAY. The Chosen One? In MY store?!", dur: 3.54, t: [0.135,0.455,0.535,1.228,1.282,1.335,1.415,1.735,1.895,2.455,2.535,2.615,2.695,2.855,3.015,3.535] },
    cv_sh11: { place: "shoes", text: "Anything on the wall. Name it. Let's get you some kicks.", dur: 3.0, t: [0.074,0.394,0.474,0.554,0.594,0.634,0.714,1.234,1.274,1.434,1.514,1.861,1.887,1.994,2.074,2.154,2.194,2.234,2.314,2.394,2.474,2.994] },
    cv_sh12: { place: "shoes", text: "Fire pick!", dur: 1.17, t: [0.208,0.528,0.688,1.168], quip: 1 },
    cv_sh13: { place: "shoes", text: "Kids' sizes are in the back, little m—", dur: 1.62, t: [0.167,0.34,0.474,0.607,0.647,0.687,0.767,0.807,0.847,0.927,1.047,1.207,1.247,1.407,1.527,1.613] },
    cv_sh14: { place: "shoes", text: "Yo, welcome to Kick Va—", dur: 1.58, t: [0.128,0.715,0.821,0.928,1.008,1.088,1.168,1.328,1.408,1.574] },
    cv_ba1: { place: "bank", text: "Hello! Welcome to the bank!", dur: 2.01, t: [0.08,0.68,0.88,1.12,1.16,1.2,1.28,1.36,1.56,2] },
    cv_ba2: { place: "bank", text: "You must be that new basketball player I've been seeing around!", dur: 2.84, t: [0,0.073,0.153,0.313,0.353,0.393,0.473,0.633,0.713,0.793,0.873,1.353,1.513,1.673,1.753,1.833,1.913,2.073,2.153,2.233,2.313,2.833] },
    cv_ba3: { place: "bank", text: "We get a lot of those!", dur: 1.87, t: [0.622,0.702,0.742,0.782,0.942,1.022,1.102,1.182,1.222,1.262,1.342,1.862] },
    cv_ba4: { place: "bank", text: "Here to take out a loan?", dur: 1.12, t: [0,0.067,0.147,0.227,0.307,0.387,0.427,0.467,0.547,0.587,0.627,1.107] },
    cv_ba5: { place: "bank", text: "Welcome back! Don't worry about that loan. Payday takes care of it.", dur: 4.15, t: [0.238,0.302,0.462,0.902,1.102,1.262,1.315,1.422,1.502,1.742,1.822,1.902,1.982,2.542,2.662,2.942,3.102,3.262,3.342,3.422,3.502,3.582,3.662,4.142] },
    cv_ba6: { place: "bank", text: "Welcome back! Another loan, or just checking on that contract?", dur: 3.82, t: [0.054,0.294,0.454,1.094,1.254,1.414,1.574,1.841,1.947,2.054,2.134,2.294,2.454,2.614,2.654,2.694,2.774,2.934,3.214,3.814] },
    cv_ba7: { place: "bank", text: "Ah, my favourite customer! What can First Hardwood do for you today?", dur: 4.4, t: [0.148,0.468,0.548,0.868,0.908,1.268,1.348,2.228,2.308,2.388,2.468,2.548,2.668,2.788,2.868,3.188,3.268,3.348,3.428,3.508,3.588,3.668,3.828,4.388] },
    cv_ba8: { place: "bank", text: "Oh, I almost didn't see you there, little guy!", dur: 2.66, t: [0.333,0.693,0.773,0.853,0.933,1.173,1.253,1.493,1.573,1.653,1.693,1.733,1.813,2.013,2.053,2.213,2.293,2.613] },
    cv_ba9: { place: "bank", text: "Wait, no way… You're the Chosen One?!", dur: 3.79, t: [0.622,1.182,1.262,1.502,1.582,2.382,2.462,2.702,2.782,2.862,3.022,3.422,3.502,3.742] },
    cv_ba10: { place: "bank", text: "Sorry! Sorry. I am SO sorry. Welcome to the bank!", dur: 4.21, t: [0.355,0.801,0.961,1.361,1.441,1.521,1.681,1.841,1.921,2.161,2.321,3.121,3.281,3.441,3.521,3.601,3.628,3.668,3.681,4.201] },
    cv_ba11: { place: "bank", text: "Here to take out a loan? For you? Anything.", dur: 2.83, t: [0.109,0.149,0.181,0.221,0.301,0.461,0.501,0.541,0.621,0.661,0.701,1.261,1.341,1.421,1.501,2.061,2.341,2.821] },
    cv_ba12: { place: "bank", text: "Hold on. Is that… It IS. The Chosen One. In MY bank.", dur: 5.79, t: [0.18,0.22,0.34,0.66,0.86,0.94,1.02,1.9,1.98,2.06,2.22,2.7,3.18,3.26,3.42,3.82,3.98,4.22,4.62,4.7,4.86,5.02,5.18,5.78] },
    cv_ba13: { place: "bank", text: "My son has your poster over his bed! We do NOT get a lot of those.", dur: 4.91, t: [0.342,0.382,0.462,0.702,0.782,0.942,1.022,1.102,1.182,1.582,1.662,1.742,1.822,1.982,2.062,2.782,2.862,3.022,3.102,3.262,3.422,3.742,3.822,3.902,3.982,4.022,4.062,4.222,4.262,4.302,4.502,4.902] },
    cv_ba14: { place: "bank", text: "Pleasure doing business! Payday pays it back.", dur: 2.78, t: [0.083,0.336,0.416,0.576,0.656,1.296,1.456,1.856,1.936,2.096,2.176,2.256,2.336,2.776], quip: 1 },
    cv_ba15: { place: "bank", text: "There you go! Don't spend it all in one place.", dur: 2.44, t: [0.01,0.17,0.21,0.25,0.33,0.57,0.89,1.05,1.13,1.29,1.37,1.45,1.53,1.61,1.65,1.69,1.77,1.85,1.93,2.41], quip: 1 },
    cv_ba16: { place: "bank", text: "Signed, sealed, deposited. Payday takes it from here.", dur: 3.53, t: [0.081,0.641,0.721,1.201,1.281,2.161,2.281,2.561,2.641,2.801,2.881,2.921,2.961,3.121,3.241,3.521], quip: 1 },
    cv_ba17: { place: "bank", text: "Thank you!", dur: 0.75, t: [0.062,0.302,0.382,0.742], quip: 1 },
    cv_ba18: { place: "bank", text: "Paid in full! A pleasure, as always.", dur: 2.9, t: [0.024,0.184,0.264,0.344,0.504,0.904,1.224,1.304,1.384,1.944,2.024,2.104,2.184,2.904], quip: 1 },
    cv_ba19: { place: "bank", text: "Hello! Welcome to the ba—", dur: 1.76, t: [0.08,0.68,0.88,1.12,1.16,1.2,1.28,1.36,1.56,1.748] },
    cv_ag1: { place: "agency", text: "Hello, welcome to The Agency!", dur: 2.05, t: [0.083,0.643,0.803,1.043,1.083,1.123,1.203,1.283,1.363,2.043] },
    cv_ag2: { place: "agency", text: "Here for an agent?", dur: 0.98, t: [0.046,0.126,0.206,0.286,0.326,0.366,0.446,0.966] },
    cv_ag3: { place: "agency", text: "Welcome back! Still looking for an agent?", dur: 2.35, t: [0.061,0.381,0.461,1.021,1.181,1.341,1.461,1.581,1.661,1.701,1.741,1.821,1.901,2.341] },
    cv_ag4: { place: "agency", text: "Security, you let a fan get in…", dur: 2.46, t: [0.091,0.851,0.971,1.051,1.131,1.211,1.331,1.451,1.611,1.771,1.851,1.931,2.011,2.451] },
    cv_ag5: { place: "agency", text: "Wait, you're part of the league?", dur: 1.71, t: [0.063,0.423,0.543,0.703,0.783,0.863,0.943,1.023,1.103,1.183,1.383,1.703] },
    cv_ag6: { place: "agency", text: "Wait, oh my… You're THE Chosen One?!", dur: 3.58, t: [0.702,0.929,1.049,1.129,1.209,1.689,1.929,2.249,2.329,2.569,2.649,3.049,3.129,3.569] },
    cv_ag7: { place: "agency", text: "I am so, so sorry. Welcome to The Agency!", dur: 3.66, t: [0.168,0.208,0.248,0.568,0.648,1.248,1.288,1.528,1.608,2.208,2.488,2.728,2.768,2.808,2.888,2.968,3.048,3.648] },
    cv_ag8: { place: "agency", text: "Oh! Sorry about that. Hello, welcome to The Agency!", dur: 3.86, t: [0.544,0.691,0.731,0.971,1.051,1.211,1.291,1.731,2.011,2.651,2.771,2.891,2.931,2.971,3.051,3.091,3.131,3.851] },
    cv_ag9: { place: "agency", text: "Oh. Oh my. Everyone in this building has been trying to sign you since high school.", dur: 5.09, t: [0.083,0.603,0.803,0.883,1.043,1.683,1.923,2.243,2.323,2.363,2.403,2.563,2.723,2.883,2.963,3.043,3.083,3.123,3.203,3.363,3.443,3.603,3.723,3.843,3.923,4.003,4.083,4.163,4.323,4.403,4.563,5.083] },
    cv_ag10: { place: "agency", text: "Please pretend I didn't just say that.", dur: 1.95, t: [0.06,0.46,0.54,0.7,0.86,0.9,0.913,1.02,1.1,1.18,1.26,1.34,1.42,1.94] },
    cv_ag11: { place: "agency", text: "Welcome to The Agency. Here for an agent?", dur: 2.38, t: [0.207,0.255,0.335,0.415,0.455,0.495,0.575,1.415,1.455,1.535,1.615,1.695,1.735,1.775,1.855,2.375] },
    cv_ag12: { place: "agency", text: "Excellent choice.", dur: 1.19, t: [0.061,0.541,0.781,1.181], quip: 1 },
    cv_ag13: { place: "agency", text: "Understood.", dur: 0.77, t: [0.197,0.757], quip: 1 },
    cv_ag14: { place: "agency", text: "Welcome back! Marcus says hi. Want to look at the roster again?", dur: 3.67, t: [0.062,0.382,0.542,0.862,1.022,1.342,1.422,1.502,1.622,2.142,2.222,2.302,2.342,2.382,2.422,2.462,2.502,2.542,2.582,2.622,2.702,2.942,3.022,3.662] },
    cv_ag15: { place: "agency", text: "Welcome back! Nadia says hi. Want to look at the roster again?", dur: 3.81, t: [0.043,0.283,0.363,1.003,1.043,1.323,1.403,1.563,1.683,2.203,2.283,2.363,2.403,2.443,2.483,2.523,2.603,2.643,2.683,2.723,2.763,3.083,3.203,3.803] },
    cv_ag16: { place: "agency", text: "Welcome back! Ingrid says hi. Want to look at the roster again?", dur: 3.59, t: [0,0.142,0.222,0.862,0.942,1.182,1.262,1.342,1.422,2.062,2.102,2.142,2.222,2.262,2.302,2.382,2.422,2.462,2.502,2.542,2.622,2.862,2.942,3.582] },
    cv_ag17: { place: "agency", text: "Welcome back! Yuki says hi. Want to look at the roster again?", dur: 3.81, t: [0.042,0.362,0.522,1.002,1.042,1.322,1.402,1.482,1.562,2.202,2.242,2.282,2.362,2.402,2.442,2.522,2.562,2.602,2.642,2.682,2.762,3.002,3.082,3.802] },
    cv_ag18: { place: "agency", text: "Welcome back! Dana says hi. Want to look at the roster again?", dur: 3.63, t: [0.019,0.179,0.339,0.819,0.899,1.139,1.219,1.379,1.499,2.019,2.099,2.179,2.219,2.259,2.299,2.339,2.419,2.459,2.499,2.579,2.619,2.899,3.019,3.619] },
    cv_ag19: { place: "agency", text: "Welcome back! Rico says hi. Want to look at the roster again?", dur: 3.67, t: [0,0.142,0.222,0.862,0.902,1.182,1.262,1.422,1.542,2.062,2.142,2.222,2.262,2.302,2.342,2.382,2.462,2.502,2.542,2.622,2.662,2.942,3.062,3.662] },
    cv_ag20: { place: "agency", text: "Welcome back! Priya says hi. Want to look at the roster again?", dur: 3.43, t: [0,0.151,0.231,0.871,0.951,1.111,1.191,1.351,1.431,2.071,2.111,2.151,2.231,2.271,2.311,2.391,2.431,2.471,2.511,2.551,2.631,2.871,2.951,3.428] },
    cv_ag21: { place: "agency", text: "Hello, welcome to The Ag—", dur: 1.6, t: [0.083,0.643,0.803,1.043,1.083,1.123,1.203,1.283,1.363,1.591] },
    cv_ag22: { place: "agency", text: "Welcome back! Gloria says hi. Want to look at the roster again?", dur: 4.17, t: [0.08,0.4,0.48,1.04,1.2,1.6,1.68,1.76,1.84,2.4,2.64,2.72,2.76,2.8,2.88,2.96,3,3.04,3.08,3.12,3.2,3.44,3.52,4.16] },
    cv_ag23: { place: "agency", text: "Welcome back! Theo says hi. Want to look at the roster again?", dur: 3.65, t: [0.02,0.26,0.34,0.9,1.06,1.3,1.38,1.54,1.62,2.1,2.34,2.5,2.54,2.58,2.62,2.66,2.74,2.78,2.82,2.86,2.9,3.22,3.3,3.62] },
    cv_ag24: { place: "agency", text: "Welcome back! Benny says hi. Want to look at the roster again?", dur: 3.95, t: [0,0.302,0.382,0.982,1.182,1.422,1.542,1.662,1.822,2.222,2.462,2.542,2.622,2.662,2.702,2.782,2.822,2.862,2.902,2.942,3.022,3.342,3.502,3.942] },
    cv_ag25: { place: "agency", text: "Welcome back! Howard says hi. Want to look at the roster again?", dur: 3.95, t: [0,0.302,0.382,0.942,1.102,1.422,1.502,1.662,1.742,2.222,2.462,2.542,2.622,2.662,2.702,2.782,2.822,2.862,2.902,2.942,3.022,3.342,3.502,3.942] },
    cv_ag26: { place: "agency", text: "Welcome back! Walt says hi. Want to look at the roster again?", dur: 3.69, t: [0,0.301,0.381,0.941,1.101,1.341,1.421,1.581,1.661,2.181,2.381,2.541,2.581,2.621,2.661,2.701,2.781,2.821,2.861,2.941,3.021,3.261,3.341,3.661] },
    cv_ag27: { place: "agency", text: "Welcome back! Sal says hi. Want to look at the roster again?", dur: 3.77, t: [0,0.381,0.461,1.021,1.181,1.421,1.501,1.661,1.741,2.261,2.461,2.621,2.661,2.701,2.741,2.781,2.861,2.941,2.981,3.021,3.101,3.341,3.421,3.741] },
    cv_ag28: { place: "agency", text: "Welcome back! Cousin says hi. Want to look at the roster again?", dur: 3.9, t: [0,0.301,0.381,0.941,1.101,1.421,1.541,1.661,1.821,2.221,2.461,2.541,2.621,2.661,2.701,2.781,2.821,2.861,2.901,2.941,3.021,3.261,3.341,3.901] },
    cv_je1: { place: "jewelry", text: "Good afternoon, and welcome to Aurelia.", dur: 3.08, t: [0.08,0.24,0.32,1.12,1.28,1.44,1.6,2,2.08,2.16,2.2,3.04] },
    cv_je2: { place: "jewelry", text: "Every piece here is one of a kind. May I show you something that sparkles?", dur: 4.97, t: [0.077,0.317,0.397,0.637,0.717,1.037,1.157,1.277,1.357,1.437,1.517,1.597,1.65,1.704,1.757,2.637,2.717,2.797,2.957,2.997,3.037,3.117,3.197,3.277,3.357,3.597,3.677,3.837,3.917,4.957] },
    cv_je3: { place: "jewelry", text: "Welcome back. That piece suits you. Something new has arrived in the cases.", dur: 5.12, t: [0.031,0.351,0.431,1.151,1.231,1.391,1.511,1.631,1.711,2.031,2.111,2.751,2.951,3.151,3.231,3.391,3.471,3.551,3.631,3.951,3.991,4.031,4.071,4.111,4.591,5.111] },
    cv_je4: { place: "jewelry", text: "Welcome back. Shall I open the cases for you?", dur: 3.02, t: [0.026,0.346,0.426,1.106,1.146,1.306,1.386,1.426,1.466,1.626,1.706,1.786,1.986,2.186,2.266,2.426,2.706,3.009] },
    cv_je5: { place: "jewelry", text: "Oh! Are you lost, sweetie? Your parents must be worried.", dur: 4.2, t: [0.147,0.76,0.814,0.867,0.947,1.027,1.107,1.387,1.427,2.267,2.307,2.467,2.667,2.867,2.947,3.107,3.187,3.267,3.347,4.187] },
    cv_je6: { place: "jewelry", text: "Oh my word. You're the Chosen One.", dur: 3.23, t: [0.602,0.682,0.762,0.922,1.002,1.669,1.695,1.802,1.882,2.042,2.122,2.522,2.602,3.208] },
    cv_je7: { place: "jewelry", text: "Forgive me. For you, the private collection. Something that sparkles?", dur: 5.1, t: [0.399,0.599,0.679,1.279,1.319,1.479,1.559,2.012,2.066,2.119,2.319,2.519,2.599,3.559,3.639,3.959,4.039,4.119,4.199,5.089] },
    cv_je8: { place: "jewelry", text: "Oh, you play in the league. My apologies.", dur: 2.91, t: [0.071,0.524,0.578,0.631,0.711,0.791,0.831,0.871,0.951,1.031,1.351,1.698,1.724,1.764,1.911,2.898] },
    cv_je9: { place: "jewelry", text: "Oh my. You're the Chosen One.", dur: 2.96, t: [0.538,0.698,0.778,1.458,1.498,1.658,1.738,1.818,1.898,2.298,2.378,2.949] },
    cv_je10: { place: "jewelry", text: "Please, take your time. For you, only pieces that truly sparkle.", dur: 4.82, t: [0.061,0.581,0.621,0.781,0.861,0.941,1.301,1.701,1.741,1.901,1.981,2.461,2.541,2.781,2.981,3.181,3.261,3.501,3.581,3.901,4.061,4.815] },
    cv_je11: { place: "jewelry", text: "A beautiful choice.", dur: 1.56, t: [0.205,0.245,0.285,0.845,0.925,1.565], quip: 1 },
    cv_je12: { place: "jewelry", text: "Oh! Are you lost, sweetie? Your parents must be—", dur: 3.29, t: [0.147,0.76,0.814,0.867,0.947,1.027,1.107,1.387,1.427,2.267,2.307,2.467,2.667,2.867,2.947,3.107,3.187,3.267] },
    cv_je13: { place: "jewelry", text: "Oh! Are you lost, sweetie?", dur: 2.26, t: [0.147,0.76,0.814,0.867,0.947,1.027,1.107,1.387,1.427,2.265] },
    cv_je14: { place: "jewelry", text: "Good afternoon, and welcome to Aure—", dur: 2.58, t: [0.08,0.24,0.32,1.12,1.28,1.44,1.6,2,2.08,2.16,2.2,2.568] },
    cv_de1: { place: "designer", text: "Bienvenue to Maison Élan.", dur: 2.25, t: [0.16,0.8,0.96,1.04,1.12,1.52,1.6,2.24] },
    cv_de2: { place: "designer", text: "Darling. That outfit. We have work to do. Let's find you something iconic.", dur: 6.99, t: [0.781,1.701,1.981,2.221,2.381,3.261,3.581,3.661,3.741,3.821,3.901,4.061,4.141,4.221,4.341,4.701,4.941,5.101,5.181,5.341,5.421,5.501,5.581,5.981,6.061,6.981] },
    cv_de3: { place: "designer", text: "There they are! Looking expensive. The new season just came in.", dur: 4.65, t: [0.127,0.287,0.367,0.527,0.607,1.087,1.247,1.567,1.647,2.887,3.087,3.167,3.247,3.327,3.407,3.727,3.807,3.967,4.047,4.127,4.207,4.647] },
    cv_de4: { place: "designer", text: "You're back! Let's see what's new this season.", dur: 2.84, t: [0.075,0.315,0.555,1.035,1.275,1.435,1.515,1.595,1.675,1.835,1.915,1.995,2.075,2.235,2.435,2.835] },
    cv_de5: { place: "designer", text: "Our petite collection is just over there, darling.", dur: 2.75, t: [0.062,0.142,0.222,0.542,0.622,1.022,1.102,1.342,1.422,1.582,1.662,1.822,1.902,2.102,2.142,2.742] },
    cv_de6: { place: "designer", text: "Oh, you play basketball? Fascinating.", dur: 2.89, t: [0.076,0.476,0.556,0.636,0.716,0.796,0.876,1.756,1.996,2.876] },
    cv_de7: { place: "designer", text: "Wait. Is that... the Chosen One?!", dur: 3.28, t: [0.463,0.903,1.103,1.263,1.343,1.903,1.983,2.063,2.143,2.543,2.703,3.263] },
    cv_de8: { place: "designer", text: "In last season's sneakers? No no no. Come. We make you iconic.", dur: 4.94, t: [0.051,0.211,0.331,0.451,0.531,0.931,0.971,1.891,1.931,1.971,2.051,2.131,2.211,2.611,2.771,3.251,3.371,3.491,3.611,3.731,3.811,3.971,4.051,4.931] },
    cv_de9: { place: "designer", text: "Is that... the Chosen One? In last season's sneakers?", dur: 4.55, t: [0.569,0.622,0.702,1.262,1.342,1.422,1.502,1.902,1.982,2.622,2.702,2.782,2.862,3.102,3.262,3.502,3.582,4.542] },
    cv_de10: { place: "designer", text: "No no no. Come. We fix this. Now. Something iconic.", dur: 4.81, t: [0.085,0.165,0.245,0.325,0.445,0.805,0.965,1.445,1.565,1.685,1.805,1.925,2.005,2.485,2.565,3.205,3.445,3.685,3.765,4.805] },
    cv_de11: { place: "designer", text: "Iconic.", dur: 1.21, t: [0.085,1.205], quip: 1 },
    cv_de12: { place: "designer", text: "Our petite collection is just over th—", dur: 1.97, t: [0.062,0.142,0.222,0.542,0.622,1.022,1.102,1.342,1.422,1.582,1.662,1.822,1.902,1.962] },
    cv_de13: { place: "designer", text: "Bienvenue to Maison É—", dur: 1.79, t: [0.16,0.8,0.96,1.04,1.12,1.52,1.6,1.782] },
    cv_ho1: { place: "homes", text: "Welcome to Skyline Estates!", dur: 1.97, t: [0.08,0.4,0.48,0.52,0.56,1.04,1.12,1.96] },
    cv_ho2: { place: "homes", text: "A pro needs a place to come home to. Ready to look at some homes?", dur: 4.15, t: [0,0.142,0.222,0.462,0.542,0.702,0.782,0.822,0.862,1.102,1.142,1.182,1.262,1.422,1.502,1.742,1.822,2.462,2.542,2.702,2.782,2.862,2.942,3.022,3.062,3.102,3.182,3.262,3.342,4.142] },
    cv_ho3: { place: "homes", text: "Welcome back! How's the new place? New listings just hit the market.", dur: 4.71, t: [0.059,0.379,0.459,1.099,1.179,1.339,1.379,1.419,1.499,1.579,1.659,2.539,2.619,2.699,2.779,3.339,3.419,3.579,3.659,3.739,3.819,3.899,4.139,4.699] },
    cv_ho4: { place: "homes", text: "Welcome back! New listings just hit the market.", dur: 2.99, t: [0,0.181,0.261,0.901,0.981,1.061,1.141,1.621,1.701,1.861,1.941,2.021,2.101,2.181,2.421,2.981] },
    cv_ho5: { place: "homes", text: "Starter homes are on the left wall, kiddo.", dur: 2.5, t: [0.09,0.41,0.49,0.73,0.81,0.89,0.97,1.05,1.13,1.21,1.33,1.45,1.53,1.77,1.81,2.49] },
    cv_ho6: { place: "homes", text: "Oh! You're a pro? So sorry. Right this way!", dur: 4.01, t: [0.071,0.711,0.751,0.871,0.951,1.031,1.111,1.831,1.911,1.991,2.231,2.911,2.951,3.111,3.191,3.271,3.351,3.991] },
    cv_ho7: { place: "homes", text: "Hold on. THE Chosen One is house hunting? With ME?!", dur: 3.86, t: [0.211,0.251,0.325,0.885,0.965,1.045,1.125,1.525,1.605,1.685,1.765,1.845,1.925,2.165,2.205,2.805,2.925,3.045,3.125,3.845] },
    cv_ho8: { place: "homes", text: "Please, sit, sit. I have just the homes for you.", dur: 3.53, t: [0.355,0.565,0.725,0.965,1.125,1.605,1.685,1.765,1.925,2.085,2.165,2.405,2.445,2.485,2.645,2.805,2.885,2.965,3.045,3.525] },
    cv_ho9: { place: "homes", text: "Hold on. The Chosen One is house hunting? With ME?", dur: 3.86, t: [0.085,0.325,0.405,0.885,0.965,1.045,1.125,1.525,1.605,1.685,1.765,1.845,1.925,2.165,2.245,2.805,2.925,3.045,3.125,3.845] },
    cv_ho10: { place: "homes", text: "I have just the homes. Please, sit, sit.", dur: 3.18, t: [0.044,0.084,0.135,0.375,0.535,0.775,0.815,0.855,0.935,1.575,1.815,2.135,2.215,2.535,2.695,3.175] },
    cv_ho11: { place: "homes", text: "Congratulations!", dur: 1.28, t: [0.864,1.275], quip: 1 },
    cv_ho12: { place: "homes", text: "Starter homes are on the left w—", dur: 1.63, t: [0.09,0.41,0.49,0.73,0.81,0.89,0.97,1.05,1.13,1.21,1.33,1.45,1.53,1.616] },
    cv_ho13: { place: "homes", text: "Starter homes are on the left wall, kiddo—", dur: 2.5, t: [0.09,0.41,0.49,0.73,0.81,0.89,0.97,1.05,1.13,1.21,1.33,1.45,1.53,1.77,1.81,2.49] },
    cv_ho14: { place: "homes", text: "Welcome to Skyline Est—", dur: 1.5, t: [0.08,0.4,0.48,0.52,0.56,1.04,1.12,1.488] }
  };
  function norm(s) { return String(s || '').replace(/[{}]/g, '').replace(/\u2019/g, "'").replace(/\s+/g, ' ').trim(); }
  var BY = {};
  Object.keys(CLIPS).forEach(function (id) { var c = CLIPS[id]; c.src = 'voice/city/' + id + '.mp3'; c.lazy = 1; c.who = c.place; BY[c.place + '|' + c.text.toLowerCase()] = id; });
  function reg() { var V = HR.Voice; if (V && V.clips) Object.keys(CLIPS).forEach(function (id) { V.clips[id] = CLIPS[id]; }); return V; }
  reg();
  HR.CityVoice = {
    clips: CLIPS,
    // the recording of a line, by the place and the text exactly as typed on screen
    id: function (place, text) { return BY[place + '|' + norm(text).toLowerCase()] || null; },
    // a line said over a menu: its recording, or the recording of the words it starts with ("Fire pick!" + the item's name)
    quip: function (place, text) {
      var t = norm(text).toLowerCase(), best = null;
      if (BY[place + '|' + t]) return BY[place + '|' + t];
      Object.keys(CLIPS).forEach(function (id) { var c = CLIPS[id]; if (c.quip && c.place === place && t.indexOf(c.text.toLowerCase()) === 0 && (!best || c.text.length > CLIPS[best].text.length)) best = id; });
      return best;
    },
    // start fetching this place's lines (the first few are ready long before the camera reaches the counter)
    preload: function (place, ctx) {
      var V = reg(); if (!V || !ctx) return;
      try { V.load(ctx, Object.keys(CLIPS).filter(function (id) { return CLIPS[id].place === place; })); } catch (e) { /* no voices */ }
    }
  };
})();
