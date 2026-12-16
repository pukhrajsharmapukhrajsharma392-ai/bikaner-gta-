import {
  CustomerGenderAge,
  CustomerPersonality,
  IngredientId,
  ShiftPhase,
  SnackId,
  VoiceProfile,
  WeatherType,
} from './types';

export const SNACK_NAMES: Record<SnackId, string> = {
  kachori: 'Pyaaz Kachori',
  samosa: 'Garam Samosa',
  bhujia: 'Bikaneri Bhujia',
  mirchi_bada: 'Mirchi Bada',
  jalebi: 'Kesar Jalebi',
  chai: 'Masala Chai',
};

export const SNACK_BASE_PRICES: Record<SnackId, number> = {
  kachori: 20,
  samosa: 18,
  bhujia: 40,
  mirchi_bada: 22,
  jalebi: 30,
  chai: 12,
};

export const SNACK_WHOLESALE_COST: Record<SnackId, number> = {
  kachori: 9,
  samosa: 8,
  bhujia: 20,
  mirchi_bada: 10,
  jalebi: 14,
  chai: 5,
};

export const INGREDIENT_NAMES: Record<IngredientId, string> = {
  dough: 'Maida-Besan Aata',
  filling: 'Pyaaz-Aloo Masala',
  milk: 'Taaza Doodh',
  water: 'Peene Ka Paani',
  tea_leaves: 'Assam Chai Patti',
  sugar: 'Meethi Cheeni',
  bhujia_stock: 'Thok Bikaneri Bhujia',
  packet: 'Packing Panni',
  batter: 'Kesariya Jalebi Ghol',
};

export const INGREDIENT_COSTS: Record<IngredientId, number> = {
  dough: 4,
  filling: 5,
  milk: 3,
  water: 1,
  tea_leaves: 2,
  sugar: 1,
  bhujia_stock: 16,
  packet: 2,
  batter: 10,
};

export interface DishRecipe {
  snack: SnackId;
  station: 'kadhai' | 'tea_stove' | 'prep_only';
  ingredients: Partial<Record<IngredientId, number>>;
  prepSeconds: number;
  cookSeconds: number;
  burnSeconds: number;
  stepsLabel: string;
}

export const DISH_RECIPES: Record<SnackId, DishRecipe> = {
  kachori: {
    snack: 'kachori',
    station: 'kadhai',
    ingredients: { dough: 1, filling: 1 },
    prepSeconds: 1.6,
    cookSeconds: 5.5,
    burnSeconds: 9.5,
    stepsLabel: 'Aata + Masala -> Loi Banao -> Kadhai mein Talo -> Sunahri Nikalo',
  },
  samosa: {
    snack: 'samosa',
    station: 'kadhai',
    ingredients: { dough: 1, filling: 1 },
    prepSeconds: 1.7,
    cookSeconds: 5.5,
    burnSeconds: 9.5,
    stepsLabel: 'Aata + Masala -> Tikona Samosa Modo -> Talo -> Sunahri Nikalo',
  },
  mirchi_bada: {
    snack: 'mirchi_bada',
    station: 'kadhai',
    ingredients: { dough: 1, filling: 1 },
    prepSeconds: 1.5,
    cookSeconds: 5.0,
    burnSeconds: 8.8,
    stepsLabel: 'Besan Aata + Mirch Masala -> Lapeto -> Kadhai mein Talo',
  },
  jalebi: {
    snack: 'jalebi',
    station: 'kadhai',
    ingredients: { batter: 1, sugar: 1 },
    prepSeconds: 1.2,
    cookSeconds: 4.2,
    burnSeconds: 7.5,
    stepsLabel: 'Jalebi Ghol + Cheeni -> Gol Chhalla Banao -> Chashni & Talo',
  },
  chai: {
    snack: 'chai',
    station: 'tea_stove',
    ingredients: { milk: 1, water: 1, tea_leaves: 1, sugar: 1 },
    prepSeconds: 1.2,
    cookSeconds: 4.5,
    burnSeconds: 8.5,
    stepsLabel: 'Doodh + Paani + Patti + Cheeni -> Ubalo & Hilao -> Cup mein Chhano',
  },
  bhujia: {
    snack: 'bhujia',
    station: 'prep_only',
    ingredients: { bhujia_stock: 1, packet: 1 },
    prepSeconds: 1.8,
    cookSeconds: 0,
    burnSeconds: 0,
    stepsLabel: 'Bhujia Stock + Panni -> Tol ke Packet Bandho -> Counter par Rakho',
  },
};

export const WEATHER_LABELS: Record<WeatherType, string> = {
  clear: 'Saaf Dhoop',
  cloudy: 'Baadal Chhaye',
  dusty: 'Dhool Bhari Aandhi',
  rain: 'Barsaat',
  thunderstorm: 'Bijli Aandhi-Toofan',
};

export const PERSONALITY_LABELS: Record<CustomerPersonality, string> = {
  patient: 'Shant / Patient',
  impatient: 'Utaavla',
  regular: 'Regular Gahak',
  frugal: 'Molbhav Wala',
  gourmet: 'Swad Ka Shaukeen',
};

export const SHIFT_PHASE_LABELS: Record<ShiftPhase, string> = {
  not_started: 'Kaam Shuru Nahi',
  morning_prep: 'Subah Ki Taiyari (Safai & Stock)',
  afternoon_service: 'Dupahar Seva (Customer Orders)',
  evening_rush: 'Shaam Ki Bheed (Final Orders)',
  closing_clean: 'Shaam Ki Safai & Hisaab',
  completed: 'Aaj Ka Kaam Poora (₹500 Mila)',
};

export function toMarwariDigits(n: number): string {
  return String(Math.max(0, Math.floor(n)));
}

export interface DialogueEntry {
  id: string;
  profile: VoiceProfile;
  speaker: string;
  text: string;
  clip: string;
}

export const DIALOGUE_DB: Record<string, DialogueEntry> = {
  // Player lines
  player_greet: {
    id: 'player_greet',
    profile: 'player',
    speaker: 'Ramesh (Aap)',
    text: 'Aavo sa, Ram Ram! Kya chahiye aapko?',
    clip: 'assets/audio/vo_player_greet.mp3',
  },
  player_take_order: {
    id: 'player_take_order',
    profile: 'player',
    speaker: 'Ramesh (Aap)',
    text: 'Haan sa, note kar liya, abhi kadhai mein taiyar karta hoon.',
    clip: 'assets/audio/vo_player_take_order.mp3',
  },
  player_confirm: {
    id: 'player_confirm',
    profile: 'player',
    speaker: 'Ramesh (Aap)',
    text: 'Thodi der ruko sa, abhi garamagaram bana deta hoon.',
    clip: 'assets/audio/vo_player_confirm.mp3',
  },
  player_serve: {
    id: 'player_serve',
    profile: 'player',
    speaker: 'Ramesh (Aap)',
    text: 'Lo sa, aapka order taiyar hai! Garamagaram khao.',
    clip: 'assets/audio/vo_player_serve.mp3',
  },
  player_stock_low: {
    id: 'player_stock_low',
    profile: 'player',
    speaker: 'Ramesh (Aap)',
    text: 'Bhaya, saamaan khatam ho gaya, mangwana padega.',
    clip: 'assets/audio/vo_player_stock_low.mp3',
  },
  player_good_day: {
    id: 'player_good_day',
    profile: 'player',
    speaker: 'Ramesh (Aap)',
    text: 'Aaj toh dhandha ghana badhiya chala!',
    clip: 'assets/audio/vo_player_good_day.mp3',
  },
  player_owner_ask: {
    id: 'player_owner_ask',
    profile: 'player',
    speaker: 'Ramesh (Aap)',
    text: 'Ram Ram Sethji, aaj ka kaam shuru karein kya?',
    clip: 'assets/audio/vo_player_owner_ask.mp3',
  },
  player_burnt: {
    id: 'player_burnt',
    profile: 'player',
    speaker: 'Ramesh (Aap)',
    text: 'Arre Ram! Zyada sik gayi, dubara banani padegi.',
    clip: 'assets/audio/vo_player_burnt.mp3',
  },
  player_salary_yay: {
    id: 'player_salary_yay',
    profile: 'player',
    speaker: 'Ramesh (Aap)',
    text: 'Dhanyavaad Sethji! Aaj ka kaam imaandari se poora kiya.',
    clip: 'assets/audio/vo_player_salary_yay.mp3',
  },

  // Owner (Bhanwarlalji) lines
  owner_offer: {
    id: 'owner_offer',
    profile: 'owner',
    speaker: 'Bhanwarlalji (Malik)',
    text: 'Ram Ram Bhaya! Poora din mehnat karega toh ₹500 dihadi milegi.',
    clip: 'assets/audio/vo_employer_offer.mp3',
  },
  owner_morning: {
    id: 'owner_morning',
    profile: 'owner',
    speaker: 'Bhanwarlalji (Malik)',
    text: 'Ram Ram Bhaya! Subah ki safai kar, saamaan check kar aur taaza nashta taiyar rakh.',
    clip: 'assets/audio/vo_owner_morning.mp3',
  },
  owner_warn: {
    id: 'owner_warn',
    profile: 'owner',
    speaker: 'Bhanwarlalji (Malik)',
    text: 'Dhyan rakh Bhaya! Maal jalna nahi chahiye aur gahak ko time se paros.',
    clip: 'assets/audio/vo_owner_warn.mp3',
  },
  owner_stock_ok: {
    id: 'owner_stock_ok',
    profile: 'owner',
    speaker: 'Bhanwarlalji (Malik)',
    text: 'Chinta mat kar, maine thok mandi se saamaan mangwa liya hai, abhi aayega.',
    clip: 'assets/audio/vo_owner_stock_ok.mp3',
  },
  owner_salary: {
    id: 'owner_salary',
    profile: 'owner',
    speaker: 'Bhanwarlalji (Malik)',
    text: 'Shabash Bhaya! Imaandari se poora kaam kiya, ye lo tumhari ₹500 dihadi.',
    clip: 'assets/audio/vo_owner_salary.mp3',
  },

  // Customer order & feedback lines
  cust_m_order1: {
    id: 'cust_m_order1',
    profile: 'cust_m',
    speaker: 'Gahak',
    text: 'Bhaya, mujhe do kachori aur ek chai de do.',
    clip: 'assets/audio/vo_cust_m_order1.mp3',
  },
  cust_m_order2: {
    id: 'cust_m_order2',
    profile: 'cust_m',
    speaker: 'Gahak',
    text: 'Bhaya, ek mirchi bada aur ek kesar jalebi dena sa.',
    clip: 'assets/audio/vo_cust_m_order2.mp3',
  },
  cust_m_happy: {
    id: 'cust_m_happy',
    profile: 'cust_m',
    speaker: 'Gahak',
    text: 'Wah sa, kachori toh ghani badhiya hai! Asli Bikaneri swaad!',
    clip: 'assets/audio/vo_cust_m_happy.mp3',
  },
  cust_m_unhappy: {
    id: 'cust_m_unhappy',
    profile: 'cust_m',
    speaker: 'Gahak',
    text: 'Bhaya, ismein swaad kam hai, thoda dhyan se banao.',
    clip: 'assets/audio/vo_cust_m_unhappy.mp3',
  },
  cust_m_impatient: {
    id: 'cust_m_impatient',
    profile: 'cust_m',
    speaker: 'Gahak',
    text: 'Arre Bhaya, ghani der laga di! Hum jaa rahe hain!',
    clip: 'assets/audio/vo_cust_m_impatient.mp3',
  },
  cust_f_order1: {
    id: 'cust_f_order1',
    profile: 'cust_f',
    speaker: 'Gahak',
    text: 'Bhaya, do samosa aur ek packet bhujia baandh dena.',
    clip: 'assets/audio/vo_cust_f_order1.mp3',
  },
  cust_f_order2: {
    id: 'cust_f_order2',
    profile: 'cust_f',
    speaker: 'Gahak',
    text: 'Bhaya, do kachori aur do masala chai fatafat de do.',
    clip: 'assets/audio/vo_cust_f_order2.mp3',
  },
  cust_f_happy: {
    id: 'cust_f_happy',
    profile: 'cust_f',
    speaker: 'Gahak',
    text: 'Ghana badhiya nashta hai sa, phir aayenge!',
    clip: 'assets/audio/vo_cust_f_happy.mp3',
  },
  cust_f_wrong: {
    id: 'cust_f_wrong',
    profile: 'cust_f',
    speaker: 'Gahak',
    text: 'Arre yeh kya de diya? Mera order yeh nahi tha!',
    clip: 'assets/audio/vo_cust_f_wrong.mp3',
  },
  cust_old_order: {
    id: 'cust_old_order',
    profile: 'cust_old',
    speaker: 'Gahak',
    text: 'Beta, do garam chai aur thodi Bikaneri bhujia de de.',
    clip: 'assets/audio/vo_cust_old_order.mp3',
  },
  cust_old_happy: {
    id: 'cust_old_happy',
    profile: 'cust_old',
    speaker: 'Gahak',
    text: 'Jeeto raho beta, ghana swadisht banaya hai.',
    clip: 'assets/audio/vo_cust_old_happy.mp3',
  },
  cust_old_burnt: {
    id: 'cust_old_burnt',
    profile: 'cust_old',
    speaker: 'Gahak',
    text: 'Arre beta, yeh toh jal gaya! Hum nahi khayenge, dubara bana.',
    clip: 'assets/audio/vo_cust_old_burnt.mp3',
  },
  cust_young_order: {
    id: 'cust_young_order',
    profile: 'cust_young',
    speaker: 'Gahak',
    text: 'Bhaiya, ek samosa, ek mirchi bada aur ek chai jaldi do!',
    clip: 'assets/audio/vo_cust_young_order.mp3',
  },
  cust_young_price: {
    id: 'cust_young_price',
    profile: 'cust_young',
    speaker: 'Gahak',
    text: 'Daam thoda zyada hai Bhaya, par maal achha rakhna!',
    clip: 'assets/audio/vo_cust_young_price.mp3',
  },
  delivery_arrive: {
    id: 'delivery_arrive',
    profile: 'delivery',
    speaker: 'Delivery Wala',
    text: 'O Bhaya! Tumhara saamaan aur bori aa gayi hai, sambhal le!',
    clip: 'assets/audio/vo_delivery_arrive.mp3',
  },
  competitor_taunt: {
    id: 'competitor_taunt',
    profile: 'competitor',
    speaker: 'Pratidwandwi Seth',
    text: 'Dekhte hain tumhara dhandha kitna chalta hai, hamare gahak toh pakke hain!',
    clip: 'assets/audio/vo_competitor_taunt.mp3',
  },
};

export function pickOrderDialogueClip(genderAge: CustomerGenderAge): string {
  if (genderAge === 'f') return Math.random() > 0.5 ? 'assets/audio/vo_cust_f_order1.mp3' : 'assets/audio/vo_cust_f_order2.mp3';
  if (genderAge === 'old') return 'assets/audio/vo_cust_old_order.mp3';
  if (genderAge === 'young') return 'assets/audio/vo_cust_young_order.mp3';
  return Math.random() > 0.5 ? 'assets/audio/vo_cust_m_order1.mp3' : 'assets/audio/vo_cust_m_order2.mp3';
}

export function pickCustomerReactionClip(
  genderAge: CustomerGenderAge,
  outcome: 'happy' | 'unhappy' | 'wrong' | 'burnt' | 'impatient' | 'price'
): { clip: string; text: string } {
  if (outcome === 'wrong') return { clip: DIALOGUE_DB.cust_f_wrong.clip, text: DIALOGUE_DB.cust_f_wrong.text };
  if (outcome === 'burnt') return { clip: DIALOGUE_DB.cust_old_burnt.clip, text: DIALOGUE_DB.cust_old_burnt.text };
  if (outcome === 'impatient') return { clip: DIALOGUE_DB.cust_m_impatient.clip, text: DIALOGUE_DB.cust_m_impatient.text };
  if (outcome === 'price') return { clip: DIALOGUE_DB.cust_young_price.clip, text: DIALOGUE_DB.cust_young_price.text };
  if (outcome === 'unhappy') return { clip: DIALOGUE_DB.cust_m_unhappy.clip, text: DIALOGUE_DB.cust_m_unhappy.text };

  if (genderAge === 'f') return { clip: DIALOGUE_DB.cust_f_happy.clip, text: DIALOGUE_DB.cust_f_happy.text };
  if (genderAge === 'old') return { clip: DIALOGUE_DB.cust_old_happy.clip, text: DIALOGUE_DB.cust_old_happy.text };
  return { clip: DIALOGUE_DB.cust_m_happy.clip, text: DIALOGUE_DB.cust_m_happy.text };
}

export const CHAPTERS = [
  {
    title: 'Chapter 1: Nayi Shuruaat',
    objective: 'Kote Gate ke paas Bhanwarji ka Kachori Thela dhoondho aur kaam maango',
  },
  {
    title: 'Chapter 2: Pehli Asli Dihadi',
    objective: 'Rasoi se nashta bana kar gahakon ko paroso — poora din kaam karke ₹500 kamao',
  },
  {
    title: 'Chapter 3: Mehnat Ki Bachat',
    objective: 'Mehnat karke kam se kam ₹5,000 jama karo',
  },
  {
    title: 'Chapter 4: Pehli Dukaan',
    objective: '₹5,000 ki "Chhoti Kachori Dukaan" kharido',
  },
  {
    title: 'Chapter 5: Apna Dhandha',
    objective: 'Apni dukaan mein kachha maal bharo, banao aur gahakon ko paroso',
  },
  {
    title: 'Chapter 6: Dukaan Ki Tarakki',
    objective: 'Laptop se dukaan ka saamaan ya equipment upgrade karo',
  },
  {
    title: 'Chapter 7: Muqabala',
    objective: 'Shehar ke competitors se apni Saakh (25+) badhao',
  },
  {
    title: 'Chapter 8: Karobar Ka Vistar',
    objective: 'Doosri ya badi dukaan kharid kar business failao',
  },
  {
    title: 'Chapter 9: Mhara Ghar',
    objective: 'Residential Colony mein khud ka ghar kharido aur aaram karo',
  },
  {
    title: 'Chapter 10: Bikaner Ka Seth',
    objective: 'Shehar ka naamchi vyapari bano — ₹50,000 punji aur 60+ Saakh!',
  },
];

export const NPC_PASSERBY_LINES = [
  { text: 'Kidhar jaa rahe ho sa? Ram Ram!', clip: 'assets/audio/vo_npc_greet.mp3', profile: 'cust_m' as VoiceProfile },
  { text: 'Aaj Kote Gate bazaar mein ghani chahal-pahal hai sa.', clip: 'assets/audio/vo_npc_ask.mp3', profile: 'cust_m' as VoiceProfile },
  { text: 'Bhaya, tumhara dhandha toh ghana badhiya chal raha hai!', clip: 'assets/audio/vo_friend_praise.mp3', profile: 'cust_m' as VoiceProfile },
  { text: 'Subah ki taaza kachori ka toh jawaab hi nahi!', clip: 'assets/audio/vo_npc_greet.mp3', profile: 'cust_old' as VoiceProfile },
  { text: 'Junagarh Qila ke paas tourists ghane aate hain aajkal.', clip: 'assets/audio/vo_npc_ask.mp3', profile: 'cust_f' as VoiceProfile },
];

export function formatMarwariTime(minutes: number): string {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const min = m % 60;
  const hh = String(h).padStart(2, '0');
  const mm = String(min).padStart(2, '0');
  let period = 'Subah';
  if (h >= 12 && h < 17) period = 'Dupahar';
  else if (h >= 17 && h < 20) period = 'Shaam';
  else if (h >= 20 || h < 5) period = 'Raat';
  return `${hh}:${mm} ${period}`;
}

export function getLocalityName(x: number, z: number): string {
  const r = Math.hypot(x, z);
  if (r < 28) return 'Kote Gate Chowk';
  if (Math.hypot(x - 240, z + 210) < 120) return 'Junagarh Qila Parisar';
  if (Math.hypot(x - 459, z + 439) < 115) return 'Soorsagar Lake (Sur Sagar)';
  if (Math.hypot(x - 349, z + 501) < 55) return 'Goal Park, Bikaner';
  if (Math.hypot(x - 299, z + 4) < 35) return 'Indira / Sardul Fountain Circle';
  if (Math.hypot(x - 606.5, z + 134.7) < 75) return 'District Collectorate Parisar';
  if (Math.hypot(x - 852.6, z - 63.7) < 110) return 'Public Park & Reservoir';
  if (Math.hypot(x - 858, z + 101) < 95) return 'Rathkhana Colony';
  if (Math.hypot(x - 858, z + 577) < 105) return 'Hanuman Hatha, Bikaner';
  if (Math.hypot(x - 36.5, z + 902.7) < 110) return 'Kuchilpura Mohalla';
  if (Math.hypot(x + 74, z + 52) < 42) return 'Minerva Cinema (KEM Rd)';
  if (Math.hypot(x - 1265, z - 339) < 110) return 'Museum Circle (Ganga Museum)';
  if (Math.hypot(x + 760, z + 4) < 130) return 'Bikaner Junction Station';
  if (Math.hypot(x - 880, z + 180) < 160) return 'Sadul Ganj & Public Park';
  if (Math.hypot(x + 280, z + 880) < 165) return 'Shri Laxminath Mandir Marg';
  if (Math.hypot(x - 920, z - 920) < 230) return 'Karni Nagar Bhujia Mandi';
  if (r > 1580) return 'Bikaner 2 km Bypass Ring';
  if (z > 650 && Math.abs(x) < 620) return 'Ganga Shahar Road';
  if (x < -950) return 'Gajner Highway, Bikaner';
  if (x > 80 && Math.abs(z + 80) < 240) return 'KEM Road Bazaar';
  if (x < -30 && z > -160 && z < 160) return 'Station Road';
  if (z > 38 && Math.abs(x) < 320) return 'Residential Colony';
  if (z < -260) return 'Naya Shahar, Bikaner';
  if (x > 300) return 'Rani Bazaar, Bikaner';
  return 'Mukhya Bazaar, Bikaner';
}
