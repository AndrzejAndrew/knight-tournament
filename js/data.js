// Katalog ekwipunku, rywale z własną heraldyką oraz formuły rycerskie
window.KTData = (function () {
  const STORAGE_KEY = "andrew_hub_kt_save_v4";
  const BEST_KEY = "andrew_hub_kt_best_score";

  const CATALOG = {
    lances: [
      { id: "lance_ash", name: "Kopia jesionowa", price: 0, weight: 4, bonusImpetus: 4, desc: "Prosta kopia turniejowa na start." },
      { id: "lance_tourney", name: "Kopia turniejowa okuta", price: 110, weight: 5, bonusImpetus: 12, desc: "Pewniejsze uderzenie i większa trwałość grotu." },
      { id: "lance_royal", name: "Kopia mistrzowska", price: 210, weight: 6, bonusImpetus: 21, desc: "Wyważona kopia z kutą koroną dla zwycięzców." }
    ],
    helms: [
      { id: "helm_kettle", name: "Szyszak otwarty", price: 0, weight: 3, visibility: 0.96, armor: 2, visorType: "open", desc: "Szeroka wizura FPP, słabsza osłona głowy." },
      { id: "helm_bascinet", name: "Przyłbica z nosalem", price: 95, weight: 4, visibility: 0.84, armor: 5, visorType: "nasal", desc: "Dobry kompromis między polem widzenia a ochroną." },
      { id: "helm_great", name: "Garnczkowy hełm turniejowy", price: 175, weight: 6, visibility: 0.70, armor: 9, visorType: "slit", desc: "Pancerna osłona głowy, wąska szczelina wizjera." }
    ],
    armors: [
      { id: "armor_gambeson", name: "Przeszywanica", price: 0, weight: 7, armor: 3, desc: "Lekkie pikowane okrycie pod zbroję." },
      { id: "armor_mail", name: "Kolczuga rycerska", price: 130, weight: 13, armor: 7, desc: "Gęsta plecionka chroniąca korpus przed impetem." },
      { id: "armor_plate", name: "Zbroja płytowa", price: 240, weight: 21, armor: 13, desc: "Pełna stal na korpusie; zwiększa wagę w siodle." }
    ],
    horses: [
      { id: "horse_rouncey", name: "Stępak roboczy", price: 0, weight: 0, speedBonus: 4, coat: "#5a3921", desc: "Spokojny wierzchowiec na pierwsze turnieje." },
      { id: "horse_courser", name: "Rumak turniejowy", price: 140, weight: 0, speedBonus: 12, coat: "#3b271a", desc: "Szybki koń łatwiej nabierający pędu w szrankach." },
      { id: "horse_destrier", name: "Ciężki destrier", price: 250, weight: 0, speedBonus: 21, coat: "#1f1b18", desc: "Potężny bojowy ogier o niszczycielskim impecie." }
    ]
  };

  const RIVALS = [
    {
      id: "rival_konrad",
      name: "Giermek Konrad",
      title: "Młody Kopijnik",
      str: 3, agi: 3, rid: 3,
      defense: 26, reward: 95, fame: 25,
      heraldry: { field: "#2c6b47", charge: "chevron", chargeColor: "#f3ebd8" }
    },
    {
      id: "rival_hugo",
      name: "Sir Hugo z Doliny",
      title: "Strażnik Mostu",
      str: 5, agi: 4, rid: 5,
      defense: 40, reward: 135, fame: 40,
      heraldry: { field: "#1d3f6e", charge: "star", chargeColor: "#e6be5a" }
    },
    {
      id: "rival_black",
      name: "Czarny Rycerz z Puszczy",
      title: "Rębacz Tarcz",
      str: 7, agi: 6, rid: 6,
      defense: 55, reward: 180, fame: 60,
      heraldry: { field: "#231912", charge: "cross", chargeColor: "#882323" }
    },
    {
      id: "rival_ulryk",
      name: "Mistrz Kopii Ulryk",
      title: "Czempion Królewski",
      str: 9, agi: 8, rid: 8,
      defense: 72, reward: 240, fame: 95,
      heraldry: { field: "#882323", charge: "rose", chargeColor: "#e6be5a" }
    }
  ];

  function createDefaultState() {
    return {
      week: 1,
      maxWeeks: 16,
      seasonFinished: false,
      gold: 220,
      fame: 15,
      honor: 100,
      wins: 0,
      losses: 0,
      knightName: "Sir Andrzej z Poznania",
      motto: "Ani kroku w tył przed kopią",
      heraldry: { field: "#882323", charge: "rose", chargeColor: "#e6be5a" },
      stats: { str: 4, agi: 4, rid: 4, end: 4 },
      owned: ["lance_ash", "helm_kettle", "armor_gambeson", "horse_rouncey"],
      equipped: { lance: "lance_ash", helm: "helm_kettle", armor: "armor_gambeson", horse: "horse_rouncey" },
      durability: { lance_ash: 100, helm_kettle: 100, armor_gambeson: 100, horse_rouncey: 100 },
      woundWeeks: 0,
      logs: [{ w: 1, text: "Rozpoczynasz 16-tygodniowy sezon turniejowy. Szykuj kopię i stań w szranki!" }]
    };
  }

  function findItem(id) {
    for (const group of Object.values(CATALOG)) {
      const found = group.find(i => i.id === id);
      if (found) return found;
    }
    return null;
  }

  function resolveSlotKey(itemId) {
    if (CATALOG.lances.some(i => i.id === itemId)) return "lance";
    if (CATALOG.helms.some(i => i.id === itemId)) return "helm";
    if (CATALOG.armors.some(i => i.id === itemId)) return "armor";
    return "horse";
  }

  function getCurrentRival(week) {
    const idx = Math.min(RIVALS.length - 1, Math.floor((Math.max(1, week) - 1) / 4));
    return RIVALS[idx];
  }

  function getRankTitle(fame) {
    if (fame >= 260) return "Legenda Szranków";
    if (fame >= 150) return "Mistrz Turniejów";
    if (fame >= 65) return "Pasowany Rycerz";
    return "Błędny Kopijnik";
  }

  // Mnożnik sprawności sprzętu: poniżej 35% wytrzymałości sprzęt traci skuteczność (do 50% kary przy 0%)
  function conditionFactor(durabilityVal) {
    const dur = durabilityVal ?? 100;
    if (dur >= 35) return 1.0;
    return 0.5 + (dur / 35) * 0.5;
  }

  function getDerivedStats(state) {
    const lance = findItem(state.equipped.lance);
    const helm = findItem(state.equipped.helm);
    const armor = findItem(state.equipped.armor);
    const horse = findItem(state.equipped.horse);

    const lanceDur = state.durability[state.equipped.lance] ?? 100;
    const helmDur = state.durability[state.equipped.helm] ?? 100;
    const armorDur = state.durability[state.equipped.armor] ?? 100;

    const totalWeight = (lance?.weight || 0) + (helm?.weight || 0) + (armor?.weight || 0);
    const effStr = Math.max(1, state.stats.str - (state.woundWeeks > 0 ? 2 : 0));

    const effLanceBonus = (lance?.bonusImpetus || 0) * conditionFactor(lanceDur);
    const effHelmArmor = (helm?.armor || 0) * conditionFactor(helmDur);
    const effBodyArmor = (armor?.armor || 0) * conditionFactor(armorDur);

    const impetus = Math.round(effStr * 4 + (horse?.speedBonus || 0) + effLanceBonus - totalWeight * 0.25);
    const wobble = Math.max(4, Math.min(35, Math.round(32 - (state.stats.rid * 2.0 + state.stats.agi * 1.1) + totalWeight * 0.3)));
    const armorTotal = Math.round((effHelmArmor + effBodyArmor) * 10) / 10;

    const damagedItems = [];
    if (lanceDur < 35) damagedItems.push(lance.name);
    if (helmDur < 35) damagedItems.push(helm.name);
    if (armorDur < 35) damagedItems.push(armor.name);

    return {
      totalWeight,
      impetus,
      wobble,
      visibility: helm?.visibility || 0.96,
      visorType: helm?.visorType || "open",
      armorTotal,
      effStr,
      lanceDur,
      helmDur,
      armorDur,
      damagedItems
    };
  }

  function calculateSeasonScore(state) {
    const statSum = state.stats.str + state.stats.agi + state.stats.rid + state.stats.end;
    const honorMultiplier = 0.6 + (state.honor / 100) * 0.6; // od 0.6x do 1.2x za rycerski honor
    const raw = (state.fame * 12) + (state.wins * 160) + Math.round(state.gold * 1.5) + (statSum * 25);
    return Math.max(0, Math.round(raw * honorMultiplier));
  }

  return {
    STORAGE_KEY,
    BEST_KEY,
    CATALOG,
    RIVALS,
    createDefaultState,
    findItem,
    resolveSlotKey,
    getCurrentRival,
    getRankTitle,
    getDerivedStats,
    calculateSeasonScore
  };
})();
