// Shared item catalog. apps/client/src/shared/game-data/items.ts must stay an exact copy;
// a client test compares both files.

export type EquipmentSlot = 'head' | 'body' | 'legs' | 'feet' | 'hand' | 'back';

export type ItemCategory =
  'material' | 'supply' | 'tool' | 'equipment' | 'quest';

export interface ItemDefinition {
  name: string;
  icon: string;
  category: ItemCategory;
  stack: number;
  slot?: EquipmentSlot;
  description: string;
}

export const INVENTORY_SLOTS = 24;
export const MEDICAL_STATION_HEAL = 60;

export const EQUIPMENT_SLOTS: readonly EquipmentSlot[] = [
  'head',
  'body',
  'legs',
  'feet',
  'hand',
  'back',
];

export const EQUIPMENT_SLOT_LABELS: Record<EquipmentSlot, string> = {
  head: 'Đầu',
  body: 'Thân',
  legs: 'Chân',
  feet: 'Giày',
  hand: 'Tay cầm',
  back: 'Lưng',
};

export const STARTING_EQUIPMENT: Record<EquipmentSlot, string | null> = {
  head: null,
  body: 'life_vest',
  legs: 'cloth_pants',
  feet: 'cloth_shoes',
  hand: null,
  back: 'small_bag',
};

export const ITEMS: Record<string, ItemDefinition> = {
  bio_material: {
    name: 'Vật liệu sinh học',
    icon: '🌿',
    category: 'material',
    stack: 99,
    description: 'Thu hoạch bền vững từ nhà kính.',
  },
  wood: {
    name: 'Gỗ',
    icon: '🪵',
    category: 'material',
    stack: 99,
    description: 'Chặt cây bằng rìu hoặc nhặt gỗ trôi dạt ở bờ biển.',
  },
  branch: {
    name: 'Cành khô',
    icon: '🥢',
    category: 'material',
    stack: 99,
    description: 'Nhặt dưới tán rừng; dùng làm công cụ và nhiên liệu.',
  },
  leaf: {
    name: 'Lá dừa',
    icon: '🍃',
    category: 'material',
    stack: 99,
    description: 'Hái ở cây dừa ven biển để lợp mái.',
  },
  fiber: {
    name: 'Sợi thực vật',
    icon: '🌾',
    category: 'material',
    stack: 99,
    description: 'Thu ở bụi cây; 3 sợi bện thành 1 dây.',
  },
  cloth: {
    name: 'Vải thô',
    icon: '🧶',
    category: 'material',
    stack: 99,
    description: 'Dệt từ sợi thực vật tại bàn kế hoạch.',
  },
  charcoal: {
    name: 'Than',
    icon: '⬛',
    category: 'material',
    stack: 99,
    description: 'Đốt gỗ thành than tại bếp lửa.',
  },
  rope: {
    name: 'Dây',
    icon: '🪢',
    category: 'material',
    stack: 99,
    description: 'Bện từ sợi thực vật.',
  },
  stone: {
    name: 'Đá',
    icon: '🪨',
    category: 'material',
    stack: 99,
    description: 'Nhặt sỏi bằng tay hoặc khai thác tảng đá bằng cuốc.',
  },
  iron_ore: {
    name: 'Quặng sắt',
    icon: '🧲',
    category: 'material',
    stack: 99,
    description: 'Mạch quặng hiếm trong rừng sâu và mỏ đá trên đồi.',
  },
  thick_hide: {
    name: 'Da dày',
    icon: '🟫',
    category: 'material',
    stack: 99,
    description: 'Da thú dùng may áo giữ ấm tùy chọn.',
  },
  iron_bar: {
    name: 'Thỏi sắt',
    icon: '🔩',
    category: 'material',
    stack: 99,
    description: 'Kim loại luyện tại lò nung.',
  },
  herb: {
    name: 'Dược liệu',
    icon: '🌿',
    category: 'material',
    stack: 99,
    description: 'Cây thuốc dùng cho dự án và chăm sóc sức khỏe.',
  },
  glass: {
    name: 'Thủy tinh',
    icon: '🔷',
    category: 'material',
    stack: 99,
    description: 'Vật liệu trong suốt cho công trình.',
  },
  refined_metal: {
    name: 'Kim loại tinh luyện',
    icon: '⚙️',
    category: 'material',
    stack: 99,
    description: 'Kim loại dùng trong công trình nâng cao.',
  },
  sap: {
    name: 'Nhựa cây',
    icon: '🟠',
    category: 'material',
    stack: 99,
    description: 'Nhựa cây dùng để cách điện.',
  },
  clay: {
    name: 'Đất sét',
    icon: '🟤',
    category: 'material',
    stack: 99,
    description: 'Đất sét dùng để dựng lò nung.',
  },
  metal_nail: {
    name: 'Đinh kim loại',
    icon: '📌',
    category: 'material',
    stack: 99,
    description: 'Đinh dùng cho công trình hàng hải.',
  },
  sailcloth: {
    name: 'Vải buồm',
    icon: '⛵',
    category: 'material',
    stack: 99,
    description: 'Vải bền dùng cho buồm.',
  },
  electrical_part: {
    name: 'Linh kiện điện',
    icon: '🔌',
    category: 'material',
    stack: 99,
    description: 'Linh kiện dùng trong các hệ thống điện.',
  },
  plank: {
    name: 'Ván gỗ',
    icon: '🟫',
    category: 'material',
    stack: 99,
    description: 'Xẻ từ 2 gỗ tại bàn kế hoạch của trại.',
  },
  scrap: {
    name: 'Linh kiện phế liệu',
    icon: '⚙️',
    category: 'material',
    stack: 99,
    description: 'Mảnh thiết bị cũ quanh điểm cao vô tuyến.',
  },
  raw_water: {
    name: 'Nước thô',
    icon: '🫗',
    category: 'supply',
    stack: 20,
    description: 'Cần đun sôi trước khi uống.',
  },
  clean_water: {
    name: 'Nước sạch',
    icon: '💧',
    category: 'supply',
    stack: 20,
    description: 'Đun từ nước thô tại bếp lửa.',
  },
  meal: {
    name: 'Suất ăn',
    icon: '🍱',
    category: 'supply',
    stack: 20,
    description: 'Khẩu phần dự trữ.',
  },
  raw_food: {
    name: 'Nguyên liệu thức ăn',
    icon: '🥩',
    category: 'supply',
    stack: 20,
    description: 'Cần nấu trước khi ăn.',
  },
  raw_fish: {
    name: 'Cá tươi',
    icon: '🐟',
    category: 'supply',
    stack: 20,
    description: 'Cá câu được ở hồ hoặc bờ biển; cần nướng trước khi ăn.',
  },
  cooked_fish: {
    name: 'Cá nướng',
    icon: '🐟',
    category: 'supply',
    stack: 20,
    description: 'Cá nướng tại bếp lửa.',
  },
  seed: {
    name: 'Hạt giống',
    icon: '🌱',
    category: 'material',
    stack: 99,
    description: 'Gieo ở luống trồng.',
  },
  native_seed: {
    name: 'Hạt cây bản địa',
    icon: '🌱',
    category: 'material',
    stack: 99,
    description: 'Giống cây thực phẩm thu thập bền vững gần hồ.',
  },
  bandage: {
    name: 'Băng vải',
    icon: '🩹',
    category: 'supply',
    stack: 20,
    description: 'Sơ cứu vết thương.',
  },
  parachute_line: {
    name: 'Cuộn dây dù',
    icon: '🧵',
    category: 'quest',
    stack: 10,
    description: 'Vật phẩm nhiệm vụ từ điểm rơi dù.',
  },
  rescue_scrap: {
    name: 'Mảnh kim loại cứu hộ',
    icon: '🔩',
    category: 'quest',
    stack: 10,
    description: 'Vật phẩm nhiệm vụ từ điểm rơi dù.',
  },
  repair_kit: {
    name: 'Bộ sửa chữa',
    icon: '🧰',
    category: 'quest',
    stack: 10,
    description: 'Dụng cụ sửa chữa nhiệm vụ.',
  },
  loaned_coat: {
    name: 'Áo giữ ấm của Mai',
    icon: '🧥',
    category: 'quest',
    stack: 1,
    slot: 'body',
    description: 'Áo nhiệm vụ mượn từ Mai để đi cao nguyên.',
  },
  warm_coat: {
    name: 'Áo giữ ấm',
    icon: '🧥',
    category: 'equipment',
    stack: 1,
    slot: 'body',
    description: 'Áo chế tạo để đi cao nguyên.',
  },
  stone_axe: {
    name: 'Rìu đá',
    icon: '🪓',
    category: 'tool',
    stack: 1,
    slot: 'hand',
    description: 'Cầm trên tay để chặt cây lấy gỗ.',
  },
  garden_hoe: {
    name: 'Cuốc làm vườn',
    icon: '🌱',
    category: 'tool',
    stack: 1,
    slot: 'hand',
    description: 'Dụng cụ chăm sóc luống trồng.',
  },
  cave_lantern: {
    name: 'Đèn thám hiểm',
    icon: '🏮',
    category: 'tool',
    stack: 1,
    slot: 'hand',
    description: 'Soi đường và đọc các mốc trong hang.',
  },
  fishing_rod: {
    name: 'Cần câu',
    icon: '🎣',
    category: 'tool',
    stack: 1,
    slot: 'hand',
    description: 'Dùng để câu cá tại hồ hoặc bờ biển.',
  },
  stone_pickaxe: {
    name: 'Cuốc đá',
    icon: '⛏️',
    category: 'tool',
    stack: 1,
    slot: 'hand',
    description: 'Cầm trên tay để khai thác đá và quặng sắt.',
  },
  life_vest: {
    name: 'Áo phao cứu hộ',
    icon: '🦺',
    category: 'equipment',
    stack: 1,
    slot: 'body',
    description: 'Trang phục khi tiếp đất.',
  },
  cloth_pants: {
    name: 'Quần vải',
    icon: '👖',
    category: 'equipment',
    stack: 1,
    slot: 'legs',
    description: 'Trang phục khi tiếp đất.',
  },
  cloth_shoes: {
    name: 'Giày vải',
    icon: '👟',
    category: 'equipment',
    stack: 1,
    slot: 'feet',
    description: 'Trang phục khi tiếp đất.',
  },
  small_bag: {
    name: 'Ba lô cứu hộ',
    icon: '🎒',
    category: 'equipment',
    stack: 1,
    slot: 'back',
    description: 'Ba lô 24 ô.',
  },
};

export interface Recipe {
  id: string;
  name: string;
  inputs: Record<string, number>;
  outputs: Record<string, number>;
  /** Minimum island level that unlocks the recipe. */
  level: number;
  /** Camp site required for crafting; omitted for hand crafting. */
  station?:
    'planning_board' | 'campfire' | 'furnace' | 'medical_station' | 'workshop';
}

export const RECIPES: Record<string, Recipe> = {
  cave_lantern: {
    id: 'cave_lantern',
    name: 'Chế đèn thám hiểm',
    inputs: { wood: 2, fiber: 2, charcoal: 1 },
    outputs: { cave_lantern: 1 },
    level: 11,
  },
  garden_hoe: {
    id: 'garden_hoe',
    name: 'Cuốc làm vườn',
    inputs: { branch: 2, stone: 2, fiber: 1 },
    outputs: { garden_hoe: 1 },
    level: 8,
  },
  fishing_rod: {
    id: 'fishing_rod',
    name: 'Chế cần câu',
    inputs: { branch: 3, rope: 1 },
    outputs: { fishing_rod: 1 },
    level: 6,
  },
  cooked_fish: {
    id: 'cooked_fish',
    name: 'Nướng cá',
    inputs: { raw_fish: 1, branch: 1 },
    outputs: { cooked_fish: 1 },
    level: 6,
    station: 'campfire',
  },
  rope: {
    id: 'rope',
    name: 'Bện dây',
    inputs: { fiber: 3 },
    outputs: { rope: 1 },
    level: 1,
  },
  cloth: {
    id: 'cloth',
    name: 'Dệt vải thô',
    inputs: { fiber: 4 },
    outputs: { cloth: 1 },
    level: 5,
    station: 'planning_board',
  },
  charcoal: {
    id: 'charcoal',
    name: 'Đốt than',
    inputs: { wood: 2 },
    outputs: { charcoal: 1 },
    level: 3,
    station: 'campfire',
  },
  meal: {
    id: 'meal',
    name: 'Nấu suất ăn',
    inputs: { raw_food: 1, branch: 1 },
    outputs: { meal: 1 },
    level: 10,
    station: 'campfire',
  },
  bandage: {
    id: 'bandage',
    name: 'Làm băng vải',
    inputs: { cloth: 1, clean_water: 1 },
    outputs: { bandage: 1 },
    level: 18,
    station: 'medical_station',
  },
  warm_coat: {
    id: 'warm_coat',
    name: 'May áo giữ ấm',
    inputs: { cloth: 4, rope: 2, leaf: 6 },
    outputs: { warm_coat: 1 },
    level: 18,
    station: 'workshop',
  },
  warm_coat_hide: {
    id: 'warm_coat_hide',
    name: 'May áo giữ ấm bằng da',
    inputs: { thick_hide: 1, rope: 2 },
    outputs: { warm_coat: 1 },
    level: 18,
    station: 'workshop',
  },
  iron_bar: {
    id: 'iron_bar',
    name: 'Luyện thỏi sắt',
    inputs: { iron_ore: 3, charcoal: 2 },
    outputs: { iron_bar: 1 },
    level: 19,
    station: 'furnace',
  },
  refined_metal: {
    id: 'refined_metal',
    name: 'Luyện kim loại tinh',
    inputs: { iron_bar: 2, charcoal: 1 },
    outputs: { refined_metal: 1 },
    level: 22,
    station: 'furnace',
  },
  stone_axe: {
    id: 'stone_axe',
    name: 'Rìu đá',
    inputs: { branch: 2, stone: 2, fiber: 2 },
    outputs: { stone_axe: 1 },
    level: 1,
  },
  stone_pickaxe: {
    id: 'stone_pickaxe',
    name: 'Cuốc đá',
    inputs: { branch: 3, stone: 3, rope: 2 },
    outputs: { stone_pickaxe: 1 },
    level: 2,
  },
  plank: {
    id: 'plank',
    name: 'Xẻ ván',
    inputs: { wood: 2 },
    outputs: { plank: 1 },
    level: 4,
    station: 'planning_board',
  },
};

export function itemDefinition(id: string): ItemDefinition {
  return (
    ITEMS[id] ?? {
      name: id,
      icon: '❔',
      category: 'material',
      stack: 99,
      description: '',
    }
  );
}

/** Number of bag slots the given loose inventory occupies. */
export function usedSlots(inventory: Record<string, number>): number {
  return Object.entries(inventory).reduce(
    (total, [item, amount]) =>
      amount > 0
        ? total + Math.ceil(amount / itemDefinition(item).stack)
        : total,
    0,
  );
}
