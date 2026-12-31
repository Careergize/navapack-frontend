// Source: New costing template 07.10.2026.xlsx, Mixings sheet. Kgs are the source's normalized recipe quantities.
export interface MixingRecipe { id: string; name: string; sourceRow: number; materials: { name: string; kg: number; actualMixing?: number }[] }
export const MIXING_RECIPES: MixingRecipe[] = [
  {
    "id": "mixings-2-5",
    "name": "Best_Carrier Bag · Black",
    "sourceRow": 5,
    "materials": [
      {
        "name": "HD - RP - Jerry can / Nairobi",
        "kg": 38.961038961,
        "actualMixing": 45
      },
      {
        "name": "HD - RP - Inhouse Off cuts",
        "kg": 25.974025974,
        "actualMixing": 30
      },
      {
        "name": "LD RP Brown / Black",
        "kg": 8.658008658,
        "actualMixing": 10
      },
      {
        "name": "LD RP Blue",
        "kg": 12.987012987,
        "actualMixing": 15
      },
      {
        "name": "Filler",
        "kg": 8.658008658,
        "actualMixing": 10
      },
      {
        "name": "Black- MB",
        "kg": 3.4632034632,
        "actualMixing": 4
      },
      {
        "name": "Dessicant",
        "kg": 1.2987012987,
        "actualMixing": 1.5
      }
    ]
  },
  {
    "id": "mixings-2-25",
    "name": "Titan Grey",
    "sourceRow": 25,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 36,
        "actualMixing": 36
      },
      {
        "name": "HD Black-RP",
        "kg": 36,
        "actualMixing": 36
      },
      {
        "name": "LLD",
        "kg": 4,
        "actualMixing": 4
      },
      {
        "name": "Filler",
        "kg": 17.5,
        "actualMixing": 17.5
      },
      {
        "name": "White MB",
        "kg": 5.5,
        "actualMixing": 5.5
      },
      {
        "name": "Dessicant",
        "kg": 1,
        "actualMixing": 1
      }
    ]
  },
  {
    "id": "mixings-2-34",
    "name": "Titan Orange",
    "sourceRow": 34,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 30,
        "actualMixing": 30
      },
      {
        "name": "HD Yellow-RP",
        "kg": 20,
        "actualMixing": 20
      },
      {
        "name": "LLD",
        "kg": 21,
        "actualMixing": 21
      },
      {
        "name": "Filler",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "Yellow MB",
        "kg": 3.7,
        "actualMixing": 3.7
      },
      {
        "name": "Red MB",
        "kg": 0.3,
        "actualMixing": 0.3
      }
    ]
  },
  {
    "id": "mixings-2-57",
    "name": "HD Garbage Bags · Black",
    "sourceRow": 57,
    "materials": [
      {
        "name": "HD - RP - Jerry can / Nairobi",
        "kg": 44.776119403,
        "actualMixing": 45
      },
      {
        "name": "HD - RP - Inhouse Off cuts",
        "kg": 29.8507462687,
        "actualMixing": 30
      },
      {
        "name": "LD RP Brown / Black",
        "kg": 9.9502487562,
        "actualMixing": 10
      },
      {
        "name": "Filler",
        "kg": 9.9502487562,
        "actualMixing": 10
      },
      {
        "name": "Black- MB",
        "kg": 3.9800995025,
        "actualMixing": 4
      },
      {
        "name": "Dessicant",
        "kg": 1.4925373134,
        "actualMixing": 1.5
      }
    ]
  },
  {
    "id": "mixings-2-66",
    "name": "HD Garbage Bags · Colors",
    "sourceRow": 66,
    "materials": [
      {
        "name": "HD - Yellow",
        "kg": 60,
        "actualMixing": 60
      },
      {
        "name": "LD RP Brown / Green",
        "kg": 30,
        "actualMixing": 30
      },
      {
        "name": "Filler",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "Color- MB",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "Dessicant",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-2-78",
    "name": "HD Plain 7x12 - Water",
    "sourceRow": 78,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 70,
        "actualMixing": 70
      },
      {
        "name": "LD-Abacus",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LD- RP Inhouse- Wateya",
        "kg": 20,
        "actualMixing": 20
      },
      {
        "name": "Filler",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-2-85",
    "name": "HD Plain 5x8/ 7x12 /9x15",
    "sourceRow": 85,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 55.0,
        "actualMixing": 55
      },
      {
        "name": "Hd RP Clear",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD-RP Abacus",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LD- Inhouse RP",
        "kg": 15,
        "actualMixing": 15
      },
      {
        "name": "Filler",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-2-94",
    "name": "HD clear plain bag",
    "sourceRow": 94,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "LD-RP Clear",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LD- Inhouse RP",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LLD",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "Filler",
        "kg": 10,
        "actualMixing": 10
      }
    ]
  },
  {
    "id": "mixings-2-102",
    "name": "HD clear plain bag for Patel",
    "sourceRow": 102,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 43.2692307692,
        "actualMixing": 45
      },
      {
        "name": "LD-RP",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LD- Inhouse RP clear",
        "kg": 19.2307692308,
        "actualMixing": 20
      },
      {
        "name": "LLD",
        "kg": 24.0384615385,
        "actualMixing": 25
      },
      {
        "name": "Filler",
        "kg": 9.6153846154,
        "actualMixing": 10
      },
      {
        "name": "White MB",
        "kg": 3.8461538462,
        "actualMixing": 4
      }
    ]
  },
  {
    "id": "mixings-2-111",
    "name": "HD Printed coffee bag",
    "sourceRow": 111,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 50,
        "actualMixing": 50
      },
      {
        "name": "LLD",
        "kg": 20,
        "actualMixing": 20
      },
      {
        "name": "Yellow / White",
        "kg": 15,
        "actualMixing": 15
      },
      {
        "name": "Filler",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "MB",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-2-121",
    "name": "HD Printed Flour Packing bag",
    "sourceRow": 121,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 40,
        "actualMixing": 40
      },
      {
        "name": "LLD",
        "kg": 40,
        "actualMixing": 40
      },
      {
        "name": "Filler",
        "kg": 15,
        "actualMixing": 15
      },
      {
        "name": "MB",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-2-134",
    "name": "HD Plain liners- Graphic Systems · Plain Lining",
    "sourceRow": 134,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 47.619047619,
        "actualMixing": 50
      },
      {
        "name": "LD-Abacus",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LD- RP Inhouse",
        "kg": 47.619047619,
        "actualMixing": 50
      },
      {
        "name": "MB",
        "kg": 4.7619047619,
        "actualMixing": 5
      },
      {
        "name": "Filler",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-2-145",
    "name": "HD Plain liners 28x36x220g",
    "sourceRow": 145,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LD-Abacus",
        "kg": 20,
        "actualMixing": 20
      },
      {
        "name": "LD- RP Inhouse",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "HD- RP Inhouse",
        "kg": 30,
        "actualMixing": 30
      },
      {
        "name": "LLD",
        "kg": 15,
        "actualMixing": 15
      },
      {
        "name": "Filler",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-2-154",
    "name": "HD Plain liners 35.5x26x110g",
    "sourceRow": 154,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 45,
        "actualMixing": 45
      },
      {
        "name": "HD RP Clear",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "LD-Abacus RPS White",
        "kg": 20,
        "actualMixing": 20
      },
      {
        "name": "LD- RP Inhouse",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LLD",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "Filler",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-2-163",
    "name": "HD Plain liners 25.5x27.5x150g",
    "sourceRow": 163,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 50,
        "actualMixing": 50
      },
      {
        "name": "LD-Abacus",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LD- RP Inhouse",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "HD- RP Inhouse",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LLD",
        "kg": 50,
        "actualMixing": 50
      },
      {
        "name": "Filler",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-2-172",
    "name": "HD Plain liners 25.5x27.5x150g",
    "sourceRow": 172,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 50,
        "actualMixing": 50
      },
      {
        "name": "LD-Abacus",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LD- RP Inhouse",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "HD- RP Inhouse",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LLD",
        "kg": 35,
        "actualMixing": 35
      },
      {
        "name": "Filler",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-2-182",
    "name": "LD Plain liners 19x25x300g-",
    "sourceRow": 182,
    "materials": [
      {
        "name": "LDPE",
        "kg": 19.9600798403,
        "actualMixing": 20
      },
      {
        "name": "LLDPE",
        "kg": 59.880239521,
        "actualMixing": 60
      },
      {
        "name": "LD- RP Inhouse",
        "kg": 19.9600798403,
        "actualMixing": 20
      },
      {
        "name": "HD- RP Inhouse",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LLD",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "Brighter",
        "kg": 0.1996007984,
        "actualMixing": 0.2
      }
    ]
  },
  {
    "id": "mixings-2-192",
    "name": "LD Plain liners 18x25x400g",
    "sourceRow": 192,
    "materials": [
      {
        "name": "LDPE",
        "kg": 29.9401197605,
        "actualMixing": 30
      },
      {
        "name": "LLDPE",
        "kg": 59.880239521,
        "actualMixing": 60
      },
      {
        "name": "LD- RP Inhouse",
        "kg": 9.9800399202,
        "actualMixing": 10
      },
      {
        "name": "HD- RP Inhouse",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LLD",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "Brighter",
        "kg": 0.1996007984,
        "actualMixing": 0.2
      }
    ]
  },
  {
    "id": "mixings-8-4",
    "name": "LD clear plain bag 9x15 Low Guage",
    "sourceRow": 4,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 9.9502487562,
        "actualMixing": 10
      },
      {
        "name": "LD",
        "kg": 14.9253731343,
        "actualMixing": 15
      },
      {
        "name": "LLD",
        "kg": 74.6268656716,
        "actualMixing": 75
      },
      {
        "name": "Antiblock",
        "kg": 0.4975124378,
        "actualMixing": 0.5
      }
    ]
  },
  {
    "id": "mixings-8-11",
    "name": "LD clear plain shrink roll",
    "sourceRow": 11,
    "materials": [
      {
        "name": "Enable",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD FE8000",
        "kg": 75,
        "actualMixing": 75
      },
      {
        "name": "LLD",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "Antiblock",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-18",
    "name": "LD clear plain roll",
    "sourceRow": 18,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "Antiblock",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-25",
    "name": "LD color plain roll",
    "sourceRow": 25,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "MB",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-8-32",
    "name": "LD clear printed roll",
    "sourceRow": 32,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "Antiblock",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-39",
    "name": "LD color printed roll",
    "sourceRow": 39,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "MB",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-8-46",
    "name": "LD clear plain bag/ Bread Wrappers",
    "sourceRow": 46,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "Antiblock",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-53",
    "name": "LD color plain bag",
    "sourceRow": 53,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "MB",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-8-60",
    "name": "LD clear printed bag/ Bread Wrappers",
    "sourceRow": 60,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "Antiblock",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-67",
    "name": "LD clear printed TP bag / Grain Packing bags",
    "sourceRow": 67,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 24.925224327,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 14.9551345962,
        "actualMixing": 15
      },
      {
        "name": "LLD",
        "kg": 29.9102691924,
        "actualMixing": 30
      },
      {
        "name": "LD off grade",
        "kg": 29.9102691924,
        "actualMixing": 30
      },
      {
        "name": "Brightner",
        "kg": 0.2991026919,
        "actualMixing": 0.3
      }
    ]
  },
  {
    "id": "mixings-8-75",
    "name": "LD color printed bag/ Bread Wrappers",
    "sourceRow": 75,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "MB",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-8-82",
    "name": "Ld Clear plain laundry roll",
    "sourceRow": 82,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "MB",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-89",
    "name": "LD color plain laundry roll",
    "sourceRow": 89,
    "materials": [
      {
        "name": "LD",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LLD",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "Abacus / clear LD RP",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "MB",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "LD RP Clear",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-97",
    "name": "LD clear plain laundry bag",
    "sourceRow": 97,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "MB",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-104",
    "name": "Ld clear printed laundry bag",
    "sourceRow": 104,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "MB",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-111",
    "name": "LD color printed laundry bag",
    "sourceRow": 111,
    "materials": [
      {
        "name": "Abacus RP White",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "LD",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "LLD",
        "kg": 65,
        "actualMixing": 65
      },
      {
        "name": "MB",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-8-129",
    "name": "PP Clear plain roll",
    "sourceRow": 129,
    "materials": [
      {
        "name": "PP",
        "kg": 100,
        "actualMixing": 100
      },
      {
        "name": "LLD",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "MB",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-135",
    "name": "PP Clear printed roll",
    "sourceRow": 135,
    "materials": [
      {
        "name": "PP",
        "kg": 100,
        "actualMixing": 100
      },
      {
        "name": "LLD",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "MB",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-146",
    "name": "PP Clear plain bg",
    "sourceRow": 146,
    "materials": [
      {
        "name": "PP",
        "kg": 100,
        "actualMixing": 100
      },
      {
        "name": "LLD",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "MB",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-8-154",
    "name": "PP Clear printed bag",
    "sourceRow": 154,
    "materials": [
      {
        "name": "PP",
        "kg": 100,
        "actualMixing": 100
      },
      {
        "name": "LLD",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "MB",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-14-5",
    "name": "Ld Plain rolls ( Recycle for Wateya Steven)",
    "sourceRow": 5,
    "materials": [
      {
        "name": "HD- Sabic / Exxon",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LD-Abacus",
        "kg": 49.9001996008,
        "actualMixing": 50
      },
      {
        "name": "LD- RP Inhouse",
        "kg": 49.9001996008,
        "actualMixing": 50
      },
      {
        "name": "Brightner",
        "kg": 0.1996007984,
        "actualMixing": 0.2
      }
    ]
  },
  {
    "id": "mixings-14-13",
    "name": "Ld Plain bags 16x19x30mic ( Recycle for Wateya Steven)",
    "sourceRow": 13,
    "materials": [
      {
        "name": "LD Virgin",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "LD-Off grade",
        "kg": 49.850448654,
        "actualMixing": 50
      },
      {
        "name": "LLDPE",
        "kg": 49.850448654,
        "actualMixing": 50
      },
      {
        "name": "Brightner",
        "kg": 0.2991026919,
        "actualMixing": 0.3
      }
    ]
  },
  {
    "id": "mixings-14-21",
    "name": "Ld Plain rolls 400g for Kongo",
    "sourceRow": 21,
    "materials": [
      {
        "name": "LLDPE - Virgin",
        "kg": 29.9102691924
      },
      {
        "name": "LD-Abacus- Brown",
        "kg": 69.7906281157
      },
      {
        "name": "LD- RP Inhouse",
        "kg": 0
      },
      {
        "name": "Brightner",
        "kg": 0.2991026919
      }
    ]
  },
  {
    "id": "mixings-14-32",
    "name": "Printed Carrier Bags Rolls - White_30M",
    "sourceRow": 32,
    "materials": [
      {
        "name": "HD Virgin",
        "kg": 50,
        "actualMixing": 50
      },
      {
        "name": "Hd RP White",
        "kg": 15,
        "actualMixing": 15
      },
      {
        "name": "LD Clear RP",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LLDPE",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "Deformer",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "Filler",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "M/B",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-14-42",
    "name": "Printed Carrier Bags - White_30M",
    "sourceRow": 42,
    "materials": [
      {
        "name": "HD Virgin",
        "kg": 50,
        "actualMixing": 50
      },
      {
        "name": "Hd RP White",
        "kg": 15,
        "actualMixing": 15
      },
      {
        "name": "LD Clear RP",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LLDPE",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "Deformer",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "Filler",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "M/B",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-14-52",
    "name": "Universal - HD Carrier Bags - White_30M_120326 (ABA Machine) - Universal 1 & 2",
    "sourceRow": 52,
    "materials": [
      {
        "name": "HD Virgin",
        "kg": 50,
        "actualMixing": 50
      },
      {
        "name": "Hd RP White",
        "kg": 15,
        "actualMixing": 15
      },
      {
        "name": "LD Clear RP",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "LLDPE",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "Deformer",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "Filler",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "M/B",
        "kg": 5,
        "actualMixing": 5
      }
    ]
  },
  {
    "id": "mixings-14-62",
    "name": "Universal - HD Carrier Bags - Blue Size 35_230526 (ABA Machine) & Patrick",
    "sourceRow": 62,
    "materials": [
      {
        "name": "HD Virgin",
        "kg": 40,
        "actualMixing": 40
      },
      {
        "name": "Ld RP Blue",
        "kg": 20,
        "actualMixing": 20
      },
      {
        "name": "LLDPE",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "HD Yellow",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "Filler",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "M/B",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "LD RP Clear",
        "kg": 15,
        "actualMixing": 15
      }
    ]
  },
  {
    "id": "mixings-14-72",
    "name": "Universal - HD Carrier Bags - Blue Size 35_280426 (ABA Machine) & Patrick",
    "sourceRow": 72,
    "materials": [
      {
        "name": "HD Virgin",
        "kg": 39.603960396,
        "actualMixing": 40
      },
      {
        "name": "Ld RP Blue",
        "kg": 19.801980198,
        "actualMixing": 20
      },
      {
        "name": "Ld RP Clear",
        "kg": 14.8514851485,
        "actualMixing": 15
      },
      {
        "name": "HD Yellow",
        "kg": 9.900990099,
        "actualMixing": 10
      },
      {
        "name": "Filler",
        "kg": 9.900990099,
        "actualMixing": 10
      },
      {
        "name": "M/B",
        "kg": 5.9405940594,
        "actualMixing": 6
      },
      {
        "name": "Dessicant",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  },
  {
    "id": "mixings-14-83",
    "name": "Best- HD Carrier Bags - All colors except Black",
    "sourceRow": 83,
    "materials": [
      {
        "name": "HD RP White / Yellow",
        "kg": 40,
        "actualMixing": 40
      },
      {
        "name": "Ld RP Abacus Brown",
        "kg": 25,
        "actualMixing": 25
      },
      {
        "name": "Ld RP Clear",
        "kg": 20,
        "actualMixing": 20
      },
      {
        "name": "HD Yellow",
        "kg": 0,
        "actualMixing": 0
      },
      {
        "name": "Filler",
        "kg": 10,
        "actualMixing": 10
      },
      {
        "name": "M/B",
        "kg": 5,
        "actualMixing": 5
      },
      {
        "name": "Dessicant",
        "kg": 0,
        "actualMixing": 0
      }
    ]
  }
];
