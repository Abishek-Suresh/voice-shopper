// Common supermarket goods, including ones this shop does not stock.
// Used only to tell a real grocery from gibberish or a non-item word.
const WORDS = `
apple mango banana orange grapes watermelon pineapple pomegranate guava papaya
lemon lime coconut dates raisin raisins fig figs cherry berries strawberry blueberry
potato aloo carrot gajar beetroot radish cabbage gobhi cauliflower spinach palak
beans peas cucumber pumpkin brinjal eggplant okra bhindi drumstick ginger garlic
chilli chili mirchi capsicum corn mushroom lettuce broccoli zucchini
onion tomato rice wheat atta flour maida bread milk curd yogurt butter ghee cheese
paneer egg eggs chicken mutton fish prawn
dal toor moong chana rajma masoor urad
sugar salt jaggery oil mustard sunflower olive vinegar honey jam
tea coffee biscuit biscuits cookie cookies chips namkeen noodles pasta maggi
sauce ketchup pickle spices masala turmeric haldi cumin jeera coriander pepper
cinnamon cardamom clove bayleaf
soap shampoo toothpaste toothbrush detergent powder bleach dishwash
lotion cream perfume deodorant sanitary napkin tissue tissues
breadfruit jackfruit custard sapota chikoo dragonfruit kiwi avocado
cereal oats cornflakes muesli juice soda cola water
chocolate candy toffee icecream ice
flour semolina rava poha vermicelli
garlic ginger turmeric
aloo pyaz tamatar doodh chawal atta
aam seb kela santara anar tarbooj
palak gobhi shimla bhindi
soap shampoo toothpaste detergent
`.trim().split(/\s+/);

const PHRASES = ["dish soap", "hair oil", "washing powder", "green tea"];

const groceries = new Set(WORDS.filter((word) => word.length > 2));
for (const phrase of PHRASES) groceries.add(phrase);
const learnedGroceries = new Set();

export function useLearnedGroceries(names) {
  learnedGroceries.clear();
  for (const name of names || []) {
    const value = String(name || "").toLowerCase().trim();
    if (value.length >= 3) learnedGroceries.add(value);
  }
}

function stem(word) {
  if (word.endsWith("ies") && word.length > 5) return `${word.slice(0, -3)}y`;
  if (word.endsWith("es") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("s") && word.length > 4 && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

const DISPLAY = {
  aam: "mango",
  seb: "apple",
  kela: "banana",
  santara: "orange",
  anar: "pomegranate",
  tarbooj: "watermelon",
  aloo: "potato",
  gajar: "carrot",
  gobhi: "cauliflower",
  palak: "spinach",
  bhindi: "okra",
  mirchi: "chilli",
  pyaz: "onion",
  tamatar: "tomato",
  doodh: "milk",
  chawal: "rice",
  atta: "flour",
};

function known(word) {
  if (!word || word.length < 3) return "";
  if (learnedGroceries.has(word)) return DISPLAY[word] || word;
  if (groceries.has(word)) return DISPLAY[word] || word;
  const stemmed = stem(word);
  if (groceries.has(stemmed)) return DISPLAY[stemmed] || stemmed;
  return "";
}

export function groceryName(text) {
  const value = String(text || "")
    .toLowerCase()
    .replace(/[^a-z]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!value) return "";
  if (groceries.has(value)) return DISPLAY[value] || value;
  const words = value.split(" ").map(stem);
  for (let index = 0; index < words.length - 1; index += 1) {
    const pair = `${words[index]} ${words[index + 1]}`;
    if (groceries.has(pair)) return pair;
  }
  let best = "";
  for (const word of words) {
    const hit = known(word);
    if (hit.length > best.length) best = hit;
  }
  return best;
}
