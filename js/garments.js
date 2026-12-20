// Garment types, the measurements each one needs, and quick style choices.
// Measurements are in inches. Edit this file to match the shop's own way of measuring.

const NECK_FRONT = ['Round', 'U', 'V', 'Boat', 'Square', 'Sweetheart', 'Collar', 'High neck'];
const NECK_BACK = ['Round', 'U', 'Deep U', 'V', 'Boat', 'Square', 'Dori / knot', 'Keyhole'];
const SLEEVE_W = ['Sleeveless', 'Cap', 'Short', 'Elbow', '3/4', 'Full', 'Puff'];

export const GARMENTS = [
  {
    key: 'blouse', name: 'Blouse', icon: '👚', cats: ['women'], price: 450,
    fields: [
      ['length', 'Blouse length'], ['shoulder', 'Shoulder'], ['bust', 'Bust / chest'], ['underbust', 'Under bust'],
      ['waist', 'Waist'], ['armhole', 'Armhole'], ['sleeveLen', 'Sleeve length'], ['sleeveRound', 'Sleeve round'],
      ['frontNeck', 'Front neck depth'], ['backNeck', 'Back neck depth'], ['point', 'Point (apex)'],
    ],
    options: [
      ['frontNeck', 'Front neck', NECK_FRONT], ['backNeck', 'Back neck', NECK_BACK], ['sleeve', 'Sleeve', SLEEVE_W],
      ['opening', 'Opening', ['Front hooks', 'Back hooks', 'Side zip', 'Back zip']],
      ['lining', 'Lining', ['Yes', 'No']], ['padding', 'Padding', ['Yes', 'No']], ['work', 'Work', ['None', 'Aari', 'Embroidery', 'Piping', 'Lace']],
    ],
  },
  {
    key: 'mBlouse', name: 'Model blouse', icon: '✨', cats: ['women'], price: 500,
    fields: [
      ['length', 'Blouse length'], ['shoulder', 'Shoulder'], ['bust', 'Bust / chest'], ['underbust', 'Under bust'],
      ['waist', 'Waist'], ['armhole', 'Armhole'], ['sleeveLen', 'Sleeve length'], ['sleeveRound', 'Sleeve round'],
      ['frontNeck', 'Front neck depth'], ['backNeck', 'Back neck depth'], ['point', 'Point (apex)'],
    ],
    options: [
      ['model', 'Model', ['Princess cut', 'Katori', 'Collar', 'High neck', 'Boat neck', 'Puff sleeve', 'Back open']],
      ['frontNeck', 'Front neck', NECK_FRONT], ['backNeck', 'Back neck', NECK_BACK], ['sleeve', 'Sleeve', SLEEVE_W],
      ['opening', 'Opening', ['Front hooks', 'Back hooks', 'Side zip', 'Back zip']],
      ['lining', 'Lining', ['Yes', 'No']], ['padding', 'Padding', ['Yes', 'No']],
    ],
  },
  {
    key: 'aari', name: 'Aari work', icon: '🪷', cats: ['women', 'kids'], price: 1500,
    fields: [],
    options: [['area', 'Where', ['Sleeve', 'Back neck', 'Front neck', 'Full blouse', 'Border', 'Full design']], ['level', 'Work', ['Simple', 'Medium', 'Heavy', 'Bridal']]],
  },
  {
    key: 'embroidery', name: 'Embroidery', icon: '🌸', cats: ['women', 'men', 'kids'], price: 500,
    fields: [],
    options: [['area', 'Where', ['Sleeve', 'Neck', 'Border', 'Full']], ['type', 'Type', ['Machine', 'Hand', 'Mirror', 'Zardosi']]],
  },
  {
    key: 'chudiTop', name: 'Chudidhar / Kurti top', icon: '👗', cats: ['women', 'kids'], price: 550,
    fields: [
      ['length', 'Top length'], ['shoulder', 'Shoulder'], ['chest', 'Chest'], ['waist', 'Waist'], ['hip', 'Hip / seat'],
      ['armhole', 'Armhole'], ['sleeveLen', 'Sleeve length'], ['sleeveRound', 'Sleeve round'],
      ['frontNeck', 'Front neck depth'], ['backNeck', 'Back neck depth'], ['slit', 'Slit length'],
    ],
    options: [
      ['frontNeck', 'Front neck', NECK_FRONT], ['backNeck', 'Back neck', NECK_BACK], ['sleeve', 'Sleeve', SLEEVE_W],
      ['cut', 'Cut', ['Straight', 'A-line', 'Anarkali', 'Umbrella', 'Princess']],
      ['lining', 'Lining', ['Yes', 'No']], ['work', 'Work', ['None', 'Aari', 'Embroidery', 'Piping', 'Lace']],
    ],
  },
  {
    key: 'chudiBottom', name: 'Chudidhar / Salwar pant', icon: '👖', cats: ['women', 'kids'], price: 300,
    fields: [
      ['length', 'Pant length'], ['waist', 'Waist'], ['hip', 'Hip / seat'], ['thigh', 'Thigh'], ['knee', 'Knee'],
      ['calf', 'Calf'], ['bottom', 'Bottom / ankle'],
    ],
    options: [
      ['style', 'Style', ['Chudidhar', 'Salwar', 'Patiala', 'Straight pant', 'Palazzo', 'Dhoti']],
      ['waistband', 'Waist', ['Elastic', 'Nada / string', 'Elastic + nada', 'Side zip']],
      ['pocket', 'Pocket', ['No', 'Yes']],
    ],
  },
  {
    key: 'saree', name: 'Saree fall & pico', icon: '🥻', cats: ['women'], price: 150,
    fields: [],
    options: [
      ['work', 'Work', ['Fall + pico', 'Fall only', 'Pico only', 'Tassels / kuchu', 'Pre-pleating']],
    ],
  },
  {
    key: 'lehenga', name: 'Lehenga / Skirt', icon: '💃', cats: ['women', 'kids'], price: 800,
    fields: [['length', 'Length'], ['waist', 'Waist'], ['hip', 'Hip'], ['flare', 'Bottom flare']],
    options: [
      ['style', 'Style', ['Kali', 'Umbrella', 'Mermaid', 'Pavadai', 'Straight']],
      ['waistband', 'Waist', ['Elastic', 'Nada / string', 'Hook + zip']], ['lining', 'Lining', ['Yes', 'No']],
      ['work', 'Work', ['None', 'Aari', 'Embroidery', 'Lace', 'Border']],
    ],
  },
  {
    key: 'frock', name: 'Frock / Gown', icon: '👧', cats: ['kids', 'women'], price: 500,
    fields: [
      ['length', 'Full length'], ['shoulder', 'Shoulder'], ['chest', 'Chest'], ['waist', 'Waist'], ['armhole', 'Armhole'],
      ['sleeveLen', 'Sleeve length'], ['yoke', 'Yoke length'],
    ],
    options: [
      ['frontNeck', 'Neck', ['Round', 'U', 'V', 'Square', 'Collar', 'Boat']], ['sleeve', 'Sleeve', SLEEVE_W],
      ['opening', 'Opening', ['Back zip', 'Back buttons', 'Back hooks']], ['lining', 'Lining', ['Yes', 'No']],
    ],
  },
  {
    key: 'shirt', name: 'Shirt', icon: '👔', cats: ['men', 'kids'], price: 450,
    fields: [
      ['length', 'Shirt length'], ['shoulder', 'Shoulder'], ['chest', 'Chest'], ['stomach', 'Stomach / waist'],
      ['seat', 'Seat / hip'], ['sleeveLen', 'Sleeve length'], ['cuff', 'Cuff / sleeve round'], ['collar', 'Collar / neck'],
    ],
    options: [
      ['sleeve', 'Sleeve', ['Full', 'Half']], ['collarType', 'Collar', ['Regular', 'Mandarin / Chinese', 'Button-down', 'Cutaway']],
      ['pocket', 'Pocket', ['None', '1 pocket', '2 pockets']], ['fit', 'Fit', ['Regular', 'Slim', 'Loose']],
      ['bottomCut', 'Bottom', ['Round', 'Straight']],
    ],
  },
  {
    key: 'pant', name: 'Pant / Trouser', icon: '👖', cats: ['men', 'kids'], price: 500,
    fields: [
      ['length', 'Pant length'], ['waist', 'Waist'], ['seat', 'Seat / hip'], ['thigh', 'Thigh'], ['knee', 'Knee'],
      ['bottom', 'Bottom'], ['rise', 'Rise / fly'],
    ],
    options: [
      ['pleat', 'Pleats', ['No pleat', 'Single pleat', 'Double pleat']], ['pocket', 'Back pocket', ['None', '1', '2']],
      ['fit', 'Fit', ['Regular', 'Slim', 'Loose']], ['loops', 'Belt loops', ['Yes', 'No']],
    ],
  },
  {
    key: 'kurta', name: 'Kurta (men)', icon: '🧥', cats: ['men', 'kids'], price: 550,
    fields: [
      ['length', 'Kurta length'], ['shoulder', 'Shoulder'], ['chest', 'Chest'], ['stomach', 'Stomach'], ['seat', 'Seat'],
      ['sleeveLen', 'Sleeve length'], ['cuff', 'Cuff'], ['collar', 'Collar / neck'],
    ],
    options: [
      ['collarType', 'Collar', ['Mandarin', 'Round neck', 'Regular']], ['sleeve', 'Sleeve', ['Full', 'Half']],
      ['slit', 'Side slit', ['Yes', 'No']], ['pocket', 'Pocket', ['None', '1', '2']],
    ],
  },
  {
    key: 'uniShirt', name: 'School uniform shirt', icon: '🎒', cats: ['kids'], price: 350,
    fields: [
      ['length', 'Shirt length'], ['shoulder', 'Shoulder'], ['chest', 'Chest'], ['stomach', 'Waist'],
      ['sleeveLen', 'Sleeve length'], ['collar', 'Collar / neck'],
    ],
    options: [
      ['school', 'School', []], ['sleeve', 'Sleeve', ['Half', 'Full']], ['pocket', 'Pocket', ['1 pocket', 'None']],
    ],
  },
  {
    key: 'uniBottom', name: 'School pant / skirt / pinafore', icon: '🏫', cats: ['kids'], price: 350,
    fields: [
      ['length', 'Length'], ['waist', 'Waist'], ['seat', 'Seat / hip'], ['chest', 'Chest (pinafore)'], ['bottom', 'Bottom'],
    ],
    options: [
      ['school', 'School', []], ['style', 'Type', ['Full pant', 'Half pant', 'Skirt', 'Pinafore', 'Overcoat']],
      ['waistband', 'Waist', ['Elastic', 'Button + zip', 'Elastic sides']],
    ],
  },
  {
    key: 'alteration', name: 'Alteration', icon: '🪡', cats: ['women', 'men', 'kids'], price: 100,
    fields: [],
    options: [
      ['work', 'Work', ['Loosen', 'Tighten', 'Shorten', 'Lengthen', 'Zip change', 'Repair', 'Hemming']],
    ],
  },
  {
    key: 'other', name: 'Other', icon: '🧵', cats: ['women', 'men', 'kids'], price: 0,
    fields: [],
    options: [],
  },
];

export const G = Object.fromEntries(GARMENTS.map(g => [g.key, g]));

export const CATS = [
  { key: 'women', label: 'Women' },
  { key: 'men', label: 'Men' },
  { key: 'kids', label: 'Kids' },
];

export const FIT_SOURCES = [
  { key: 'measure', label: 'Measurements', icon: '📏' },
  { key: 'sample', label: 'Old dress given for size', icon: '👕' },
  { key: 'none', label: 'No size needed', icon: '—' },
];
