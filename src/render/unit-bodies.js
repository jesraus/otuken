// Ötüken - whose body a unit wears (no three.js here: the menus, the sound and the tests ask it too)
// unit types that wear another type's body (their weapon, shield and size tell them apart: KIT in entities.js)
export const BODY = {
  'magara:abra': 'magara', 'magara:yutpa': 'magara2', 'magara:kraken': 'kraken-hazine',   // (the serpents' caves)
  oduncu: 'villager', madenci: 'villager', crossbow: 'swordsman', bayonet: 'swordsman', longbow: 'archer', sharpshooter: 'rifleman',
  musketeer: 'yeniceri', baksi: 'karakam', ayinci: 'karakam', 'viking-ayinci': 'healer', lightcav: 'spearman', knight: 'swordsman', cuirassier: 'swordsman', atliokcu: 'archer', atliyeniceri: 'yeniceri',
  // (a people's own soldiers, until each has its own model)
  borulu: 'rifleman', alpatli: 'spearman', katafrakt: 'bizans-kumandan', rumatesi: 'karakam', seriarbalet: 'cin-kumandan', atesmizrak: 'cin-kumandan',
  olumsuz: 'sasani-kumandan', savasfili: 'filsurucu', berserker: 'viking-kumandan', huskarl: 'viking-kumandan',
};
// (owner 2026-12-22: men and women villagers were the same figure) every second villager is a woman; her voice follows the same
// rule (src/audio.js)
export const isWoman = (type, eid) => (eid & 1) === 1 && (type === 'villager' || BODY[type] === 'villager');
