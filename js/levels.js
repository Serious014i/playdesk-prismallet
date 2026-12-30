/*
 * Fifteen original stages. Each row is thirteen bricks wide.
 *
 *   r o y g c b v   glass, one hit
 *   R O Y G C B V   thick glass, two hits
 *   X               white crystal, three hits
 *   *               spark core, bursts and damages its neighbours
 *   #               mirror steel, never breaks and never has to
 *   .               empty
 *
 * "combo" is the chain needed for the third star.
 */
(function () {
  "use strict";

  PM.HUES = {
    r: "#ff4f63",
    o: "#ff8b3e",
    y: "#ffd147",
    g: "#4fd986",
    c: "#36cbe8",
    b: "#4d7dff",
    v: "#ab6dff"
  };

  PM.LEVELS = [
    {
      name: "First Light",
      note: "Break every brick",
      combo: 10,
      rows: [
        ".............",
        "..ooooooooo..",
        "..yyyyyyyyy..",
        "..ggggggggg..",
        "..ccccccccc.."
      ]
    },
    {
      name: "Two Summits",
      combo: 12,
      rows: [
        "...r.....r...",
        "..ror...ror..",
        ".royor.royor.",
        "royyyoroyyyor",
        "ggggggggggggg"
      ]
    },
    {
      name: "Loose Tiles",
      combo: 12,
      rows: [
        "b.b.b.b.b.b.b",
        ".c.c.c.c.c.c.",
        "g.g.g.g.g.g.g",
        ".y.y.y.y.y.y.",
        "o.o.o.o.o.o.o",
        ".r.r.r.r.r.r."
      ]
    },
    {
      name: "Lantern",
      note: "Thick glass takes two hits. Spark cores burst.",
      combo: 14,
      rows: [
        ".....ooo.....",
        "....oYYYo....",
        "...oYyyyYo...",
        "...oYy*yYo...",
        "...oYyyyYo...",
        "....oYYYo....",
        ".....ooo.....",
        "......r......"
      ]
    },
    {
      name: "Fuse Box",
      combo: 22,
      rows: [
        "ccccccccccccc",
        "c*cccc*cccc*c",
        "bbbbbbbbbbbbb",
        "bbb*bbbbb*bbb",
        "vvvvvvvvvvvvv"
      ]
    },
    {
      name: "Gatehouse",
      note: "Mirror steel never breaks. Clear the rest.",
      combo: 20,
      rows: [
        "vvvvvvvvvvvvv",
        "vBBBBBBBBBBBv",
        "#.cccc*cccc.#",
        "..ggggggggg..",
        "#..yyyyyyy..#",
        "....ooooo...."
      ]
    },
    {
      name: "Glasswing",
      combo: 30,
      rows: [
        "vv...b.b...vv",
        "vVv...b...vVv",
        "vVVv.cBc.vVVv",
        ".vVVvcBcvVVv.",
        "..rRrcBcrRr..",
        ".rRrr.B.rrRr.",
        ".rrr..b..rrr."
      ]
    },
    {
      name: "Hourglass",
      combo: 25,
      rows: [
        "yyyyyyyyyyyyy",
        ".yYYYYYYYYYy.",
        "..#yyy*yyy#..",
        "...#yyyyy#...",
        "....#.y.#....",
        "...#..y..#...",
        "..#...*...#..",
        ".oOoooooooOo.",
        "ooooooooooooo"
      ]
    },
    {
      name: "Night Avenue",
      combo: 22,
      rows: [
        "......c......",
        "..b...C...v..",
        "..B.g.C...V..",
        "r.B.G.C.o.V.y",
        "R.B.G.C.O.V.Y",
        "R.B.G.C.O.V.Y",
        "R.B*G.C.O*V.Y",
        "#...#...#...#"
      ]
    },
    {
      name: "Keystone",
      combo: 28,
      rows: [
        "...ooooooo...",
        "..oOOO*OOOo..",
        ".oO##...##Oo.",
        ".oO#.....#Oo.",
        ".rR#.ggg.#Rr.",
        ".rR..gGg..Rr.",
        ".rR..g*g..Rr.",
        ".rr..ggg..rr."
      ]
    },
    {
      name: "Spring Tide",
      combo: 40,
      rows: [
        "..cc......cc.",
        ".cCCc....cCCc",
        "cCBBCc..cCBBC",
        "CBbbBCccCBbbB",
        "BbvvbBCCBbvvb",
        "bvv*vbBBbv*vv",
        "vv..vvbbvv..v"
      ]
    },
    {
      name: "The Vault",
      note: "White crystal takes three hits",
      combo: 20,
      rows: [
        "rrrrrrrrrrrrr",
        "r###..X..###r",
        "r#ggggggggg#r",
        "r.gXg*Y*gXg.r",
        "r#ggggggggg#r",
        "r##.......##r",
        "rrrr.....rrrr"
      ]
    },
    {
      name: "Rose Window",
      combo: 60,
      rows: [
        "....vvvvv....",
        "..vvRRRRRvv..",
        ".vRRoYyYoRRv.",
        ".vRoyyYyyoRv.",
        "vRR*yYXYy*RRv",
        ".vRoyyYyyoRv.",
        ".vRRoYyYoRRv.",
        "..vvRRRRRvv..",
        "....vvvvv...."
      ]
    },
    {
      name: "Sluice Gates",
      combo: 32,
      rows: [
        "ggg*ggggg*ggg",
        "ggggggggggggg",
        "###..###..###",
        "ccccccccccccc",
        "cc*ccccccc*cc",
        "##..##.##..##",
        "BBBBBBBBBBBBB",
        "bbbbbbbbbbbbb"
      ]
    },
    {
      name: "White Light",
      combo: 36,
      rows: [
        "......X......",
        ".....XXX.....",
        "....X#*#X....",
        "...X#ggg#X...",
        "rrr*#gXg#*vvv",
        "Rooo##.##bbbV",
        "RYyyyy.ccccBV",
        "RYG.......GBV",
        "RYG.XX.XX.GBV"
      ]
    }
  ];
})();
